// Tests for the Accessibility Inspectorate. Run: node --test projects/a11y-inspectorate/
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { contrastRatio, parseColour, inspectHtml, tour, markFor, findPages, cssRules, printOnly } from "./inspect.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const MUSEUM = join(HERE, "fixtures", "museum");
const SCRIPT = join(HERE, "inspect.mjs");
const page = (html) => inspectHtml(html).findings;
const checks = (html) => page(html).map((f) => f.check);
const DOC = (body, head = "<title>t</title>") => `<!doctype html><html lang="en"><head>${head}</head><body>${body}</body></html>`;

test("contrast maths matches WCAG", () => {
  assert.equal(contrastRatio("#000", "#fff").toFixed(2), "21.00");
  assert.equal(contrastRatio("#777", "#fff").toFixed(2), "4.48");
  assert.equal(contrastRatio("#fff", "#777").toFixed(2), "4.48", "order doesn't matter");
  assert.equal(contrastRatio("#595959", "#ffffff").toFixed(2), "7.00");
  assert.equal(contrastRatio("#767676", "white").toFixed(2), "4.54");
  assert.equal(contrastRatio("rgb(255, 255, 255)", "#ffff00").toFixed(2), "1.07");
  assert.equal(contrastRatio("#abc", "#aabbcc"), 1);
});

test("colours: hex, short hex, rgb, names; translucent ones are left alone", () => {
  assert.deepEqual(parseColour("#0f8"), [0, 255, 136]);
  assert.deepEqual(parseColour("#00ff88ff"), [0, 255, 136]);
  assert.deepEqual(parseColour("rgb(1 2 3)"), [1, 2, 3]);
  assert.deepEqual(parseColour("Navy"), [0, 0, 128]);
  assert.equal(parseColour("#00ff8880"), null);
  assert.equal(parseColour("rgba(0,0,0,.5)"), null);
  assert.equal(parseColour("var(--x)"), null);
});

test("lang and title", () => {
  assert.ok(checks("<!doctype html><html><head><title>x</title></head><body></body></html>").includes("lang"));
  assert.ok(checks("<!doctype html><html lang='en'><head></head><body></body></html>").includes("title"));
  assert.deepEqual(checks(DOC("<p>hi</p>")), []);
  assert.deepEqual(checks("<p>a fragment</p>"), [], "fragments aren't asked for lang or title");
});

test("viewport zoom", () => {
  assert.ok(checks(DOC("", '<title>t</title><meta name="viewport" content="width=device-width, user-scalable=no">')).includes("zoom"));
  assert.ok(checks(DOC("", '<title>t</title><meta name="viewport" content="maximum-scale=1.0">')).includes("zoom"));
  assert.deepEqual(checks(DOC("", '<title>t</title><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5">')), []);
});

test("images need alt; empty alt is fine for decoration", () => {
  assert.deepEqual(checks(DOC('<img src="a.png">')), ["img-alt"]);
  assert.deepEqual(checks(DOC('<img src="a.png" alt="">')), []);
  assert.deepEqual(checks(DOC('<img src="a.png" alt="A goose" />')), []);
});

test("buttons and links need something to say", () => {
  assert.deepEqual(checks(DOC("<button></button>")), ["control-name"]);
  assert.deepEqual(checks(DOC('<a href="x"><svg></svg></a>')), ["control-name"]);
  assert.deepEqual(checks(DOC('<a href="x"><img src="i" alt="Home"></a>')), []);
  assert.deepEqual(checks(DOC('<button aria-label="Close">x</button><button title="Help"></button><button>OK</button>')), []);
  assert.deepEqual(checks(DOC('<button><span aria-hidden="true">x</span></button>')), ["control-name"]);
  assert.deepEqual(checks(DOC('<a name="anchor"></a>')), [], "an anchor with no href isn't a link");
  const filled = page(DOC('<button id="go"></button><script>go.textContent = "Go"; document.getElementById("go")</script>'));
  assert.equal(filled[0].severity, "gentle", "a script that names it gets the benefit of the doubt");
});

test("form fields need labels", () => {
  assert.deepEqual(checks(DOC('<input type="text" placeholder="Name">')), ["input-label"]);
  assert.match(page(DOC('<input placeholder="Name">'))[0].message, /placeholder/);
  assert.deepEqual(checks(DOC("<select></select><textarea></textarea>")), ["input-label", "input-label"]);
  assert.deepEqual(checks(DOC('<label for="a">A</label><input id="a"><label>B <input></label><input aria-label="C"><input type="hidden"><input type="submit">')), []);
  assert.deepEqual(checks(DOC('<input type="button">')), ["input-label"]);
});

test("reduced motion: animated pages must ask", () => {
  assert.deepEqual(checks(DOC("<script>requestAnimationFrame(f)</script>")), ["reduced-motion"]);
  assert.deepEqual(checks(DOC("", "<title>t</title><style>@keyframes spin{to{transform:rotate(1turn)}} .a{animation:spin 1s}</style>")), ["reduced-motion"]);
  assert.deepEqual(checks(DOC("<script>if(!matchMedia('(prefers-reduced-motion: reduce)').matches) requestAnimationFrame(f)</script>")), []);
  assert.deepEqual(checks(DOC("", "<title>t</title><style>.a{transition:color .2s}</style>")), [], "a transition isn't an animation");
});

test("autoplay", () => {
  assert.deepEqual(page(DOC('<audio src="a.ogg" autoplay></audio>')).map((f) => f.severity), ["serious"]);
  assert.deepEqual(page(DOC('<video src="a.webm" autoplay muted></video>')).map((f) => f.severity), ["moderate"]);
  assert.deepEqual(checks(DOC('<audio src="a.ogg" controls></audio>')), []);
});

test("outline: none needs a :focus-visible replacement", () => {
  const style = (css) => DOC("", `<title>t</title><style>${css}</style>`);
  assert.deepEqual(checks(style("button{outline:none}")), ["focus-outline"]);
  assert.deepEqual(checks(style("button{outline:0}")), ["focus-outline"]);
  assert.deepEqual(checks(style("button{outline:none} button:focus-visible{outline:2px solid}")), []);
  assert.deepEqual(checks(style("button:focus-visible{outline:none;box-shadow:0 0 0 3px gold}")), [], "a box-shadow ring counts");
  assert.deepEqual(checks(style("button:focus-visible{outline:none}")), ["focus-outline"]);
});

test("outline: none for paper doesn't count", () => {
  const style = (css, body = "") => page(DOC(body, `<title>t</title><style>${css}</style>`));
  assert.deepEqual(style("@media print { button{outline:none} }"), []);
  assert.deepEqual(style("@media only print and (orientation: portrait) { a{outline:0} }"), []);
  assert.equal(style("@media print, screen { button{outline:none} }").length, 1, "screens are still in the room");
  assert.equal(style("@media not print { button{outline:none} }").length, 1);
  assert.equal(style("@media (min-width: 40em) { button{outline:none} }").length, 1);
  assert.ok(printOnly("@media print") && !printOnly("@media screen") && !printOnly(""));
});

test("outline: none on things that can't take focus", () => {
  const style = (css, body) => page(DOC(body, `<title>t</title><style>${css}</style>`));
  const sev = (css, body) => style(css, body).map((f) => f.severity);
  assert.deepEqual(sev(".card{outline:none}", '<div class="card"><a href="x">in</a></div>'), [], "a plain div never takes focus");
  assert.deepEqual(sev(".gallery .slot::after{outline:none}", '<div class="slot"></div>'), [], "nor does a pseudo-element");
  assert.deepEqual(sev("section{outline:none}", "<section>s</section>"), []);
  assert.deepEqual(sev(".card{outline:none}", '<div class="card" tabindex="0">x</div>'), ["serious"], "tabindex makes it focusable");
  assert.deepEqual(sev(".card{outline:none}", '<a class="card" href="x">x</a>'), ["serious"], "so does being a link");
  assert.deepEqual(sev("p{outline:none}", '<p contenteditable>x</p>'), ["serious"]);
  assert.deepEqual(sev(".card, button{outline:none}", '<div class="card">x</div>'), ["serious"], "one focusable part is enough");
  assert.deepEqual(sev("div:focus{outline:none}", "<div>x</div>"), ["serious"], "a :focus rule means somebody expects focus");
  assert.deepEqual(sev(".ghost{outline:none}", "<p>nothing has that class</p>"), ["gentle"], "unsure: a script might build it");
  assert.deepEqual(sev(".card{outline:none}", '<div class="card">x</div><script>card.tabIndex = 0</script>'), ["gentle"], "unsure: a script hands out tabindex");
  assert.deepEqual(sev("[data-x]{outline:none}", "<div data-x>x</div>"), ["gentle"], "too broad to be sure");
  assert.deepEqual(sev("*{outline:none}", "<div>x</div>"), ["gentle"]);
});

test("positive tabindex", () => {
  assert.deepEqual(checks(DOC('<div tabindex="2">x</div>')), ["tabindex"]);
  assert.deepEqual(checks(DOC('<div tabindex="0">x</div><div tabindex="-1">y</div>')), []);
});

test("contrast in CSS rules, custom properties and style attributes", () => {
  const style = (css) => page(DOC("", `<title>t</title><style>${css}</style>`));
  const f = style(".a{color:#777;background:#fff}");
  assert.equal(f.length, 1);
  assert.match(f[0].message, /4\.48:1/);
  assert.equal(f[0].severity, "moderate");
  assert.equal(style(".a{color:#aaa;background-color:#fff}")[0].severity, "serious");
  assert.equal(style(":root{--ink:#777;--paper:#fff} .a{color:var(--ink);background:var(--paper)}").length, 1);
  assert.equal(style(".a{color:#767676;background:#fff}").length, 0);
  assert.equal(style(".a{color:#777;background:linear-gradient(#fff,#eee)}").length, 0, "gradients are skipped");
  assert.equal(style(".a{color:#777;background:#ffffff80}").length, 0, "translucency is skipped");
  assert.equal(style(".cursor{color:#f5b942;background:#f5b942}").length, 0, "a 1:1 block is a swatch, not text");
  assert.equal(style("@media (prefers-contrast: more){.a{color:#777;background:#fff}}").length, 0);
  assert.equal(page(DOC('<p style="color:#fff;background:#ff0">x</p>')).length, 1);
});

test("css flattening keeps @media context", () => {
  const rules = cssRules("a{color:red} @media (max-width:5px){ b{color:blue} } /* c{} */");
  assert.deepEqual(rules.map((r) => [r.selector, r.atRule]), [["a", ""], ["b", "@media (max-width:5px)"]]);
});

test("headings that skip levels", () => {
  assert.deepEqual(checks(DOC("<h1>a</h1><h3>b</h3>")), ["headings"]);
  assert.deepEqual(checks(DOC("<h1>a</h1><h2>b</h2><h3>c</h3><h2>d</h2><h1>e</h1>")), []);
});

test("marks", () => {
  const f = (s) => ({ severity: s });
  assert.equal(markFor([]), "Exemplary");
  assert.equal(markFor([f("moderate"), f("gentle")]), "Kindly");
  assert.equal(markFor([f("serious")]), "A few loose floorboards");
  assert.equal(markFor([f("moderate"), f("moderate"), f("moderate")]), "A few loose floorboards");
  assert.equal(markFor([f("serious"), f("serious"), f("serious")]), "Needs a ramp");
});

test("touring the fixture museum", () => {
  assert.deepEqual(findPages(MUSEUM), ["index.html", "projects/messy/index.html", "projects/tidy/index.html", "projects/tidy/snippet.html"]);
  const r = tour(MUSEUM);
  const by = Object.fromEntries(r.reports.map((p) => [p.page, p]));
  assert.equal(by["index.html"].mark, "Exemplary", JSON.stringify(by["index.html"].findings));
  assert.equal(by["index.html"].wing, "The Front Hall");
  assert.equal(by["projects/tidy/index.html"].mark, "Exemplary", "linked CSS and JS are read too; print-only and unfocusable outline rules pass");
  assert.equal(by["projects/tidy/snippet.html"].fragment, true);
  const messy = by["projects/messy/index.html"];
  assert.equal(messy.mark, "Needs a ramp");
  assert.equal(messy.wing, "messy");
  assert.deepEqual([...new Set(messy.findings.map((f) => f.check))].sort(),
    ["autoplay", "contrast", "control-name", "focus-outline", "headings", "img-alt", "input-label", "lang", "reduced-motion", "tabindex", "title", "zoom"]);
  assert.equal(messy.findings.filter((f) => f.check === "contrast").length, 3);
});

const run = (args, env = {}) => execFileSync(process.execPath, [SCRIPT, "--root", MUSEUM, ...args], { encoding: "utf8", env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "pipe"] });

test("command line: report, summary, page, json; no colour when NO_COLOR", () => {
  const full = run([], { NO_COLOR: "1" });
  assert.match(full, /== The Front Hall ==/);
  assert.match(full, /Needs a ramp/);
  assert.doesNotMatch(full, /\x1b\[/);
  const summary = run(["--summary"], { NO_COLOR: "1" });
  assert.doesNotMatch(summary, /==/);
  assert.match(summary, /toured 4 pages/);
  assert.match(summary, /Doorways she'd mend first/);
  const one = run(["--page", "projects/messy/index.html"]);
  assert.match(one, /toured 1 page\./);
  const json = JSON.parse(run(["--json"]));
  assert.equal(json.inspected, 4);
  assert.equal(json.byCheck.zoom.pages, 1);
  assert.throws(() => run(["--page", "../../inspect.mjs"]), /status 2|Command failed/);
});

function fingerprint(dir) {
  const out = {};
  const visit = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) visit(p);
      else out[p] = createHash("sha256").update(readFileSync(p)).digest("hex") + ":" + statSync(p).mtimeMs;
    }
  };
  visit(dir);
  return out;
}

test("the Inspector touches nothing", () => {
  const before = fingerprint(MUSEUM);
  run([]); run(["--summary"]); run(["--json"]);
  assert.deepEqual(fingerprint(MUSEUM), before);
  const src = readFileSync(SCRIPT, "utf8");
  assert.doesNotMatch(src, /writeFile|appendFile|mkdir|rmSync|unlink|rename|createWriteStream|copyFile|child_process/);
});

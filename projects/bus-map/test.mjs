// The Night Bus route map's MOT. Run: node projects/bus-map/test.mjs
// Checks bus-map.svg against the real timetable in ../night-bus/NightBus.java.
// By Dusty. Node 18+, no packages.

import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { build, readTimetable, clock, routeLengths, SECONDS_PER_MINUTE } from "./build.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const svgText = readFileSync(join(here, "bus-map.svg"), "utf8");
let passed = 0, failed = 0;
const check = (ok, what) => {
  if (ok) passed++;
  else { failed++; console.log("  FAIL  " + what); }
};

// ------------------------------------------------- a small XML well-formedness checker
// Builds a tree of { name, attrs, children, text, parent }. Throws on anything
// not well-formed: unclosed or mismatched tags, unquoted or repeated attributes,
// stray '<' or '&', or more than one root element.
function parseXML(src) {
  const root = { name: "#document", attrs: {}, children: [], text: "" };
  const stack = [root];
  let i = 0, line = 1, roots = 0;
  const fail = (msg) => { throw new Error(`line ${line}: ${msg}`); };
  const advance = (n) => { for (let k = 0; k < n; k++) if (src[i + k] === "\n") line++; i += n; };
  const checkText = (t) => {
    if (t.includes("<")) fail("stray '<'");
    for (const m of t.matchAll(/&([^;\s]*)(;?)/g)) {
      if (!m[2] || !/^(lt|gt|amp|quot|apos|#\d+|#x[0-9a-fA-F]+)$/.test(m[1])) fail(`bad entity &${m[1]}`);
    }
  };
  while (i < src.length) {
    if (src.startsWith("<?", i)) { const e = src.indexOf("?>", i); if (e < 0) fail("unclosed <?"); advance(e + 2 - i); continue; }
    if (src.startsWith("<!--", i)) { const e = src.indexOf("-->", i); if (e < 0) fail("unclosed comment"); advance(e + 3 - i); continue; }
    if (src.startsWith("<![CDATA[", i)) { const e = src.indexOf("]]>", i); if (e < 0) fail("unclosed CDATA"); stack.at(-1).text += src.slice(i + 9, e); advance(e + 3 - i); continue; }
    if (src.startsWith("<!", i)) { const e = src.indexOf(">", i); advance(e + 1 - i); continue; }
    if (src.startsWith("</", i)) {
      const m = /^<\/([A-Za-z_][\w:.-]*)\s*>/.exec(src.slice(i));
      if (!m) fail("bad end tag");
      const top = stack.pop();
      if (!top || top.name !== m[1]) fail(`</${m[1]}> closes <${top && top.name}>`);
      advance(m[0].length); continue;
    }
    if (src[i] === "<") {
      const m = /^<([A-Za-z_][\w:.-]*)((?:\s+[A-Za-z_][\w:.-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/.exec(src.slice(i));
      if (!m) fail("bad start tag near " + JSON.stringify(src.slice(i, i + 40)));
      const attrs = {};
      for (const a of m[2].matchAll(/([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        if (a[1] in attrs) fail(`repeated attribute ${a[1]}`);
        const v = a[2] ?? a[3];
        checkText(v);
        attrs[a[1]] = v.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
      }
      const parent = stack.at(-1);
      if (parent === root && ++roots > 1) fail("more than one root element");
      const el = { name: m[1], attrs, children: [], text: "", parent };
      parent.children.push(el);
      if (!m[3]) stack.push(el);
      advance(m[0].length); continue;
    }
    const e = src.indexOf("<", i), end = e < 0 ? src.length : e;
    const t = src.slice(i, end);
    checkText(t);
    if (stack.length === 1 && t.trim()) fail("text outside the root element");
    stack.at(-1).text += t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    advance(end - i);
  }
  if (stack.length !== 1) fail(`<${stack.at(-1).name}> is never closed`);
  if (roots !== 1) fail("no root element");
  return root.children[0];
}
const all = (el, out = []) => { out.push(el); el.children.forEach((c) => all(c, out)); return out; };
const textOf = (el) => el.text + el.children.map(textOf).join("");
const ancestors = (el) => { const a = []; for (let p = el.parent; p; p = p.parent) a.push(p); return a; };
const hasClass = (el, c) => (el.attrs.class || "").split(/\s+/).includes(c);

// the checker checks itself
for (const bad of ["<a><b></a>", "<a x=1/>", "<a>&nope;</a>", "<a/><b/>", "<a>", "<a x='1' x='2'/>"]) {
  let threw = false;
  try { parseXML(bad); } catch { threw = true; }
  check(threw, "the XML checker rejects " + bad);
}
check(parseXML(`<?xml version="1.0"?><a b="&amp;"><!-- hi --><c/>t&#233;</a>`).name === "a", "the XML checker accepts a good document");

// ------------------------------------------------------------------ the map
console.log("The Night Bus route map, MOT");
let svg;
try { svg = parseXML(svgText); check(true, "well-formed"); }
catch (e) { check(false, "bus-map.svg is not well-formed XML: " + e.message); process.exit(1); }
try {
  execFileSync("xmllint", ["--noout", join(here, "bus-map.svg")], { stdio: "pipe" });
  check(true, "xmllint");
} catch (e) {
  if (e.code !== "ENOENT") check(false, "xmllint says: " + String(e.stderr));
}
const els = all(svg);
const { stops, hops, depart } = readTimetable();
const total = hops.reduce((a, b) => a + b, 0);

check(svg.name === "svg" && svg.attrs.xmlns === "http://www.w3.org/2000/svg", "the root is an SVG");
check(build() === svgText, "bus-map.svg is exactly what build.mjs makes (rebuild it after changing the timetable)");

// accessibility
check(svg.attrs.role === "img", 'role="img"');
const title = svg.children.find((c) => c.name === "title"), desc = svg.children.find((c) => c.name === "desc");
check(title && textOf(title).includes("Night Bus"), "has a <title>");
check(desc && textOf(desc).length > 100, "has a <desc>");
check(title && desc && svg.attrs["aria-labelledby"] === `${title.attrs.id} ${desc.attrs.id}`, "aria-labelledby points at the title and desc");

// no JavaScript at all
check(!/<script/i.test(svgText), "no <script>");
check(!els.some((e) => Object.keys(e.attrs).some((a) => /^on/i.test(a))), "no on* event handlers");
check(!/javascript:/i.test(svgText), "no javascript: links");
check(!els.some((e) => e.name === "foreignObject"), "no <foreignObject>");

// reduced motion
const css = els.filter((e) => e.name === "style").map(textOf).join("\n");
const rm = /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)\s*\{([\s\S]*?\})\s*\}/.exec(css);
check(rm, "there is a prefers-reduced-motion: reduce rule");
check(rm && /\.moving\s*\{\s*display\s*:\s*none/.test(rm[1]), "reduced motion hides everything that moves");
check(rm && /\.still\s*\{\s*display\s*:\s*inline/.test(rm[1]), "reduced motion shows the still versions");
const animations = els.filter((e) => /^(animate|animateMotion|animateTransform|animateColor|set)$/.test(e.name));
check(animations.length > 20, `there are animations (${animations.length})`);
const loose = animations.filter((a) => !ancestors(a).some((p) => hasClass(p, "moving")));
check(loose.length === 0, `every animation sits inside a .moving group (${loose.length} loose)`);
check(els.some((e) => hasClass(e, "still") && all(e).some((c) => c.name === "use" && c.attrs["xlink:href"] === "#bus")), "with reduced motion the bus is parked at The Porch");

// the stops, in order, with their times
const stopGroups = els.filter((e) => hasClass(e, "stop"));
check(stopGroups.length === stops.length, `${stops.length} stops on the map (found ${stopGroups.length})`);
const names = els.filter((e) => hasClass(e, "stop-name")).map(textOf);
check(JSON.stringify(names) === JSON.stringify(stops), "the stop names are NightBus.java's STOPS, in order");
let at = -1, inOrder = true;
for (const s of stops) {
  const j = svgText.indexOf(">" + s.replace(/&/g, "&amp;") + "<", at + 1);
  if (j <= at) inOrder = false;
  at = j;
}
check(inOrder, "every stop appears in the SVG source, in timetable order");
let t = depart;
const times = els.filter((e) => hasClass(e, "stop-time")).map(textOf);
stops.forEach((s, i) => {
  check(times[i] === clock(t), `${s} says ${clock(t)} (map says ${times[i]})`);
  t += hops[i] ?? 0;
});
check(times[0] === "23:40", "the bus leaves The Porch at 23:40");

// the bus's timing
const motion = els.find((e) => e.name === "animateMotion" && e.attrs.id === "bus-motion");
check(motion, "the bus has an animateMotion");
const dur = parseFloat(motion.attrs.dur);
check(motion.attrs.dur === `${dur}s` && dur === total * SECONDS_PER_MINUTE, `the bus's loop lasts ${total * SECONDS_PER_MINUTE}s, the HOPS total (${hops.join("+")} = ${total} minutes) scaled (got ${motion.attrs.dur})`);
check(motion.attrs.repeatCount === "indefinite", "the bus drives round and round");
check(motion.attrs.calcMode === "linear", "calcMode is linear, so keyTimes are kept");
const keyTimes = motion.attrs.keyTimes.split(";").map(Number);
const keyPoints = motion.attrs.keyPoints.split(";").map(Number);
check(keyTimes.length === stops.length && keyPoints.length === stops.length, "one keyTime and one keyPoint per stop");
check(keyTimes[0] === 0 && keyTimes.at(-1) === 1 && keyPoints[0] === 0 && keyPoints.at(-1) === 1, "keyTimes and keyPoints run from 0 to 1");
hops.forEach((h, i) => {
  const seconds = (keyTimes[i + 1] - keyTimes[i]) * dur;
  check(Math.abs(seconds - h * SECONDS_PER_MINUTE) < 0.01, `${stops[i]} to ${stops[i + 1]} takes ${h} minute(s) = ${h * SECONDS_PER_MINUTE}s (map: ${seconds.toFixed(3)}s)`);
});
const hopSum = keyTimes.slice(1).reduce((a, k, i) => a + (k - keyTimes[i]) * dur, 0);
check(Math.abs(hopSum - total * SECONDS_PER_MINUTE) < 0.01, `the hops add up to ${total}s`);

// the keyPoints are where the stops really are along the drawn route
const route = els.find((e) => e.attrs.id === "route-line");
check(route && route.attrs.d === motion.attrs.path, "the bus follows the drawn route line");
const pts = [...route.attrs.d.matchAll(/[ML]\s*(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => ({ x: +m[1], y: +m[2] }));
check(/^M[\d. L]+$/.test(route.attrs.d) && pts.length > stops.length, "the route is straight lines (transit style)");
const cum = routeLengths(pts), length = cum.at(-1);
let from = 0;
stopGroups.forEach((g, i) => {
  const c = g.children.find((e) => e.name === "circle");
  const k = pts.findIndex((p, j) => j >= from && p.x === +c.attrs.cx && p.y === +c.attrs.cy);
  check(k >= 0, `${stops[i]}'s marker is on the route`);
  if (k >= 0) {
    from = k;
    check(Math.abs(cum[k] / length - keyPoints[i]) < 0.001, `the bus is at ${stops[i]} when the timetable says (keyPoint ${keyPoints[i]})`);
  }
});

// a loop round the pond: the route passes one point twice
const seen = new Map();
pts.forEach((p, j) => seen.set(p.x + "," + p.y, [...(seen.get(p.x + "," + p.y) || []), j]));
const loop = [...seen.values()].find((js) => js.length === 2);
const pond = els.find((e) => e.attrs.id === "pond");
check(loop && loop[0] > 2 && loop[1] < 14, "the route makes a loop between Museum Café and The Cloakroom");
if (loop && pond) {
  const ell = pond.children.find((e) => e.name === "ellipse");
  const ring = pts.slice(loop[0], loop[1] + 1);
  const xs = ring.map((p) => p.x), ys = ring.map((p) => p.y);
  check(+ell.attrs.cx > Math.min(...xs) && +ell.attrs.cx < Math.max(...xs) && +ell.attrs.cy > Math.min(...ys) && +ell.attrs.cy < Math.max(...ys), "Gerald's Pond is inside the loop");
}

// the small touches
const byId = (id) => els.find((e) => e.attrs.id === id);
const animated = (el) => el && all(el).some((e) => e.name.startsWith("animate"));
check(animated(byId("night-bakery")) && textOf(byId("night-bakery")).includes("Night Bakery"), "the Night Bakery is beside the route, glowing and steaming");
check(animated(byId("stars")), "stars twinkle over the Observatory Steps");
check(animated(byId("pond")) && all(byId("pond")).some((e) => e.name === "use" && e.attrs["xlink:href"] === "#goose"), "a goose is on the pond");
check(animated(byId("snow")), "it snows");
const porch = byId("porch-light");
check(porch && porch.attrs.dur === motion.attrs.dur && porch.attrs.repeatCount === "indefinite", "the porch light keeps time with the bus");
check(porch && porch.attrs.values.startsWith("0;0;1"), "the porch light switches on at the start of each loop");
const lamp = all(byId("night-bus")).filter((e) => e.name === "animate" && e.parent.name === "circle");
check(lamp.length >= 1, "the bus's lamp (Wick) glows");

// the page
const html = readFileSync(join(here, "index.html"), "utf8");
check(html.includes('src="bus-map.svg"'), "index.html shows bus-map.svg");
check(/<figcaption>/.test(html), "index.html has a caption");
check(!/<script/i.test(html), "index.html has no <script> either");
check(existsSync(join(here, "README.md")), "there is a README");

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

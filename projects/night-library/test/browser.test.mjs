#!/usr/bin/env node
// The Night Library in headless Chromium (always --mute-audio), over the DevTools pipe.
// Run: node test/browser.test.mjs
// A tiny local server pretends to be the museum: the library lives at /projects/night-library/
// and there is one other room, /elsewhere.html, which the night porter must never see.
// The power can be cut at the server (every request is hung up on) and in the browser
// (DevTools network emulation, offline), separately or together.
import { readFileSync, writeFileSync, existsSync, statSync, rmSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { dirname, join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROMIUM || "/usr/bin/chromium";
const PREFIX = "/projects/night-library/";

let passed = 0, failed = 0;
const notes = [];
function check(name, ok, extra = "") {
  if (ok) { passed++; console.log(`  ok    ${name}${extra !== "" ? "  (" + extra + ")" : ""}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra !== "" ? "  (" + extra + ")" : ""}`); }
}

// ---------- the pretend museum ----------
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript",
  ".md": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
  ".webmanifest": "application/manifest+json" };
const power = { cut: false, served: [], oldBrowser: false };
const server = createServer((req, res) => {
  if (power.cut) { req.socket.destroy(); return; }
  const path = new URL(req.url, "http://x").pathname;
  power.served.push(path);
  if (path === "/elsewhere.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end("<!doctype html><title>Another room</title><p>Another room of the museum.</p>");
    return;
  }
  if (!path.startsWith(PREFIX)) { res.writeHead(404); res.end(); return; }
  const rel = normalize(decodeURIComponent(path.slice(PREFIX.length))).replace(/^(\.\.[/\\])+/, "");
  const file = join(here, rel === "" || rel === "." ? "index.html" : rel);
  if (!file.startsWith(here) || file.includes("/work/") || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
  let body = readFileSync(file);
  // For the "old browser": Chromium cannot switch scroll timelines off by flag, so the stylesheet is
  // served with its @supports test asking for something no browser has, which is what an old one sees.
  if (power.oldBrowser && file.endsWith("library.css")) body = body.toString().replace("@supports (animation-timeline: scroll())", "@supports (animation-timeline: an-old-browser-has-never-heard-of-this())");
  res.end(body);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;
const lib = origin + PREFIX;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const killer = setTimeout(() => { console.log("TIMEOUT: the candle burned down"); process.exit(1); }, 240000);

// ---------- one browser, many tabs ----------
async function browser(label, flags = []) {
  const profile = join(here, "work", `profile-${label.replace(/\W+/g, "-")}`);
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  const chrome = spawn(CHROME, [
    "--headless", "--mute-audio", "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--disable-background-networking", "--disable-sync",
    "--force-device-scale-factor=1", `--user-data-dir=${profile}`, "--remote-debugging-pipe",
    "--window-size=1200,900", ...flags, "about:blank",
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  const toChrome = chrome.stdio[3], fromChrome = chrome.stdio[4];
  let nextId = 1, buf = Buffer.alloc(0);
  const pending = new Map(), tabs = new Map();
  fromChrome.on("data", chunk => {
    buf = Buffer.concat([buf, chunk]);
    let i;
    while ((i = buf.indexOf(0)) !== -1) {
      const msg = JSON.parse(buf.subarray(0, i).toString());
      buf = buf.subarray(i + 1);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      const tab = msg.sessionId && tabs.get(msg.sessionId);
      if (!tab) continue;
      if (msg.method === "Runtime.exceptionThrown") tab.errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
      if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") tab.errors.push("console.error: " + msg.params.args.map(a => a.value ?? a.description).join(" "));
      if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
        // With the power cut, failed fetches are the point, not a bug.
        if (!(msg.params.entry.source === "network" && tab.expectNetErrors) && !/favicon/.test(msg.params.entry.url || "")) tab.errors.push("log: " + msg.params.entry.text);
      }
    }
  });
  const send = (method, params = {}, sessionId) => {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, m => m.error ? reject(new Error(method + ": " + m.error.message)) : resolve(m.result));
      toChrome.write(JSON.stringify({ id, method, params, sessionId }) + "\0");
    });
  };
  async function tab() {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const t = { targetId, sessionId, errors: [], expectNetErrors: false };
    tabs.set(sessionId, t);
    const S = t.S = (m, p) => send(m, p, sessionId);
    await S("Page.enable"); await S("Runtime.enable"); await S("Log.enable"); await S("Network.enable");
    t.ev = async expr => {
      const r = await Promise.race([S("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }),
        sleep(20000).then(() => { throw new Error("no answer in 20s: " + expr.slice(0, 90)); })]);
      if (r.exceptionDetails) throw new Error(expr.slice(0, 90) + " -> " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      return r.result.value;
    };
    t.until = async (expr, what, ms = 8000) => {
      const t0 = Date.now();
      for (;;) {
        let v; try { v = await t.ev(expr); } catch { v = false; }
        if (v) return v;
        if (Date.now() - t0 > ms) throw new Error("waited too long for " + what);
        await sleep(50);
      }
    };
    t.go = async url => {
      await S("Page.navigate", { url });
      await t.until(`document.readyState === "complete" && (location.pathname === "/elsewhere.html" || !!window.library)`, "the page to load " + url);
    };
    t.offline = async on => {
      const p = { offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 };
      await S("Network.emulateNetworkConditions", p);
    };
    t.close = () => send("Target.closeTarget", { targetId });
    return t;
  }
  const quit = async () => { chrome.kill(); await new Promise(r => chrome.once("exit", r)); };
  return { tab, send, quit };
}
// SHOT=1 saves pictures to work/ for a human to look at.
const snap = async (t, name) => { if (!process.env.SHOT) return; await sleep(700); const { data } = await t.S("Page.captureScreenshot", { format: "png" }); writeFileSync(join(here, "work", name + ".png"), Buffer.from(data, "base64")); };
const noErrors = (t, label) => { check(`${label}: no page errors`, t.errors.length === 0, t.errors.join(" | ")); t.errors.length = 0; };

// ================= Visit 1: the whole library =================
console.log("Headless Chromium: the Night Library");
const B = await browser("library");
try {
  const A = await B.tab();

  // Another room on the same origin leaves some cupboards about: one of ours from an old edition, one not ours.
  await A.go(origin + "/elsewhere.html");
  await A.ev(`Promise.all([caches.open("night-library-v0").then(c => c.put("/old-edition", new Response("dusty"))), caches.open("someone-elses-exhibit").then(c => c.put("/theirs", new Response("hands off")))]).then(() => true)`);

  // ---------- the night porter ----------
  console.log(" the night porter (service worker)");
  await A.go(lib);
  check("the library opens", await A.ev(`document.querySelectorAll("#shelf .book").length`) === 7);
  if (process.env.DEBUG) { await sleep(3000); console.log(await A.ev(`navigator.serviceWorker.getRegistration().then(r => JSON.stringify(r && { i: r.installing && r.installing.state, w: r.waiting && r.waiting.state, a: r.active && r.active.state, s: r.scope }))`), A.errors, power.served); }
  const porter = await A.ev(`Promise.race([library.askPorter().then(p => ({ ...p })), new Promise((_, j) => setTimeout(() => j(new Error("the porter never came")), 10000))])`);
  check("the service worker's scope is the library folder and nothing wider", porter.scope === lib, porter.scope);
  const reg = await A.ev(`navigator.serviceWorker.getRegistration().then(r => ({ scope: r.scope, script: r.active && r.active.scriptURL }))`);
  check("its script is the library's own sw.js", reg.script === lib + "sw.js", reg.script);
  await A.until(`!!navigator.serviceWorker.controller`, "the porter to take charge of the page");
  check("it takes charge of the page on the first visit (clients.claim)", true);
  check("its cupboard is versioned and has the library's prefix", /^night-library-v\d+$/.test(porter.cache), porter.cache);
  const want = ["", "index.html", "library.css", "library.js", "books.js", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "README.md"].map(f => PREFIX + f);
  const missing = want.filter(f => !porter.files.includes(f));
  check("it puts every book and bit of furniture away", missing.length === 0, missing.length ? "missing " + missing.join(", ") : `${porter.count} things`);
  check("but never the lamp (the power check must ask the real network)", !porter.files.some(f => /lamp\.txt/.test(f)));
  check("the desk says how much was put away", /put \d+ things away/.test(await A.ev(`document.getElementById("porter").textContent`)));
  const cupboards = await A.ev(`caches.keys()`);
  check("old cupboards of its own are thrown out", !cupboards.includes("night-library-v0"), cupboards.join(", "));
  check("other exhibits' cupboards are left alone", cupboards.includes("someone-elses-exhibit"));
  await snap(A, "1-shelf-wide");
  check("the lamp is on while the power is on", await A.ev(`library.powerChecked.then(() => document.documentElement.dataset.power)`) === "on");

  // The other room must not be under the library's porter.
  const E = await B.tab();
  await E.go(origin + "/elsewhere.html");
  check("another room on the same origin is not controlled", await E.ev(`navigator.serviceWorker.controller === null`));
  check("and has no registration covering it", await E.ev(`navigator.serviceWorker.getRegistration().then(r => r === undefined)`));
  noErrors(E, "the other room");
  await E.close();

  // ---------- the manifest ----------
  console.log(" the manifest");
  const man = await A.S("Page.getAppManifest", {});
  check("the browser finds the manifest", man.url === lib + "manifest.webmanifest", man.url);
  check("and parses it without complaint", (man.errors || []).length === 0, JSON.stringify(man.errors));
  const mj = JSON.parse(man.data);
  check("its scope and start_url stay in the library", mj.scope === "./" && mj.start_url === "./");
  const icons = await A.ev(`Promise.all(["icon-192.png", "icon-512.png", "icon.svg"].map(src => new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.onerror = () => r(null); i.src = src; })))`);
  check("the icons draw at their stated sizes", JSON.stringify(icons.slice(0, 2)) === "[[192,192],[512,512]]" && icons[2] !== null, JSON.stringify(icons));
  try {
    const inst = await A.S("Page.getInstallabilityErrors", {});
    const errs = (inst.installabilityErrors || []).map(e => e.errorId);
    notes.push("installability (headless): " + (errs.length ? errs.join(", ") : "installable"));
  } catch (e) { notes.push("installability check unavailable: " + e.message); }
  noErrors(A, "online");

  // ---------- the power cut ----------
  console.log(" the power cut");
  A.expectNetErrors = true;
  // 1. The server goes dark but the browser does not know yet (navigator.onLine is still true).
  power.cut = true;
  await A.S("Page.reload", {});
  await A.until(`document.readyState === "complete" && !!window.library`, "the library to open from the cupboard");
  await A.ev(`library.powerChecked`);
  check("with the server dark, the library still opens (from the cupboard)", await A.ev(`document.querySelectorAll("#shelf .book").length`) === 7);
  check("and the lamp check notices: candlelight", await A.ev(`document.documentElement.dataset.power`) === "out");
  check("the librarian says so", await A.ev(`document.getElementById("power").textContent`) === "The power's out. The library is open by candlelight.");
  check("the candle is lit and the lamp is not", await A.until(`getComputedStyle(document.querySelector(".candle")).opacity === "1" && getComputedStyle(document.querySelector(".lamp")).opacity === "0"`, "the candle to be lit"));

  // 2. The browser is offline too (DevTools network emulation), and we navigate straight to a book.
  await A.offline(true);
  const before = power.served.length;
  await A.go(lib + "?book=honks");
  check("offline (emulated), a book's own address opens from the cupboard", await A.ev(`library.current === "honks" && !document.getElementById("reader").hidden`));
  await snap(A, "2-candlelight-reader");
  check("Gerald's honks are all there", await A.ev(`document.querySelectorAll("#pages .honk").length`) === 7);
  check("navigator.onLine agrees the power is out", await A.ev(`navigator.onLine`) === false);
  check("the candle is lit", await A.ev(`document.documentElement.dataset.power`) === "out");
  check("and nothing reached the server at all", power.served.length === before, `${power.served.length - before} requests`);
  await A.ev(`library.close()`);
  await A.ev(`library.open("logbook")`);
  check("books can still be taken off the shelf by candlelight", await A.ev(`document.getElementById("reader-title").textContent`) === "The Night Porter's Logbook");
  await A.ev(`library.close()`);

  // 3. The power comes back.
  power.cut = false;
  await A.offline(false);
  await A.until(`document.documentElement.dataset.power === "on"`, "the lamp to come back on");
  check("when the power returns, the lamp comes back on by itself", true);
  A.expectNetErrors = false;
  A.errors.length = 0; // the failed lamp checks while dark are logged as network errors; expected

  // ---------- view transitions ----------
  console.log(" view transitions");
  await A.go(lib);
  await A.until(`!!navigator.serviceWorker.controller`, "control");
  check("this Chromium has document.startViewTransition", await A.ev(`typeof document.startViewTransition === "function"`));
  const s0 = await A.ev(`({ ...library.stats })`);
  // A real click on the book's spine.
  const box = await A.ev(`(r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 }))(document.querySelector('.book[data-id="mittens"]').getBoundingClientRect())`);
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await A.S("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
  await A.until(`library.stats.finished > ${s0.finished}`, "the transition to finish");
  const s1 = await A.ev(`({ ...library.stats })`);
  check("taking a book off the shelf starts a view transition", s1.started === s0.started + 1);
  check("which gets as far as animating (ready resolved)", s1.ready === s0.ready + 1);
  check("the cover morphs: ::view-transition-group(book-cover) is animated", s1.pseudos.includes("::view-transition-group(book-cover)"), [...new Set(s1.pseudos)].join(" "));
  check("and the rest of the room cross-fades", s1.pseudos.includes("::view-transition-old(root)") && s1.pseudos.includes("::view-transition-new(root)"));
  check("the reading room shows the Mayor's complaints", await A.ev(`document.getElementById("reader-title").textContent`) === "The Collected Complaints of Mayor Mittens");
  check("the address names the book", await A.ev(`location.search`) === "?book=mittens");
  check("the cover owns the name only in the reading room (the spine gave it up)", await A.ev(`document.querySelector('.book[data-id="mittens"]').style.viewTransitionName === ""`));
  await A.ev(`history.back(), true`);
  await A.until(`library.stats.finished > ${s1.finished} && !document.getElementById("shelf-view").hidden`, "the back button to put the book back");
  check("the back button puts it back with a transition too", (await A.ev(`library.stats.started`)) === s1.started + 1);
  check("and the shelf is back", await A.ev(`document.getElementById("reader").hidden`));
  await A.ev(`document.startViewTransition = undefined, true`);
  await A.ev(`library.open("knitting")`);
  check("without view transitions, the book just opens (an instant swap)", await A.ev(`library.stats.instant`) === 1 && await A.ev(`library.current`) === "knitting");
  await A.ev(`library.close()`);

  // ---------- scroll-driven animations ----------
  console.log(" scroll-driven animations");
  await A.go(lib + "?book=logbook");
  await A.S("Emulation.setDeviceMetricsOverride", { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });
  await sleep(200);
  check("this Chromium supports animation-timeline: scroll()", await A.ev(`CSS.supports("animation-timeline: scroll()")`));
  const scaleY = `(() => { const m = new DOMMatrix(getComputedStyle(document.querySelector(".ribbon")).transform); return m.d; })()`;
  const frames = () => A.ev(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
  await A.ev(`scrollTo(0, 0)`); await frames();
  const r0 = await A.ev(scaleY);
  await A.ev(`scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2)`); await frames();
  const r1 = await A.ev(scaleY);
  await snap(A, "5-reading-halfway");
  await A.ev(`scrollTo(0, document.documentElement.scrollHeight)`); await frames();
  const r2 = await A.ev(scaleY);
  check("the page is long enough to read by scrolling", await A.ev(`document.documentElement.scrollHeight > innerHeight * 1.5`));
  check("the bookmark ribbon is short at the first page", r0 < 0.1, r0.toFixed(3));
  check("about half grown halfway through", r1 > 0.4 && r1 < 0.65, r1.toFixed(3));
  check("and full length at The End", r2 > 0.97, r2.toFixed(3));
  await A.ev(`scrollTo(0, 0)`); await frames();
  const artOp = `(i => +getComputedStyle(document.querySelectorAll("#pages .art")[i]).opacity)`;
  const lastArt = await A.ev(`document.querySelectorAll("#pages .art").length - 1`);
  const o0 = await A.ev(`${artOp}(${lastArt})`);
  await A.ev(`document.querySelectorAll("#pages .art")[${lastArt}].scrollIntoView({ block: "center" })`); await frames();
  const o1 = await A.ev(`${artOp}(${lastArt})`);
  check("an illustration below the fold has not appeared yet", o0 < 0.1, o0);
  check("it fades in once scrolled into view", o1 > 0.95, o1);
  await A.S("Emulation.clearDeviceMetricsOverride", {});

  // ---------- container queries ----------
  console.log(" container queries");
  await A.go(lib);
  const shape = async pct => {
    await A.ev(`(el => { el.value = ${pct}; el.dispatchEvent(new Event("input", { bubbles: true })); })(document.getElementById("alcove"))`);
    await frames(); await sleep(350); await frames(); // the bookcase eases to its new width
    return A.ev(`(() => {
      const books = [...document.querySelectorAll("#shelf .book")];
      const shelf = document.getElementById("shelf");
      return {
        layout: library.layout(),
        width: document.getElementById("bookcase").getBoundingClientRect().width,
        rows: new Set([...document.querySelectorAll("#shelf .slot")].map(s => Math.round(s.getBoundingClientRect().bottom))).size,
        vertical: getComputedStyle(books[0]).writingMode,
        stool: getComputedStyle(document.querySelector(".stool")).display,
        scrolls: shelf.scrollWidth > shelf.clientWidth + 5,
        viewport: innerWidth,
        said: document.getElementById("shape").textContent,
      };
    })()`);
  };
  const wide = await shape(100); const narrow = await shape(55); await snap(A, "3-shelf-narrow"); const stool = await shape(25); await snap(A, "4-shelf-stool");
  check("a wide shelf is a proper bookcase", wide.layout === "wide" && wide.vertical === "vertical-rl" && wide.rows < 7, `${Math.round(wide.width)}px, ${wide.rows} rows`);
  check("a narrow shelf piles the books up, one per row", narrow.layout === "narrow" && narrow.vertical === "horizontal-tb" && narrow.rows === 7, `${Math.round(narrow.width)}px, ${narrow.rows} rows`);
  check("a very narrow shelf puts a single book on a stool", stool.layout === "stool" && stool.stool === "block" && stool.scrolls && stool.rows === 1, `${Math.round(stool.width)}px`);
  check("the stool only appears on the very narrow shelf", wide.stool === "none" && narrow.stool === "none");
  check("the viewport never changed: it is the shelf's own width that counts", wide.viewport === narrow.viewport && narrow.viewport === stool.viewport, wide.viewport + "px");
  check("the desk says what shape the shelf is", /wide/.test(wide.said) && /narrow \(/.test(narrow.said) && /stool/.test(stool.said), stool.said);
  await shape(100);
  // And at a phone's width the page itself still works.
  await A.S("Emulation.setDeviceMetricsOverride", { width: 390, height: 800, deviceScaleFactor: 1, mobile: true });
  await sleep(400);
  check("at phone width there is no sideways page scroll", await A.ev(`document.documentElement.scrollWidth <= innerWidth`), await A.ev(`document.documentElement.scrollWidth + "px"`));
  check("and the shelf lays itself out for its own width", ["narrow", "stool"].includes(await A.ev(`library.layout()`)), await A.ev(`library.layout()`));
  await A.S("Emulation.clearDeviceMetricsOverride", {});
  noErrors(A, "reading");

  // ---------- lending across tabs ----------
  console.log(" lending across tabs (BroadcastChannel)");
  await A.go(lib);
  const T2 = await B.tab();
  await T2.go(lib);
  await sleep(150);
  check("a fresh library has nothing on loan", JSON.stringify(await T2.ev(`library.loans()`)) === "{}");
  check("tab one borrows Knitting for Moths", await A.ev(`library.borrow("knitting")`));
  await T2.until(`library.loans().knitting === "away"`, "the second tab to hear about the loan");
  check("tab two hears that it is on loan", true);
  check("its shelf shows the slip", await T2.ev(`document.getElementById("slip-knitting").textContent`) === "On loan (another tab)");
  check("tab one's lending card lists it", /Knitting for Moths/.test(await A.ev(`document.getElementById("card").textContent`)) && await A.ev(`library.loans().knitting`) === "mine");
  await T2.ev(`library.open("knitting")`);
  check("in tab two, opening it says: Someone in another tab has borrowed this.", (await T2.ev(`document.getElementById("loan-note").textContent`)).startsWith("Someone in another tab has borrowed this."));
  check("and tab two cannot borrow it as well", await T2.ev(`document.getElementById("borrow").disabled`) && !(await T2.ev(`library.borrow("knitting")`)));
  check("tab two cannot return a book it did not borrow", !(await T2.ev(`library.giveBack("knitting")`)));
  await A.ev(`library.giveBack("knitting")`);
  await T2.until(`!library.loans().knitting`, "the return to reach tab two");
  check("when tab one returns it, tab two can borrow it", await T2.ev(`!document.getElementById("borrow").disabled && document.getElementById("borrow").textContent === "Borrow this book"`));
  await A.ev(`library.borrow("semicolons")`);
  await T2.until(`library.loans().semicolons === "away"`, "the second loan");
  const T3 = await B.tab();
  await T3.go(lib);
  await T3.until(`library.loans().semicolons === "away"`, "a newly opened tab to learn the loans by roll call");
  check("a tab opened later learns what is on loan (roll call)", true);
  await T3.ev(`library.borrow("honks")`);
  await A.until(`library.loans().honks === "away"`, "tab one to hear about tab three's loan");
  await T2.until(`library.loans().honks === "away"`, "tab two to hear about tab three's loan");
  check("every tab hears every loan", true);
  await A.close();
  await T2.until(`!library.loans().semicolons`, "tab one's books to come back when it closes");
  check("when a tab closes, the night porter puts its books back", await T3.until(`!library.loans().semicolons`, "tab three to see it too") && await T2.ev(`library.loans().honks`) === "away");
  noErrors(T2, "tab two"); noErrors(T3, "tab three");
  await T2.close(); await T3.close();
} catch (e) {
  check("the library visit ran without errors", false, e.stack);
} finally {
  await B.quit();
}

// ================= Visit 2: an old browser (graceful degradation) =================
console.log("Headless Chromium: an old browser (no service worker, no view transitions, no BroadcastChannel)");
power.oldBrowser = true;
const O = await browser("old-browser");
try {
  const T = await O.tab();
  await T.S("Page.addScriptToEvaluateOnNewDocument", { source: `
    delete Navigator.prototype.serviceWorker;
    delete Document.prototype.startViewTransition;
    delete window.BroadcastChannel;` });
  await T.go(lib);
  check("without a service worker the library still opens online", await T.ev(`document.querySelectorAll("#shelf .book").length`) === 7);
  check("and the desk explains there is no night porter", /no night porter/.test(await T.ev(`document.getElementById("porter").textContent`)));
  await T.ev(`library.open("porchlights")`);
  check("without view transitions a book opens instantly", await T.ev(`library.stats.instant === 1 && library.current === "porchlights"`));
  check("without BroadcastChannel borrowing still works in this tab", await T.ev(`library.borrow("porchlights") && library.loans().porchlights === "mine"`));
  {
    await T.S("Emulation.setDeviceMetricsOverride", { width: 1000, height: 560, deviceScaleFactor: 1, mobile: false });
    await T.ev(`scrollTo(0, document.documentElement.scrollHeight)`); await sleep(100);
    const d = await T.ev(`new DOMMatrix(getComputedStyle(document.querySelector(".ribbon")).transform).d`);
    check("without scroll timelines the ribbon just hangs there (static)", Math.abs(d - 0.12) < 0.01, d);
    check("and every illustration is simply visible", await T.ev(`[...document.querySelectorAll("#pages .art")].every(a => getComputedStyle(a).opacity === "1")`));
  }
  noErrors(T, "old browser");
} catch (e) {
  check("the old-browser visit ran without errors", false, e.stack);
} finally {
  await O.quit();
}

clearTimeout(killer);
server.close();
for (const n of notes) console.log("  note: " + n);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

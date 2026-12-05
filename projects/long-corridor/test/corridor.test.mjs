#!/usr/bin/env node
// The attendant walks the corridor. Run: node test/corridor.test.mjs
// Part 1 reads the files. Part 2 serves the folder on a little local HTTP
// server (so we can see every request the browser makes) and drives headless
// Chromium over the DevTools pipe, always with --mute-audio, at three window sizes.
import { readFileSync, existsSync, statSync, readdirSync, rmSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { dirname, join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { RESIDENTS, LEVELS, SHAPES, fileName } from "../make-portraits.mjs";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(here, "index.html"), "utf8");
const css = readFileSync(join(here, "corridor.css"), "utf8");
const CHROME = process.env.CHROMIUM || "/usr/bin/chromium";

let passed = 0, failed = 0;
function check(name, ok, extra = "") {
  if (ok) { passed++; console.log(`  ok    ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra ? "  (" + extra + ")" : ""}`); }
}

// ------------------------------------------------------------------ part 1: static
console.log("Static inventory");
const imgTags = [...html.matchAll(/<img\b[^>]*>/g)].map(m => m[0]);
const sourceTags = [...html.matchAll(/<source\b[^>]*>/g)].map(m => m[0]);
check(`${RESIDENTS.length} portraits hung (8-12 wanted)`, imgTags.length === RESIDENTS.length && imgTags.length >= 8 && imgTags.length <= 12, `${imgTags.length}`);
check("first portrait has fetchpriority=\"high\" and is not lazy", /fetchpriority="high"/.test(imgTags[0]) && !/loading=/.test(imgTags[0]));
check("only the first portrait has fetchpriority", imgTags.slice(1).every(t => !/fetchpriority/.test(t)));
check("every other portrait is loading=\"lazy\"", imgTags.slice(1).every(t => /loading="lazy"/.test(t)));
check("every img has width/height (no layout jumps)", imgTags.every(t => /width="\d+"/.test(t) && /height="\d+"/.test(t)));
check("every img has srcset with 160w, 480w, 1200w", imgTags.every(t => /160w/.test(t) && /480w/.test(t) && /1200w/.test(t)));
check("every img has sizes", imgTags.every(t => /sizes="[^"]+"/.test(t)));
check("every img has alt text", imgTags.every(t => /alt="[^"]{10,}"/.test(t)));
check("every portrait has a <picture><source media> tall crop", sourceTags.length === imgTags.length && sourceTags.every(t => /media="\(max-width: 640px\)"/.test(t) && /-tall-1200\.webp 1200w/.test(t)));
const referenced = [...html.matchAll(/portraits\/[a-z0-9-]+\.webp/g)].map(m => m[0]);
const missing = referenced.filter(f => !existsSync(join(here, f)));
check("every referenced painting exists on disk", missing.length === 0, missing.slice(0, 3).join(" "));
const expected = RESIDENTS.flatMap(r => Object.keys(SHAPES).flatMap(s => LEVELS.map(l => fileName(r.id, s, l.width))));
const onDisk = readdirSync(join(here, "portraits"));
check("portraits/ holds exactly what the generator makes", expected.length === onDisk.length && expected.every(f => onDisk.includes(f)), `${onDisk.length} vs ${expected.length}`);
const totalBytes = onDisk.reduce((a, f) => a + statSync(join(here, "portraits", f)).size, 0);
check(`total painting weight is modest (${(totalBytes / 1048576).toFixed(2)} MiB < 4 MiB)`, totalBytes < 4 * 1048576);
const sz = w => statSync(join(here, "portraits", fileName("founder", "wide", w))).size;
check("the oil is heavier than the sketch, which is heavier than the stick figure", sz(1200) > sz(480) && sz(480) > sz(160));
check("the loading itself uses no JS (no IntersectionObserver, no src swapping)", !/IntersectionObserver|\.src\s*=|setAttribute\(["']src/.test(html));
check("no PaymentRequest anywhere (the human said no)", !/PaymentRequest/.test(html + css + readFileSync(join(here, "make-portraits.mjs"), "utf8")));
check("CSS: corridor stretches are very long", /\.stretch\s*{[^}]*height:\s*(\d{4,})px/.test(css));

// ------------------------------------------------------------------ part 2: a little server
const requests = [];
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".webp": "image/webp", ".js": "text/javascript" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  const file = join(here, path === "/" ? "index.html" : path);
  requests.push(path);
  if (!file.startsWith(here) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(readFileSync(file));
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const killer = setTimeout(() => { console.log("TIMEOUT: the attendant sat down on a bench"); process.exit(1); }, 90000);

async function visit(label, width, height, fn) {
  console.log(`Headless Chromium, ${label} window (${width}x${height})`);
  const profile = join(here, "work", `profile-${label}`);
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  const chrome = spawn(CHROME, [
    "--headless", "--mute-audio", "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--disable-background-networking", "--disable-sync",
    "--force-device-scale-factor=1", `--user-data-dir=${profile}`, "--remote-debugging-pipe",
    `--window-size=${width},${height}`, "about:blank",
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  const toChrome = chrome.stdio[3], fromChrome = chrome.stdio[4];
  let nextId = 1, buf = Buffer.alloc(0);
  const pending = new Map();
  const priorities = {};
  fromChrome.on("data", chunk => {
    buf = Buffer.concat([buf, chunk]);
    let i;
    while ((i = buf.indexOf(0)) !== -1) {
      const msg = JSON.parse(buf.subarray(0, i).toString());
      buf = buf.subarray(i + 1);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      if (msg.method === "Network.requestWillBeSent") {
        const m = /portraits\/(.+\.webp)$/.exec(msg.params.request.url);
        if (m) priorities[m[1]] = msg.params.request.initialPriority;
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
  try {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const S = (m, p) => send(m, p, sessionId);
    await S("Page.enable"); await S("Runtime.enable"); await S("Network.enable");
    const ev = async expr => {
      const r = await S("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(expr + " -> " + r.exceptionDetails.text);
      return r.result.value;
    };
    requests.length = 0;
    await S("Page.navigate", { url: base + "index.html" });
    await ev(`new Promise(r => document.readyState === "complete" ? r() : addEventListener("load", r))`);
    await sleep(500);
    await fn({ ev, S, priorities });
  } catch (e) {
    check(`${label} visit ran without errors`, false, e.message);
  } finally {
    chrome.kill();
    await new Promise(r => chrome.once("exit", r));
  }
}

const fetched = id => requests.some(p => new RegExp(`^/portraits/${id}-(wide|tall)-\\d+\\.webp$`).test(p));
const src = (ev, id) => ev(`document.querySelector("#p-${id} img").currentSrc.split("/").pop()`);

await visit("wide", 1400, 900, async ({ ev, priorities }) => {
  check("viewport is really wide", await ev("innerWidth") >= 1300, await ev("innerWidth"));
  check("the Founder hangs as an oil painting (founder-wide-1200.webp)", await src(ev, "founder") === "founder-wide-1200.webp", await src(ev, "founder"));
  check("img.fetchPriority is \"high\" on the Founder", await ev(`document.querySelector("#p-founder img").fetchPriority`) === "high");
  check("Chromium fetched the Founder at High priority", priorities["founder-wide-1200.webp"] === "High", priorities["founder-wide-1200.webp"]);
  const far = RESIDENTS.slice(1).map(r => r.id).filter(fetched);
  check("nobody else has been fetched yet (the corridor is long)", far.length === 0, far.join(", "));
  check("desk counts 1 painting hung", await ev(`document.getElementById("hung").textContent`) === "1");
  check("caption says what is showing", /oil painting \(1200w, wide\)/.test(await ev(`document.querySelector("#p-founder .showing").textContent`)));
  check("Wick's frame shows the attendant's placeholder", await ev(`getComputedStyle(document.querySelector("#p-wick .fetching")).visibility`) === "visible");
  check("Wick's img is in the DOM but has not loaded", await ev(`(i => !i.complete || i.naturalWidth === 0)(document.querySelector("#p-wick img"))`));

  await ev(`document.getElementById("p-wick").scrollIntoView({ block: "center" })`);
  await ev(`new Promise(r => { const i = document.querySelector("#p-wick img"); i.complete && i.naturalWidth ? r() : i.addEventListener("load", r); setTimeout(r, 4000); })`);
  await sleep(300);
  check("walking up to Wick fetches Wick", fetched("wick"));
  check("Wick arrives as an oil painting too", await src(ev, "wick") === "wick-wide-1200.webp", await src(ev, "wick"));
  check("lazy painting was fetched at a lowlier priority than the Founder", priorities["wick-wide-1200.webp"] && priorities["wick-wide-1200.webp"] !== "High", priorities["wick-wide-1200.webp"]);
  check("Gerald (No. II) still not fetched, we skipped past him", !fetched("gerald"));
  check("desk now counts 2", await ev(`document.getElementById("hung").textContent`) === "2");
  check("the arrivals log mentions Wick", /Wick arrived at \d+ m/.test(await ev(`document.getElementById("log").textContent`)));
  check("distance walked is more than 300 m", +(await ev(`document.getElementById("walked").textContent`)) > 300);
  check("Wick's placeholder is hidden once hung", await ev(`getComputedStyle(document.querySelector("#p-wick .fetching")).visibility`) === "hidden");

  // the long walk: visit every painting in turn
  for (const r of RESIDENTS) {
    await ev(`document.getElementById("p-${r.id}").scrollIntoView({ block: "center" })`);
    await sleep(250);
  }
  await ev(`new Promise(r => { const t = setInterval(() => { if (document.querySelectorAll(".portrait.hung").length === ${RESIDENTS.length}) { clearInterval(t); r(); } }, 100); setTimeout(r, 6000); })`);
  check(`after walking the whole corridor, all ${RESIDENTS.length} are hung`, await ev(`document.getElementById("hung").textContent`) === String(RESIDENTS.length));
  check("and the tiny-Bloop oil files are what got fetched", RESIDENTS.every(r => requests.includes(`/portraits/${r.id}-wide-1200.webp`)));
});

await visit("narrow", 400, 800, async ({ ev }) => {
  // headless Chromium will not make a window slimmer than 500px; that is still phone-ish
  check("viewport is narrow (under the 640px tall-crop line)", await ev("innerWidth") <= 640, await ev("innerWidth"));
  check("the Founder hangs as a tall pencil sketch (founder-tall-480.webp)", await src(ev, "founder") === "founder-tall-480.webp", await src(ev, "founder"));
  check("the frame slot turned portrait-shaped", await ev(`(r => r.height > r.width)(document.querySelector("#p-founder .slot").getBoundingClientRect())`));
  check("caption says pencil sketch", /pencil sketch \(480w, tall\)/.test(await ev(`document.querySelector("#p-founder .showing").textContent`)));
  check("no wide crops or oils were fetched", !requests.some(p => /-wide-|-1200\./.test(p)), requests.filter(p => /-wide-|-1200\./.test(p)).join(" "));
  check("far paintings not fetched", !fetched("gerald-again") && !fetched("wick"));
});

await visit("keyhole", 180, 700, async ({ ev, S }) => {
  let w = await ev("innerWidth");
  if (w > 200) {
    // some window managers refuse such a slim window; squeeze the page instead
    await S("Emulation.setDeviceMetricsOverride", { width: 180, height: 700, deviceScaleFactor: 1, mobile: false });
    requests.length = 0;
    await ev(`location.reload()`); await sleep(1200);
    w = await ev("innerWidth");
  }
  check("viewport is keyhole-sized", w <= 200, w);
  check("the Founder hangs as a crayon stick figure (founder-tall-160.webp)", await src(ev, "founder") === "founder-tall-160.webp", await src(ev, "founder"));
  check("caption says stick figure", /stick figure \(160w, tall\)/.test(await ev(`document.querySelector("#p-founder .showing").textContent`)));
});

clearTimeout(killer);
server.close();
console.log(`\n${passed} passed, ${failed} failed${failed ? "" : ". The attendant may sit down now."}`);
process.exit(failed ? 1 : 0);

#!/usr/bin/env node
// Dust Motes in headless Chromium (always --mute-audio), over the DevTools pipe.
// Run: node test/browser.test.mjs
// Visit 1 forces the broom (Canvas 2D). Visit 2 asks Chromium for WebGPU on SwiftShader
// and, if it gets a device, runs step.wgsl against physics.js mote by mote. Visit 3 is
// prefers-reduced-motion. Visit 4 is a plain Chromium, which picks whatever it can.
import { readFileSync, writeFileSync, existsSync, statSync, rmSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { dirname, join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROMIUM || "/usr/bin/chromium";

let passed = 0, failed = 0, notes = [];
function check(name, ok, extra = "") {
  if (ok) { passed++; console.log(`  ok    ${name}${extra !== "" ? "  (" + extra + ")" : ""}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra !== "" ? "  (" + extra + ")" : ""}`); }
}

const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".wgsl": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  const file = join(here, path === "/" ? "index.html" : path);
  if (!file.startsWith(here) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(readFileSync(file));
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const killer = setTimeout(() => { console.log("TIMEOUT: the dust settled for good"); process.exit(1); }, 240000);

async function visit(label, { flags = [], query = "", media = [] }, fn) {
  if (process.env.ONLY && !label.includes(process.env.ONLY)) return;
  console.log(`Headless Chromium: ${label}`);
  const profile = join(here, "work", `profile-${label.replace(/\W+/g, "-")}`);
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  const chrome = spawn(CHROME, [
    "--headless", "--mute-audio", "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--disable-background-networking", "--disable-sync",
    "--force-device-scale-factor=1", `--user-data-dir=${profile}`, "--remote-debugging-pipe",
    "--window-size=1200,1000", ...flags, "about:blank",
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  const toChrome = chrome.stdio[3], fromChrome = chrome.stdio[4];
  let nextId = 1, buf = Buffer.alloc(0);
  const pending = new Map(), errors = [];
  fromChrome.on("data", chunk => {
    buf = Buffer.concat([buf, chunk]);
    let i;
    while ((i = buf.indexOf(0)) !== -1) {
      const msg = JSON.parse(buf.subarray(0, i).toString());
      buf = buf.subarray(i + 1);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
      if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") errors.push("console.error: " + msg.params.args.map(a => a.value ?? a.description).join(" "));
      if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error" && !/favicon/.test(msg.params.entry.url || "")) errors.push("log: " + msg.params.entry.text);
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
    await S("Page.enable"); await S("Runtime.enable"); await S("Log.enable");
    if (media.length) await S("Emulation.setEmulatedMedia", { features: media });
    const ev = async expr => {
      const r = await S("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(expr.slice(0, 80) + " -> " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      return r.result.value;
    };
    await S("Page.navigate", { url: base + "index.html" + query });
    await ev(`new Promise((r, j) => { const t = Date.now(); (function w() { if (window.dust) r(); else if (Date.now() - t > 20000) j(new Error("dust never appeared")); else setTimeout(w, 50); })(); })`);
    await sleep(600);
    // A screenshot of the stage, decoded by the page itself: how many pixels differ between two shots?
    const shot = async () => {
      const box = await ev(`(r => ({ x: r.left + 10, y: r.top + 10, width: r.width - 20, height: r.height - 20 }))(document.getElementById("stage").getBoundingClientRect())`);
      const { data } = await S("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } });
      return data;
    };
    const diff = (a, b) => ev(`(async () => {
      const load = d => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = "data:image/png;base64," + d; });
      const [A, B] = await Promise.all([load(${JSON.stringify(a)}), load(${JSON.stringify(b)})]);
      const c = new OffscreenCanvas(A.width, A.height), g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(A, 0, 0); const pa = g.getImageData(0, 0, A.width, A.height).data;
      g.clearRect(0, 0, A.width, A.height); g.drawImage(B, 0, 0); const pb = g.getImageData(0, 0, A.width, A.height).data;
      let n = 0; for (let i = 0; i < pa.length; i += 4) if (Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2]) > 12) n++;
      return n; })()`);
    const motesShown = async () => {
      await ev(`dust.sweep && (document.getElementById("motes").style.visibility = "hidden", true)`);
      await sleep(80);
      const off = await shot();
      await ev(`document.getElementById("motes").style.visibility = "", true`);
      await sleep(80);
      const on = await shot();
      return diff(off, on);
    };
    const mouse = (type, x, y) => S("Input.dispatchMouseEvent", { type, x, y, button: "none", pointerType: "mouse" });
    await fn({ ev, S, shot, diff, motesShown, mouse });
    check(`${label}: no page errors`, errors.length === 0, errors.join(" | "));
  } catch (e) {
    check(`${label} ran without errors`, false, e.stack);
  } finally {
    chrome.kill();
    await new Promise(r => chrome.once("exit", r));
  }
}

// The things every engine must do.
async function common(h, engineName) {
  const { ev, motesShown, shot, diff, mouse } = h;
  if (process.env.SHOT) { // SHOT=1 saves a picture of the room to work/ for a human to look at
    await sleep(1500);
    writeFileSync(join(here, "work", `room-${engineName.replace(/\W+/g, "-")}.png`), Buffer.from(await shot(), "base64"));
  }
  check("engine label names the engine", await ev(`document.getElementById("engine").textContent`) === (engineName === "WebGPU" ? "WebGPU (a WGSL compute shader)" : "a very patient broom (Canvas 2D)"));
  check("<html data-engine> agrees", await ev(`document.documentElement.dataset.engine`) === engineName);
  const lit = await motesShown();
  check("the motes canvas puts real pixels on the screen", lit > 300, `${lit} pixels differ with the motes hidden`);
  await sleep(700);
  const c = await ev(`dust.census()`);
  check("the census adds up", c.aloft + c.floor === c.total && c.total === await ev(`dust.params.count`), JSON.stringify(c));
  check("the readout shows the counts", (await ev(`document.getElementById("aloft").textContent`)).replace(/,/g, "") !== "…");
  check("some motes are in the sunbeam", c.lit > 0, c.lit);
  check("Bloop is somewhere in the room", Array.isArray(c.bloop) && c.bloop[0] >= 0 && c.bloop[0] <= 1.6 && c.bloop[1] >= 0 && c.bloop[1] <= 1, JSON.stringify(c.bloop));

  // the sneeze
  const e0 = await ev(`dust.energy()`);
  const before = await shot();
  await ev(`document.getElementById("sneeze").click(), true`);
  await sleep(120);
  const e1 = await ev(`dust.energy()`);
  check("the sneeze button adds energy to the dust", e1 > e0 * 2 && e1 - e0 > 0.05, `${e0.toFixed(3)} -> ${e1.toFixed(3)}`);
  check("and Dusty says so", /choo/i.test(await ev(`document.getElementById("status").textContent`)));
  await sleep(500);
  const changed = await diff(before, await shot());
  check("the picture changes after a sneeze", changed > 200, `${changed} pixels`);

  // stirring with the mouse
  await sleep(2500); // let the sneeze die down
  // kinetic energy of the motes in the band the mouse sweeps through
  const bandEnergy = () => ev(`dust.readMotes().then(m => { let e = 0; for (let i = 0; i < m.length; i += 8) if (m[i] > 0.4 && m[i] < 1.2 && m[i + 1] > 0.38 && m[i + 1] < 0.62) e += 0.5 * (m[i + 4] ** 2 + m[i + 5] ** 2); return e; })`);
  const s0 = await bandEnergy();
  const r = await ev(`(r => [r.left, r.top, r.width, r.height])(document.getElementById("stage").getBoundingClientRect())`);
  for (let k = 0; k <= 40; k++) { // two brisk swipes across the middle of the room
    const u = k <= 20 ? k / 20 : (40 - k) / 20;
    await mouse("mouseMoved", r[0] + r[2] * (0.25 + u * 0.5), r[1] + r[3] * (0.5 + Math.sin(k / 3) * 0.06)); await sleep(20);
  }
  const s1 = await bandEnergy();
  check("stirring the air with the mouse adds energy where it passes", s1 > s0 * 1.5, `${s0.toFixed(3)} -> ${s1.toFixed(3)}`);
  await mouse("mouseMoved", 5, 5);

  // the broom
  await ev(`document.getElementById("broom-btn").click(), true`);
  await sleep(1200);
  const bx = await ev(`document.getElementById("broom").getAttribute("transform")`);
  check("the broom is out sweeping", /translate\((\d+)/.test(bx) && +bx.match(/translate\(([-\d.]+)/)[1] > 0, bx);
  check("and the status line admits brooms only move dust about", /somewhere else/.test(await ev(`document.getElementById("status").textContent`)));
  const home = await ev(`new Promise(r => { const t = Date.now(); (function w() { if (document.getElementById("broom").getAttribute("transform") === "translate(-200 0)") r(true); else if (Date.now() - t > 10000) r(false); else setTimeout(w, 100); })(); })`);
  check("the broom goes home after its sweep", home);

  // pause
  await ev(`document.getElementById("pause").click(), true`);
  await sleep(150);
  check("pause is a real toggle (aria-pressed)", await ev(`document.getElementById("pause").getAttribute("aria-pressed")`) === "true");
  const p0 = await ev(`dust.readMotes().then(m => Array.from(m.slice(0, 4000)))`);
  await sleep(400);
  const p1 = await ev(`dust.readMotes().then(m => Array.from(m.slice(0, 4000)))`);
  check("paused, the motes hold perfectly still", p0.every((v, i) => v === p1[i]));
  await ev(`document.getElementById("pause").click(), true`);
  await sleep(400);
  const p2 = await ev(`dust.readMotes().then(m => Array.from(m.slice(0, 4000)))`);
  check("unpaused, they drift again", p2.some((v, i) => v !== p1[i]));

  // Bloop
  for (let k = 0; k < 3; k++) await ev(`document.getElementById("find-bloop").click(), true`);
  await sleep(100);
  check("looking for Bloop three times rings him", await ev(`document.getElementById("bloop-ring").getAttribute("opacity")`) === "1");
  check("and names him", /Bloop/.test(await ev(`document.getElementById("status").textContent`)));
  const ring = await ev(`[+document.getElementById("bloop-ring").getAttribute("cx"), +document.getElementById("bloop-ring").getAttribute("cy")]`);
  const bl = (await ev(`dust.census()`)).bloop;
  check("the ring is where Bloop is", Math.hypot(ring[0] / 1000 - bl[0], ring[1] / 1000 - bl[1]) < 0.05, `${ring} vs ${bl}`);
  // click right on him
  await ev(`dust.sweep(), document.getElementById("pause").click(), true`); // hold still so we can aim
  await sleep(300);
  const b2 = (await ev(`dust.census()`)).bloop;
  await S_click(h, r[0] + b2[0] / 1.6 * r[2], r[1] + b2[1] * r[3]);
  await sleep(100);
  check("clicking on Bloop finds him", /You found Bloop/.test(await ev(`document.getElementById("status").textContent`)), await ev(`document.getElementById("status").textContent`));
  await ev(`document.getElementById("pause").click(), true`);
}
async function S_click(h, x, y) {
  await h.S("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await h.S("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
}

await visit("the broom (forced Canvas 2D)", { query: "?engine=canvas" }, async h => {
  check("asking for ?engine=canvas gets the broom", await h.ev(`dust.engine`) === "Canvas 2D");
  check("it says why WebGPU was not used", /asked for the broom/.test(await h.ev(`dust.engineError`)));
  check("the fallback runs fewer motes (2,500)", await h.ev(`document.getElementById("count").textContent`) === "2,500");
  check("normal motion when nobody asks for less", await h.ev(`dust.params.motion`) === 1 && await h.ev(`document.getElementById("motion-note").hidden`));
  await common(h, "Canvas 2D");
});

await visit("WebGPU on SwiftShader", { flags: (process.env.GPUFLAGS || "--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --enable-features=Vulkan --use-vulkan=swiftshader --use-angle=vulkan").split(" "), query: "?motes=8000" }, async h => {
  const eng = await h.ev(`dust.engine`);
  if (eng !== "WebGPU") {
    const why = await h.ev(`dust.engineError`);
    notes.push(`WebGPU was not available headless (${why}); only the fallback was exercised.`);
    check("no WebGPU here, so it fell back to the broom honestly", eng === "Canvas 2D", why);
    const parsed = await h.ev(`(async () => { if (!navigator.gpu) return "no navigator.gpu"; const a = await navigator.gpu.requestAdapter(); return a ? "adapter" : "no adapter"; })()`);
    console.log(`  note  WGSL could not be compiled here: ${parsed}`);
    return;
  }
  check("Chromium picked WebGPU", true);
  check("with the motes it was asked for", await h.ev(`dust.params.count`) === 8000);
  const st = await h.ev(`dust.selfTest(4096)`);
  check("step.wgsl and physics.js agree on every float of 4,096 motes after one step", st.maxDiff < 1e-4, `max difference ${st.maxDiff.toExponential(2)}`);
  check("including who is on the floor", st.settledFlagMismatches === 0, st.settledFlagMismatches);
  check("and the step really moved them (not trivially equal)", st.moved > 3000, st.moved);
  const calm = await h.ev(`dust.selfTest(1024, { sneeze: [0, 0, 0, 0.5], broom: [0, 0, 1, 0], mouse: [-10, -10, 0, 0], convection: 0 })`);
  check("they agree in still air too", calm.maxDiff < 1e-4 && calm.settledFlagMismatches === 0, calm.maxDiff.toExponential(2));
  const slow = await h.ev(`dust.selfTest(1024, { motion: 0.06, dt: 1 / 60 })`);
  check("and in reduced motion", slow.maxDiff < 1e-4 && slow.settledFlagMismatches === 0, slow.maxDiff.toExponential(2));
  await common(h, "WebGPU");
});

await visit("prefers-reduced-motion", { query: "?engine=canvas", media: [{ name: "prefers-reduced-motion", value: "reduce" }] }, async h => {
  check("the page notices reduced motion", await h.ev(`matchMedia("(prefers-reduced-motion: reduce)").matches`));
  check("the motes slow to 6% speed", await h.ev(`dust.params.motion`) === 0.06);
  check("and the page says so", !(await h.ev(`document.getElementById("motion-note").hidden`)));
  const a = await h.ev(`dust.readMotes().then(m => Array.from(m))`);
  await new Promise(r => setTimeout(r, 1000));
  const b = await h.ev(`dust.readMotes().then(m => Array.from(m))`);
  let d = 0; for (let i = 0; i < a.length; i += 8) d = Math.max(d, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1]));
  check("in a whole second no mote moves more than a hair", d < 0.01, d.toFixed(5));
  check("the pause button is there as well", await h.ev(`!!document.getElementById("pause")`));
});

await visit("a plain Chromium", {}, async h => {
  const eng = await h.ev(`dust.engine`);
  check("it picked an engine and labelled it", ["WebGPU", "Canvas 2D"].includes(eng), eng);
  if (eng === "Canvas 2D") check("and explains why WebGPU was not used (tooltip)", (await h.ev(`document.getElementById("engine").title`)).startsWith("WebGPU was not available"), await h.ev(`document.getElementById("engine").title`));
  const lit = await h.motesShown();
  check("motes are visible", lit > 300, lit);
});

clearTimeout(killer);
server.close();
for (const n of notes) console.log(`note: ${n}`);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

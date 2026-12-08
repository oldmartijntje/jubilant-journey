#!/usr/bin/env node
// The Basement Gramophone in headless Chromium (always --mute-audio), over the DevTools pipe.
// Run: node projects/basement-gramophone/browser.test.mjs   (CHROMIUM=/path/to/chromium to choose)
// Serves this folder on 127.0.0.1 like GitHub Pages would, then plays records:
// visit 1 the ordinary way (typewriter, pause, skip, search, tags, keys, the ledger),
// visit 2 with prefers-reduced-motion (everything at once).
import { readFileSync, existsSync, statSync, rmSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { dirname, join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROMIUM || "/usr/bin/chromium";
if (!existsSync(CHROME)) { console.log(`skipped: no chromium at ${CHROME}`); process.exit(0); }
const DOC = JSON.parse(readFileSync(join(here, "records.json"), "utf8"));

let passed = 0, failed = 0;
function check(name, ok, extra = "") {
  if (ok) passed++; else failed++;
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${name}${extra !== "" ? "  (" + extra + ")" : ""}`);
}

const types = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".md": "text/plain; charset=utf-8" };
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
const killer = setTimeout(() => { console.log("TIMEOUT: the needle got stuck"); process.exit(1); }, 120000);

async function visit(label, media, fn) {
  console.log(`Headless Chromium: ${label}`);
  const profile = join(here, "work", `profile-${label.replace(/\W+/g, "-")}`);
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  const chrome = spawn(CHROME, [
    "--headless", "--mute-audio", "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--disable-background-networking", "--disable-sync",
    `--user-data-dir=${profile}`, "--remote-debugging-pipe", "--window-size=1200,900", "about:blank",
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
    const key = async (k, code = k) => {
      await S("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, text: k.length === 1 ? k : undefined });
      await S("Input.dispatchKeyEvent", { type: "keyUp", key: k, code });
    };
    await S("Page.navigate", { url: base + "index.html" });
    await ev(`new Promise((r, j) => { const t = Date.now(); (function w() { if (document.documentElement.dataset.ready) r(); else if (Date.now() - t > 15000) j(new Error("the shelf never filled")); else setTimeout(w, 50); })(); })`);
    check(`${label}: records.json loaded over http`, await ev(`document.documentElement.dataset.ready`) === "yes");
    await fn({ ev, key });
    check(`${label}: no page errors`, errors.length === 0, errors.join(" | "));
  } catch (e) {
    check(`${label} ran without errors`, false, e.stack);
  } finally {
    chrome.kill();
    await new Promise(r => chrome.once("exit", r));
  }
}

const N = DOC.records.length;
const lineCount = () => `document.getElementById("screen").textContent.split("\\n").length`;
const big = DOC.records.reduce((a, b) => (b.lines.length > a.lines.length ? b : a));

await visit("typewriter", [], async ({ ev, key }) => {
  check("every record is on the shelf", await ev(`document.querySelectorAll("#records button").length`) === N, N);
  check("the tag rack has buttons", await ev(`document.querySelectorAll("#tags button[aria-pressed]").length`) > 5);
  check("show-all is off by default", await ev(`document.getElementById("instant").checked`) === false);
  check("the screen is a focusable <pre> without a live region",
    await ev(`(s => s.tagName === "PRE" && s.tabIndex === 0 && !s.hasAttribute("aria-live"))(document.getElementById("screen"))`));

  await ev(`document.getElementById("speed").value = "45"; document.querySelector('#records button[data-key="${big.key}"]').click(); true`);
  await sleep(400);
  const a = await ev(lineCount());
  await sleep(400);
  const b = await ev(lineCount());
  check("lines arrive a few at a time", a > 1 && b > a && b < big.lines.length, `${a} then ${b} of ${big.lines.length}`);
  check("the screen says it is busy while playing", await ev(`document.getElementById("screen").getAttribute("aria-busy")`) === "true");
  check("the shelf marks the record as current", await ev(`document.querySelector('#records button[aria-current="true"]').dataset.key`) === big.key);
  check("the address remembers the record", await ev(`location.hash`) === "#" + big.key);

  await key("k");
  const p1 = await ev(lineCount());
  await sleep(300);
  check("k pauses", await ev(lineCount()) === p1 && await ev(`document.getElementById("pause").getAttribute("aria-pressed")`) === "true", p1);
  await ev(`document.getElementById("pause").click(); true`);
  await sleep(300);
  check("the pause button carries on", await ev(lineCount()) > p1);

  await ev(`document.getElementById("skip").click(); true`);
  check("skip to the end shows every line", await ev(`document.getElementById("screen").textContent`) === big.lines.join("\n"));
  check("status says finished", /Finished/.test(await ev(`document.getElementById("status").textContent`)));
  check("the label shows maker, gallery, date and seconds",
    await ev(`(t => t.includes(${JSON.stringify(big.maker)}) && t.includes(${JSON.stringify(big.gallery)}) && t.includes(${JSON.stringify(big.date)}) && / s/.test(t))(document.getElementById("now-meta").textContent)`));
  check("the command is on the label", await ev(`document.getElementById("now-cmd").textContent`) === "$ " + big.command);

  const ledger = await ev(`JSON.parse(localStorage.getItem("basement-gramophone-ledger"))`);
  check("the ledger remembers the visit", ledger && ledger[big.key] && ledger[big.key].count === 1, JSON.stringify(ledger));
  check("the shelf says it was played", /played once/.test(await ev(`document.querySelector('#records button[data-key="${big.key}"]').textContent`)));

  await ev(`(q => { q.value = "gerald"; q.dispatchEvent(new Event("input")); })(document.getElementById("q")); true`);
  const g = await ev(`document.querySelectorAll("#records button").length`);
  check("search narrows the shelf", g > 0 && g < N, `${g} of ${N}`);
  await ev(`(q => { q.value = ""; q.dispatchEvent(new Event("input")); })(document.getElementById("q")); document.querySelector('#tags button[data-tag="by:dusty"]').click(); true`);
  const dusty = DOC.records.filter(r => r.tags.includes("by:dusty")).length;
  check("a tag filters the shelf", await ev(`document.querySelectorAll("#records button").length`) === dusty, dusty);
  check("the tag button is pressed", await ev(`document.querySelector('#tags button[data-tag="by:dusty"]').getAttribute("aria-pressed")`) === "true");

  await ev(`document.activeElement.blur(); true`);
  await key("a");
  check("a turns on show-all", await ev(`document.getElementById("instant").checked`) === true);
  await key("n");
  const first = DOC.records.find(r => r.tags.includes("by:dusty"));
  await sleep(50);
  check("n plays the next record on the shelf, all at once", await ev(`document.getElementById("now-title").textContent`) === first.title
    && await ev(`document.getElementById("screen").textContent`) === first.lines.join("\n"));
  check("the show-all choice is saved", (await ev(`localStorage.getItem("basement-gramophone-settings")`)).includes('"instant":true'));
});

await visit("reduced motion", [{ name: "prefers-reduced-motion", value: "reduce" }], async ({ ev, key }) => {
  check("show-all starts on", await ev(`document.getElementById("instant").checked`) === true);
  check("the cursor does not blink", await ev(`(() => { const c = document.createElement("span"); c.className = "cursor"; document.body.appendChild(c); const a = getComputedStyle(c).animationName; c.remove(); return a; })()`) === "none");
  await key("n");
  await sleep(50);
  const r = DOC.records[0];
  check("a record appears all at once", await ev(`document.getElementById("screen").textContent`) === r.lines.join("\n"));
  check("keyboard focus is visible", await ev(`(() => { const b = document.getElementById("skip"); b.disabled = false; b.focus(); return [...document.styleSheets[0].cssRules].some(x => x.selectorText === ":focus-visible"); })()`));
});

clearTimeout(killer);
server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

#!/usr/bin/env node
// The moth-keeper plays the garden. Run: node test/moth.test.mjs
// Part 1 reads the files. Part 2 serves the folder locally and drives headless
// Chromium (always --mute-audio) over the DevTools pipe with real key events:
// Tab, Shift+Tab, arrows, Enter, Space, Escape, G. Mouse events too, for the sign.
import { readFileSync, existsSync, statSync, rmSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { dirname, join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(here, "index.html"), "utf8");
const js = readFileSync(join(here, "moth.js"), "utf8");
const css = readFileSync(join(here, "moth.css"), "utf8");
const CHROME = process.env.CHROMIUM || "/usr/bin/chromium";

let passed = 0, failed = 0;
function check(name, ok, extra = "") {
  if (ok) { passed++; console.log(`  ok    ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra !== "" ? "  (" + extra + ")" : ""}`); }
}

// ------------------------------------------------------------------ part 1: static
console.log("Static checks");
check("no positive tabindex anywhere", ![...(html + js).matchAll(/tabindex\s*=\s*"?(\d+)|tabIndex\s*=\s*(\d+)/gi)].some(m => +(m[1] ?? m[2]) > 0));
check("the shed starts inert", /id="shed"[^>]*\binert\b/.test(html));
check("there is a polite live region", /role="status"[^>]*aria-live="polite"/.test(html));
check("two <dialog>s", (html.match(/<dialog\b/g) || []).length === 2);
check("styles :focus-visible", /:focus-visible\s*{/.test(css));
check("respects prefers-reduced-motion", /prefers-reduced-motion/.test(css));
check("no packages, no CDN, no remote URLs", !/https?:\/\//.test(html + js + css));
check("no PaymentRequest anywhere (the human said no)", !/PaymentRequest/.test(html + js + css));
check("moth sprite is hidden from screen readers", /id="moth"[^>]*aria-hidden="true"/.test(html));

// ------------------------------------------------------------------ part 2: the browser
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".md": "text/plain" };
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
const killer = setTimeout(() => { console.log("TIMEOUT: the moth fell asleep"); process.exit(1); }, 120000);

const KEYS = {
  Tab: { code: "Tab", vk: 9 }, Enter: { code: "Enter", vk: 13, text: "\r" }, " ": { code: "Space", vk: 32, text: " " },
  Escape: { code: "Escape", vk: 27 }, ArrowLeft: { code: "ArrowLeft", vk: 37 }, ArrowUp: { code: "ArrowUp", vk: 38 },
  ArrowRight: { code: "ArrowRight", vk: 39 }, ArrowDown: { code: "ArrowDown", vk: 40 }, Home: { code: "Home", vk: 36 }, End: { code: "End", vk: 35 },
  g: { code: "KeyG", vk: 71, text: "g" }, x: { code: "KeyX", vk: 88, text: "x" },
};

async function visit(label, fn) {
  console.log(`Headless Chromium: ${label}`);
  const profile = join(here, "work", `profile-${label.replace(/\W+/g, "-")}`);
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  const chrome = spawn(CHROME, [
    "--headless", "--mute-audio", "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--disable-background-networking", "--disable-sync",
    "--force-device-scale-factor=1", `--user-data-dir=${profile}`, "--remote-debugging-pipe",
    "--window-size=1200,900", "about:blank",
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  const toChrome = chrome.stdio[3], fromChrome = chrome.stdio[4];
  let nextId = 1, buf = Buffer.alloc(0);
  const pending = new Map();
  const errors = [];
  fromChrome.on("data", chunk => {
    buf = Buffer.concat([buf, chunk]);
    let i;
    while ((i = buf.indexOf(0)) !== -1) {
      const msg = JSON.parse(buf.subarray(0, i).toString());
      buf = buf.subarray(i + 1);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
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
    await S("Page.enable"); await S("Runtime.enable");
    const ev = async expr => {
      const r = await S("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(expr + " -> " + r.exceptionDetails.text);
      return r.result.value;
    };
    const press = async (key, { shift = false, wait = 90 } = {}) => {
      const k = KEYS[key];
      const common = { key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: shift ? 8 : 0 };
      await S("Input.dispatchKeyEvent", { type: k.text ? "keyDown" : "rawKeyDown", text: k.text, unmodifiedText: k.text, ...common });
      await S("Input.dispatchKeyEvent", { type: "keyUp", ...common });
      await sleep(wait);
    };
    const active = () => ev(`(a => a.id || (a.dataset.n ? "lamp-" + a.dataset.n : a.dataset.name) || a.tagName + ":" + a.textContent.trim().slice(0, 30))(document.activeElement)`);
    const said = () => ev(`document.getElementById("narrator").textContent`);
    await S("Page.navigate", { url: base + "index.html" });
    await ev(`new Promise(r => document.readyState === "complete" ? r() : addEventListener("load", r))`);
    await sleep(300);
    await fn({ ev, S, press, active, said });
    check(`${label}: no page errors`, errors.length === 0, errors.join(" | "));
  } catch (e) {
    check(`${label} ran without errors`, false, e.stack);
  } finally {
    chrome.kill();
    await new Promise(r => chrome.once("exit", r));
  }
}

// fly the moth with arrow keys from wherever it is in the grid to lamp n
async function flyTo(h, n) {
  const pos = await h.ev(`(() => { const a = document.activeElement, t = document.querySelector('.grid-lamp[data-n="${n}"]');
    return [+a.dataset.row, +a.dataset.col, +t.dataset.row, +t.dataset.col]; })()`);
  let [r, c, tr, tc] = pos;
  while (r < tr) { await h.press("ArrowDown", { wait: 20 }); r++; }
  while (r > tr) { await h.press("ArrowUp", { wait: 20 }); r--; }
  while (c < tc) { await h.press("ArrowRight", { wait: 20 }); c++; }
  while (c > tc) { await h.press("ArrowLeft", { wait: 20 }); c--; }
}
const mothNear = ev => ev(`(() => { const m = document.getElementById("moth").getBoundingClientRect(), a = document.activeElement.getBoundingClientRect();
  return Math.abs(m.left - (a.right - 26)) < 4 && Math.abs(m.top - (a.top - 22)) < 4; })()`);
const lampTabStops = ev => ev(`[...document.querySelectorAll(".grid-lamp")].filter(l => l.tabIndex === 0).map(l => +l.dataset.n)`);

await visit("the whole game", async h => {
  const { ev, press, active, said } = h;
  check("narrator starts by inviting a Tab", /Press Tab to wake it/.test(await said()));
  check("exactly one lamp is a Tab stop (Lamp 7, top-left)", JSON.stringify(await lampTabStops(ev)) === "[7]");

  await press("Tab");
  check("first Tab lands on the skip link", /Skip to the lamps/.test(await active()), await active());
  await press("Tab");
  check("second Tab: the How to play button", await active() === "help-btn", await active());
  check("it matches :focus-visible", await ev(`document.activeElement.matches(":focus-visible")`));
  await sleep(500);
  check("the moth flew to it", await mothNear(ev));
  check("narrator: the moth flutters to the How to play button", /The moth flutters to the How to play button/.test(await said()), await said());

  // the help dialog
  await press("Enter", { wait: 200 });
  check("Enter opens the help dialog modally", await ev(`document.getElementById("help-dialog").open && document.getElementById("help-dialog").matches(":modal")`));
  check("focus moved inside it", await ev(`document.getElementById("help-dialog").contains(document.activeElement)`), await active());
  check("the moth went into the dialog with it", await ev(`document.getElementById("help-dialog").contains(document.getElementById("moth"))`));
  for (let i = 0; i < 3; i++) await press("Tab");
  check("Tab x3 stays trapped in the dialog", await ev(`document.getElementById("help-dialog").contains(document.activeElement)`), await active());
  await press("Tab", { shift: true });
  check("Shift+Tab stays trapped too", await ev(`document.getElementById("help-dialog").contains(document.activeElement)`), await active());
  check("the garden behind is unreachable while it is open", await ev(`(document.querySelector(".grid-lamp").focus(), !document.getElementById("help-dialog").contains(document.activeElement)) === false`));
  await press("Escape", { wait: 250 });
  check("Escape closes it", !(await ev(`document.getElementById("help-dialog").open`)));
  check("focus returns to the How to play button", await active() === "help-btn", await active());
  check("narrator says the moth flew back", /flutters back to the How to play button/.test(await said()), await said());
  check("the moth came home to the body", await ev(`document.getElementById("moth").parentElement === document.body`));

  // into the lamp bed
  await press("Tab"); await press("Tab");
  check("two more Tabs: into the lamp bed, at Lamp 7", await active() === "lamp-7", await active());
  check("narrator: The moth flutters to Lamp 7. It is unlit.", await said() === "The moth flutters to Lamp 7. It is unlit.", await said());
  await press("Enter");
  check("lighting out of order is refused", /Lamp 7 stays dark.*Lamp 1 is next/.test(await said()), await said());
  check("Lamp 7 is still dark", !(await ev(`document.querySelector('[data-n="7"]').classList.contains("lit")`)));
  await press("ArrowLeft");
  check("ArrowLeft at the edge bumps the wall and stays", await active() === "lamp-7" && /Bump/.test(await said()), await said());
  await press("ArrowRight");
  check("ArrowRight flies to Lamp 2", await active() === "lamp-2", await active());
  check("roving tabindex: Lamp 2 is now the only Tab stop", JSON.stringify(await lampTabStops(ev)) === "[2]");
  await press("End");
  check("End goes to the end of the row (Lamp 4)", await active() === "lamp-4");
  await press("Home");
  check("Home goes back to the start (Lamp 7)", await active() === "lamp-7");
  await press("ArrowDown");
  check("ArrowDown flies to Lamp 1", await active() === "lamp-1");
  check("narrator: The moth flutters to Lamp 1. It is unlit.", await said() === "The moth flutters to Lamp 1. It is unlit.", await said());
  await press("Tab", { shift: true });
  check("Shift+Tab leaves the whole bed in one go", await active() === "mischief-btn", await active());
  await press("Tab");
  check("Tab back returns to the lamp you left (Lamp 1)", await active() === "lamp-1", await active());

  // Gerald and the inert shed
  await press("Tab");
  check("Tab from the bed goes to Gerald", await active() === "gerald", await active());
  await press("Tab");
  check("the inert shed is skipped: next Tab is the footer link", /Back to the museum/.test(await active()), await active());
  check("inert shed lamps refuse even .focus()", await ev(`(document.querySelector(".hidden-lamp").focus(), document.activeElement !== document.querySelector(".hidden-lamp"))`));
  await press("Tab", { shift: true });
  check("Shift+Tab back to Gerald", await active() === "gerald", await active());
  await press("x");
  check("Gerald will not move for x", /Gerald does not move for "x"/.test(await said()), await said());
  await press("Enter");
  check("Enter asks Gerald for a hint", /first letter of my name/.test(await said()), await said());
  await press("g");
  check("G moves Gerald", /waddles onto the lawn/.test(await said()) && await ev(`document.getElementById("gerald").classList.contains("moved")`), await said());
  check("but the shed stays inert until the lamps are lit", await ev(`document.getElementById("shed").inert`));

  // light all twelve, in order, dealing with Bloop
  await press("Tab", { shift: true });
  check("back into the bed at Lamp 1", await active() === "lamp-1");
  let bloopVisits = 0;
  for (let n = 1; n <= 12; n++) {
    await flyTo(h, n);
    await press(n === 6 ? " " : "Enter", { wait: 60 }); // Space on one, for good measure
    if (n === 6) check("Space lights a lamp too (Lamp 6)", await ev(`document.querySelector('[data-n="6"]').classList.contains("lit")`));
    if (n === 4 || n === 9) {
      await h.ev(`new Promise(r => setTimeout(r, 900))`);
      bloopVisits++;
      check(`after Lamp ${n}, Bloop steals the focus`, await active() === "bloop", await active());
      await sleep(500);
      check(`  ...and the moth flies to him`, await mothNear(ev));
      check(`  ...and it is politely announced`, /Bloop the gremlin has politely borrowed the moth/.test(await said()), await said());
      await press("Enter");
      check(`  Enter on Bloop does not shake him off`, await active() === "bloop" && /Bloop says: bloop/.test(await said()));
      await press("Tab", { wait: 150 });
      check(`  Tab flies past him, back to Lamp ${n}`, await active() === `lamp-${n}`, await active());
      check(`  Bloop is hidden again`, await ev(`document.getElementById("bloop").hidden`));
      check(`  narrator: back to Lamp ${n}, lit`, new RegExp(`fly past Bloop.*back to Lamp ${n}\\. It is lit`).test(await said()), await said());
    }
  }
  check("Bloop came twice", bloopVisits === 2);
  check("all twelve lamps lit", await ev(`document.querySelectorAll(".grid-lamp.lit").length`) === 12);
  check("tally says 12", await ev(`document.getElementById("lit-count").textContent`) === "12");
  await sleep(100);
  check("the shed is no longer inert", !(await ev(`document.getElementById("shed").inert`)));
  await sleep(1300);
  check("narrator announces the shed door", /shed door creaks open/.test(await said()), await said());

  // the hidden lamps
  await press("Tab"); await press("Tab");
  check("Tab, Tab: past Gerald and into the shed", await active() === "the lamp under the flowerpot", await active());
  check("narrator: the lamp under the flowerpot, unlit", /flutters to the lamp under the flowerpot\. It is unlit/.test(await said()), await said());
  await press("Enter");
  check("one hidden lamp lit, two to go", /2 hidden lamps to go/.test(await said()), await said());
  await press("Tab"); await press("Enter");
  await press("Tab");
  check("third hidden lamp reached", await active() === "the lamp behind the seed packets", await active());
  await press("Enter", { wait: 900 });
  check("the Moths' Ball dialog opens", await ev(`document.getElementById("ball-dialog").open`));
  check("focus is inside the ball", await ev(`document.getElementById("ball-dialog").contains(document.activeElement)`), await active());
  await press("Tab"); await press("Tab"); await press("Tab");
  check("Tab keeps cycling inside the ball", await ev(`document.getElementById("ball-dialog").contains(document.activeElement)`), await active());
  await ev(`document.getElementById("ball-dance").focus()`);
  await press("Enter");
  check("Dance works", /loop-the-loop/.test(await ev(`document.getElementById("ball-text").textContent`)));
  await press("Escape", { wait: 250 });
  check("Escape closes the ball", !(await ev(`document.getElementById("ball-dialog").open`)));
  check("focus returns to the last hidden lamp", await active() === "the lamp behind the seed packets", await active());
  check("narrator: back to the lamp behind the seed packets, lit", /back to the lamp behind the seed packets\. It is lit/.test(await said()), await said());
  await sleep(500);
  check("and the moth is perched on it", await mothNear(ev));
  check("the far hedge reports the ball", /moths held their ball/.test(await ev(`document.getElementById("end-text").textContent`)));
});

await visit("mischief off, and a mouse", async h => {
  const { ev, S, press, active, said } = h;
  await press("Tab"); await press("Tab"); await press("Tab");
  check("Tab x3 reaches the Mischief toggle", await active() === "mischief-btn", await active());
  await press("Enter");
  check("mischief off: aria-pressed=false", await ev(`document.getElementById("mischief-btn").getAttribute("aria-pressed")`) === "false");
  check("narrator says Bloop went to bed", /Bloop has been sent to bed/.test(await said()));
  await press("Tab");
  for (let n = 1; n <= 4; n++) { await flyTo(h, n); await press("Enter", { wait: 40 }); }
  await sleep(1000);
  check("after Lamp 4 with mischief off, Bloop stays in bed", await active() === "lamp-4" && await ev(`document.getElementById("bloop").hidden`), await active());
  // a real mouse click on Lamp 5 (which is next)
  const [x, y] = await ev(`(r => [r.left + r.width / 2, r.top + r.height / 2])(document.querySelector('[data-n="5"]').getBoundingClientRect())`);
  check("the keyboard-only sign starts hidden", await ev(`document.getElementById("mouse-sign").hidden`));
  await S("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await S("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await S("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  await sleep(150);
  check("clicking shows the sign", !(await ev(`document.getElementById("mouse-sign").hidden`)));
  check("the sign says the moth insists", /This garden is keyboard only\. The moth insists\./.test(await ev(`document.getElementById("mouse-sign").textContent`)));
  check("the click did not move focus (the moth stays on Lamp 4)", await active() === "lamp-4", await active());
  check("the click did not light the lamp", !(await ev(`document.querySelector('[data-n="5"]').classList.contains("lit")`)));

});

clearTimeout(killer);
server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

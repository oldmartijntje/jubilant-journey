#!/usr/bin/env node
// Mrs Quireworth checks her stock. Run: node test/shop.test.mjs
// Part 1 reads the files (no script, no on*=, every feature present).
// Part 2 drives headless Chromium over the DevTools pipe (always --mute-audio):
// the page itself still runs no JavaScript; only the test pokes it from outside.
import { readFileSync, rmSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(here, "index.html"), "utf8");
const css = readFileSync(join(here, "shop.css"), "utf8");
const CHROME = process.env.CHROMIUM || "/usr/bin/chromium";

let passed = 0, failed = 0;
function check(name, ok, extra = "") {
  if (ok) { passed++; console.log(`  ok    ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra ? "  (" + extra + ")" : ""}`); }
}

// ------------------------------------------------------------------ part 1: static
console.log("Static stock-take");
const tags = [...html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<[a-zA-Z][^>]*>/g)].map(m => m[0]);
check("no <script> element", !/<script\b/i.test(html));
const onAttrs = tags.filter(t => /\son[a-z]+\s*=/i.test(t));
check("no on*= event handler attributes", onAttrs.length === 0, onAttrs.join(" "));
check("no javascript: URLs", !/javascript:/i.test(html + css));
check("no PaymentRequest anywhere (the human said no)", !/PaymentRequest/.test(html + css));
const exclusive = html.match(/<details name="cabinet"/g) || [];
check("exclusive accordion: >= 3 <details name=\"cabinet\">", exclusive.length >= 3, `${exclusive.length}`);
check('hidden="until-found" lost-sock drawer', /hidden="until-found"/.test(html) && /lost sock/i.test(html));
check("<dialog> present", /<dialog\b/.test(html));
check('command invoker: commandfor + command="show-modal"', /commandfor="till" command="show-modal"/.test(html));
check('command invoker: command="close"', /commandfor="till" command="close"/.test(html));
check("auto popover + popovertarget", /<aside id="notices" popover\b/.test(html) && /popovertarget="notices"/.test(html));
const hints = html.match(/popover="hint"/g) || [];
check('popover="hint" tuts (>= 3) with interestfor', hints.length >= 3 && /interestfor=/.test(html));
check('<input type="color" list> + <datalist>', /type="color" list="thread-colours"/.test(html) && /<datalist id="thread-colours">/.test(html));
check("silly thread names: Gerald Grey, Soup-Ban Beige", /Gerald Grey/.test(html) && /Soup-Ban Beige/.test(html));
const tabs = [...html.matchAll(/tabindex="(-?\d+)"/g)].map(m => +m[1]);
check("tabindex used, but never positive", tabs.length >= 2 && tabs.every(n => n <= 0), tabs.join(","));
for (const f of [":open", ":popover-open", ":has(", "@starting-style", "::details-content"])
  check(`CSS uses ${f}`, css.includes(f));
check("footnote lists features and fallbacks", /<footer class="footnote"/.test(html) && /If your browser lacks it/.test(html));

// ------------------------------------------------------------------ part 2: headless chromium
console.log("Headless Chromium, behind the counter");
const profile = join(here, "work", "test-profile");
rmSync(profile, { recursive: true, force: true });
mkdirSync(profile, { recursive: true });
const chrome = spawn(CHROME, [
  "--headless", "--mute-audio", "--no-first-run", "--no-default-browser-check",
  "--disable-extensions", "--disable-background-networking", "--disable-sync",
  `--user-data-dir=${profile}`, "--remote-debugging-pipe", "--window-size=1200,900",
  "about:blank",
], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });

const toChrome = chrome.stdio[3], fromChrome = chrome.stdio[4];
let nextId = 1, buf = Buffer.alloc(0);
const pending = new Map();
fromChrome.on("data", chunk => {
  buf = Buffer.concat([buf, chunk]);
  let i;
  while ((i = buf.indexOf(0)) !== -1) {
    const msg = JSON.parse(buf.subarray(0, i).toString());
    buf = buf.subarray(i + 1);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  }
});
function send(method, params = {}, sessionId) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, m => m.error ? reject(new Error(method + ": " + m.error.message)) : resolve(m.result));
    toChrome.write(JSON.stringify({ id, method, params, sessionId }) + "\0");
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const killer = setTimeout(() => { console.log("TIMEOUT: Mrs Quireworth dozed off"); chrome.kill(); process.exit(1); }, 60000);

let session;
const S = (m, p) => send(m, p, session);
async function ev(expr) {
  const r = await S("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(expr + " -> " + r.exceptionDetails.text);
  return r.result.value;
}
async function go(url) { await S("Page.navigate", { url }); await sleep(600); }
const $click = sel => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
async function centre(sel) {
  return ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
}

try {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  ({ sessionId: session } = await send("Target.attachToTarget", { targetId, flatten: true }));
  await S("Page.enable"); await S("Runtime.enable");
  const url = pathToFileURL(join(here, "index.html")).href;
  await go(url);

  check("live DOM has zero scripts", await ev("document.scripts.length") === 0);
  check("stylesheet loaded", await ev("getComputedStyle(document.querySelector('.drawers')).display") === "grid");

  // exclusive drawers
  await $click("details[name=cabinet]:nth-of-type(1) > summary");
  const a = await ev("[...document.querySelectorAll('details[name=cabinet]')].map(d => d.open)");
  await $click("details[name=cabinet]:nth-of-type(3) > summary");
  const b = await ev("[...document.querySelectorAll('details[name=cabinet]')].map(d => d.open)");
  check("opening drawer I opens only drawer I", JSON.stringify(a) === "[true,false,false,false]", JSON.stringify(a));
  check("opening drawer III shuts drawer I", JSON.stringify(b) === "[false,false,true,false]", JSON.stringify(b));
  check(":open matches the open drawer", await ev("document.querySelector('details[name=cabinet]:nth-of-type(3)').matches(':open')"));

  // the lost sock (find-in-page style reveal via a text fragment, then via the id fragment)
  check("sock drawer starts hidden until found", await ev("document.getElementById('sock-drawer').getAttribute('hidden')") === "until-found");
  check("hint line shows while sock is lost", await ev("getComputedStyle(document.querySelector('.hint-line')).display") !== "none");
  await go(url + "#:~:text=lost%20sock%2C%20grey");
  let revealed = await ev("!document.getElementById('sock-drawer').hasAttribute('hidden')");
  let how = "text fragment";
  if (!revealed) { await go(url + "#sock-drawer"); revealed = await ev("!document.getElementById('sock-drawer').hasAttribute('hidden')"); how = "id fragment"; }
  check(`searching for the lost sock reveals the drawer (${how})`, revealed);
  check(":has() hides the hint line once the sock is found", await ev("getComputedStyle(document.querySelector('.hint-line')).display") === "none");

  // the till: command invokers
  await go(url);
  check("till starts closed", await ev("!document.getElementById('till').open"));
  await $click("button[command=show-modal]");
  check('command="show-modal" opens the till as a modal', await ev("document.getElementById('till').matches(':modal')"));
  check("CSS :has(dialog:open) dims the shop sign", +(await ev("getComputedStyle(document.querySelector('.sign')).opacity")) < 1 || await ev("getComputedStyle(document.querySelector('.sign')).filter") !== "none");
  check("loud wrap note shown when not hushed", await ev("getComputedStyle(document.querySelector('.loud-note')).display") !== "none");
  await $click("button[command=close]");
  check('command="close" closes the till', await ev("!document.getElementById('till').open"));
  await ev("document.getElementById('shh').checked = true");
  await $click("button[command=show-modal]");
  check(":has(#shh:checked) swaps in the quiet wrap note",
    await ev("getComputedStyle(document.querySelector('.quiet-note')).display !== 'none' && getComputedStyle(document.querySelector('.loud-note')).display === 'none'"));
  await S("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await S("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(200);
  check("Esc closes the till too", await ev("!document.getElementById('till').open"));

  // popovers: auto noticeboard, then a hint on top that must not dismiss it
  await $click("button[popovertarget=notices]");
  check("popovertarget opens the noticeboard (:popover-open)", await ev("document.getElementById('notices').matches(':popover-open')"));
  const p = await centre("button[interestfor=tut-board]");
  await S("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y });
  let hinted = false;
  for (let i = 0; i < 20 && !hinted; i++) { await sleep(100); hinted = await ev("document.getElementById('tut-board').matches(':popover-open')"); }
  let via = "hover, via interestfor";
  if (!hinted) { via = "click, via popovertarget"; await $click("button[popovertarget=tut-board]"); hinted = await ev("document.getElementById('tut-board').matches(':popover-open')"); }
  check(`popover="hint" tut appears over the noticeboard (${via})`, hinted);
  check("the hint did not close the noticeboard (hint stack)", await ev("document.getElementById('notices').matches(':popover-open')"));
  await $click("button[popovertarget=notices][popovertargetaction=hide]");
  check('popovertargetaction="hide" pins the noticeboard back up', await ev("!document.getElementById('notices').matches(':popover-open')"));

  // thread counter
  check("colour datalist offers 8 named threads", await ev("document.getElementById('thread-colour').list.options.length") === 8);
  check("colour input is a real colour picker", await ev("document.getElementById('thread-colour').type") === "color");

  // keyboard flow: Tab from the top, record what gets focus
  await go(url);
  const order = [];
  for (let i = 0; i < 25; i++) {
    await S("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await S("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    order.push(await ev("document.activeElement.id || document.activeElement.className || document.activeElement.tagName"));
  }
  check("Tab starts at the skip link", order[0] === "skip", order[0]);
  const iName = order.indexOf("thread-name"), iCol = order.indexOf("thread-colour"), iList = order.indexOf("price-list");
  check("Tab reaches name, then colour, then the scrolling price list", iName >= 0 && iName < iCol && iCol < iList, order.join(" > "));
  check("the counter form itself is skipped by Tab (tabindex=-1)", !order.includes("counter"));
} catch (e) {
  check("browser session ran without errors", false, e.message);
} finally {
  clearTimeout(killer);
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed. ${failed ? "Tsk." : "Lovely, dear."}`);
process.exit(failed ? 1 : 0);

// The page, in headless Chromium, over the DevTools protocol.
// ALWAYS --mute-audio: the human's speakers are sacred.
// node projects/robot-reception/test/browser.test.mjs
// The profile lives in test/.chromium-profile-* (gitignored) and is deleted afterwards.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pageUrl = pathToFileURL(resolve(here, '..', 'index.html')).href;
const bin = process.env.CHROMIUM || ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(existsSync);
if (!bin) { console.log('No Chromium found; skipping the browser tests. The robots will have to wait.'); process.exit(0); }

// the throwaway browser profile lives next to the tests (inside the repo) and is deleted afterwards
const prof = mkdtempSync(join(here, '.chromium-profile-'));
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(bin, ['--headless=new', '--mute-audio', '--no-sandbox', '--disable-gpu', '--no-first-run',
  '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--window-size=1100,900', 'about:blank'], { stdio: 'ignore' });
const exited = new Promise(r => chrome.once('exit', r));
const rmProf = () => { try { rmSync(prof, { recursive: true, force: true }); } catch {} };
process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch {} rmProf(); });
// wait for Chromium to really go, or it writes its profile back after we delete it
const cleanup = async () => { try { chrome.kill('SIGTERM'); } catch {} await Promise.race([exited, sleep(3000)]); rmProf(); };

const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets;
for (let i = 0; i < 100; i++) {
  try { targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); if (targets.some(t => t.type === 'page')) break; } catch {}
  await sleep(100);
}
const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let id = 0; const pending = new Map(); const errors = []; const loads = [];
ws.onmessage = m => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map(a => a.value).join(' '));
  if (msg.method === 'Page.loadEventFired') loads.splice(0).forEach(f => f());
};
const send = (method, params = {}) => new Promise(ok => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
  return r.result.result.value;
};
let preludeId = null;
const load = async (prelude) => {
  if (preludeId) { await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: preludeId }); preludeId = null; }
  if (prelude) preludeId = (await send('Page.addScriptToEvaluateOnNewDocument', { source: prelude })).result.identifier;
  const done = new Promise(ok => loads.push(ok));
  await send('Page.navigate', { url: pageUrl });
  await done;
};

await send('Page.enable'); await send('Runtime.enable');

let n = 0, failed = 0;
async function t(name, fn) {
  n++;
  try { await fn(); console.log('  bonk  ' + name); }
  catch (e) { failed++; console.log('  FIZZ  ' + name + '\n        ' + String(e.message || e)); }
}
const eq = (a, b, what) => { if (a !== b) throw new Error((what || '') + ' expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a)); };
const ok = (c, what) => { if (!c) throw new Error(what || 'not ok'); };

console.log('The Robot Reception Desk, in headless Chromium (muted)');

// --- 1. an ordinary browser: no WebMCP, the pretend robot panel takes over ---
const NO_WEBMCP = `try { delete Navigator.prototype.modelContext; delete Document.prototype.modelContext; } catch (e) {}`;
await t('no WebMCP: the page loads without errors', async () => {
  await load(NO_WEBMCP + `window.__audioMade = 0; const RealAC = window.AudioContext; window.AudioContext = class extends RealAC { constructor(...a) { super(...a); window.__audioMade++; } };`);
  eq(await ev('document.title'), 'The Robot Reception Desk');
  eq(errors.length, 0, 'errors: ' + errors.join(' | '));
});
await t('no WebMCP: a friendly note, and the pretend robot panel is open', async () => {
  eq(await ev('document.getElementById("status").dataset.webmcp'), 'no');
  ok((await ev('document.getElementById("status-text").textContent')).includes('experimental'));
  eq(await ev('document.getElementById("pretend").dataset.open'), 'yes');
  eq(await ev('getComputedStyle(document.getElementById("tools")).display'), 'grid');
  eq(await ev('window.__reception.webmcp'), false);
});
await t('the pretend panel has one form per tool, built from the schemas', async () => {
  eq(await ev('document.querySelectorAll("#tools form").length'), 8);
  eq(await ev('document.querySelectorAll("form[data-tool=request_tour] select option").length'), 6);
  eq(await ev('document.querySelector("form[data-tool=bonk_lamp] input").type'), 'number');
});
await t('a human feeds Bloop semicolons by hand: log, counter, Bloop delighted', async () => {
  await ev(`{ const f = document.querySelector('form[data-tool=feed_bloop]'); f.elements.snack.value = ';;;;'; f.requestSubmit(); } 1`);
  eq(await ev('document.querySelectorAll("#log li[data-tool]").length'), 1);
  eq(await ev('document.querySelector("#log li").dataset.via'), 'pretend');
  eq(await ev('document.getElementById("count-semis").textContent'), '4');
  eq(await ev('document.getElementById("bloop").dataset.mood'), 'delighted');
});
await t('kale is refused, and Bloop says so', async () => {
  await ev(`{ const f = document.querySelector('form[data-tool=feed_bloop]'); f.elements.snack.value = 'kale'; f.requestSubmit(); } 1`);
  eq(await ev('document.getElementById("bloop").dataset.mood'), 'refusing');
  ok((await ev('document.getElementById("desk-reply").textContent')).includes('will NOT eat kale'));
});
await t('a complaint gets a stamp from Sir Bartholomew', async () => {
  await ev(`{ const f = document.querySelector('form[data-tool=file_complaint]'); f.elements.text.value = 'The goose honked at me'; f.requestSubmit(); } 1`);
  ok((await ev('document.querySelector("#log li .stamp").textContent')).startsWith('SBW-0001: REFERRED TO GERALD'));
});
await t('the basement tour is refused in red', async () => {
  await ev(`{ const f = document.querySelector('form[data-tool=request_tour]'); f.elements.wing.value = 'basement'; f.requestSubmit(); } 1`);
  eq(await ev('document.querySelector("#log li").dataset.ok'), 'false');
});
await t('robot input is shown as text, never as HTML', async () => {
  await ev(`{ const f = document.querySelector('form[data-tool=sign_guest_book]'); f.elements.name.value = '<img src=x onerror="window.__pwned=1"><b>Robo</b>'; f.requestSubmit(); } 1`);
  await sleep(100);
  eq(await ev('typeof window.__pwned'), 'undefined');
  eq(await ev('document.querySelectorAll("#log img, #guests img, #log b, #guests b, .bubble img").length'), 0);
  ok((await ev('document.querySelector("#guests li strong").textContent')).includes('<img src=x'));
});
await t('clicking the lamp bonks it (and logs it, obviously)', async () => {
  await ev(`document.getElementById('lamp').click(); 1`);
  eq(await ev('document.querySelector("#log li").dataset.tool'), 'bonk_lamp');
  eq(await ev('document.getElementById("count-bonks").textContent'), '1');
});
await t('no AudioContext exists until the sound box is ticked; ringing (muted) is fine', async () => {
  // the bell has been "rung" (visually) several times above without any audio at all
  eq(await ev('window.__audioMade'), 0, 'AudioContexts before the tick');
  eq(await ev('document.getElementById("sound").checked'), false, 'sound is off by default');
  await ev(`document.getElementById('sound').click(); 1`);
  eq(await ev('window.__audioMade'), 1, 'AudioContexts after the tick');
  eq(await ev('document.getElementById("sound").checked'), true);
  await ev(`{ const f = document.querySelector('form[data-tool=ring_porch_bell]'); f.elements.chime.value = 'triple ding'; f.requestSubmit(); } 1`);
  await sleep(300);
  eq(errors.length, 0, 'errors: ' + errors.join(' | '));
});

// --- 2. a browser with a (fake) WebMCP: navigator.modelContext.registerTool ---
const FAKE_NAV = NO_WEBMCP + `
window.__tools = new Map(); window.__signals = [];
Object.defineProperty(navigator, 'modelContext', { configurable: true, value: {
  async registerTool(tool, opts) {
    if (window.__tools.has(tool.name)) throw new DOMException('dup', 'InvalidStateError');
    window.__tools.set(tool.name, tool); window.__signals.push(opts && opts.signal);
    opts && opts.signal && opts.signal.addEventListener('abort', () => window.__tools.delete(tool.name));
  },
} });
window.__agentCall = async (name, input) => (await window.__tools.get(name).execute(input, {})) ;`;
await t('fake navigator.modelContext: eight tools registered, no errors', async () => {
  await load(FAKE_NAV);
  await sleep(100);
  eq(errors.length, 0, 'errors: ' + errors.join(' | '));
  eq(await ev('window.__tools.size'), 8);
  eq(await ev('window.__reception.how'), 'registerTool');
  eq(await ev('window.__reception.where'), 'navigator.modelContext');
  eq(await ev('document.getElementById("status").dataset.webmcp'), 'yes');
});
await t('every registered tool has a valid schema and an execute()', async () => {
  const bad = await ev(`[...window.__tools.values()].filter(t => !ReceptionDesk.isValidToolDescriptor(t)).map(t => t.name)`);
  eq(bad.length, 0, 'invalid: ' + bad.join(','));
  eq(await ev(`JSON.stringify(window.__tools.get('feed_bloop').inputSchema.required)`), '["snack"]');
  eq(await ev(`window.__tools.get('ask_gerald').annotations.readOnlyHint`), true);
  ok(await ev(`window.__signals.every(s => s instanceof AbortSignal)`), 'each tool got an AbortSignal');
});
await t('the pretend panel is tucked away behind a costume button', async () => {
  eq(await ev('document.getElementById("pretend").dataset.open'), 'no');
  eq(await ev('document.getElementById("pretend-toggle").hidden'), false);
  await ev(`document.getElementById('pretend-toggle').click(); 1`);
  eq(await ev('document.getElementById("pretend").dataset.open'), 'yes');
});
await t('an agent feeds Bloop through WebMCP: MCP-style result and a blue log entry', async () => {
  const r = await ev(`window.__agentCall('feed_bloop', { snack: ';;' })`);
  eq(r.content[0].type, 'text');
  ok(r.content[0].text.includes('eats 2 semicolons'), r.content[0].text);
  eq(await ev('document.querySelector("#log li").dataset.via'), 'webmcp');
  eq(await ev('document.querySelector("#log li .who").textContent'), 'robot');
  eq(await ev('document.getElementById("count-semis").textContent'), '2');
});
await t('an agent asks Gerald: honk', async () => {
  const r = await ev(`window.__agentCall('ask_gerald', { question: 'What is the airspeed of an unladen goose?' })`);
  ok(/HO+NK/.test(r.content[0].text), r.content[0].text);
});
await t('an agent signs the guest book, and it appears', async () => {
  await ev(`window.__agentCall('sign_guest_book', { name: 'Unit 7', from: 'a data centre' })`);
  eq(await ev('document.querySelector("#guests li strong").textContent'), 'Unit 7');
  ok((await ev('document.querySelector("#guests li").textContent')).includes('a data centre'));
});
await t('an agent with bad input gets isError, and the refusal is logged', async () => {
  const r = await ev(`window.__agentCall('ring_porch_bell', { chime: 'foghorn' })`);
  eq(r.isError, true);
  eq(await ev('document.querySelector("#log li").dataset.ok'), 'false');
  eq(await ev('document.getElementById("count-calls").textContent'), '4');
});
await t('aborting the controller unregisters every tool', async () => {
  await ev(`window.__receptionController.abort(); 1`);
  eq(await ev('window.__tools.size'), 0);
});

// --- 3. the older shape: document.modelContext.provideContext({ tools }) ---
await t('fake document.modelContext with only provideContext still works', async () => {
  await load(NO_WEBMCP + `window.__ctx = null; Object.defineProperty(document, 'modelContext', { configurable: true, value: { provideContext(c) { window.__ctx = c; } } });`);
  await sleep(100);
  eq(await ev('window.__reception.how'), 'provideContext');
  eq(await ev('window.__reception.where'), 'document.modelContext');
  eq(await ev('window.__ctx.tools.length'), 8);
  const r = await ev(`window.__ctx.tools.find(t => t.name === 'file_complaint').execute({ text: 'too much kale' })`);
  ok(r.content[0].text.includes('UPHELD'), r.content[0].text);
});

// --- 4. a WebMCP that refuses everything (permission policy says no) ---
await t('registerTool rejecting with NotAllowedError: the page says so and carries on', async () => {
  await load(NO_WEBMCP + `Object.defineProperty(navigator, 'modelContext', { configurable: true, value: { async registerTool() { throw new DOMException('no', 'NotAllowedError'); } } });`);
  await sleep(100);
  ok((await ev('document.getElementById("status-detail").textContent')).includes('NotAllowedError'));
  await ev(`document.getElementById('pretend-toggle').click(); window.__receptionCall('ask_gerald', { question: 'hello?' }); 1`);
  eq(await ev('document.querySelectorAll("#log li[data-tool]").length'), 1);
});
await t('no uncaught errors anywhere', async () => eq(errors.length, 0, 'errors: ' + errors.join(' | ')));

ws.close();
console.log((failed ? 'FIZZ: ' + failed + ' of ' : 'BONK: all ') + n + ' browser checks' + (failed ? ' failed' : ' passed'));
await cleanup();
process.exit(failed ? 1 : 0);

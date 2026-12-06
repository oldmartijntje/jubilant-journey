// The Moth Synth in headless Chromium, over the DevTools protocol.
// ALWAYS --mute-audio: the human's speakers are sacred.
// node projects/moth-synth/test/browser.test.mjs
// Pages come from a tiny in-process HTTP server (worklets and module scripts need http, not file://).
// The browser profile lives in test/.chromium-profile-* (gitignored) and is deleted afterwards.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname, resolve, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const bin = process.env.CHROMIUM || ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(existsSync);
if (!bin) { console.log('No Chromium found; skipping the browser tests. The moth stays in its cocoon.'); process.exit(0); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

// --- a tiny static server for the project folder only ---
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(root, path === '/' ? 'index.html' : path));
  if (!file.startsWith(root + sep) || file.includes(sep + 'test' + sep) || !existsSync(file)) { res.writeHead(404); return res.end('no'); }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/';

// --- Chromium (muted!) ---
const prof = mkdtempSync(join(here, '.chromium-profile-'));
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(bin, ['--headless=new', '--mute-audio', '--no-sandbox', '--disable-gpu', '--no-first-run',
  '--autoplay-policy=user-gesture-required',
  '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--window-size=1100,1000', 'about:blank'], { stdio: 'ignore' });
const exited = new Promise(r => chrome.once('exit', r));
const rmProf = () => { try { rmSync(prof, { recursive: true, force: true }); } catch {} };
process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch {} rmProf(); });
const cleanup = async () => { server.close(); try { chrome.kill('SIGTERM'); } catch {} await Promise.race([exited, sleep(3000)]); rmProf(); };

const http = 'http://127.0.0.1:' + port;
for (let i = 0; i < 100; i++) { try { await (await fetch(http + '/json/version')).json(); break; } catch {} await sleep(100); }

async function openTab(path, prelude) {
  const target = await (await fetch(http + '/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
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
  const ev = async (expr, gesture = false) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: gesture });
    if (r.error) throw new Error(r.error.message);
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result.result.value;
  };
  await send('Page.enable'); await send('Runtime.enable');
  if (prelude) await send('Page.addScriptToEvaluateOnNewDocument', { source: prelude });
  const done = new Promise(ok => loads.push(ok));
  await send('Page.navigate', { url: base + path });
  await done;
  // wait for the module script to finish its top-level await (the fetch of moth.wasm)
  for (let i = 0; i < 50 && !(await ev('!!(window.__moth && window.__moth.notes && document.querySelector("#hex .b"))')); i++) await sleep(100);
  const until = async (expr, ms = 4000) => { for (let t0 = Date.now(); Date.now() - t0 < ms; await sleep(50)) if (await ev(expr)) return true; throw new Error('timed out waiting for ' + expr); };
  return {
    send, ev, errors, until,
    async click(selector) {
      const box = await ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
        await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
      await sleep(80);
    },
    async hover(selector) {
      const box = await ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
      await sleep(50);
    },
    async keyDown(key, code, keyCode) { await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, text: key }); await sleep(60); },
    async keyUp(key, code, keyCode) { await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode }); await sleep(60); },
    async key(key, code, keyCode) { await this.keyDown(key, code, keyCode); await this.keyUp(key, code, keyCode); },
    close: () => fetch(http + '/json/close/' + target.id).catch(() => {}),
  };
}

let n = 0, failed = 0;
async function t(name, fn) {
  n++;
  try { await fn(); console.log('  bonk  ' + name); }
  catch (e) { failed++; console.log('  FIZZ  ' + name + '\n        ' + String(e.message || e)); }
}
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((what || '') + ' expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a)); };
const ok = (c, what) => { if (!c) throw new Error(what || 'not ok'); };

// counts AudioContexts, so we can prove nothing makes a sound before a click
const SPIES = `window.__audioMade = 0;
  { const RealAC = window.AudioContext; if (RealAC) window.AudioContext = class extends RealAC { constructor(...a) { super(...a); window.__audioMade++; window.__ctx = this; } }; }`;
const wasmLen = readFileSync(join(root, 'moth.wasm')).length;

console.log('The Moth Synth, in headless Chromium (muted, as is the law)');

// ======== 1. a modern browser ========
let tab = await openTab('index.html', SPIES);
await t('the page loads without errors, and finds both WebAssembly and AudioWorklet', async () => {
  eq(await tab.ev('document.title'), 'The Moth Synth');
  eq(await tab.ev('window.__moth.engine'), { wasm: true, worklet: true });
  eq(await tab.ev('document.getElementById("notice").hidden'), true);
  eq(tab.errors.length, 0, 'errors: ' + tab.errors.join(' | '));
});
await t('silence until a click: no AudioContext after loading and waiting', async () => {
  await sleep(400);
  eq(await tab.ev('window.__audioMade'), 0);
  ok(/asleep/.test(await tab.ev('document.getElementById("status").textContent')));
});
await t('the fetched moth.wasm matches the in-browser assembly, byte for byte', async () => {
  eq(await tab.ev('window.__moth.bytes.length'), wasmLen);
  ok(/matches what assemble\.mjs writes, byte for byte/.test(await tab.ev('document.getElementById("honesty").textContent')));
  eq(await tab.ev('document.getElementById("byte-count").textContent'), String(wasmLen));
});
await t('the annotated view covers every byte: one hex cell per byte, in order, each with a note', async () => {
  const r = await tab.ev(`(() => {
    const cells = [...document.querySelectorAll('#hex .b')];
    const inOrder = cells.every((c, i) => +c.dataset.i === i);
    const hexOk = cells.every((c, i) => c.textContent === window.__moth.bytes[i].toString(16).padStart(2, '0'));
    const noted = cells.every(c => c.dataset.note !== undefined && /^0x[0-9a-f]+: .+/.test(c.title));
    return { cells: cells.length, inOrder, hexOk, noted, rows: document.querySelectorAll('#listing li').length, notes: window.__moth.notes.length };
  })()`);
  eq(r.cells, wasmLen, 'cells'); ok(r.inOrder, 'in order'); ok(r.hexOk, 'hex matches the bytes'); ok(r.noted, 'every cell has a note');
  eq(r.rows, r.notes, 'one listing row per note');
  const sections = await tab.ev('[...document.querySelectorAll("#listing h3")].map(h => h.textContent)');
  eq(sections, ['Header', 'Section: type', 'Section: function', 'Section: memory', 'Section: global', 'Section: export', 'Section: code', 'Section: custom']);
});
await t('hovering a byte explains it (the br_table, say)', async () => {
  const i = await tab.ev('[...document.querySelectorAll("#hex .b")].findIndex(b => b.textContent === "0e" && b.title.includes("br_table"))');
  ok(i > 0, 'found the br_table byte');
  await tab.hover(`#hex .b[data-i="${i}"]`);
  ok(/br_table/.test(await tab.ev('document.getElementById("pick").textContent')));
  ok(await tab.ev(`document.querySelector('#listing li.lit') !== null`), 'its row lights up');
});
await t('the silent scope draws the wasm waveform before any sound', async () => {
  const s = await tab.ev('window.__moth.scope');
  ok(s.min < -0.3 && s.max > 0.3, JSON.stringify(s));
});
await t('clicking Wake makes one AudioContext, loads the worklet, and the wasm instantiates on the audio thread', async () => {
  await tab.click('#wake');
  eq(await tab.ev('window.__audioMade'), 1);
  await tab.until('window.__moth.state.ready || window.__moth.state.error');
  eq(await tab.ev('window.__moth.state.error'), null);
  eq(await tab.ev('window.__moth.state.exports'), ['memory', 'render', 'bonk', 'seed', 'noise', 'sine']);
  ok(/singing on the audio thread/.test(await tab.ev('document.getElementById("status").textContent')));
});
await t('the master gain starts very low (≤ 0.08)', async () => {
  await sleep(200);
  const g = await tab.ev('window.__moth.gain'); ok(g > 0 && g <= 0.08, 'gain ' + g);
  eq(await tab.ev('window.__ctx.state'), 'running');
});
await t('the worklet calls the wasm every block (ticks arrive), silent while no key is down', async () => {
  const b0 = await tab.ev('window.__moth.state.blocks');
  await tab.until(`window.__moth.state.blocks > ${b0 + 32}`);
  ok(await tab.ev('window.__moth.state.peak') < 0.01, 'silent');
});
await t('holding A plays C4 through the wasm; letting go glides back to silence', async () => {
  await tab.keyDown('a', 'KeyA', 65);
  await tab.until('window.__moth.state.peak > 0.3');
  ok(await tab.ev('document.querySelector(".key[data-semi=\\"0\\"]").classList.contains("down")'));
  eq(await tab.ev('document.getElementById("note-name").textContent'), 'C4');
  await tab.keyUp('a', 'KeyA', 65);
  await tab.until('window.__moth.state.peak < 0.01');
});
await t('B bonks the lamp (a thud, counted), and 1-4 pick the voice', async () => {
  await tab.key('b', 'KeyB', 66);
  await tab.until('window.__moth.state.peak > 0.05');
  eq(await tab.ev('document.getElementById("bonks").textContent'), '1');
  await tab.key('3', 'Digit3', 51);
  eq(await tab.ev('document.querySelector("input[name=wave]:checked").value'), '2');
  eq(await tab.ev('window.__moth.state.wave'), 2);
});
await t('clicking a key on the screen plays it; Z drops an octave', async () => {
  await tab.key('z', 'KeyZ', 90);
  eq(await tab.ev('window.__moth.state.octave'), 3);
  await tab.click('.key[data-semi="4"]');
  eq(await tab.ev('document.getElementById("note-name").textContent'), 'E3');
  eq(await tab.ev('document.getElementById("note-hz").textContent'), '164.8');
});
await t('Mute takes the master gain to zero; unmute brings back only the quiet level', async () => {
  await tab.click('#mute');
  eq(await tab.ev('document.getElementById("mute").getAttribute("aria-pressed")'), 'true');
  await sleep(250); ok(await tab.ev('window.__moth.gain') < 0.001, 'muted');
  await tab.key('m', 'KeyM', 77);
  await sleep(250); const g = await tab.ev('window.__moth.gain'); ok(g > 0 && g <= 0.08, 'gain ' + g);
  eq(await tab.ev('window.__audioMade'), 1, 'still only one AudioContext');
  eq(tab.errors.length, 0, tab.errors.join(' | '));
});
await tab.close();

// ======== 2. a key press is also a fine way to wake up ========
tab = await openTab('index.html', SPIES);
await t('pressing a computer key wakes the moth and the very first note sounds', async () => {
  eq(await tab.ev('window.__audioMade'), 0);
  await tab.keyDown('g', 'KeyG', 71);
  await tab.until('window.__moth.state.ready');
  await tab.until('window.__moth.state.peak > 0.3');
  await tab.keyUp('g', 'KeyG', 71);
  eq(tab.errors.length, 0, tab.errors.join(' | '));
});
await tab.close();

// ======== 3. no AudioWorklet ========
tab = await openTab('index.html', SPIES + 'delete window.AudioWorkletNode;');
await t('no AudioWorklet: a kind notice, no sound ever, and the wasm still draws the waveform silently', async () => {
  eq(await tab.ev('window.__moth.engine'), { wasm: true, worklet: false });
  eq(await tab.ev('document.getElementById("notice").hidden'), false);
  ok(/no AudioWorklet, so the moth sings silently/.test(await tab.ev('document.getElementById("notice").textContent')));
  eq(await tab.ev('document.getElementById("wake").disabled'), true);
  await tab.click('.key[data-semi="7"]'); await tab.key('2', 'Digit2', 50);
  eq(await tab.ev('window.__audioMade'), 0);
  eq(await tab.ev('document.getElementById("note-name").textContent'), 'G4');
  const s = await tab.ev('window.__moth.scope'); ok(s.min < -0.3 && s.max > 0.3, JSON.stringify(s));
  eq(await tab.ev('document.querySelectorAll("#hex .b").length'), wasmLen);
  eq(tab.errors.length, 0, tab.errors.join(' | '));
});
await tab.close();

// ======== 4. no WebAssembly at all ========
tab = await openTab('index.html', SPIES + 'delete window.WebAssembly;');
await t('no WebAssembly: a kind notice, silence, and the bytes are still explained', async () => {
  eq(await tab.ev('window.__moth.engine.wasm'), false);
  ok(/no WebAssembly, so the moth cannot sing/.test(await tab.ev('document.getElementById("notice").textContent')));
  await tab.click('.key[data-semi="0"]'); await tab.key('b', 'KeyB', 66);
  eq(await tab.ev('window.__audioMade'), 0);
  eq(await tab.ev('document.querySelectorAll("#hex .b").length'), wasmLen);
  eq(tab.errors.length, 0, tab.errors.join(' | '));
});
await tab.close();

console.log('\n' + (n - failed) + '/' + n + ' passed' + (failed ? ', ' + failed + ' fizzled' : '. The moth sang in an empty, muted room.'));
await cleanup();
process.exit(failed ? 1 : 0);

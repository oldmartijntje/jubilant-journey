// The page, in headless Chromium, over the DevTools protocol.
// ALWAYS --mute-audio: the human's speakers are sacred.
// node projects/shout-at-gerald/test/browser.test.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pageUrl = pathToFileURL(resolve(here, '..', 'index.html')).href;
const bin = process.env.CHROMIUM || ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(existsSync);
if (!bin) { console.log('No Chromium found; skipping the browser tests. Gerald is unimpressed.'); process.exit(0); }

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
  try { await fn(); console.log('  honk  ' + name); }
  catch (e) { failed++; console.log('  HISS  ' + name + '\n        ' + String(e.message || e)); }
}
const eq = (a, b, what) => { if (a !== b) throw new Error((what || '') + ' expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a)); };
const ok = (c, what) => { if (!c) throw new Error(what || 'not ok'); };

console.log('Shout at Gerald, in headless Chromium (muted)');

await t('the page loads without errors', async () => { await load(); eq(await ev('document.title'), 'Shout at Gerald'); eq(errors.length, 0, 'errors: ' + errors.join(' | ')); });
await t('the feature board lists six features', async () => eq(await ev('document.querySelectorAll("#features li").length'), 6));
await t('Segmenter and Locale are present in Chromium', async () => {
  eq(await ev('document.querySelector("[data-feature=segmenter]").className'), 'yes');
  eq(await ev('document.querySelector("[data-feature=locale]").className'), 'yes');
});
await t('typing works: 7 words, 7 honks drawn', async () => {
  await ev(`document.getElementById('said').value = 'Gerald I brought you some bread 🍞'; document.getElementById('judge').click(); 1`);
  eq(await ev('document.getElementById("honks").dataset.honks'), '7');
  ok((await ev('document.getElementById("count").textContent')).startsWith('You said 7 words, so Gerald honks 7 times.'));
  await sleep(7 * 320 + 200);
  eq(await ev('document.querySelectorAll("#honks span").length'), 7, 'honk bubbles');
  eq(await ev('document.querySelector(".mood").dataset.mood'), 'peckish');
  eq(await ev('document.querySelectorAll("#detail tbody tr").length'), 7);
});
await t('pure honks make him ecstatic and shout HONK!', async () => {
  await ev(`document.getElementById('said').value = 'HONK honk'; document.getElementById('judge').click(); 1`);
  await sleep(800);
  eq(await ev('document.querySelector(".mood").dataset.mood'), 'ecstatic');
  eq(await ev('[...document.querySelectorAll("#honks span")].map(s=>s.textContent).join(" ")'), 'HONK! HONK!');
});
await t('Japanese without spaces is split into several words', async () => {
  await ev(`document.getElementById('lang').value='ja-JP'; document.getElementById('said').value = 'ガチョウが鳴いた'; document.getElementById('judge').click(); 1`);
  ok(+(await ev('document.getElementById("honks").dataset.honks')) >= 3);
});
await t('honking out loud (muted) does not throw', async () => {
  await ev(`document.getElementById('loud').checked = true; document.getElementById('said').value = 'honk'; document.getElementById('judge').click(); 1`);
  await sleep(300);
  eq(errors.length, 0, 'errors: ' + errors.join(' | '));
});
await t('passport office stamps ja-JP-u-ca-japanese and refuses it', async () => {
  await ev(`document.getElementById('tag').value = 'ja-JP-u-ca-japanese'; document.getElementById('apply').click(); 1`);
  eq(await ev('document.querySelector(".passport").dataset.ok'), 'true');
  ok((await ev('document.querySelector("[data-f=script]").textContent')).includes('Jpan'));
  ok((await ev('document.querySelector("[data-f=calendar]").textContent')).includes('japanese'));
  ok((await ev('document.querySelector("[data-f=region]").textContent')).includes('Japan'));
  ok((await ev('document.querySelector(".stamp").textContent')).startsWith('REFUSED'));
});
await t('the preset menu stamps too (nl becomes nl-Latn-NL)', async () => {
  await ev(`const s = document.getElementById('preset'); s.value = 'nl'; s.dispatchEvent(new Event('change')); 1`);
  eq(await ev('document.querySelector(".passport").dataset.tag'), 'nl-Latn-NL');
});
await t('a nonsense locale gets the form eaten', async () => {
  await ev(`document.getElementById('tag').value = 'goose goose'; document.getElementById('apply').click(); 1`);
  ok((await ev('document.querySelector(".stamp").textContent')).includes('FORM EATEN'));
});
await t('sharing without Web Share falls back (clipboard or by hand)', async () => {
  await ev(`navigator.share = undefined; document.getElementById('said').value = 'honk'; document.getElementById('judge').click(); document.getElementById('share').click(); 1`);
  await sleep(300);
  const how = await ev('document.getElementById("share-note").dataset.how');
  ok(how === 'copied' || how === 'manual', 'how=' + how);
  ok((await ev('document.getElementById("share-note").textContent')).includes('Gerald is unimpressed'));
  eq(await ev('document.getElementById("share-text").hidden'), false);
});
await t('with a (fake) navigator.share, the verdict is shared', async () => {
  await ev(`window.__shared = null; navigator.share = async d => { window.__shared = d; }; document.getElementById('share').click(); 1`);
  await sleep(100);
  eq(await ev('document.getElementById("share-note").dataset.how'), 'shared');
  ok((await ev('window.__shared.text')).includes("Gerald's verdict"));
});
await t('no microphone was asked for on load', async () => eq(await ev('document.getElementById("listen").classList.contains("listening")'), false));

// --- a browser with no speech recognition at all ---
await t('no SpeechRecognition: button disabled, Gerald unimpressed, typing still works', async () => {
  await load(`delete window.SpeechRecognition; delete window.webkitSpeechRecognition; Object.defineProperty(window,'webkitSpeechRecognition',{value:undefined,configurable:true}); Object.defineProperty(window,'SpeechRecognition',{value:undefined,configurable:true});`);
  eq(await ev('document.getElementById("listen").disabled'), true);
  ok((await ev('document.getElementById("speech-note").textContent')).includes('Gerald is unimpressed'));
  await ev(`document.getElementById('said').value = 'honk honk honk'; document.getElementById('judge').click(); 1`);
  eq(await ev('document.getElementById("honks").dataset.honks'), '3');
});

// --- a fake recogniser that hears "honk if you love bread" ---
const FAKE = `window.__started = 0; Object.defineProperty(window,'SpeechRecognition',{value:undefined,configurable:true}); Object.defineProperty(window, 'webkitSpeechRecognition', { configurable: true, value: class {
  start() { window.__started++; window.__lang = this.lang; setTimeout(() => {
    const alt = { transcript: window.__fakeSay || 'honk if you love bread' };
    if (window.__fakeError) { this.onerror({ error: window.__fakeError }); this.onend(); return; }
    const res = [alt]; res.isFinal = true;
    this.onresult({ resultIndex: 0, results: [res] }); this.onend();
  }, 50); }
  stop() { this.onend && this.onend(); }
} });`;
await t('fake recogniser: only starts on click, then Gerald judges what was heard', async () => {
  await load(FAKE);
  eq(await ev('window.__started'), 0, 'started before click');
  await ev(`document.getElementById('lang').value = 'en-US'; document.getElementById('listen').click(); 1`);
  await sleep(200);
  eq(await ev('window.__started'), 1);
  eq(await ev('window.__lang'), 'en-US');
  eq(await ev('document.getElementById("said").value'), 'honk if you love bread');
  eq(await ev('document.getElementById("honks").dataset.honks'), '5');
  eq(await ev('document.querySelector(".mood").dataset.mood'), 'peckish');
});
await t('fake recogniser: a "network" error becomes a friendly note', async () => {
  await ev(`window.__fakeError = 'network'; document.getElementById('listen').click(); 1`);
  await sleep(200);
  ok((await ev('document.getElementById("speech-note").textContent')).includes('Type at him instead'));
  eq(await ev('document.getElementById("listen").classList.contains("listening")'), false);
});
await t('no uncaught errors anywhere', async () => eq(errors.length, 0, 'errors: ' + errors.join(' | ')));

ws.close();
console.log((failed ? 'HISS: ' + failed + ' of ' : 'HONK: all ') + n + ' browser checks' + (failed ? ' failed' : ' passed'));
await cleanup();
process.exit(failed ? 1 : 0);

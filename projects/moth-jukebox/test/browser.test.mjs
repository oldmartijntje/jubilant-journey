// The Moth Jukebox in headless Chromium, over the DevTools protocol.
// ALWAYS --mute-audio: the human's speakers are sacred.
// node projects/moth-jukebox/test/browser.test.mjs
// Harness borrowed from projects/moth-synth/test/browser.test.mjs. A tiny in-process HTTP server serves the jukebox,
// plus (read-only) the moth's wasm and the MIDI Forge's records, so the page's relative paths work as on the real site.
// The browser profile lives in test/.chromium-profile-* (gitignored) and is deleted afterwards.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, existsSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, resolve, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const projects = resolve(here, '../..');
const bin = process.env.CHROMIUM || ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(existsSync);
if (!bin) { console.log('No Chromium found; skipping the browser tests. The jukebox stays unplugged.'); process.exit(0); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

// --- a tiny static server: the jukebox (not its tests), the moth's wasm, and the records ---
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.mid': 'audio/midi' };
const allowed = rel => (rel.startsWith('moth-jukebox' + sep) && !rel.includes(sep + 'test' + sep))
  || rel === join('moth-synth', 'moth.wasm') || (rel.startsWith(join('midi-forge', 'tracks') + sep) && rel.endsWith('.mid'));
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(projects, path));
  const rel = file.slice(projects.length + 1);
  if (!file.startsWith(projects + sep) || !allowed(rel) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); return res.end('no'); }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/moth-jukebox/';

// --- Chromium (muted!) ---
const prof = mkdtempSync(join(here, '.chromium-profile-'));
const port = 9800 + Math.floor(Math.random() * 500);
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
  for (let i = 0; i < 50 && !(await ev('!!(window.__jukebox && window.__jukebox.loaded)')); i++) await sleep(100);
  const until = async (expr, ms = 5000) => { for (let t0 = Date.now(); Date.now() - t0 < ms; await sleep(40)) if (await ev(expr)) return true; throw new Error('timed out waiting for ' + expr); };
  return {
    send, ev, errors, until,
    async click(selector) {
      const box = await ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
        await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
      await sleep(80);
    },
    async key(key, code, keyCode) {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, text: key }); await sleep(40);
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode }); await sleep(40);
    },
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

// counts AudioContexts (nothing may sound before a click) and plants a pretend MIDI keyboard and synth
const SPIES = `window.__audioMade = 0;
  { const RealAC = window.AudioContext; if (RealAC) window.AudioContext = class extends RealAC { constructor(...a) { super(...a); window.__audioMade++; window.__ctx = this; } }; }`;
const FAKE_MIDI = `window.__midiCalls = 0; window.__midiSent = [];
  window.__fakeIn = { id: 'in1', name: 'Fake Moth Keys', type: 'input', state: 'connected', onmidimessage: null };
  window.__fakeOut = { id: 'out1', name: 'Fake Big Synth', type: 'output', state: 'connected',
    send(d, ts) { window.__midiSent.push([...d]); }, clear() { window.__midiCleared = (window.__midiCleared || 0) + 1; } };
  Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: async opts => {
    window.__midiCalls++; window.__midiOpts = opts;
    return { inputs: new Map([['in1', window.__fakeIn]]), outputs: new Map([['out1', window.__fakeOut]]), sysexEnabled: false, onstatechange: null };
  } });`;
const J = 'window.__jukebox', S = 'window.__jukebox.state';
const text = id => `document.getElementById(${JSON.stringify(id)}).textContent`;
// drop a file onto the page, as if from the desktop
const dropBytes = (name, bytesExpr) => `(async () => {
  const dt = new DataTransfer(); dt.items.add(new File([${bytesExpr}], ${JSON.stringify(name)}, { type: 'audio/midi' }));
  document.querySelector('main').dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  document.querySelector('main').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  await new Promise(r => setTimeout(r, 150)); return true; })()`;

console.log('The Moth Jukebox, in headless Chromium (muted, as is the law)');

// ======== 1. a modern browser, with a pretend MIDI keyboard and synth ========
let tab = await openTab('index.html', SPIES + FAKE_MIDI);
await t('the page loads without errors: four records, WebAssembly, AudioWorklet and Web MIDI all found', async () => {
  eq(await tab.ev('document.title'), 'The Moth Jukebox');
  eq(await tab.ev(`${J}.engine`), { wasm: true, worklet: true, webmidi: true });
  eq(await tab.ev('[...document.querySelectorAll(".record .rt")].map(e => e.textContent)'), ['Porch Light', "Bloop's Lullaby", 'Lamp Bonk Waltz', 'Bin Day March']);
  eq(await tab.ev('document.getElementById("notice").hidden'), true);
  eq(tab.errors.length, 0, 'errors: ' + tab.errors.join(' | '));
});
await t('silence until a click: no AudioContext, and nobody has asked for MIDI', async () => {
  await sleep(400);
  eq(await tab.ev('window.__audioMade'), 0);
  eq(await tab.ev('window.__midiCalls'), 0);
  ok(/asleep/.test(await tab.ev(text('status'))));
});
await t('clicking Porch Light makes one AudioContext, the worklet loads twelve wasm moths, and the record plays', async () => {
  await tab.click('.record[data-file="porch-light.mid"]');
  eq(await tab.ev('window.__audioMade'), 1);
  await tab.until(`${S}.ready || ${S}.error`);
  eq(await tab.ev(`${S}.error`), null);
  eq(await tab.ev(`${S}.voices`), 12);
  eq(await tab.ev(`${S}.exports`), ['memory', 'render', 'bonk', 'seed', 'noise', 'sine']);
  await tab.until(`${S}.playing`);
  eq(await tab.ev(text('now-title')), 'Porch Light');
  eq(await tab.ev('document.querySelector(".record[data-file=\\"porch-light.mid\\"]").getAttribute("aria-pressed")'), 'true');
});
await t('blocks arrive from the audio thread, a note sounds, and the piano-roll needle advances', async () => {
  const b0 = await tab.ev(`${S}.blocks`);
  await tab.until(`${S}.blocks > ${b0 + 32}`);
  await tab.until(`${S}.peak > 0.05`);
  const p0 = await tab.ev(`${S}.drawnPos`); await sleep(300);
  const p1 = await tab.ev(`${S}.drawnPos`);
  ok(p1 > p0 + 0.15, `the roll moved from ${p0} to ${p1}`);
  ok(await tab.ev(`${S}.draws`) > 5, 'drawn on animation frames');
});
await t('the master gain starts very low (≤ 0.08)', async () => {
  const g = await tab.ev(`${J}.gain`); ok(g > 0 && g <= 0.08, 'gain ' + g);
  eq(await tab.ev('window.__ctx.state'), 'running');
});
await t('the record ends by itself and the moths fall quiet', async () => {
  await tab.until(`!${S}.playing`, 4000);
  ok(/over\. The needle lifts/.test(await tab.ev(text('status'))));
  await tab.until(`${S}.peak < 0.01`);
});
await t("Bloop's Lullaby: the melody and a three-note chord at once, so at least four moths sing together", async () => {
  await tab.click('.record[data-file="bloops-lullaby.mid"]');
  await tab.until(`${S}.playing && ${S}.active >= 4`);
  const chans = await tab.ev(`${S}.chans`);
  ok(chans.includes(0) && chans.includes(1), 'music box and strings: ' + chans);
});
await t('Bin Day March: four channels, several moths at once (polyphony), and the drums bonk the lamp', async () => {
  await tab.click('.record[data-file="bin-day-march.mid"]');
  await tab.until(`${S}.playing`);
  eq(await tab.ev('document.querySelectorAll("#channels .chan").length'), 4);
  ok(/Ch 10: Drums/.test(await tab.ev(text('channels'))));
  await tab.until(`${S}.active >= 2`);
  await tab.until(`${S}.bonks > 0`);
  eq(await tab.ev('window.__audioMade'), 1, 'still only one AudioContext');
  if (process.env.JUKEBOX_SHOT) { // a picture for the curious: JUKEBOX_SHOT=/some/file.png
    await sleep(1500);
    const shot = await tab.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    (await import('node:fs')).writeFileSync(process.env.JUKEBOX_SHOT, Buffer.from(shot.result.data, 'base64'));
  }
});
await t('muting the trumpet (channel 1) silences its moths while the others play on', async () => {
  await tab.click('.chan[data-ch="0"] .chan-mute');
  eq(await tab.ev('document.querySelector(".chan[data-ch=\\"0\\"] .chan-mute").getAttribute("aria-pressed")'), 'true');
  await sleep(200);
  const seen = new Set(); const t0 = Date.now();
  while (Date.now() - t0 < 1200) { for (const c of await tab.ev(`${S}.chans`)) seen.add(c); await sleep(40); }
  ok(!seen.has(0), 'channel 0 still sounding: ' + [...seen]);
  ok(seen.has(1), 'the tuba should still play: ' + [...seen]);
  await tab.click('.chan[data-ch="0"] .chan-mute');
  await tab.until(`${S}.chans.includes(0)`, 3000);
});
await t('the tempo knob speeds the record up (150%: the needle moves 1.5 seconds of song per second)', async () => {
  await tab.ev(`(() => { const r = document.getElementById('tempo'); r.value = 1.5; r.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  eq(await tab.ev(text('tempo-out')), '150%');
  const p0 = await tab.ev(`${J}.pos()`); await sleep(600); const p1 = await tab.ev(`${J}.pos()`);
  const speed = (p1 - p0) / 0.6;
  ok(speed > 1.3 && speed < 1.7, 'speed ' + speed);
  await tab.ev(`(() => { const r = document.getElementById('tempo'); r.value = 1; r.dispatchEvent(new Event('input', { bubbles: true })); })()`);
});
await t('Mute takes the master gain to zero; unmuting brings back only the quiet level', async () => {
  await tab.click('#mute');
  eq(await tab.ev('document.getElementById("mute").getAttribute("aria-pressed")'), 'true');
  await sleep(250); ok(await tab.ev(`${J}.gain`) < 0.001, 'muted');
  await tab.key('m', 'KeyM', 77);
  await sleep(250); const g = await tab.ev(`${J}.gain`); ok(g > 0 && g <= 0.08, 'gain ' + g);
});
await t('Stop lifts the needle back to the start and the moths go quiet', async () => {
  await tab.click('#stop');
  eq(await tab.ev(`${S}.playing`), false);
  eq(await tab.ev(`${J}.pos()`), 0);
  await tab.until(`${S}.peak < 0.01`);
});
await t('Web MIDI is asked for only on a click, without sysex, and finds the keyboard and the synth', async () => {
  await tab.click('#midi-connect');
  await tab.until('window.__midiCalls === 1');
  eq(await tab.ev('window.__midiOpts'), { sysex: false });
  await tab.until(`/Fake Moth Keys/.test(${text('midi-status')})`);
  ok(/1 output found/.test(await tab.ev(text('midi-status'))));
  eq(await tab.ev('[...document.getElementById("midi-out").options].map(o => o.textContent)'), ['(the moths only)', 'Fake Big Synth']);
});
await t('a key on the pretend keyboard plays a moth live; letting go glides it back to silence', async () => {
  await tab.ev('window.__fakeIn.onmidimessage({ data: Uint8Array.of(0x90, 60, 110) })');
  await tab.until(`${S}.peak > 0.05`);
  eq(await tab.ev(`${S}.midi.live`), 1);
  ok(/C4 \(velocity 110\)/.test(await tab.ev(text('midi-status'))));
  await tab.ev('window.__fakeIn.onmidimessage({ data: Uint8Array.of(0x80, 60, 0) })');
  await tab.until(`${S}.peak < 0.01`);
  const b = await tab.ev(`${S}.bonks`);
  await tab.ev('window.__fakeIn.onmidimessage({ data: Uint8Array.of(0x99, 36, 127) })'); // a drum pad: the lamp
  await tab.until(`${S}.bonks > ${b}`);
});
await t('with the synth picked as an output, the record is sent out too: a program change, then the notes', async () => {
  await tab.ev(`(() => { const s = document.getElementById('midi-out'); s.value = 'out1'; s.dispatchEvent(new Event('change')); })()`);
  await tab.ev('window.__midiSent.length = 0');
  await tab.click('.record[data-file="porch-light.mid"]');
  await tab.until('window.__midiSent.some(m => m[0] === 0x90 && m[1] === 76 && m[2] === 100)');
  const sent = await tab.ev('window.__midiSent');
  const prog = sent.findIndex(m => m[0] === 0xC0), note = sent.findIndex(m => m[0] === 0x90);
  ok(prog >= 0 && prog < note, 'a program change before the first note');
  eq(sent[prog], [0xC0, 14], 'Tubular Bells');
  ok(sent.some(m => m[0] === 0x80 && m[1] === 76), 'and its note-off');
  await tab.click('#stop');
  ok(await tab.ev('window.__midiSent.some(m => m[0] === 0xB0 && m[1] === 123)'), 'all notes off on stop');
});
await t('a broken dropped file gives the friendly “needle skipped” note, and nothing breaks', async () => {
  await tab.ev(dropBytes('poem.mid', 'new TextEncoder().encode("Roses are red, this is not a song")'));
  const msg = await tab.ev(text('needle'));
  ok(/^The needle skipped: this isn't a MIDI file/.test(msg), msg);
  eq(await tab.ev(text('now-title')), 'Porch Light', 'the last good record stays on');
});
await t('a truncated record chosen with the file picker skips too, with the reason', async () => {
  await tab.ev(`(async () => {
    const b = new Uint8Array(await (await fetch('../midi-forge/tracks/lamp-bonk-waltz.mid')).arrayBuffer()).slice(0, 300);
    const dt = new DataTransfer(); dt.items.add(new File([b], 'chewed.mid'));
    const input = document.getElementById('file'); input.files = dt.files; input.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 150)); })()`);
  ok(/^The needle skipped: track 1 claims \d+ bytes but the record ends first/.test(await tab.ev(text('needle'))), await tab.ev(text('needle')));
});
await t('a good dropped record goes on the turntable and plays (the moths are already awake)', async () => {
  await tab.ev(dropBytes('my-own-song.mid', `new Uint8Array(await (await fetch('../midi-forge/tracks/lamp-bonk-waltz.mid')).arrayBuffer())`));
  eq(await tab.ev(text('now-title')), 'my-own-song');
  ok(/on the turntable/.test(await tab.ev(text('needle'))));
  await tab.until(`${S}.playing`);
  await tab.until(`${S}.started > 0 && ${S}.peak > 0.02`);
  await tab.click('#stop');
  eq(await tab.ev('window.__audioMade'), 1, 'still only one AudioContext');
  eq(tab.errors.length, 0, tab.errors.join(' | '));
});
await tab.close();

// ======== 2. no Web MIDI ========
tab = await openTab('index.html', SPIES + 'delete Navigator.prototype.requestMIDIAccess;');
await t('no Web MIDI: a kind note, the cable button rests, and the records still play', async () => {
  eq(await tab.ev(`${J}.engine.webmidi`), false);
  ok(/no Web MIDI, so no cables today/.test(await tab.ev(text('midi-status'))));
  eq(await tab.ev('document.getElementById("midi-connect").disabled'), true);
  await tab.click('.record[data-file="porch-light.mid"]');
  await tab.until(`${S}.playing && ${S}.peak > 0.05`);
  eq(tab.errors.length, 0, tab.errors.join(' | '));
});
await tab.close();

// ======== 3. no AudioWorklet ========
tab = await openTab('index.html', SPIES + 'delete window.AudioWorkletNode;');
await t('no AudioWorklet: a kind notice, never a sound, and the piano roll still plays the record silently', async () => {
  eq(await tab.ev(`${J}.engine.worklet`), false);
  ok(/no AudioWorklet/.test(await tab.ev(text('notice'))));
  await tab.click('.record[data-file="bin-day-march.mid"]');
  await tab.until(`${S}.playing`);
  const p0 = await tab.ev(`${S}.drawnPos`); await sleep(300);
  ok(await tab.ev(`${S}.drawnPos`) > p0, 'the roll moves');
  eq(await tab.ev('window.__audioMade'), 0);
  ok(/silently/.test(await tab.ev(text('status'))));
  eq(tab.errors.length, 0, tab.errors.join(' | '));
});
await tab.close();

console.log('\n' + (n - failed) + '/' + n + ' passed' + (failed ? ', ' + failed + ' fizzled' : '. The jukebox played to an empty, muted room.'));
await cleanup();
process.exit(failed ? 1 : 0);

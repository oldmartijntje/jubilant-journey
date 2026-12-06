// Pocket Moth in headless Chromium, over the DevTools protocol, pretending to be a phone.
// ALWAYS --mute-audio: the human's speakers are sacred.
// node projects/pocket-moth/test/browser.test.mjs
// Harness borrowed from projects/moth-jukebox/test/browser.test.mjs. A tiny in-process HTTP server serves only this
// project (not its tests). The browser profile lives in test/.chromium-profile-* (gitignored) and is deleted afterwards.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, existsSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, resolve, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const projects = resolve(here, '../..');
const bin = process.env.CHROMIUM || ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(existsSync);
if (!bin) { console.log('No Chromium found; skipping the browser tests. The moth stays in its pocket.'); process.exit(0); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

// --- a tiny static server: just the pocket moth ---
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(projects, path));
  const rel = file.slice(projects.length + 1);
  const okPath = rel.startsWith('pocket-moth' + sep) && !rel.includes(sep + 'test' + sep);
  if (!file.startsWith(projects + sep) || !okPath || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); return res.end('no'); }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/pocket-moth/';

// --- Chromium (muted!) ---
const prof = mkdtempSync(join(here, '.chromium-profile-'));
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(bin, ['--headless=new', '--mute-audio', '--no-sandbox', '--disable-gpu', '--no-first-run',
  '--autoplay-policy=user-gesture-required',
  '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--window-size=1100,900', 'about:blank'], { stdio: 'ignore' });
const exited = new Promise(r => chrome.once('exit', r));
const rmProf = () => { try { rmSync(prof, { recursive: true, force: true }); } catch {} };
process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch {} rmProf(); });
const cleanup = async () => { server.close(); try { chrome.kill('SIGTERM'); } catch {} await Promise.race([exited, sleep(3000)]); rmProf(); };

const http = 'http://127.0.0.1:' + port;
for (let i = 0; i < 100; i++) { try { await (await fetch(http + '/json/version')).json(); break; } catch {} await sleep(100); }

const PHONE = { width: 390, height: 844, deviceScaleFactor: 3, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } };

async function openTab({ prelude = '', phone = false } = {}) {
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
  if (phone) {
    await send('Emulation.setDeviceMetricsOverride', PHONE);
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' });
  }
  if (prelude) await send('Page.addScriptToEvaluateOnNewDocument', { source: prelude });
  const done = new Promise(ok => loads.push(ok));
  await send('Page.navigate', { url: base + 'index.html' });
  await done;
  for (let i = 0; i < 50 && !(await ev('!!(window.__pocket && window.__pocket.loaded)')); i++) await sleep(100);
  const until = async (expr, ms = 5000) => { for (let t0 = Date.now(); Date.now() - t0 < ms; await sleep(40)) if (await ev(expr)) return true; throw new Error('timed out waiting for ' + expr); };
  const center = async selector => ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  return {
    send, ev, errors, until, center,
    async click(selector) {
      const box = await center(selector);
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
        await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
      await sleep(80);
    },
    async tapAt(x, y) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      await sleep(30);
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(120);
    },
    async tap(selector) { const b = await center(selector); await this.tapAt(b.x, b.y); },
    async mouse(x, y) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); },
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

// counts AudioContexts (nothing may sound before a tap)
const SPY_AUDIO = `window.__audioMade = 0;
  { const RealAC = window.AudioContext; if (RealAC) window.AudioContext = class extends RealAC { constructor(...a) { super(...a); window.__audioMade++; } }; }`;
// a pretend vibration motor that writes down every pattern
const STUB_VIBRATE = `window.__vib = [];
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: p => { window.__vib.push(p); return true; } });`;
const NO_VIBRATE = `Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: undefined });
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined });`;
// a pretend wake lock, and a page visibility we control
const STUB_WAKELOCK = `window.__wl = { requests: [], releases: 0 };
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async type => {
    window.__wl.requests.push(type);
    const s = new EventTarget(); s.type = type; s.released = false;
    s.release = async () => { if (!s.released) { s.released = true; window.__wl.releases++; s.dispatchEvent(new Event('release')); } };
    return s; } } });
  window.__vis = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__vis });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__vis === 'hidden' });
  window.__setVis = v => { window.__vis = v; document.dispatchEvent(new Event('visibilitychange')); return v; };`;
const NO_WAKELOCK = `Object.defineProperty(Navigator.prototype, 'wakeLock', { configurable: true, value: undefined });`;
// an iPhone-ish permission prompt that always says yes, and counts how often it was asked
const IOS_PERMISSION = `window.__perm = 0;
  DeviceMotionEvent.requestPermission = async () => { window.__perm++; return 'granted'; };
  DeviceOrientationEvent.requestPermission = async () => { window.__perm++; return 'granted'; };`;

const S = 'window.__pocket.state', M = 'window.__pocket.state.moth';
const orient = (beta, gamma) => `window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: ${beta}, gamma: ${gamma} })), true`;
const motion = (x, y = 0, z = 0) => `window.dispatchEvent(new DeviceMotionEvent('devicemotion', { acceleration: { x: ${x}, y: ${y}, z: ${z} }, accelerationIncludingGravity: { x: ${x}, y: ${y}, z: ${z} + 9.81 }, interval: 16 })), true`;
const text = id => `document.getElementById(${JSON.stringify(id)}).textContent`;

console.log('Pocket Moth, in headless Chromium dressed as a phone (muted, as is the law)');

// ======== 1. an Android-ish phone: touch, sensors, a vibration motor and a wake lock ========
let tab = await openTab({ phone: true, prelude: SPY_AUDIO + STUB_VIBRATE + STUB_WAKELOCK });

await t('loads on a 390x844 phone without errors, with viewport-fit=cover and big touch targets', async () => {
  eq(await tab.ev('document.title'), 'Pocket Moth');
  ok(/viewport-fit=cover/.test(await tab.ev('document.querySelector("meta[name=viewport]").content')));
  eq(await tab.ev('innerWidth'), 390);
  eq(await tab.ev('navigator.maxTouchPoints > 0'), true, 'touch emulated');
  const small = await tab.ev(`[...document.querySelectorAll('.controls .btn, #wake')].map(b => { const r = b.getBoundingClientRect(); return [b.id, Math.round(r.width), Math.round(r.height)]; }).filter(([, w, h]) => w < 44 || h < 44)`);
  eq(small, [], 'buttons under 44px');
  eq(await tab.ev('document.documentElement.scrollWidth <= innerWidth'), true, 'no sideways scroll');
  const app = await tab.ev('(() => { const r = document.getElementById("app").getBoundingClientRect(); return [r.height, innerHeight]; })()');
  eq(app[0], app[1], 'the toy fills the screen');
  eq(await tab.ev(`${S}.orientation`), 'portrait');
  eq(tab.errors.length, 0, 'errors: ' + tab.errors.join(' | '));
});

await t('silence and stillness until a tap: no AudioContext, no buzz, no wake lock', async () => {
  await sleep(300);
  eq(await tab.ev('window.__audioMade'), 0);
  eq(await tab.ev('window.__vib.length'), 0);
  eq(await tab.ev('window.__wl.requests.length'), 0);
  eq(await tab.ev('window.__pocket.audio.made'), false);
});

await t('before any sensor speaks, the page says the finger stands in', async () => {
  eq(await tab.ev(`${S}.steer`), 'pointer');
  ok(/finger stands in/.test(await tab.ev(text('steer-note'))), await tab.ev(text('steer-note')));
});

await t('deviceorientation: tilting right sends the moth right, tilting left sends it left', async () => {
  await tab.ev(orient(35, 40));
  eq(await tab.ev(`${S}.sensorsLive`), true);
  eq(await tab.ev(`${S}.steer`), 'tilt');
  ok(/Tilt to steer/.test(await tab.ev(text('steer-note'))));
  ok((await tab.ev(`${S}.tilt.x`)) > 0.8, 'tilt.x');
  await sleep(1300); // the real animation loop
  const w = await tab.ev(`${S}.w`);
  ok((await tab.ev(`${M}.x`)) > w * 0.7, 'went right: ' + await tab.ev(`${M}.x`) + ' of ' + w);
  await tab.ev(orient(35, -40));
  await sleep(2200);
  ok((await tab.ev(`${M}.x`)) < w * 0.3, 'went left: ' + await tab.ev(`${M}.x`));
});

await t('DeviceOrientation.setDeviceOrientationOverride (a "real" sensor) tips the moth down the screen', async () => {
  const r = await tab.send('DeviceOrientation.setDeviceOrientationOverride', { alpha: 0, beta: 85, gamma: 0 });
  if (r.error) throw new Error('override refused: ' + r.error.message);
  await tab.until(`${S}.lastOrient && ${S}.lastOrient.beta > 80`, 3000);
  await sleep(2200);
  const h = await tab.ev(`${S}.h`);
  ok((await tab.ev(`${M}.y`)) > h * 0.7, 'fell down: ' + await tab.ev(`${M}.y`) + ' of ' + h);
  await tab.send('DeviceOrientation.clearDeviceOrientationOverride');
  await tab.ev(orient(35, 0)); // level again
});

await t('a tap wakes it: one AudioContext, master gain at most 0.08, and the wake button goes', async () => {
  await tab.tap('#wake');
  eq(await tab.ev('window.__audioMade'), 1);
  eq(await tab.ev(`${S}.armed`), true);
  eq(await tab.ev('document.getElementById("wake").hidden'), true);
  const a = await tab.ev('window.__pocket.audio');
  ok(a.gain > 0 && a.gain <= 0.08, 'gain ' + a.gain);
});

await t('a resting or walking phone is not a shake', async () => {
  const before = await tab.ev(`${S}.shakes`);
  for (const x of [0.3, 2, 5, 8]) { await tab.ev(motion(x)); await sleep(60); }
  eq(await tab.ev(`${S}.shakes`), before);
  eq(await tab.ev(`${S}.motionLive`), true, 'but the accelerometer is heard');
});

await t('shaking (devicemotion) flings the moth into the lamp: a bonk, and a short wing-buzz', async () => {
  const bonks = await tab.ev(`${S}.bonks`);
  await tab.ev(motion(25, 4, 3));
  eq(await tab.ev(`${S}.lastShakeSource`), 'phone');
  await tab.until(`${S}.bonks > ${bonks}`, 3000);
  eq(await tab.ev(text('bonks')), String(bonks + 1));
  await tab.until('window.__vib.length > 0', 1000);
  const pats = await tab.ev('window.__vib');
  eq(pats.at(-1), [18, 40, 22], 'the shake-bonk buzz');
  for (const p of pats) ok([].concat(p).filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0) <= 80, 'gentle: ' + JSON.stringify(p));
});

await t('the Buzz switch: off cancels and silences the motor; bonks still count', async () => {
  await tab.tap('#buzz');
  eq(await tab.ev(`${S}.buzzOn`), false);
  eq(await tab.ev('document.getElementById("buzz").getAttribute("aria-pressed")'), 'false');
  eq(await tab.ev('window.__vib.at(-1)'), 0, 'vibrate(0) cancels');
  const n0 = await tab.ev('window.__vib.length'), bonks = await tab.ev(`${S}.bonks`);
  await sleep(500); await tab.ev(motion(-30));
  await tab.until(`${S}.bonks > ${bonks}`, 3000);
  eq(await tab.ev('window.__vib.length'), n0, 'no buzz while off');
  await tab.tap('#buzz');
  eq(await tab.ev(`${S}.buzzOn`), true);
});

await t('mute takes the master gain to 0 and back', async () => {
  await tab.tap('#mute');
  eq(await tab.ev('window.__pocket.audio.gain'), 0);
  ok(/Muted/.test(await tab.ev(text('mute'))));
  await tab.tap('#mute');
  const gn = await tab.ev('window.__pocket.audio.gain');
  ok(gn > 0 && gn <= 0.08);
});

await t('temperament: keep shaking and the moth goes giddy, then sees stars', async () => {
  for (let i = 0; i < 8; i++) { await sleep(480); await tab.ev(motion(i % 2 ? 22 : -22)); }
  await sleep(300);
  eq(await tab.ev(text('mood')), 'seeing stars');
  eq(await tab.ev('document.getElementById("mood-wrap").dataset.mood'), 'seeing stars');
  ok((await tab.ev(`${S}.bonks`)) >= 6, 'bonked lots');
  // and time heals: fast-forward a minute and a half of peace
  await tab.ev('window.__pocket.advance(90)');
  eq(await tab.ev(text('mood')), 'calm');
});

await t('"Keep the lamp on": a screen wake lock, released when hidden, taken again on return, let go when off', async () => {
  await tab.tap('#keep');
  await tab.until(`${S}.wakeLockHeld`, 2000);
  eq(await tab.ev('window.__wl.requests'), ['screen']);
  eq(await tab.ev('document.getElementById("keep").getAttribute("aria-pressed")'), 'true');
  await tab.ev('window.__setVis("hidden")');
  await tab.until(`!${S}.wakeLockHeld`, 2000);
  eq(await tab.ev('window.__wl.releases'), 1);
  await tab.ev('window.__setVis("visible")');
  await tab.until(`${S}.wakeLockHeld`, 2000);
  eq(await tab.ev('window.__wl.requests'), ['screen', 'screen']);
  await tab.tap('#keep');
  eq(await tab.ev(`${S}.wakeLockHeld`), false);
  eq(await tab.ev('window.__wl.releases'), 2);
  await tab.ev('window.__setVis("hidden")'); await tab.ev('window.__setVis("visible")');
  await sleep(100);
  eq(await tab.ev('window.__wl.requests.length'), 2, 'switched off: no re-acquire on return');
});

await t('Lamp mode goes fullscreen (Fullscreen API) and comes back', async () => {
  await tab.tap('#lampmode');
  await tab.until(`${S}.lampMode`, 2000);
  eq(await tab.ev('document.fullscreenElement && document.fullscreenElement.id'), 'app');
  eq(await tab.ev('document.getElementById("app").classList.contains("lamp-mode")'), true);
  eq(await tab.ev('getComputedStyle(document.getElementById("mute")).display'), 'none', 'only the lamp, the moth and a couple of buttons');
  await tab.tap('#lampmode');
  await tab.until(`!${S}.lampMode`, 2000);
  eq(await tab.ev('document.fullscreenElement'), null);
});

await t('Bloop steals the lamp, the moth follows it, and tapping Bloop gets it back', async () => {
  const home = await tab.ev(`${S}.lampHome`), thefts = await tab.ev(`${S}.bloop.thefts`);
  await tab.until(`${S}.bloop.phase === "away"`, 4000); // he may have dropped by during the minute and a half of peace
  eq(await tab.ev('window.__pocket.summonBloop()'), 'sneaking');
  await tab.ev('window.__pocket.advance(1.7)');
  eq(await tab.ev(`${S}.bloop.phase`), 'carrying');
  ok(/stolen the lamp/.test(await tab.ev(text('toast'))));
  await tab.ev('window.__pocket.advance(4.5)');
  const lamp = await tab.ev(`${S}.lamp`);
  ok(Math.hypot(lamp.x - home.x, lamp.y - home.y) > 150, 'lamp carried off');
  const m = await tab.ev(M);
  ok(Math.hypot(m.x - lamp.x, m.y - lamp.y) < 200, 'the moth followed it');
  const b = await tab.ev(`(() => { const r = document.getElementById("stage").getBoundingClientRect(), b = ${S}.bloopAt; return { x: r.x + b.x, y: r.y + b.y }; })()`);
  await tab.tapAt(b.x, b.y);
  eq(await tab.ev(`${S}.bloop.phase`), 'returning');
  ok(/drops the lamp/.test(await tab.ev(text('toast'))));
  await tab.ev('window.__pocket.advance(2)');
  eq(await tab.ev(`${S}.bloop.phase`), 'away');
  eq(await tab.ev(`${S}.lamp`), home, 'lamp home');
  eq(await tab.ev(`${S}.bloop.thefts`), thefts + 1);
});

await t('turning the phone to landscape (Screen Orientation) moves the lamp', async () => {
  const before = await tab.ev(`${S}.lampHome`);
  await tab.send('Emulation.setDeviceMetricsOverride', { ...PHONE, width: 844, height: 390, screenOrientation: { type: 'landscapePrimary', angle: 90 } });
  await tab.until(`${S}.orientation === "landscape"`, 3000);
  eq(await tab.ev('screen.orientation.type'), 'landscape-primary');
  eq(await tab.ev(`${S}.screenAngle`), 90);
  const after = await tab.ev(`${S}.lampHome`), w = await tab.ev(`${S}.w`);
  ok(after.x > w * 0.6 && after.x !== before.x, 'lamp over on the right: ' + JSON.stringify(after));
  ok(/landscape \(90°\)/.test(await tab.ev(text('cap-orient'))));
  // tilt is rotated into the screen: in landscape, gamma is up/down
  await tab.ev(orient(0, -60));
  ok((await tab.ev(`${S}.tilt.y`)) > 0.5, 'gamma -60 at 90° rolls down the screen: ' + await tab.ev(`${S}.tilt.y`));
  await tab.send('Emulation.setDeviceMetricsOverride', PHONE);
  await tab.until(`${S}.orientation === "portrait"`, 3000);
});

await t('no errors on the phone', async () => eq(tab.errors.length, 0, tab.errors.join(' | ')));
await tab.close();

// ======== 2. an iPhone-ish phone: motion needs permission, asked only from the tap; no vibrate, no wake lock ========
tab = await openTab({ phone: true, prelude: SPY_AUDIO + IOS_PERMISSION + NO_VIBRATE + NO_WAKELOCK });
await t('iPhone: nobody asks for motion until the tap, then both permissions are asked at once', async () => {
  await sleep(200);
  eq(await tab.ev('window.__perm'), 0);
  eq(await tab.ev(`${S}.motionPermission`), 'needed');
  ok(/feel your phone tilt/.test(await tab.ev(text('wake-small'))));
  ok(/may ask first/.test(await tab.ev(text('cap-tilt'))));
  await tab.tap('#wake');
  await tab.until(`${S}.motionPermission === "granted"`, 2000);
  eq(await tab.ev('window.__perm'), 2);
  eq(await tab.ev('window.__audioMade'), 1);
});
await t('iPhone: no Vibration API, so the page says the buzz does nothing, and bonks still work', async () => {
  eq(await tab.ev('typeof navigator.vibrate'), 'undefined');
  ok(/no Vibration API/.test(await tab.ev(text('cap-buzz'))));
  const b = await tab.ev(`${S}.bonks`);
  await tab.tap('#shake');
  await tab.until(`${S}.bonks > ${b}`, 3000);
});
await t('iPhone: no wake lock, so the button is disabled and the page says so', async () => {
  eq(await tab.ev('document.getElementById("keep").disabled'), true);
  ok(/No Screen Wake Lock/.test(await tab.ev(text('cap-wake'))));
  eq(tab.errors.length, 0, tab.errors.join(' | '));
});
await tab.close();

// ======== 3. a desktop: no sensors, a mouse ========
tab = await openTab({ prelude: SPY_AUDIO + STUB_VIBRATE });
await t('desktop: the pointer stands in for the phone, and the page says so', async () => {
  eq(await tab.ev(`${S}.sensorsLive`), false);
  ok(/pointer stands in/.test(await tab.ev(text('steer-note'))), await tab.ev(text('steer-note')));
  ok(/pointer stands in/.test(await tab.ev(text('cap-tilt'))));
  ok(/desktops have no motor/.test(await tab.ev(text('cap-buzz'))));
});
await t('desktop: moving the pointer to the right tilts the moth right', async () => {
  const r = await tab.ev('(() => { const r = document.getElementById("stage").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()');
  await tab.mouse(r.x + r.w - 5, r.y + r.h / 2);
  await sleep(50);
  ok((await tab.ev(`${S}.tilt.x`)) > 0.9, 'tilt.x ' + await tab.ev(`${S}.tilt.x`));
  await sleep(1300);
  ok((await tab.ev(`${M}.x`)) > r.w * 0.7, 'went right');
  await tab.mouse(r.x + 5, r.y + r.h / 2);
  await sleep(2200);
  ok((await tab.ev(`${M}.x`)) < r.w * 0.3, 'went left');
});
await t('desktop: a fast side-to-side pointer wiggle is a shake, and so are the Shake! button and S', async () => {
  const r = await tab.ev('(() => { const r = document.getElementById("stage").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()');
  let s = await tab.ev(`${S}.shakes`), b = await tab.ev(`${S}.bonks`);
  for (let i = 0; i < 8; i++) { await tab.mouse(r.x + r.w / 2 + (i % 2 ? 150 : -150), r.y + r.h / 2); await sleep(25); }
  ok((await tab.ev(`${S}.shakes`)) > s, 'wiggle shook');
  eq(await tab.ev(`${S}.lastShakeSource`), 'wiggle');
  await tab.until(`${S}.bonks > ${b}`, 3000);
  for (const press of [() => tab.click('#shake'), () => tab.key('s', 'KeyS', 83)]) {
    s = await tab.ev(`${S}.shakes`); b = await tab.ev(`${S}.bonks`);
    await press();
    eq(await tab.ev(`${S}.shakes`), s + 1);
    await tab.until(`${S}.bonks > ${b}`, 3000);
  }
});
await t('desktop: bonks before the first tap make no sound and no buzz', async () => {
  eq(await tab.ev('window.__audioMade'), 0);
  eq(await tab.ev('window.__vib.length'), 0);
  eq(tab.errors.length, 0, tab.errors.join(' | '));
});
await tab.close();

await cleanup();
console.log(`\n${n - failed}/${n} browser checks passed` + (failed ? ` (${failed} fizzled)` : ', the moth fits in a pocket'));
process.exit(failed ? 1 : 0);

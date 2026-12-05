// The Colour Organ in headless Chromium, over the DevTools protocol.
// ALWAYS --mute-audio: the human's speakers are sacred.
// node projects/colour-organ/test/browser.test.mjs
// Pages are served by a tiny in-process HTTP server (prerendering needs http, not file://).
// The browser profile lives in test/.chromium-profile-* (gitignored) and is deleted afterwards.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname, resolve, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const bin = process.env.CHROMIUM || ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(existsSync);
if (!bin) { console.log('No Chromium found; skipping the browser tests. The organ stays silent.'); process.exit(0); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

// --- a tiny static server for the project folder only ---
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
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

// one fresh tab per scenario, so session histories don't mix
async function openTab(path, prelude) {
  const target = await (await fetch(http + '/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const pending = new Map(); const errors = []; const loads = []; const events = [];
  ws.onmessage = m => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map(a => a.value).join(' '));
    if (msg.method === 'Page.loadEventFired') loads.splice(0).forEach(f => f());
    if (msg.method && msg.method.startsWith('Preload.')) events.push(msg);
  };
  const send = (method, params = {}) => new Promise(ok => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.error) throw new Error(r.error.message);
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result.result.value;
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.setPrerenderingAllowed', { isAllowed: true }); // please (Chromium may still say no while DevTools is attached)
  if (prelude) await send('Page.addScriptToEvaluateOnNewDocument', { source: prelude });
  const done = new Promise(ok => loads.push(ok));
  await send('Page.navigate', { url: base + path });
  await done;
  const tab = {
    send, ev, errors, events, ws,
    async click(selector) {
      const box = await ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
        await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
      await sleep(80);
    },
    async hover(selector) {
      const box = await ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
    },
    async key(key, code, keyCode) {
      const text = key.length === 1 ? key : undefined;
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, text });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
      await sleep(80);
    },
    // the browser's own Back/Forward buttons, as near as the protocol gets
    async history(delta) {
      const h = (await send('Page.getNavigationHistory')).result;
      await send('Page.navigateToHistoryEntry', { entryId: h.entries[h.currentIndex + delta].id });
      await sleep(150);
    },
    lastPlayed: () => ev('(() => { const p = window.__organ.played.filter(x => x.hex); return p[p.length - 1] || null; })()'),
    strip: () => ev('[...document.querySelectorAll("#strip .swatch")].map(b => ({ hex: b.dataset.hex, here: b.classList.contains("here"), future: b.classList.contains("future") }))'),
    close: () => fetch(http + '/json/close/' + target.id).catch(() => {}),
  };
  return tab;
}

let n = 0, failed = 0;
async function t(name, fn) {
  n++;
  try { await fn(); console.log('  bonk  ' + name); }
  catch (e) { failed++; console.log('  FIZZ  ' + name + '\n        ' + String(e.message || e)); }
}
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((what || '') + ' expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a)); };
const ok = (c, what) => { if (!c) throw new Error(what || 'not ok'); };

// counts AudioContexts and records showPicker calls (without opening a real popup in headless)
const SPIES = `window.__audioMade = 0;
  { const RealAC = window.AudioContext; window.AudioContext = class extends RealAC { constructor(...a) { super(...a); window.__audioMade++; window.__lastCtx = this; } }; }
  window.__pickerCalls = [];
  if (HTMLInputElement.prototype.showPicker) HTMLInputElement.prototype.showPicker = function () { window.__pickerCalls.push('showPicker:' + this.type); };`;

console.log('The Colour Organ, in headless Chromium (muted, as is the law)');

// ======== 1. a modern Chromium: Navigation API, URLPattern, showPicker ========
let tab = await openTab('index.html', SPIES);
await t('the organ loads without errors, and uses the modern engines', async () => {
  eq(await tab.ev('document.title'), 'The Colour Organ');
  eq(await tab.ev('window.__organ.engine'), { history: 'Navigation API', routes: 'URLPattern', picker: 'showPicker()', speculation: true });
  eq(tab.errors.length, 0, 'errors: ' + tab.errors.join(' | '));
});
await t('speculation rules: valid JSON, prerendering the concert hall', async () => {
  const rules = await tab.ev('JSON.parse(document.querySelector("script[type=speculationrules]").textContent)');
  ok(rules.prerender && rules.prerender.length, 'a prerender rule');
  ok(/hall\.html/.test(JSON.stringify(rules.prerender[0].where)), 'about the hall');
  ok(await tab.ev('HTMLScriptElement.supports("speculationrules")'));
});
await t('a datalist of silly swatches, wired to the colour input', async () => {
  eq(await tab.ev('document.getElementById("colour").list.id'), 'swatches');
  const labels = await tab.ev('[...document.querySelectorAll("#swatches option")].map(o => o.label)');
  eq(labels.length, 9); ok(labels.includes('Kale (Refused)'), labels.join(', '));
});
await t('sound is off until the first click: no AudioContext yet, the organ says it is asleep', async () => {
  eq(await tab.ev('window.__audioMade'), 0);
  ok(/asleep/.test(await tab.ev('document.getElementById("now-playing").textContent')));
  eq(await tab.strip(), [], 'no notes yet');
});
await t('tab order: the big key, the colour well, then the preset keys in order (no positive tabindex)', async () => {
  eq(await tab.ev('[...document.querySelectorAll("[tabindex]")].filter(e => e.tabIndex > 0).length'), 0);
  const order = [];
  for (let i = 0; i < 4; i++) { await tab.key('Tab', 'Tab', 9); order.push(await tab.ev('document.activeElement.id || document.activeElement.dataset.hex')); }
  eq(order, ['pick', 'colour', 'ff6b35', 'ffd23f']);
  await tab.ev('document.activeElement.blur()');
});
await t('the first click wakes the organ (one gentle AudioContext) and plays a note into history', async () => {
  await tab.click('.preset[data-hex="ff6b35"]');
  eq(await tab.ev('window.__audioMade'), 1);
  ok(await tab.ev('window.__organ.awake'));
  const p = await tab.lastPlayed();
  eq([p.hex, p.name, p.why, p.sounded], ['ff6b35', 'C4', 'played', true]);
  eq(await tab.ev('location.hash'), '#/note/ff6b35');
  eq(await tab.ev('navigation.entries().length'), 2);
});
await t('the master gain is gentle (at most 0.25, starting at 0.06)', async () => {
  // the slider itself tops out at the cap
  eq(await tab.ev('document.getElementById("volume").max'), '0.25');
  eq(await tab.ev('document.getElementById("volume").value'), '0.06');
});
await t('keyboard shortcuts 2 and 3 play presets, each a new navigation entry and swatch', async () => {
  await tab.key('2', 'Digit2', 50);
  await tab.key('3', 'Digit3', 51);
  eq(await tab.ev('location.hash'), '#/note/3bceac');
  eq(await tab.ev('navigation.entries().length'), 4);
  eq((await tab.strip()).map(s => s.hex), ['ff6b35', 'ffd23f', '3bceac']);
  eq((await tab.strip()).map(s => s.here), [false, false, true]);
});
await t('the same colour twice is still two notes (#/note/3bceac/2)', async () => {
  await tab.key('3', 'Digit3', 51);
  eq(await tab.ev('location.hash'), '#/note/3bceac/2');
  eq((await tab.strip()).length, 4);
});
await t('Space opens the picker with showPicker(), and choosing a colour plays it', async () => {
  // (Space on a focused key presses that key, like any button; on the page itself it opens the picker)
  await tab.ev('document.activeElement.blur()');
  await tab.key(' ', 'Space', 32);
  eq(await tab.ev('window.__pickerCalls'), ['showPicker:color']);
  eq(await tab.ev('window.__organ.pickerVia'), 'showPicker');
  await tab.ev('(() => { const i = document.getElementById("colour"); i.value = "#00ff00"; i.dispatchEvent(new Event("change", { bubbles: true })); })()');
  await sleep(100);
  eq((await tab.lastPlayed()).hex, '00ff00');
  eq((await tab.strip()).map(s => s.hex), ['ff6b35', 'ffd23f', '3bceac', '3bceac', '00ff00']);
});
await t('the big key opens the picker too', async () => {
  await tab.click('#pick');
  eq((await tab.ev('window.__pickerCalls')).length, 2);
});
await t('the browser Back button plays the song backwards, one note at a time', async () => {
  const heard = [];
  for (let i = 0; i < 3; i++) { await tab.history(-1); const p = await tab.lastPlayed(); heard.push(p.hex + ' ' + p.why); }
  eq(heard, ['3bceac backwards', '3bceac backwards', 'ffd23f backwards']);
});
await t('the strip shows where we are, and greys out the future', async () => {
  const s = await tab.strip();
  eq(s.map(x => x.here), [false, true, false, false, false]);
  eq(s.map(x => x.future), [false, false, true, true, true]);
});
await t('Forward replays it', async () => {
  await tab.history(1);
  const p = await tab.lastPlayed();
  eq([p.hex, p.why], ['3bceac', 'forwards']);
});
await t('the on-page [ and ] keys go back and forward too', async () => {
  await tab.key('[', 'BracketLeft', 219);
  await sleep(100);
  eq([(await tab.lastPlayed()).hex, (await tab.lastPlayed()).why], ['ffd23f', 'backwards']);
  await tab.key(']', 'BracketRight', 221);
  await sleep(100);
  eq((await tab.lastPlayed()).why, 'forwards');
});
await t('clicking a swatch traverses there (navigation.traverseTo)', async () => {
  await tab.click('#strip li:nth-child(5) .swatch');
  await sleep(100);
  eq((await tab.lastPlayed()).hex, '00ff00');
  eq((await tab.strip()).map(x => x.here).indexOf(true), 4);
});
await t('Back all the way to the start: silence, then a new note replaces the old future', async () => {
  for (let i = 0; i < 5; i++) await tab.history(-1);
  ok(/silence before the song/.test(await tab.ev('document.getElementById("now-playing").textContent')));
  await tab.key('5', 'Digit5', 53);
  eq((await tab.strip()).map(s => s.hex), ['ee4266'], 'the old song is forgotten, like the swan');
});
await t('a typed #/note/ URL is played too', async () => {
  await tab.ev('location.hash = "#/note/c8c8ff"');
  await sleep(120);
  eq((await tab.lastPlayed()).hex, 'c8c8ff');
});
await t('black is a rest, and it goes in the song', async () => {
  await tab.key('9', 'Digit9', 57);
  const p = await tab.lastPlayed();
  eq([p.hex, p.name, p.sounded], ['000000', 'rest', false]);
});
await t('the concert hall link carries the song', async () => {
  eq(await tab.ev('new URL(document.getElementById("hall-link").href).search'), '?song=ee4266-c8c8ff-000000');
});
await t('mute: notes still go in history but make no sound', async () => {
  await tab.key('m', 'KeyM', 77);
  eq(await tab.ev('document.getElementById("mute").getAttribute("aria-pressed")'), 'true');
  await tab.key('1', 'Digit1', 49);
  eq((await tab.lastPlayed()).sounded, false);
  await tab.click('#mute');
  await tab.key('2', 'Digit2', 50);
  eq((await tab.lastPlayed()).sounded, true);
});
await t('no page errors along the way, and still just one AudioContext', async () => {
  eq(tab.errors.length, 0, tab.errors.join(' | '));
  eq(await tab.ev('window.__audioMade'), 1);
});

await tab.close();

// ======== 1b. prerendering for real, in a clean tab with nothing injected ========
tab = await openTab('index.html');
// prerendering for real: hover the hall link (moderate eagerness), then click it
let prerenderNote = '';
await t('the concert hall opens from the link, and reports whether it was prerendered', async () => {
  await tab.send('Preload.enable').catch(() => {});
  for (const k of ['1', '2']) await tab.key(k, 'Digit' + k, 48 + +k);
  await tab.hover('#hall-link');
  await sleep(1500);
  await tab.click('#hall-link');
  let path = '';
  for (let i = 0; i < 50 && !path.endsWith('hall.html'); i++) { await sleep(100); try { path = await tab.ev('location.pathname'); } catch {} }
  eq(path, '/hall.html');
  await sleep(100);
  const h = await tab.ev('window.__hall');
  eq(h.song, ['ff6b35', 'ffd23f']);
  const said = await tab.ev('document.getElementById("prerender-report").dataset.prerendered');
  eq(said, h.wasPrerendered ? 'yes' : 'no');
  const statuses = tab.events.filter(e => e.method === 'Preload.prerenderStatusUpdated').map(e => e.params.status + (e.params.prerenderStatus ? ':' + e.params.prerenderStatus : ''));
  const attempts = tab.events.filter(e => e.method === 'Preload.prerenderStatusUpdated' && /hall\.html\?song=ff6b35-ffd23f$/.test(e.params.key?.url || ''));
  ok(h.wasPrerendered || attempts.length, 'hovering the link should at least make the speculation rules try to prerender the hall');
  prerenderNote = h.wasPrerendered ? 'prerendered for real (the orchestra warmed up silently)' : 'not prerendered by this Chromium [' + statuses.join(', ') + ']';
  console.log('        (' + prerenderNote + ')');
});
await tab.close();

// ======== 2. an older browser: no Navigation API, no URLPattern, no showPicker ========
const OLD = `try { delete Window.prototype.navigation; } catch (e) {}
  try { Object.defineProperty(window, 'navigation', { value: undefined, configurable: true }); } catch (e) {}
  try { delete window.URLPattern; } catch (e) {}
  try { delete HTMLInputElement.prototype.showPicker; } catch (e) {}
  window.__clicks = [];
  { const realClick = HTMLElement.prototype.click; HTMLElement.prototype.click = function () { if (this.type === 'color') { window.__clicks.push('click:color'); return; } return realClick.call(this); }; }`;
tab = await openTab('index.html', OLD + SPIES);
await t('fallbacks: the page loads without errors on history.pushState, a regex and click()', async () => {
  eq(await tab.ev('[typeof window.navigation, typeof window.URLPattern, typeof HTMLInputElement.prototype.showPicker]'), ['undefined', 'undefined', 'undefined']);
  eq(await tab.ev('window.__organ.engine.history'), 'history.pushState + popstate/hashchange');
  eq(await tab.ev('window.__organ.engine.routes'), 'regex');
  eq(await tab.ev('window.__organ.engine.picker'), 'click() fallback');
  eq(tab.errors.length, 0, tab.errors.join(' | '));
});
await t('fallbacks: notes still become history entries and swatches', async () => {
  const before = await tab.ev('history.length');
  await tab.click('.preset[data-hex="ff6b35"]');
  await tab.key('2', 'Digit2', 50);
  await tab.key('3', 'Digit3', 51);
  eq(await tab.ev('history.length'), before + 3);
  eq(await tab.ev('location.hash'), '#/note/3bceac');
  eq((await tab.strip()).map(s => s.hex), ['ff6b35', 'ffd23f', '3bceac']);
  eq(await tab.ev('window.__audioMade'), 1);
});
await t('fallbacks: Back plays backwards (popstate), Forward replays', async () => {
  await tab.history(-1);
  eq([(await tab.lastPlayed()).hex, (await tab.lastPlayed()).why], ['ffd23f', 'backwards']);
  await tab.history(-1);
  eq((await tab.lastPlayed()).hex, 'ff6b35');
  eq((await tab.strip()).map(s => s.future), [false, true, true]);
  await tab.history(1);
  eq([(await tab.lastPlayed()).hex, (await tab.lastPlayed()).why], ['ffd23f', 'forwards']);
});
await t('fallbacks: Space opens the picker with click()', async () => {
  await tab.ev('document.activeElement.blur()');
  await tab.key(' ', 'Space', 32);
  eq(await tab.ev('window.__clicks'), ['click:color']);
  eq(await tab.ev('window.__organ.pickerVia'), 'click');
});
await t('fallbacks: a typed hash (hashchange) joins the song, replacing the future', async () => {
  await tab.ev('location.hash = "#/note/5e60ce"');
  await sleep(150);
  eq((await tab.lastPlayed()).why, 'typed');
  eq((await tab.strip()).map(s => s.hex), ['ff6b35', 'ffd23f', '5e60ce']);
  await tab.history(-1);
  eq((await tab.lastPlayed()).hex, 'ffd23f', 'and Back still works after typing');
});
await t('fallbacks: no errors', () => eq(tab.errors.length, 0, tab.errors.join(' | ')));
await tab.close();

// ======== 3. the concert hall ========
tab = await openTab('hall.html?song=ff0000-00ff00-0000ff-kale', SPIES);
await t('hall: shows the shared song (junk dropped) and admits it was not prerendered', async () => {
  eq(await tab.ev('window.__hall.song'), ['ff0000', '00ff00', '0000ff']);
  eq(await tab.ev('document.querySelectorAll("#strip .swatch").length'), 3);
  eq(await tab.ev('document.getElementById("prerender-report").dataset.prerendered'), 'no');
  ok(/out of breath/.test(await tab.ev('document.getElementById("prerender-report").textContent')));
  eq(await tab.ev('window.__audioMade'), 0, 'no sound before the baton');
});
await t('hall: raising the baton plays the song', async () => {
  await tab.click('#baton');
  eq(await tab.ev('window.__hall.played'), 1);
  eq(await tab.ev('window.__audioMade'), 1);
  ok(/plays 3 notes/.test(await tab.ev('document.getElementById("status").textContent')));
  eq(tab.errors.length, 0, tab.errors.join(' | '));
});
await tab.close();

const FAKE_PRERENDER = `{ let pr = true; Object.defineProperty(Document.prototype, 'prerendering', { get() { return pr; }, configurable: true });
  window.__activate = () => { pr = false; document.dispatchEvent(new Event('prerenderingchange')); }; }`;
tab = await openTab('hall.html?song=ffd23f-3bceac', FAKE_PRERENDER + SPIES);
await t('hall, pretend-prerendered: the orchestra warms up silently and refuses to play', async () => {
  ok(/warming up silently/.test(await tab.ev('document.getElementById("prerender-report").textContent')));
  ok(/warming up silently/.test(await tab.ev('document.title')));
  await tab.ev('document.getElementById("baton").click()');
  eq(await tab.ev('window.__audioMade'), 0);
  eq(await tab.ev('window.__hall.played'), 0);
});
await t('hall, activated: prerenderingchange says it was prerendered, and now it plays', async () => {
  await tab.ev('window.__activate()');
  eq(await tab.ev('document.getElementById("prerender-report").dataset.prerendered'), 'yes');
  ok(/was warming up silently before you arrived/.test(await tab.ev('document.getElementById("prerender-report").textContent')));
  eq(await tab.ev('document.title'), 'The Concert Hall');
  await tab.click('#baton');
  eq(await tab.ev('window.__hall.played'), 1);
  eq(tab.errors.length, 0, tab.errors.join(' | '));
});
await tab.close();

console.log('\n' + (n - failed) + '/' + n + ' passed' + (failed ? ', ' + failed + ' fizzled' : '. The organ played, silently, to an audience of zero.'));
await cleanup();
process.exit(failed ? 1 : 0);

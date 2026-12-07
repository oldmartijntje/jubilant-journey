// The Museum Passport in muted headless Chromium (ALWAYS --mute-audio).
// node projects/museum-passport/test/passport.test.mjs      PDFs land in test/out/ (gitignored)
// 1. DOM: stamping, localStorage, double-stamp refusal, Gerald, page 7, nothing clipped in print layout.
// 2. PDF via CDP Page.printToPDF (A6 and A5), then the plain CLI --print-to-pdf: page count + MediaBox.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readPdf } from './pdf.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const out = join(here, 'out');
mkdirSync(out, { recursive: true });
const bin = process.env.CHROMIUM || ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(existsSync);
if (!bin) { console.log('No Chromium found; the front desk is closed.'); process.exit(0); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (cond, what) => { if (cond) { pass++; console.log('  ok  ' + what); } else { fail++; console.log('  FAIL ' + what); } };

// expected booklet, worked out independently from wings.json
const wings = JSON.parse(readFileSync(join(root, 'wings.json'), 'utf8')).wings;
const visaPages = wings.reduce((n, w) => n + Math.max(1, Math.ceil(w.rooms.length / 12)), 0);
let expected = 2 + visaPages + 1;           // cover, holder, visas, stamp sheet
while ((expected + 1) % 4) expected++;      // observations pages
expected++;                                  // back cover
const MM = 72 / 25.4;
const SIZES = { a6: [105 * MM, 148 * MM], a5: [148 * MM, 210 * MM] };
const url = pathToFileURL(join(root, 'index.html')).href;

const prof = mkdtempSync(join(here, '.chromium-profile-'));
const port = 9800 + Math.floor(Math.random() * 400);
const chrome = spawn(bin, ['--headless=new', '--mute-audio', '--no-sandbox', '--disable-gpu', '--no-first-run',
  '--remote-debugging-port=' + port, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
const rmProf = () => { try { rmSync(prof, { recursive: true, force: true }); } catch {} };
process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch {} rmProf(); });
const http = 'http://127.0.0.1:' + port;
for (let i = 0; i < 100; i++) { try { await (await fetch(http + '/json/version')).json(); break; } catch {} await sleep(100); }

async function openTab(href) {
  const target = await (await fetch(http + '/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((y, n) => { ws.onopen = y; ws.onerror = n; });
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = m => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(msg.params.entry.text);
  };
  const send = (method, params = {}) => new Promise(y => { const i = ++id; pending.set(i, y); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result.result.value;
  };
  const go = async u => {
    await send('Page.navigate', { url: u });
    for (let i = 0; i < 80 && !(await ev('!!window.__passport?.ready').catch(() => false)); i++) await sleep(100);
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await go(href);
  return { send, ev, go, errors, close: () => ws.close() };
}

// ---------------------------------------------------------------- 1. the DOM
console.log('Front desk (DOM):');
const t = await openTab(url);
await t.ev(`localStorage.clear()`);
await t.go(url);
ok(await t.ev(`__passport.galleries`) === wings.reduce((n, w) => n + w.rooms.length, 0), 'every gallery from the floor plan has a visa box');
ok(await t.ev(`document.querySelectorAll('.page').length`) === expected, `booklet lays out ${expected} pages`);
ok(await t.ev(`document.querySelector('.page.cover').textContent.includes('PASSPORT') && document.querySelector('.page.cover').textContent.includes('The Sandbox Museum of Questionable Software')`), 'cover says PASSPORT · The Sandbox Museum of Questionable Software');
ok(await t.ev(`document.querySelectorAll('.page')[6].matches('.bitten') && getComputedStyle(document.querySelectorAll('.page')[6]).page === 'bitten'`), 'page 7 is bitten and on the named page "bitten"');
ok(await t.ev(`(() => { const r = document.querySelectorAll('.page')[6].querySelector('.rule'); return !r.textContent.includes(';') && !!r.querySelector('.bite'); })()`), 'page 7 has lost its semicolon to Bloop');
ok(await t.ev(`[...document.querySelectorAll('.page')].filter((p, i) => i !== 6).every(p => !p.querySelector('.rule') || p.querySelector('.rule').textContent.includes(';'))`), 'every other visa page keeps its semicolon');
ok(await t.ev(`getComputedStyle(document.querySelector('.page.visa')).page.startsWith('wing-')`), 'visa pages use per-wing named pages');

// stamping by clicking the gallery's box
const name = 'seed-catalogue';
await t.ev(`document.querySelector('.slot[data-gallery="${name}"] .hit').click()`);
ok(await t.ev(`!!document.querySelector('.slot[data-gallery="${name}"] .stamp svg')`), 'clicking a gallery puts a rubber stamp in its box');
const rec = await t.ev(`JSON.parse(localStorage.getItem('museum-passport:stamps'))['${name}']`);
ok(rec && Math.abs(rec.rot) <= 18 && rec.ink && rec.date, 'the stamp (rotation, ink, date) is saved in localStorage');
ok(await t.ev(`getComputedStyle(document.querySelector('.slot[data-gallery="${name}"] .stamp svg')).filter.includes('ink')`), 'the stamp is inked through the smudge filter');
ok(await t.ev(`document.querySelector('.slot[data-gallery="${name}"] .stamp').style.getPropertyValue('--rot') === '${rec.rot}deg'`), 'the stamp sits at its saved angle');
await t.ev(`document.querySelector('.slot[data-gallery="${name}"] .hit').click()`);
ok(await t.ev(`document.querySelectorAll('.slot[data-gallery="${name}"] > .stamp').length`) === 1, 'stamping twice gives one stamp, not two');
await t.ev(`document.querySelector('.slot[data-gallery="quack"] .hit').click()`);
ok(await t.ev(`document.getElementById('tally').textContent.startsWith('2 of')`), 'tally counts 2 stamps');
await t.go(url);
ok(await t.ev(`!!document.querySelector('.slot[data-gallery="${name}"] .stamp') && !!document.querySelector('.slot[data-gallery="quack"] .stamp')`), 'stamps survive a reload');
ok(await t.ev(`document.querySelector('.slot[data-gallery="${name}"] .stamp').style.getPropertyValue('--rot') === '${rec.rot}deg'`), '... at the same angle');

// the holder, and Gerald
await t.ev(`(() => { const n = document.getElementById('h-name'); n.value = 'Dusty Moth'; n.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('input[value="not honk"]').click(); })()`);
ok(await t.ev(`document.getElementById('h-mrz').textContent.startsWith('P<SBXMOTH<<DUSTY') && document.getElementById('h-mrz').textContent.includes('NOT<HONK')`), 'holder details fill the machine-readable zone');
ok(await t.ev(`JSON.parse(localStorage.getItem('museum-passport:holder')).honk === 'not honk'`), 'holder details are remembered');
ok(await t.ev(`document.getElementById('gerald').textContent.includes('permanently denied') && !!document.querySelector('#gerald .stamp')`), "Gerald's visa is permanently denied on the stamp sheet");
await t.ev(`(() => { const n = document.getElementById('h-name'); n.value = 'Gerald'; n.dispatchEvent(new Event('input', { bubbles: true })); })()`);
await t.ev(`document.querySelector('.slot[data-gallery="goose-ministry"] .hit').click()`);
ok(await t.ev(`!document.querySelector('.slot[data-gallery="goose-ministry"] .stamp') && document.querySelector('.holder').classList.contains('is-gerald')`), 'a passport held by Gerald cannot be stamped');
await t.ev(`(() => { const n = document.getElementById('h-name'); n.value = 'Dusty Moth'; n.dispatchEvent(new Event('input', { bubbles: true })); })()`);

// nothing overflows its page in the print layout (overflow would be clipped)
for (const size of ['a6', 'a5']) {
  await t.go(url + '?size=' + size);
  await t.send('Emulation.setEmulatedMedia', { media: 'print', features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  // emulated print media lays out at the viewport width, so pin each page to its real content width first
  await t.ev(`document.head.insertAdjacentHTML('beforeend', '<style>.page { width: calc(var(--pw) - var(--mi) - var(--mo)) !important } .page.cover, .page.back { width: var(--pw) !important }</style>')`);
  const over = await t.ev(`[...document.querySelectorAll('.page')].flatMap((p, i) => {
    const pr = p.getBoundingClientRect();
    return [...p.querySelectorAll('h2,.sub,.rule,.slot,.mrz,.signature,.rubber,.gerald,.count,.field,.barcode,p')].filter(e => {
      const r = e.getBoundingClientRect(); return r.height && (r.bottom > pr.bottom + 0.5 || r.right > pr.right + 0.5);
    }).map(e => (i + 1) + ':' + e.className);
  })`);
  ok(over.length === 0, `${size}: nothing spills off its page in print layout${over.length ? ' (' + over.slice(0, 5).join(', ') + ')' : ''}`);
  await t.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
}
ok(t.errors.length === 0, 'no console errors' + (t.errors.length ? ': ' + t.errors.join(' | ') : ''));

// ---------------------------------------------------------------- 2. print it
console.log('Printing (CDP Page.printToPDF):');
for (const size of ['a6', 'a5']) {
  await t.go(url + '?size=' + size);
  const r = await t.send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false });
  const file = join(out, `passport-${size}.pdf`);
  writeFileSync(file, Buffer.from(r.result.data, 'base64'));
  const pdf = readPdf(readFileSync(file));
  ok(pdf.pages.length === expected, `${size}: PDF has ${pdf.pages.length} pages (want ${expected})`);
  const [w, h] = SIZES[size];
  const bad = pdf.pages.filter(([, , pw, ph]) => Math.abs(pw - w) > 1 || Math.abs(ph - h) > 1);
  ok(bad.length === 0, `${size}: every MediaBox is ${w.toFixed(1)} x ${h.toFixed(1)} pt` + (bad.length ? ` (got ${bad[0].map(n => n.toFixed(1)).join(' ')})` : ''));
}
t.close();

console.log('Printing (plain --print-to-pdf):');
{
  const file = join(out, 'passport-cli.pdf');
  const prof2 = mkdtempSync(join(here, '.chromium-profile-'));
  try {
    execFileSync(bin, ['--headless=new', '--mute-audio', '--no-sandbox', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof2,
      '--no-pdf-header-footer', '--virtual-time-budget=3000', '--print-to-pdf=' + file, url], { stdio: 'ignore', timeout: 60000 });
  } finally { rmSync(prof2, { recursive: true, force: true }); }
  const pdf = readPdf(readFileSync(file));
  ok(pdf.pages.length === expected, `cli: PDF has ${pdf.pages.length} pages (want ${expected})`);
  ok(pdf.pages.every(([, , pw, ph]) => Math.abs(pw - SIZES.a6[0]) < 1 && Math.abs(ph - SIZES.a6[1]) < 1), 'cli: pages are A6');
}

const gone = new Promise(r => chrome.once('exit', r));
chrome.kill('SIGTERM');
await Promise.race([gone, sleep(3000)]);
rmProf();
console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);

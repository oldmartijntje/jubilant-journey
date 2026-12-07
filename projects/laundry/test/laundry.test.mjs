// The Museum Laundry in muted headless Chromium (ALWAYS --mute-audio: the human's speakers are sacred).
// node projects/laundry/test/laundry.test.mjs
// Runs every basket through every cycle twice: once with the browser's own setHTML (if it has one), once with
// setHTML taken away so Bloop has to hand-wash. Nothing dangerous may come out of the dryer either way.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, existsSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, resolve, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const bin = process.env.CHROMIUM || ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(existsSync);
if (!bin) { console.log('No Chromium found; the laundry stays in the basket.'); process.exit(0); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

const TYPES = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript' };
const server = createServer((req, res) => {
  const file = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!file.startsWith(root + sep) || file.includes(sep + 'test' + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); return res.end('no'); }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/';

const prof = mkdtempSync(join(here, '.chromium-profile-'));
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(bin, ['--headless=new', '--mute-audio', '--no-sandbox', '--disable-gpu', '--no-first-run',
  '--remote-debugging-port=' + port, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
const exited = new Promise(r => chrome.once('exit', r));
const rmProf = () => { try { rmSync(prof, { recursive: true, force: true }); } catch {} };
process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch {} rmProf(); });
const http = 'http://127.0.0.1:' + port;
for (let i = 0; i < 100; i++) { try { await (await fetch(http + '/json/version')).json(); break; } catch {} await sleep(100); }

async function openTab(prelude = '') {
  const target = await (await fetch(http + '/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const pending = new Map(); const errors = []; const dialogs = [];
  ws.onmessage = m => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === 'Page.javascriptDialogOpening') { dialogs.push(msg.params.message); send('Page.handleJavaScriptDialog', { accept: true }); }
  };
  const send = (method, params = {}) => new Promise(ok => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result.result.value;
  };
  await send('Page.enable'); await send('Runtime.enable');
  if (prelude) await send('Page.addScriptToEvaluateOnNewDocument', { source: prelude });
  await send('Page.navigate', { url: base + 'index.html' });
  for (let i = 0; i < 80 && !(await ev('!!window.__laundry?.ready').catch(() => false)); i++) await sleep(100);
  return { ev, errors, dialogs, close: () => fetch(http + '/json/close/' + target.id).catch(() => {}) };
}

let n = 0, failed = 0;
async function t(name, fn) { n++; try { await fn(); console.log('  clean  ' + name); } catch (e) { failed++; console.log('  STAIN  ' + name + '\n         ' + (e.message || e)); } }
const ok = (c, what) => { if (!c) throw new Error(what || 'not ok'); };

// Runs inside the page: wash every basket on every cycle and report what's left.
const SWEEP = `(async () => {
  const { BASKETS, CYCLES } = await import('./laundry.mjs');
  const out = [];
  for (const b of Object.keys(BASKETS)) for (const c of Object.keys(CYCLES)) {
    const r = window.__laundry.wash(BASKETS[b], c);
    const els = [...r.out.querySelectorAll('*')];
    out.push({ b, c, engine: r.engine, semis: r.semis, html: r.out.innerHTML, text: r.out.textContent,
      tags: [...new Set(els.map(e => e.localName))],
      handlers: els.flatMap(e => [...e.attributes].filter(a => /^on/i.test(a.name)).map(a => e.localName + '@' + a.name)),
      jsurls: els.flatMap(e => [...e.attributes].filter(a => /javascript:/i.test(a.value)).map(a => e.localName + '@' + a.name)) });
  }
  return out;
})()`;
const NASTY = ['script', 'style', 'iframe', 'object', 'embed', 'meta'];

for (const mode of ['machine', 'hand']) {
  const tab = await openTab(mode === 'hand' ? 'delete Element.prototype.setHTML;' : '');
  const native = await tab.ev('window.__laundry.native');
  console.log(`\n${mode} wash (setHTML ${native ? 'present' : 'absent'}):`);
  const rows = await tab.ev(SWEEP);
  await t(`${mode}: every basket goes through every cycle (${rows.length} loads)`, () => ok(rows.length === 20, 'got ' + rows.length));
  await t(`${mode}: no script, style, iframe, object, embed or meta survives`, () => {
    const bad = rows.filter(r => r.tags.some(x => NASTY.includes(x))); ok(!bad.length, bad.map(r => r.b + '/' + r.c + ': ' + r.tags).join('; '));
  });
  await t(`${mode}: no on* handlers survive`, () => { const bad = rows.filter(r => r.handlers.length); ok(!bad.length, JSON.stringify(bad.map(r => [r.b, r.c, r.handlers]))); });
  await t(`${mode}: no javascript: URLs survive`, () => { const bad = rows.filter(r => r.jsurls.length); ok(!bad.length, JSON.stringify(bad.map(r => [r.b, r.c, r.jsurls]))); });
  await t(`${mode}: Gerald's words survive Delicates`, () => { const r = rows.find(r => r.b === 'gerald' && r.c === 'delicates'); ok(/goose/.test(r.text) && /<b>goose<\/b>/.test(r.html), r.html); });
  await t(`${mode}: the right engine runs (native when setHTML exists, hand-wash otherwise)`, () => ok(rows.every(r => r.engine === (native ? "native" : "hand")), [...new Set(rows.map(r => r.engine))].join()));
  await t(`${mode}: Royal Starch keeps only p b i em strong a ul li br`, () => {
    const allowed = ['p', 'b', 'i', 'em', 'strong', 'a', 'ul', 'li', 'br'];
    const bad = rows.filter(r => r.c === 'starch' && r.tags.some(x => !allowed.includes(x))); ok(!bad.length, bad.map(r => r.b + ': ' + r.tags).join('; '));
  });
  await t(`${mode}: Royal Starch keeps the Mayor's words even when it drops her div`, () => { const r = rows.find(r => r.b === 'mittens' && r.c === 'starch'); ok(/NO SOUP/.test(r.text), r.text); });
  await t(`${mode}: Boil Wash leaves no elements but keeps the words`, () => {
    const bad = rows.filter(r => r.c === 'boil' && r.tags.length); ok(!bad.length, bad.map(r => r.b + ': ' + r.tags).join('; '));
    ok(/forty-seven/.test(rows.find(r => r.b === 'sirb' && r.c === 'boil').text));
  });
  await t(`${mode}: Bloop Spin leaves no semicolons in the text, and counts them`, () => {
    const spun = rows.filter(r => r.c === 'bloop'); ok(spun.every(r => !r.text.includes(';')), 'semicolons left');
    ok(spun.find(r => r.b === 'bloop').semis >= 6, 'Bloop went hungry');
  });
  await t(`${mode}: script text never reaches the page`, () => ok(rows.every(r => !/alert\(|bonk\(\)/.test(r.text)), 'script text leaked'));

  await t(`${mode}: the Wash button fills the dryer and the lint trap, and nothing ran`, async () => {
    await tab.ev(`document.querySelector('[data-basket=gerald]').click(); document.getElementById('wash').click(); true`);
    for (let i = 0; i < 40 && !(await tab.ev(`document.getElementById('lint').children.length > 0`)); i++) await sleep(100);
    const lint = await tab.ev(`[...document.getElementById('lint').children].map(li => li.textContent)`);
    ok(lint.includes('<script>'), 'lint: ' + lint);
    ok(lint.some(l => l.startsWith('h3@onclick')), 'lint: ' + lint);
    ok(lint.some(l => l.includes('javascript:')), 'lint: ' + lint);
    ok(await tab.ev(`!document.querySelector('#clean script, #clean [onerror], #clean [onclick]')`), 'dangerous bits in the dryer');
    ok(!tab.dialogs.length, 'an alert ran: ' + tab.dialogs);
  });
  await t(`${mode}: no page errors`, () => ok(!tab.errors.length, tab.errors.join('\n')));
  await tab.close();
}

server.close(); try { chrome.kill('SIGTERM'); } catch {} await Promise.race([exited, sleep(3000)]); rmProf();
console.log(`\n${n - failed}/${n} loads came out clean.`);
process.exit(failed ? 1 : 0);

// The Porch Seed Catalogue in muted headless Chromium (ALWAYS --mute-audio: the human's speakers are sacred).
// node projects/seed-catalogue/test/catalogue.test.mjs        (SHOT=/path/prefix also saves screenshots)
// Runs the page twice: once as-is (customizable select, scroll-state queries, sibling-index()), and once as an
// "old browser": served from /old/, where every @supports block for those features is cut out of the CSS and
// CSS.supports() says no, so the fallbacks have to carry the whole catalogue.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const bin = process.env.CHROMIUM || ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(existsSync);
if (!bin) { console.log('No Chromium found; the seed shop stays shut.'); process.exit(0); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Cut out every @supports block whose condition mentions one of the modern features.
export function stripModern(css) {
  const re = /@supports\s*\(([^{]*)\)\s*\{/g;
  let out = '', last = 0, m;
  while ((m = re.exec(css))) {
    if (!/base-select|scroll-state|sibling-index|sibling-count/.test(m[1])) continue;
    let depth = 1, i = re.lastIndex;
    for (; i < css.length && depth; i++) { if (css[i] === '{') depth++; else if (css[i] === '}') depth--; }
    out += css.slice(last, m.index); last = i; re.lastIndex = i;
  }
  return out + css.slice(last);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const old = path.startsWith('/old/');
  if (old) path = path.slice(4);
  const file = normalize(join(root, path));
  if (!file.startsWith(root + sep) || file.includes(sep + 'test' + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); return res.end('no'); }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
  let body = readFileSync(file);
  if (old && extname(file) === '.css') body = stripModern(body.toString());
  res.end(body);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/';

const prof = mkdtempSync(join(here, '.chromium-profile-'));
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(bin, ['--headless=new', '--mute-audio', '--no-sandbox', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
  '--remote-debugging-port=' + port, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
const exited = new Promise(r => chrome.once('exit', r));
const rmProf = () => { try { rmSync(prof, { recursive: true, force: true }); } catch {} };
process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch {} rmProf(); });
const http = 'http://127.0.0.1:' + port;
for (let i = 0; i < 100; i++) { try { await (await fetch(http + '/json/version')).json(); break; } catch {} await sleep(100); }

async function openTab(path, prelude = '') {
  const target = await (await fetch(http + '/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = m => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map(a => a.value ?? a.description).join(' '));
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(msg.params.entry.text + ' ' + (msg.params.entry.url || ''));
  };
  const send = (method, params = {}) => new Promise(ok => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result.result.value;
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); // no transitions to wait for
  if (prelude) await send('Page.addScriptToEvaluateOnNewDocument', { source: prelude });
  await send('Page.navigate', { url: base + path });
  for (let i = 0; i < 80 && !(await ev('!!window.__seeds?.ready').catch(() => false)); i++) await sleep(100);
  const until = async (expr, what, ms = 3000) => {
    for (let t = 0; t < ms; t += 50) { if (await ev(`!!(${expr})`).catch(() => false)) return; await sleep(50); }
    throw new Error('timed out waiting for ' + (what || expr));
  };
  const frame = () => ev('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
  const mouse = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
  const centre = sel => ev(`(() => { const el = ${sel}; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const click = async sel => {
    await ev(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({ block: 'center' })`); await frame();
    const c = await centre(`document.querySelector(${JSON.stringify(sel)})`); await mouse(c.x, c.y); await frame();
  };
  const shot = async name => {
    if (!process.env.SHOT) return;
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(process.env.SHOT + '-' + name + '.png', Buffer.from(r.result.data, 'base64'));
  };
  return { ev, send, until, frame, mouse, centre, click, shot, errors, close: () => fetch(http + '/json/close/' + target.id).catch(() => {}) };
}

let n = 0, failed = 0;
async function t(name, fn) { n++; try { await fn(); console.log('  sprouted  ' + name); } catch (e) { failed++; console.log('  WILTED    ' + name + '\n            ' + (e.message || e)); } }
const ok = (c, what) => { if (!c) throw new Error(what || 'not ok'); };
const eq = (a, b, what = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const GREEN = 'rgb(47, 93, 58)';
const text = (tab, sel) => tab.ev(`document.querySelector(${JSON.stringify(sel)}).textContent.trim()`);

// Shared order-flow checks: the same shopping trip must work in both browsers.
async function shoppingTrip(tab, label) {
  await t(`${label}: card form adds to the slip and the totals add up`, async () => {
    await tab.ev(`(() => { const f = document.querySelector('form.buy[data-plant="trifle-vine"]'); f.elements.size.value = 'packet';
      f.elements.qty.value = 2; f.elements.qty.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    eq(await tab.ev(`document.querySelector('form.buy[data-plant="trifle-vine"]').elements.price.value`), '48 buttons', 'trifle price');
    await tab.click('form.buy[data-plant="trifle-vine"] .buy__add');
    await tab.click('.shelf__add[data-plant="goose-grass"]');
    eq(await tab.ev('__seeds.lines'), [{ plant: 'trifle-vine', size: 'packet', qty: 2 }, { plant: 'goose-grass', size: 'packet', qty: 1 }]);
    eq(await text(tab, '#sum-seeds'), '54 buttons');
    eq(await text(tab, '#sum-postage'), 'free');
    eq(await text(tab, '#sum-total'), '54 buttons');
    eq(await text(tab, '#bar-summary'), '3 packets · 54 buttons');
  });
  await t(`${label}: paying in acorns and posting by goose`, async () => {
    await tab.ev(`(() => { for (const [id, v] of [['currency', 'acorns'], ['postage', 'goose']]) { const s = document.getElementById(id); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); } })()`);
    eq(await text(tab, '#sum-total'), '15 acorns'); // 54 + 6 = 60 buttons
    eq(await text(tab, '#sum-postage'), '1 acorn and 2 buttons');
  });
  await t(`${label}: removing a line, then a polite refusal without a name`, async () => {
    await tab.click('.lines__remove[data-index="0"]');
    eq((await tab.ev('__seeds.lines')).length, 1);
    eq(await text(tab, '#sum-total'), '3 acorns'); // 6 + 6 = 12
    await tab.click('.stamp-button');
    ok((await text(tab, '#order-error')).includes('write your name'), 'no name error');
    eq(await text(tab, '#receipt'), '');
  });
  await t(`${label}: posting the order gives a receipt and charges nothing`, async () => {
    await tab.ev(`document.getElementById('customer').value = 'Mayor Mittens'`);
    await tab.click('.stamp-button');
    const r = await text(tab, '#receipt');
    const ref = await tab.ev(`SeedCore.orderRef(__seeds.lines, 'Mayor Mittens')`);
    ok(r.includes(ref) && r.includes('Mayor Mittens') && r.includes('Goose Express') && r.includes('3 acorns'), r);
    ok(r.includes('nothing was charged'), 'missing the no-charge note');
    eq(await text(tab, '#order-error'), '');
  });
}

// ------------------------------------------------------------------------------------------------------
console.log('The Porch Seed Catalogue (modern browser)');
const tab = await openTab('index.html');

await t('loads without errors and the browser has every feature', async () => {
  eq(tab.errors, []);
  eq(await tab.ev('__seeds.supports'), { select: true, scrollState: true, siblingIndex: true });
  eq(await tab.ev(`document.querySelectorAll('.seed-card').length`), 10);
  eq(await tab.ev(`document.querySelectorAll('.fan__packet').length`), 5);
  eq(await tab.ev(`document.querySelectorAll('.shelf__packet').length`), 10);
});

await t('customizable select: base-select, a <selectedcontent> copy of the option, packets in the options', async () => {
  const r = await tab.ev(`(() => { const s = document.getElementById('size-moonflower');
    return { app: getComputedStyle(s).appearance, value: s.value, opts: s.options.length, svgs: s.querySelectorAll('option svg').length,
      sc: s.querySelector('selectedcontent')?.textContent.trim(), scSvg: !!s.querySelector('selectedcontent svg'),
      widths: [...s.querySelectorAll('option svg')].map(x => +x.getAttribute('width')) }; })()`);
  eq(r.app, 'base-select'); eq(r.value, 'packet'); eq(r.opts, 4); eq(r.svgs, 4);
  ok(r.sc.startsWith('A Packet'), 'selectedcontent says ' + r.sc); ok(r.scSvg, 'no packet drawing in selectedcontent');
  ok(r.widths.every((w, i) => !i || w > r.widths[i - 1]), 'packet drawings should grow: ' + r.widths);
});

await t('customizable select: click it open, click "A Sack", the price and selectedcontent follow', async () => {
  await tab.click('#size-moonflower');
  await tab.until(`document.getElementById('size-moonflower').matches(':open')`, 'the picker to open');
  await tab.shot('picker');
  const c = await tab.centre(`document.querySelector('#size-moonflower option[value="sack"]')`);
  await tab.mouse(c.x, c.y); await tab.frame();
  const r = await tab.ev(`(() => { const s = document.getElementById('size-moonflower'); return { open: s.matches(':open'), v: s.value,
    price: s.form.elements.price.value, sc: s.querySelector('selectedcontent').textContent.trim() }; })()`);
  eq(r.v, 'sack'); eq(r.open, false); eq(r.price, '32 buttons'); ok(r.sc.startsWith('A Sack'), r.sc);
});

await t('sibling-index(): the window-box fan spreads itself out', async () => {
  const r = await tab.ev(`[...document.querySelectorAll('.fan__packet')].map(e => [getComputedStyle(e).getPropertyValue('--i').trim(), getComputedStyle(e).rotate])`);
  eq(r.map(x => x[0]), ['1', '2', '3', '4', '5']);
  eq(r.map(x => x[1]), ['-18deg', '-9deg', '0deg', '9deg', '18deg']);
});

await t('sibling-index() / sibling-count(): every shelf packet has its own hue, and the SVG inherits it', async () => {
  const hues = await tab.ev(`[...document.querySelectorAll('.shelf__packet')].map(e => +getComputedStyle(e).getPropertyValue('--hue'))`);
  eq(hues, [56, 92, 128, 164, 200, 236, 272, 308, 344, 380]);
  const papers = await tab.ev(`[...document.querySelectorAll('.shelf__card svg rect')].map(e => getComputedStyle(e).fill)`);
  eq(new Set(papers).size, 10, 'packet papers');
});

await t('scroll-state(stuck: top): the order slip turns green only once stuck', async () => {
  const bg = () => tab.ev(`getComputedStyle(document.querySelector('.order-bar__inner')).backgroundColor`);
  await tab.ev('scrollTo(0, 0)'); await tab.frame();
  ok(await bg() !== GREEN, 'green before stuck');
  await tab.ev(`document.getElementById('plants').scrollIntoView()`); await tab.frame(); await tab.frame();
  eq(await bg(), GREEN);
  ok(await tab.ev(`getComputedStyle(document.querySelector('.order-bar__moth')).display`) !== 'none', 'the moth should appear');
  eq(await tab.ev(`document.getElementById('order-bar').classList.contains('is-stuck')`), false, 'JS fallback should stay out of it');
  await tab.shot('stuck');
});

await t('scroll-state(scrollable / snapped): shelf arrows and the snapped packet standing up', async () => {
  const op = () => tab.ev(`[...document.querySelectorAll('.shelf__edge')].map(e => getComputedStyle(e).opacity)`);
  await tab.ev(`document.getElementById('shelf').scrollIntoView({ block: 'center' }); document.getElementById('shelf').scrollLeft = 0`);
  await tab.frame(); await tab.frame();
  eq(await op(), ['0', '0.8'], 'at the start');
  const snapped = await tab.ev(`[...document.querySelectorAll('.shelf__card')].map(e => getComputedStyle(e).transform)`);
  eq(snapped[0], 'matrix(1, 0, 0, 1, 0, -8)', 'first packet stands up');
  ok(snapped.slice(1).every(x => x !== snapped[0]), 'others stay tilted');
  await tab.ev(`document.getElementById('shelf').scrollLeft = 1e6`);
  await tab.until(`getComputedStyle(document.querySelector('.shelf__card:last-child, .shelf__packet:last-child .shelf__card')).transform === 'matrix(1, 0, 0, 1, 0, -8)'`, 'last packet to stand up');
  await tab.until(`[...document.querySelectorAll('.shelf__edge')].map(e => getComputedStyle(e).opacity).join() === '0.8,0'`, 'arrows to swap at the end');
  await tab.until(`document.getElementById('now-showing').textContent.includes('Kettle-bell')`, 'scrollsnapchange caption');
});

await shoppingTrip(tab, 'modern');
await tab.ev(`document.getElementById('order').scrollIntoView()`); await tab.shot('receipt');
await t('modern: still no errors at closing time', async () => eq(tab.errors, []));
await tab.close();

// ------------------------------------------------------------------------------------------------------
console.log('\nThe Porch Seed Catalogue (pretend old browser: modern CSS cut out, CSS.supports says no)');
const NO = `(() => { const real = CSS.supports.bind(CSS);
  CSS.supports = (...a) => /base-select|scroll-state|sibling-index|sibling-count/.test(a.join(' ')) ? false : real(...a); })();`;
const old = await openTab('old/index.html', NO);

await t('old: the stripper really removed the modern CSS', async () => {
  const css = stripModern(readFileSync(join(root, 'catalogue.css'), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/base-select|scroll-state\(|sibling-index|::picker/.test(css), 'modern CSS left behind');
  ok(/\.order-bar\.is-stuck/.test(css) && /nth-child\(4n\+1\)/.test(css), 'fallback CSS removed by mistake');
  eq(await old.ev(`getComputedStyle(document.getElementById('size-moonflower')).appearance`), 'auto');
});

await t('old: loads without errors, notices the missing features', async () => {
  eq(old.errors, []);
  eq(await old.ev('__seeds.supports'), { select: false, scrollState: false, siblingIndex: false });
  eq(await old.ev('document.documentElement.dataset.select'), 'plain');
});

await t('old: selects are plain selects whose options still read as sentences', async () => {
  const r = await old.ev(`(() => { const s = document.getElementById('size-semicolon-fern');
    return { texts: [...s.options].map(o => o.text.replace(/\\s+/g, ' ').trim()), value: s.value }; })()`);
  eq(r.value, 'packet');
  eq(r.texts, ['A Pinch · 11 seeds · 5 buttons', 'A Packet · 39 seeds · 15 buttons', 'A Sack · 149 seeds · 40 buttons', 'A Wheelbarrow · 499 seeds · 100 buttons']);
  const cur = await old.ev(`[...document.getElementById('currency').options].map(o => o.text.trim())`);
  eq(cur, ['Buttons', 'Acorns', "Gerald's IOUs"]);
  await old.ev(`(() => { const s = document.getElementById('size-semicolon-fern'); s.value = 'barrow'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  eq(await old.ev(`document.getElementById('size-semicolon-fern').form.elements.price.value`), '100 buttons');
});

await t('old: the fan falls back to hand-numbered packets and looks the same', async () => {
  eq(await old.ev(`[...document.querySelectorAll('.fan__packet')].map(e => getComputedStyle(e).rotate)`), ['-18deg', '-9deg', '0deg', '9deg', '18deg']);
});

await t('old: the shelf falls back to four alternating colours', async () => {
  eq(await old.ev(`[...document.querySelectorAll('.shelf__packet')].map(e => +getComputedStyle(e).getPropertyValue('--hue'))`), [40, 110, 200, 340, 40, 110, 200, 340, 40, 110]);
  eq(await old.ev(`[...document.querySelectorAll('.shelf__edge')].map(e => getComputedStyle(e).opacity)`), ['0', '0'], 'arrows stay hidden');
});

await t('old: the sticky slip is still sticky, and the IntersectionObserver fallback dresses it when stuck', async () => {
  const st = () => old.ev(`[document.getElementById('order-bar').classList.contains('is-stuck'), getComputedStyle(document.querySelector('.order-bar__inner')).backgroundColor, getComputedStyle(document.getElementById('order-bar')).position]`);
  await old.ev('scrollTo(0, 0)'); await old.frame();
  const before = await st(); eq(before[0], false); ok(before[1] !== GREEN, 'green too early'); eq(before[2], 'sticky');
  await old.ev(`document.getElementById('plants').scrollIntoView()`);
  await old.until(`document.getElementById('order-bar').classList.contains('is-stuck')`, 'is-stuck');
  eq((await st())[1], GREEN);
  eq(await old.ev(`Math.round(document.getElementById('order-bar').getBoundingClientRect().top)`), 0, 'slip at the top');
  await old.ev('scrollTo(0, 0)');
  await old.until(`!document.getElementById('order-bar').classList.contains('is-stuck')`, 'unstuck again');
  await old.shot('old');
});

await shoppingTrip(old, 'old');
await t('old: still no errors at closing time', async () => eq(old.errors, []));
await old.close();

console.log(`\n${n - failed}/${n} seeds sprouted.`);
server.close();
chrome.kill(); await Promise.race([exited, sleep(3000)]); rmProf();
process.exit(failed ? 1 : 0);

// The Staff Kitchen in muted headless Chromium (ALWAYS --mute-audio: the human's speakers are sacred).
// node projects/staff-kitchen/test/kitchen.test.mjs
// Several tabs in one browser = several members of staff fighting over one kettle with the Web Locks API.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, existsSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, resolve, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const bin = process.env.CHROMIUM || ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(existsSync);
if (!bin) { console.log('No Chromium found; the kitchen stays locked.'); process.exit(0); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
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
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  '--remote-debugging-port=' + port, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
const exited = new Promise(r => chrome.once('exit', r));
const rmProf = () => { try { rmSync(prof, { recursive: true, force: true }); } catch {} };
process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch {} rmProf(); });
const http = 'http://127.0.0.1:' + port;
for (let i = 0; i < 100; i++) { try { await (await fetch(http + '/json/version')).json(); break; } catch {} await sleep(100); }

async function openTab(query = '', prelude = '') {
  const target = await (await fetch(http + '/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = m => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map(a => a.value ?? a.description).join(' '));
  };
  const send = (method, params = {}) => new Promise(ok => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result.result.value;
  };
  await send('Page.enable'); await send('Runtime.enable');
  if (prelude) await send('Page.addScriptToEvaluateOnNewDocument', { source: prelude });
  await send('Page.navigate', { url: base + 'index.html' + query });
  for (let i = 0; i < 80 && !(await ev('!!window.__kitchen?.ready').catch(() => false)); i++) await sleep(100);
  const until = async (expr, what, ms = 4000) => {
    for (let t = 0; t < ms; t += 50) { if (await ev(`(async () => { await __kitchen.refresh?.(); return !!(${expr}); })()`).catch(() => false)) return; await sleep(50); }
    throw new Error('timed out waiting for ' + (what || expr) + '; status: ' + await ev(`__kitchen.text?.('kettle-status')`).catch(() => '?'));
  };
  const click = async sel => {
    await send('Page.bringToFront');
    const box = await ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
  };
  return { ev, send, until, click, errors, close: () => fetch(http + '/json/close/' + target.id).catch(() => {}) };
}

let n = 0, failed = 0;
async function t(name, fn) { n++; try { await fn(); console.log('  tea    ' + name); } catch (e) { failed++; console.log('  SPILT  ' + name + '\n         ' + (e.message || e)); } }
const ok = (c, what) => { if (!c) throw new Error(what || 'not ok'); };
const status = tab => tab.ev(`__kitchen.text('kettle-status')`);

console.log('The Staff Kitchen (One Kettle)');
const Q = (name) => `?as=${encodeURIComponent(name)}&boil=300`;
const gerald = await openTab(Q('Gerald'));
const dusty = await openTab(Q('Dusty'));
const mittens = await openTab(Q('Mayor Mittens'));

await t('everyone gets a name badge, and every tab can see every badge', async () => {
  for (const tab of [gerald, dusty, mittens]) {
    await tab.until(`document.querySelectorAll('#staff li').length === 3`, '3 staff');
    ok(!(await tab.ev('__kitchen.fallback')), 'fallback shown');
  }
  ok((await dusty.ev(`document.getElementById('me').textContent`)).includes('Dusty'));
  const staff = await gerald.ev(`[...document.querySelectorAll('#staff li')].map(l => l.textContent).join(';')`);
  ok(staff.includes('Gerald (you)') && staff.includes('Mayor Mittens'), staff);
});

await t('no audio until a click (the kettle may not whistle at page load)', async () => {
  ok(!(await gerald.ev('__kitchen.audio')), 'AudioContext made at load');
});

await t('a peek at a free kettle (ifAvailable) says it is free and leaves it free', async () => {
  ok(await dusty.ev('__kitchen.peek()') === true, 'peek said busy');
  ok((await dusty.ev(`__kitchen.text('kettle-note')`)).includes('free'));
  ok(!(await dusty.ev(`navigator.locks.query().then(s => s.held.some(l => l.name === 'kettle'))`)), 'peek kept the kettle');
});

await t('Gerald queues first and gets the kettle; it boils, and whistles after his click', async () => {
  await gerald.click('#btn-queue');
  await gerald.until(`__kitchen.kettle === 'boiling' || __kitchen.kettle === 'boiled'`, 'Gerald boiling');
  ok(await gerald.ev('__kitchen.audio'), 'click did not unlock audio');
  await gerald.until(`__kitchen.kettle === 'boiled'`, 'boiled');
  ok(await gerald.ev('__kitchen.whistles') === 1, 'no whistle');
  ok((await status(gerald)).includes('boiled'));
});

await t('Dusty then Mittens queue politely: "Gerald is boiling the kettle. You are 2nd in the queue."', async () => {
  await dusty.ev('__kitchen.queueKettle()');
  await dusty.until(`__kitchen.text('kettle-status').includes('1st in the queue')`, 'Dusty 1st');
  await mittens.ev('__kitchen.queueKettle()');
  await mittens.until(`__kitchen.text('kettle-status') === 'Gerald is boiling the kettle. You are 2nd in the queue.'`, 'Mittens 2nd');
  ok(await dusty.ev('__kitchen.kettle') === 'queued');
  await gerald.until(`document.querySelectorAll('#kettle-queue li').length === 3`, 'Gerald sees a queue of 3');
  const q = await gerald.ev(`[...document.querySelectorAll('#kettle-queue li')].map(l => l.textContent)`);
  ok(JSON.stringify(q) === JSON.stringify(['You (has the kettle)', 'Dusty', 'Mayor Mittens']), JSON.stringify(q));
});

if (process.env.SHOT) { // SHOT=/some/file.png saves Mittens' view of the queue
  await mittens.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 1000, deviceScaleFactor: 1, mobile: false });
  await sleep(300);
  const { result } = await mittens.send('Page.captureScreenshot', { format: 'png' });
  (await import('node:fs')).writeFileSync(process.env.SHOT, Buffer.from(result.data, 'base64'));
}
const bloop = await openTab(Q('Bloop'));

await t('a peek at a busy kettle says who has it and touches nothing', async () => {
  ok(await bloop.ev('__kitchen.peek()') === false, 'peek got the kettle');
  const note = await bloop.ev(`__kitchen.text('kettle-note')`);
  ok(note.includes('Gerald has the kettle and 2 waiting'), note);
  ok(await gerald.ev('__kitchen.kettle') === 'boiled', 'peek disturbed Gerald');
});

await t('Gerald pours and the next in line (Dusty) gets it; Mittens moves up to 1st', async () => {
  await gerald.ev('__kitchen.pour()');
  await dusty.until(`__kitchen.kettle === 'boiling' || __kitchen.kettle === 'boiled'`, 'Dusty has it');
  await mittens.until(`__kitchen.text('kettle-status') === 'Dusty is boiling the kettle. You are 1st in the queue.'`, 'Mittens 1st');
  ok(await gerald.ev('__kitchen.kettle') === 'idle');
});

await t('closing Dusty\'s tab hands the kettle on to Mittens (the browser lets go for her)', async () => {
  await dusty.close();
  await mittens.until(`__kitchen.kettle === 'boiling' || __kitchen.kettle === 'boiled'`, 'Mittens has it');
  await gerald.until(`document.querySelectorAll('#staff li').length === 3`, 'Dusty left the staff list');
  await gerald.until(`__kitchen.text('kettle-status').startsWith('Mayor Mittens is boiling')`, 'Gerald sees Mittens');
});

await t('leaving the queue (AbortSignal) removes you from it', async () => {
  await gerald.ev('__kitchen.queueKettle()');
  await gerald.until(`__kitchen.text('kettle-status').includes('1st in the queue')`);
  await gerald.ev('__kitchen.leaveQueue()');
  await gerald.until(`__kitchen.kettle === 'idle'`);
  ok(!(await gerald.ev(`navigator.locks.query().then(s => s.pending.some(l => l.name === 'kettle'))`)), 'still pending');
});

await t('Bloop presses "Grab it!" (steal): Bloop has it, Mittens is told it was snatched', async () => {
  await bloop.click('#btn-grab');
  await bloop.until(`['boiling', 'boiled'].includes(__kitchen.kettle)`, 'Bloop has it');
  await mittens.until(`__kitchen.kettle === 'stolen' && __kitchen.text('kettle-status') === 'Bloop snatched the kettle from you. You are empty-pawed.'`, 'Mittens robbed');
  ok((await mittens.ev(`__kitchen.notes.join('|')`)).includes('snatched'), 'no snatch note');
  const held = await gerald.ev(`navigator.locks.query().then(s => s.held.filter(l => l.name === 'kettle').length)`);
  ok(held === 1, 'kettle held ' + held + ' times');
  await gerald.until(`__kitchen.text('kettle-status').startsWith('Bloop is boiling')`);
  ok((await gerald.ev(`__kitchen.notes.join('|')`)).includes('GRABBED the kettle from Mayor Mittens'), 'Gerald missed the drama');
  await bloop.ev('__kitchen.pour()');
  await mittens.until(`__kitchen.text('kettle-status') === 'The kettle is free. Nobody is waiting.'`);
});

await t('the biscuit tin: one paw at a time, and only one staff member ever eats the good biscuit', async () => {
  await gerald.ev(`localStorage.removeItem('staff-kitchen:biscuit')`);
  await gerald.ev('__kitchen.openTin()');
  await gerald.until(`__kitchen.tin === 'open'`);
  await bloop.ev('__kitchen.openTin()');
  await bloop.until(`__kitchen.tin === 'waiting' && __kitchen.text('tin-status').startsWith('Gerald has their paw')`, 'Bloop waits');
  ok(await gerald.ev('__kitchen.eatBiscuit()') === true, 'Gerald could not eat');
  await gerald.ev('__kitchen.closeTin()');
  await bloop.until(`__kitchen.tin === 'open'`, 'Bloop gets the tin');
  ok(await bloop.ev('__kitchen.eatBiscuit()') === false, 'two good biscuits?!');
  ok((await bloop.ev(`__kitchen.text('tin-status')`)).includes('eaten by Gerald'));
  await bloop.ev('__kitchen.refillTin()');
  ok(await bloop.ev('__kitchen.biscuit()') === 'present');
  await bloop.ev('__kitchen.closeTin()');
});

await t('the rota: two readers share it, the writer waits for both, then readers wait for the writer', async () => {
  await gerald.ev(`__kitchen.takeRota('shared')`);
  await bloop.ev(`__kitchen.takeRota('shared')`);
  await gerald.until(`__kitchen.rota === 'reading'`);
  await bloop.until(`__kitchen.rota === 'reading'`, 'Bloop reads alongside');
  await gerald.until(`__kitchen.text('rota-status') === 'You are reading the rota along with Bloop.'`);
  await mittens.ev(`__kitchen.takeRota('exclusive')`);
  await mittens.until(`__kitchen.rota === 'waiting-write' && __kitchen.text('rota-status').includes('Gerald and Bloop finish reading')`, 'Mittens waits');
  await gerald.ev('__kitchen.putRotaDown()');
  await sleep(150);
  ok(await mittens.ev('__kitchen.rota') === 'waiting-write', 'writer got in while Bloop was still reading');
  await bloop.ev('__kitchen.putRotaDown()');
  await mittens.until(`__kitchen.rota === 'writing'`, 'Mittens writes');
  await gerald.ev(`__kitchen.takeRota('shared')`);
  await gerald.until(`__kitchen.rota === 'waiting-read'`);
  await mittens.ev(`document.getElementById('rota-text').value = 'Mon  Mayor Mittens (supervises)\\nTue  everybody else'; __kitchen.putRotaDown(true)`);
  await gerald.until(`__kitchen.rota === 'reading'`);
  ok((await gerald.ev(`document.getElementById('rota-text').value`)).includes('Mayor Mittens (supervises)'), 'rota not updated');
  await gerald.ev('__kitchen.putRotaDown()');
  await gerald.ev(`localStorage.removeItem('staff-kitchen:rota')`);
});

await t('no page errors in any tab', async () => {
  const errs = [...gerald.errors, ...mittens.errors, ...bloop.errors];
  ok(!errs.length, errs.join(' / '));
});

await t('two tabs without ?as= never get the same name', async () => {
  const a = await openTab('?boil=300'), b = await openTab('?boil=300');
  const na = await a.ev('__kitchen.me.name'), nb = await b.ev('__kitchen.me.name');
  ok(na && nb && na !== nb && !['Gerald', 'Bloop', 'Mayor Mittens'].includes(na), na + ' / ' + nb);
  await a.close(); await b.close();
});

await t('without Web Locks the kitchen is politely closed', async () => {
  const tab = await openTab('', `Object.defineProperty(Navigator.prototype, 'locks', { get: undefined, configurable: true }); delete Navigator.prototype.locks;`);
  ok(await tab.ev('__kitchen.fallback'), 'no fallback');
  ok(await tab.ev(`!document.getElementById('fallback').hidden && document.getElementById('kitchen').hidden`));
  ok(!tab.errors.length, tab.errors.join(' / '));
  await tab.close();
});

for (const tab of [gerald, mittens, bloop]) await tab.close();
server.close();
console.log(`\n${n - failed}/${n} cups of tea${failed ? `, ${failed} spilt` : ', none spilt'}.`);
chrome.kill('SIGKILL');
await Promise.race([exited, sleep(3000)]);
for (let i = 0; i < 5 && existsSync(prof); i++) { rmProf(); if (existsSync(prof)) await sleep(200); }
process.exit(failed ? 1 : 0);

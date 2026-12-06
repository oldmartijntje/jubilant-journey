#!/usr/bin/env node
// The Loom Inspector's rounds: drives headless chromium (ALWAYS --mute-audio) over the DevTools protocol. No dependencies.
// Four visits: the full Works (OffscreenCanvas in Workers), a loom with no transferControlToOffscreen (rows sent home by courier),
// a loom with no Workers at all (Weaver Agatha alone on the main thread), and the Works opened from file://.
//   node projects/tapestry-works/test/run.mjs
//   SHOTS=some/dir node projects/tapestry-works/test/run.mjs     (also saves screenshots there)
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {serve} from '../serve.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CHROMIUM = process.env.CHROMIUM || '/usr/bin/chromium';
const SHOTS = process.env.SHOTS ? path.resolve(process.env.SHOTS) : null;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  WOVEN     ' : '  UNRAVELLED'} ${name}${detail ? `  (${detail})` : ''}`);
};

/* ------------------------------------------------------------- browser plumbing (borrowed from the stained-glass glazier) */
// The profile lives in a gitignored folder (test/.profile-*) and is removed afterwards.
async function launch(extraFlags = []) {
  const profile = fs.mkdtempSync(path.join(HERE, '.profile-'));
  const chrome = spawn(CHROMIUM, ['--headless', '--mute-audio', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, '--remote-debugging-port=0', ...extraFlags, 'about:blank'],
    {stdio: ['ignore', 'ignore', 'pipe']});
  const wsUrl = await new Promise((res, rej) => {
    let buf = '';
    const t = setTimeout(() => rej(new Error('chromium did not open a DevTools port')), 15000);
    chrome.stderr.on('data', d => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(t); res(m[1]); }
    });
  });
  const ws = new WebSocket(wsUrl);
  await new Promise(r => ws.addEventListener('open', r, {once: true}));
  let seq = 0;
  const pending = new Map(), listeners = [];
  ws.addEventListener('message', ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const {res, rej} = pending.get(msg.id); pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method) listeners.forEach(l => l(msg));
  });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, {res, rej});
    ws.send(JSON.stringify({id, method, params, sessionId}));
  });
  const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
  const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
  const S = (m, p) => send(m, p, sessionId);
  const problems = [];
  listeners.push(msg => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Runtime.exceptionThrown') problems.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') problems.push(msg.params.args.map(a => a.value ?? a.description).join(' '));
  });
  await S('Runtime.enable'); await S('Page.enable');
  await S('Emulation.setDeviceMetricsOverride', {width: 1000, height: 900, deviceScaleFactor: 1, mobile: false});

  const evaluate = async expr => {
    const r = await S('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true});
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const goto = async url => {
    await S('Page.navigate', {url});
    for (let i = 0; i < 150; i++) {
      await sleep(100);
      try { if (await evaluate(`document.documentElement.dataset.ready === 'yes'`)) return true; } catch { /* still loading */ }
    }
    return false;
  };
  // Wait until the commission numbered > `after` is fully woven. Returns the generation, or 0 on timeout.
  const woven = async (after = 0, ms = 30000) => {
    const t = Date.now();
    while (Date.now() - t < ms) {
      const g = await evaluate(`loom.state.woven === loom.state.gen ? loom.state.woven : 0`);
      if (g > after) return g;
      await sleep(50);
    }
    return 0;
  };
  const mouse = async (type, x, y, extra = {}) => S('Input.dispatchMouseEvent', {type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1, ...extra});
  const click = async (x, y) => { await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await sleep(50); };
  const shot = async name => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, {recursive: true});
    const {data} = await S('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true});
    fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const close = async () => {
    ws.close(); chrome.kill('SIGKILL'); await sleep(300);
    fs.rmSync(profile, {recursive: true, force: true});
  };
  return {S, evaluate, goto, woven, mouse, click, shot, close, problems};
}

const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}`;
const at = (fx, fy) => `(() => { const r = document.querySelector('#tapestry').getBoundingClientRect(); return [r.left + r.width * ${fx}, r.top + r.height * ${fy}]; })()`;
const cloth = async B => {
  const s = await B.evaluate(`loom.inspect()`);
  return {full: s.every(x => x.opaque === x.total && x.total > 0), colours: Math.min(...s.map(x => x.colours)), print: s.map(x => x.print).join(''), strips: s.length};
};
async function visit(title, flags, preload, body) {
  console.log(`\n${title}`);
  let B = null;
  try {
    B = await launch(flags);
    if (preload) await B.S('Page.addScriptToEvaluateOnNewDocument', {source: preload});
    await body(B);
    check('no console errors', B.problems.length === 0, B.problems.join(' | '));
  } catch (e) {
    check('the visit itself', false, e.stack);
  } finally {
    await B?.close();
  }
}

console.log('\nThe Loom Inspector\'s rounds of the Royal Tapestry Works');

/* ------------------------------------------------------------- I. the full Works */
await visit('I. The full Works: OffscreenCanvas handed to weaver-moth Workers', [], null, async B => {
  const {evaluate, goto, woven, click, mouse, shot} = B;
  check('the Works opened', await goto(`${BASE}/index.html`));
  const info = await evaluate(`({mode: loom.mode, n: loom.weaverCount(), strips: loom.strips.length, hc: navigator.hardwareConcurrency,
    notice: document.querySelector('#notice').hidden})`);
  check('the canvases were handed over (mode: offscreen)', info.mode === 'offscreen', info.mode);
  check('weavers hired: hardwareConcurrency, capped at 8, at least 2', info.n === Math.max(2, Math.min(8, info.hc)) && info.strips === info.n, `${info.n} weavers for ${info.hc} cores`);
  check('no regrets notice', info.notice);
  check('each strip canvas is now a placeholder (its context belongs to a Worker)',
    await evaluate(`[...document.querySelectorAll('#tapestry canvas')].every(c => { try { c.getContext('2d'); return false; } catch (e) { return e.name === 'InvalidStateError'; } })`));
  const workers = (await B.S('Target.getTargets')).targetInfos.filter(t => t.type === 'worker');
  check('real dedicated Workers are running', workers.length >= info.n, `${workers.length} worker targets`);
  const g1 = await woven(0);
  check('the first tapestry is woven', g1 > 0);
  const roster = await evaluate(`loom.results.map(r => ({w: r.weaver, done: r.done === r.of, ms: r.ms, row: document.querySelector('#roster tr[data-strip="' + r.strip + '"]').classList.contains('finished')}))`);
  check('every strip is reported done, with a time', roster.every(r => r.done && r.ms > 0 && r.row), roster.map(r => `${r.w.slice(7)} ${r.ms?.toFixed(0)}ms`).join(', '));
  check('every weaver has a different name', new Set(roster.map(r => r.w)).size === roster.length);
  check('the strips are labelled with their weavers', await evaluate(`[...document.querySelectorAll('.strip .tag')].map(t => t.textContent).join() === loom.results.map(r => r.weaver.replace('Weaver ', '')).join()`));
  const c1 = await cloth(B);
  check('the canvas is filled: every pixel of every strip woven', c1.full);
  check('and it is not blank: many colours in every strip', c1.colours > 12, `at least ${c1.colours} colours per strip`);
  check('Weaver Bloop dropped some stitches, and the roster says so', await evaluate(`/dropped \\d+ stitch/.test(document.querySelector('#roster tr[data-strip="1"] .remark').textContent)`));
  check('the status names the time and the team', await evaluate(`/Woven in \\d+ ms by \\d+ weaver-moths/.test(document.querySelector('#status').textContent)`));
  await shot('1-works');

  // The main thread keeps ticking while the weavers work: a heavy commission (6000 passes per stitch), and the 20 ms ticker watched.
  const r = await evaluate(`(async () => {
    loom.state.iterOverride = 6000; const f0 = loom.shuttle.frames, from = performance.now(); loom.weave(); const gen = loom.state.gen;
    while (loom.state.woven !== gen) await new Promise(r => setTimeout(r, 30));
    const to = performance.now(), t = loom.ticks.filter(x => x >= from && x <= to);
    let gap = 0; for (let i = 1; i < t.length; i++) gap = Math.max(gap, t[i] - t[i - 1]);
    loom.state.iterOverride = 0;
    return {ms: to - from, ticks: t.length, gap, frames: loom.shuttle.frames - f0};
  })()`);
  check('a heavy commission takes a while (so the next check means something)', r.ms > 250, `${r.ms.toFixed(0)} ms`);
  check('the main thread keeps ticking throughout (no gap over 150 ms)', r.gap < 150 && r.ticks >= r.ms / 20 * 0.5, `${r.ticks} ticks, worst gap ${r.gap.toFixed(0)} ms`);
  check('and the shuttle keeps flying (animation frames drawn)', r.frames > r.ms / 1000 * 10, `${r.frames} frames`);

  // Commission a detail.
  let g = await woven(0);
  const before = await cloth(B), span0 = await evaluate(`loom.state.view.span`);
  await click(...await evaluate(at(0.3, 0.4)));
  g = await woven(g);
  const after = await cloth(B), span1 = await evaluate(`loom.state.view.span`);
  check('clicking commissions a detail: the view magnifies ×3', Math.abs(span0 / span1 - 3) < 1e-9, `${span0} -> ${span1}`);
  check('and the picture changes', g > 0 && after.print !== before.print && after.full);
  check('the detail is centred where the click was', await evaluate(`Math.abs(loom.state.view.cx - Weave.pixelToComplex(Weave.HOME.mandelbrot, 960, 640, 288, 256)[0]) < 0.01`));
  await shot('2-detail');
  await click(...await evaluate(at(0.5, 0.5)));
  g = await woven(g);
  await evaluate(`document.querySelector('#unpick').click()`);
  g = await woven(g);
  check('"Unpick" zooms back out', Math.abs(await evaluate(`loom.state.view.span`) - span1) < 1e-9);
  await evaluate(`document.querySelector('#home').click()`);
  g = await woven(g);
  check('"Start afresh" returns to the whole set', await evaluate(`loom.state.view.span === Weave.HOME.mandelbrot.span`));

  // Palettes.
  const prints = {};
  for (const key of ['royal', 'gerald', 'porch']) {
    await evaluate(`document.querySelector('[data-palette="${key}"]').click()`);
    g = await woven(g);
    prints[key] = (await cloth(B)).print;
    await shot(`3-${key}`);
  }
  check('three palettes, three different tapestries', new Set(Object.values(prints)).size === 3);
  await evaluate(`document.querySelector('[data-palette="royal"]').click()`);
  g = await woven(g);
  check('the same palette and view weave the same tapestry again (deterministic)', (await cloth(B)).print === prints.royal);

  // Julia, with the seed following the pointer, gently.
  await evaluate(`document.querySelector('[data-kind="julia"]').click()`);
  g = await woven(g);
  const j0 = await evaluate(`({seed: loom.state.seed.slice(), kind: loom.state.kind, shown: !document.querySelector('#seed-row').hidden})`);
  check('switching to Julia', j0.kind === 'julia' && j0.shown && g > 0);
  const jp0 = (await cloth(B)).print;
  check('the Julia set looks different from the Mandelbrot set', jp0 !== prints.royal);
  const [mx, my] = await evaluate(at(0.62, 0.2));
  for (let i = 0; i < 6; i++) { await mouse('mouseMoved', mx - 30 + i * 6, my); await sleep(30); }
  const target = await evaluate(`loom.state.target.slice()`);
  const early = await evaluate(`loom.state.seed.slice()`);
  check('the seed does not jump to the pointer (gently)', Math.hypot(early[0] - target[0], early[1] - target[1]) > 0.01, `seed ${early.map(x => x.toFixed(3))}, pointer ${target.map(x => x.toFixed(3))}`);
  await sleep(2500);
  const late = await evaluate(`loom.state.seed.slice()`);
  check('but it does drift there', Math.hypot(late[0] - target[0], late[1] - target[1]) < 0.01 && Math.hypot(late[0] - j0.seed[0], late[1] - j0.seed[1]) > 0.1);
  g = await woven(g);
  const jp1 = (await cloth(B)).print;
  check('and the weavers re-weave the Julia set for the new seed', jp1 !== jp0 && await evaluate(`Math.hypot(loom.state.wovenSeed[0] - loom.state.seed[0], loom.state.wovenSeed[1] - loom.state.seed[1]) < 0.01`));
  await shot('4-julia');
  await evaluate(`document.querySelector('#follow').click()`);
  const held = await evaluate(`loom.state.seed.slice()`);
  await mouse('mouseMoved', mx - 200, my + 150); await sleep(400);
  check('unticking "follows the pointer" holds the seed still', (await evaluate(`loom.state.seed.slice()`)).join() === held.join());
  const js0 = await evaluate(`loom.state.view.span`);
  await click(...await evaluate(at(0.5, 0.5)));
  g = await woven(g);
  check('commissioning a detail works in Julia too', Math.abs(js0 / await evaluate(`loom.state.view.span`) - 3) < 1e-9);
});

/* ------------------------------------------------------------- II. the courier fallback */
await visit('II. A loom with no transferControlToOffscreen: rows sent home by courier', [], 'delete HTMLCanvasElement.prototype.transferControlToOffscreen;', async B => {
  const {evaluate, goto, woven, click, shot} = B;
  check('the Works opened', await goto(`${BASE}/index.html`));
  check('transferControlToOffscreen really is gone', await evaluate(`typeof HTMLCanvasElement.prototype.transferControlToOffscreen`) === 'undefined');
  check('the courier mode is chosen, with Workers', await evaluate(`loom.mode === 'courier' && loom.weaverCount() >= 2`));
  check('the notice explains the couriers', await evaluate(`!document.querySelector('#notice').hidden && /courier/.test(document.querySelector('#notice').textContent)`));
  const workers = (await B.S('Target.getTargets')).targetInfos.filter(t => t.type === 'worker');
  check('the weavers are still real Workers', workers.length >= 2, `${workers.length}`);
  let g = await woven(0);
  check('every strip is reported done', g > 0 && await evaluate(`loom.results.every(r => r.ms > 0 && r.done === r.of)`));
  const c = await cloth(B);
  check('the page\'s own canvases are filled with the rows sent home', c.full && c.colours > 12, `${c.colours} colours`);
  await shot('5-courier');
  await click(...await evaluate(at(0.3, 0.45)));
  g = await woven(g);
  check('commissioning a detail still works', g > 0 && (await cloth(B)).print !== c.print);
});

/* ------------------------------------------------------------- III. no Workers at all */
await visit('III. A loom with no Workers: Weaver Agatha alone on the main thread', [], 'delete window.Worker;', async B => {
  const {evaluate, goto, woven, shot} = B;
  check('the Works opened', await goto(`${BASE}/index.html`));
  check('Worker really is gone', await evaluate(`typeof Worker`) === 'undefined');
  check('main-thread mode, one weaver', await evaluate(`loom.mode === 'main-thread' && loom.weaverCount() === 1`));
  check('the Works apologise', await evaluate(`!document.querySelector('#notice').hidden && /regrets/.test(document.querySelector('#notice').textContent) && /sorry/.test(document.querySelector('#notice').textContent)`));
  check('every strip is Agatha\'s', await evaluate(`loom.results.length > 1 && loom.results.every(r => r.weaver === 'Weaver Agatha')`));
  const from = await evaluate(`performance.now()`);
  const g = await woven(0, 60000);
  check('she finishes, eventually', g > 0 && await evaluate(`loom.results.every(r => r.ms > 0 && r.done === r.of)`));
  const c = await cloth(B);
  check('the canvas is filled and not blank', c.full && c.colours > 12, `${c.colours} colours`);
  const r = await evaluate(`(() => { const t = loom.ticks.filter(x => x >= ${from}); let gap = 0; for (let i = 1; i < t.length; i++) gap = Math.max(gap, t[i] - t[i - 1]); return {gap, n: t.length}; })()`);
  console.log(`     (on the main thread the ticker's worst gap was ${r.gap.toFixed(0)} ms over ${r.n} ticks; she pauses between rows)`);
  check('she pauses between rows, so the page never freezes for long (gaps under 400 ms)', r.gap < 400);
  check('the status admits she is alone', await evaluate(`/alone, on the main thread/.test(document.querySelector('#status').textContent)`));
  check('the same view and palette weave the same cloth as the Workers do (Bloop aside)', await evaluate(`(() => {
    const job = {kind: 'mandelbrot', view: Weave.HOME.mandelbrot, width: 960, height: 640, maxIter: loom.state.maxIter, palette: 'royal', cell: 4};
    return loom.inspect().then(s => s[0].print === Weave.fingerprint(Weave.weaveRows(job, loom.strips[0].y0, loom.strips[0].y1).pixels)); })()`));
  await shot('6-alone');
});

/* ------------------------------------------------------------- IV. from file:// */
await visit('IV. Opened from file:// (as the museum floor plan might)', [], null, async B => {
  const {evaluate, goto, woven} = B;
  check('the Works open from disk', await goto(pathToFileURL(path.join(ROOT, 'index.html')).href));
  check('the Workers still come (built from a Blob, no second file to fetch)', await evaluate(`loom.mode`) === 'offscreen');
  check('and weave', await woven(0) > 0 && (await cloth(B)).full);
});

server.close();
console.log(`\n${pass} woven, ${fail} unravelled. ${fail ? 'The Works send for more thread.' : 'The tapestry is fit to hang in the Great Hall.'}`);
process.exit(fail ? 1 : 0);

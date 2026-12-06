#!/usr/bin/env node
// The Glazier's Inspection: drives headless chromium (ALWAYS --mute-audio) over the DevTools protocol.
// Two browsers: one that will glaze (software WebGL via SwiftShader), and one with WebGL forbidden,
// to see the glazier regret with dignity. No dependencies.
//   node projects/stained-glass/test/run.mjs
//   SHOTS=some/dir node projects/stained-glass/test/run.mjs     (also saves screenshots there)
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {serve} from '../serve.mjs';
import {build, OUT} from '../build.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CHROMIUM = process.env.CHROMIUM || '/usr/bin/chromium';
const SHOTS = process.env.SHOTS ? path.resolve(process.env.SHOTS) : null;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  GLAZED  ' : '  CRACKED '} ${name}${detail ? `  (${detail})` : ''}`);
};

/* ------------------------------------------------------------- browser plumbing */
// Each browser's profile lives in a gitignored folder (test/.profile-*) and is removed afterwards.
async function launch(extraFlags) {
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
  await S('Emulation.setDeviceMetricsOverride', {width: 900, height: 700, deviceScaleFactor: 1, mobile: false});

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
  const click = async (x, y) => {
    for (const type of ['mousePressed', 'mouseReleased']) await S('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1});
    await sleep(50);
  };
  const shot = async name => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, {recursive: true});
    const {data} = await S('Page.captureScreenshot', {format: 'png'});
    fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const close = async () => {
    ws.close(); chrome.kill('SIGKILL'); await sleep(300);
    fs.rmSync(profile, {recursive: true, force: true});
  };
  return {S, evaluate, goto, click, shot, close, problems};
}

const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}`;
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const fmt = c => `rgb(${c.join(',')})`;

/* ------------------------------------------------------------- 0. the build is fresh */
console.log('\nThe Glazier\'s Inspection of the Royal Stained-Glass Window');
console.log('\n0. The cartoons (the GLSL lives in its own files)');
check('shaders/window.frag and window.vert exist', fs.existsSync(path.join(ROOT, 'shaders/window.frag')) && fs.existsSync(path.join(ROOT, 'shaders/window.vert')));
check('shaders.js is freshly built from them', fs.readFileSync(OUT, 'utf8') === build(), 'run node build.mjs');

/* ------------------------------------------------------------- I. a browser that will glaze */
let B = null;
try {
  console.log('\nI. A browser that will glaze (software WebGL, SwiftShader)');
  B = await launch(['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']);
  const {evaluate, goto, click, shot, problems} = B;
  check('the window opened', await goto(`${BASE}/index.html?hour=12`));
  const renderer = await evaluate(`document.documentElement.dataset.renderer`);
  check('it is glazed in WebGL', /^webgl2?$/.test(renderer), renderer);
  const log = await evaluate(`glazier.log`);
  log.forEach(l => console.log('     log: ' + l));
  check('window.vert compiled', log.some(l => /^window\.vert: compiled/.test(l)));
  check('window.frag compiled', log.some(l => /^window\.frag: compiled/.test(l)));
  check('the program linked', log.some(l => /^program: linked/.test(l)));
  check('the regrets notice is hidden', await evaluate(`document.querySelector('#regrets').hidden`));

  // The shader and glass.js agree on every region.
  const audit = await evaluate(`glazier.audit(70)`);
  check('the shader\'s geometry matches glass.js on a 70x70 grid', audit.mismatches === 0 && audit.checked > 4000,
    `${audit.checked} checked, ${audit.skipped} on a boundary, ${audit.mismatches} wrong ${JSON.stringify(audit.wrong.slice(0, 3))}`);
  check('the grid saw stone, quarries and all six panels', audit.regions.join() === '0,1,2,3,4,5,6,7', audit.regions.join());

  // Known points: a quarry, the Mothship's halo lamp, the stone, the porch light.
  const pts = await evaluate(`({
    quarry: glazier.screenOf(-0.82, 0.25), lamp: glazier.screenOf(0.17 * 0.52, 0.35 + 0.5 * 0.52),
    wing: glazier.screenOf(0.30, 0.35 - 0.05 * 0.52), stone: glazier.screenOf(1.25, -0.6), porch: glazier.screenOf(0.0, 1.56 - 0.04),
    gerald: glazier.screenOf(-0.55, -0.78), mittens: glazier.screenOf(0.55, -0.78), bloop: glazier.screenOf(-0.52, 1.15),
  })`);
  const sample = async h => evaluate(`(() => { glazier.setHour(${h}); const p = ${JSON.stringify(pts)};
    return Object.fromEntries(Object.entries(p).map(([k, [x, y]]) => [k, glazier.pixel(x, y)])); })()`);
  const noon = await sample(12), night = await sample(23), dawn = await sample(7.25), dusk = await sample(18);
  for (const [name, s] of Object.entries({noon, night, dawn, dusk})) console.log(`     ${name.padEnd(5)} quarry ${fmt(s.quarry)}  lamp ${fmt(s.lamp)}  wing ${fmt(s.wing)}  stone ${fmt(s.stone)}  porch ${fmt(s.porch)}`);
  check('noon glass is far brighter than night glass', lum(noon.quarry) > 2.5 * lum(night.quarry), `${lum(noon.quarry).toFixed(0)} vs ${lum(night.quarry).toFixed(0)}`);
  check('the wing is brighter at noon too', lum(noon.wing) > 2 * lum(night.wing));
  check('night is blue: blue outweighs red in the quarry', night.quarry[2] > night.quarry[0] * 1.3, fmt(night.quarry));
  check('noon is not blue-shifted like night', noon.quarry[2] / Math.max(1, noon.quarry[0]) < night.quarry[2] / Math.max(1, night.quarry[0]));
  check('dawn is gold: more green than dusk, relative to blue', dawn.quarry[1] / dawn.quarry[2] > dusk.quarry[1] / dusk.quarry[2], `${fmt(dawn.quarry)} vs ${fmt(dusk.quarry)}`);
  check('dusk is rose: redder than green, relative to noon', dusk.quarry[0] / dusk.quarry[1] > noon.quarry[0] / noon.quarry[1], `${fmt(dusk.quarry)} vs ${fmt(noon.quarry)}`);
  check('the porch light still shines at night', lum(night.porch) > 3 * lum(night.quarry), `${fmt(night.porch)}`);
  check('the lamp halo is the brightest thing at noon', lum(noon.lamp) >= lum(noon.wing) && lum(noon.lamp) > 150, fmt(noon.lamp));
  check('the stone is darker than the glass at noon', lum(noon.stone) < lum(noon.quarry));
  check('different panels are different glass', new Set([noon.gerald, noon.mittens, noon.bloop].map(fmt)).size === 3);
  await evaluate(`glazier.setHour(12)`); await shot('noon');
  await evaluate(`glazier.setHour(7.25)`); await shot('dawn');
  await evaluate(`glazier.setHour(18)`); await shot('dusk');
  await evaluate(`glazier.setHour(23)`); await shot('night');

  // The slider.
  const slid = await evaluate(`(() => { const s = document.querySelector('#hour'); s.value = '18.5'; s.dispatchEvent(new Event('input'));
    return {hour: glazier.state.hour, follow: glazier.state.follow, out: document.querySelector('#hour-out').textContent, light: document.querySelector('#light-out').textContent}; })()`);
  check('the slider scrubs the hour to 18:30', slid.hour === 18.5 && !slid.follow && slid.out === '18:30', slid.out);
  check('and names the light', /dusk/.test(slid.light), slid.light);
  const followed = await evaluate(`(() => { document.querySelector('#follow').click(); const d = new Date();
    return {follow: glazier.state.follow, diff: Math.abs(glazier.state.hour - (d.getHours() + d.getMinutes() / 60))}; })()`);
  check('"Follow the real sun" returns to the local clock', followed.follow && followed.diff < 0.05, `off by ${followed.diff.toFixed(3)} h`);

  // Clicking panels.
  await evaluate(`glazier.setHour(12)`);
  for (const [i, key, word] of [[4, 'gerald', 'Gerald'], [5, 'mittens', 'soup'], [1, 'bloop', 'semicolon'], [0, 'mothship', 'lamp']]) {
    const [x, y] = await evaluate(`glazier.screenOf(Glass.PANELS[${i}].x, Glass.PANELS[${i}].y + 0.03)`);
    await click(x, y);
    const L = await evaluate(`({hidden: document.querySelector('#legend').hidden, key: document.querySelector('#legend').dataset.key,
      text: document.querySelector('#legend').textContent, selected: glazier.state.selected})`);
    check(`clicking the ${key} panel shows its legend`, !L.hidden && L.key === key && L.text.includes(word) && L.selected === i, `${L.key}, selected ${L.selected}`);
  }
  await shot('legend');
  const [qx, qy] = await evaluate(`glazier.screenOf(-0.82, 0.25)`);
  await click(qx, qy);
  check('clicking plain glass shows the quarry legend', await evaluate(`document.querySelector('#legend').dataset.key`) === 'quarry');
  const border = await evaluate(`(() => { const p = Glass.PANELS[4]; const [x, y] = glazier.screenOf(p.x + p.r - 0.03, p.y); return [x, y]; })()`);
  await click(...border);
  check('clicking a panel\'s gilt border still counts as that panel', await evaluate(`document.querySelector('#legend').dataset.key`) === 'gerald');
  const selGlow = await evaluate(`(() => { const p = Glass.PANELS[4]; const [x, y] = glazier.screenOf(p.x, p.y + p.r - 0.03);
    const on = glazier.pixel(x, y); document.querySelector('#legend-close').click(); const off = glazier.pixel(x, y); return {on, off}; })()`);
  check('the chosen panel\'s border glows, and stops when the legend closes', lum(selGlow.on) > lum(selGlow.off) + 20, `${fmt(selGlow.on)} vs ${fmt(selGlow.off)}`);
  check('the legend closes', await evaluate(`document.querySelector('#legend').hidden && glazier.state.selected === -1`));
  await evaluate(`document.querySelector('#panels button[data-panel="3"]').click()`);
  check('the panel list opens the porch light legend without a mouse', await evaluate(`document.querySelector('#legend').dataset.key`) === 'porch');
  await B.S('Input.dispatchKeyEvent', {type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27});
  await B.S('Input.dispatchKeyEvent', {type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27});
  check('Escape closes it', await evaluate(`document.querySelector('#legend').hidden`));

  // Motion: the light drifts and the candles flicker, unless the visitor prefers stillness.
  // Twelve points along the candlelit bottom of the window and the wall beside it, read twice, 0.9 s apart.
  const twice = async () => evaluate(`(async () => { glazier.setHour(22.5);
    const pts = Array.from({length: 12}, (_, i) => glazier.screenOf(-1.6 + i * 0.29, -1.3));
    const read = () => pts.map(([x, y]) => glazier.pixel(x, y).join('.')).join(' ');
    const one = read(); await new Promise(r => setTimeout(r, 900)); return [one, read()]; })()`);
  const moving = await twice();
  check('with motion allowed, the candles flicker and the light drifts', moving[0] !== moving[1]);
  await B.S('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: 'reduce'}]});
  await sleep(100);
  check('prefers-reduced-motion is noticed', await evaluate(`document.documentElement.dataset.motion`) === 'still');
  const still = await twice();
  check('and then nothing drifts or flickers', still[0] === still[1], still[0] === still[1] ? '' : `${still[0]} / ${still[1]}`);
  check('a still page loaded fresh is still too', await goto(`${BASE}/index.html?hour=9`) && await evaluate(`document.documentElement.dataset.motion`) === 'still' && await evaluate(`glazier.state.motion`) === false);
  await B.S('Emulation.setEmulatedMedia', {features: []});

  check('no console errors', problems.length === 0, problems.join(' | '));

  console.log('\nII. Opened by file:// (as the museum floor plan might)');
  problems.length = 0;
  check('the window opens from disk', await goto(pathToFileURL(path.join(ROOT, 'index.html')).href));
  check('still in WebGL, with the inlined shaders', /^webgl2?$/.test(await evaluate(`document.documentElement.dataset.renderer`)));
  check('and nothing complains', problems.length === 0, problems.join(' | '));

  console.log('\nIII. A narrow telephone of a screen');
  await B.S('Emulation.setDeviceMetricsOverride', {width: 380, height: 760, deviceScaleFactor: 2, mobile: true});
  await goto(`${BASE}/index.html?hour=16`);
  const narrow = await evaluate(`({audit: glazier.audit(50), lw: glazier.screenOf(-1, 0)[0], rw: glazier.screenOf(1, 0)[0], w: innerWidth, sw: document.documentElement.scrollWidth})`);
  check('the geometry still agrees at 2x pixel density', narrow.audit.mismatches === 0, `${narrow.audit.checked} checked`);
  check('the whole window fits across the screen', narrow.lw >= 0 && narrow.rw <= narrow.w, `${narrow.lw.toFixed(0)}..${narrow.rw.toFixed(0)} of ${narrow.w}`);
  check('nothing scrolls sideways', narrow.sw <= narrow.w);
  await shot('narrow');
} catch (e) {
  check('the inspection itself', false, e.stack);
} finally {
  await B?.close();
}

/* ------------------------------------------------------------- IV. the glazier regrets */
try {
  console.log('\nIV. A browser with WebGL forbidden (--disable-webgl --disable-3d-apis)');
  B = await launch(['--disable-webgl', '--disable-webgl2', '--disable-3d-apis', '--disable-gpu']);
  const {evaluate, goto, click, shot, problems} = B;
  check('the window opened', await goto(`${BASE}/index.html?hour=12`));
  check('no WebGL context exists in this browser', await evaluate(`!document.createElement('canvas').getContext('webgl') && !document.createElement('canvas').getContext('webgl2')`));
  check('it is painted in Canvas 2D instead', await evaluate(`document.documentElement.dataset.renderer`) === 'canvas2d');
  check('"The glazier regrets" is shown', await evaluate(`!document.querySelector('#regrets').hidden && /glazier regrets/i.test(document.querySelector('#regrets').textContent)`));
  check('the log says why', (await evaluate(`glazier.log`)).some(l => /No WebGL/.test(l)));
  const pts = await evaluate(`({quarry: glazier.screenOf(-0.82, 0.25), mothship: glazier.screenOf(0.2, 0.2), stone: glazier.screenOf(1.3, -0.6)})`);
  const at = h => evaluate(`(() => { glazier.setHour(${h}); const p = ${JSON.stringify(pts)}; return Object.fromEntries(Object.entries(p).map(([k, [x, y]]) => [k, glazier.pixel(x, y)])); })()`);
  const noon = await at(12), night = await at(23);
  console.log(`     noon quarry ${fmt(noon.quarry)}  night quarry ${fmt(night.quarry)}`);
  check('the distemper window is painted (glass differs from stone)', fmt(noon.quarry) !== fmt(noon.stone));
  check('and still keeps the hours: noon brighter than night', lum(noon.quarry) > 1.8 * lum(night.quarry));
  check('night is blue here too', night.quarry[2] > night.quarry[0]);
  await evaluate(`glazier.setHour(12)`); await shot('regrets');
  const [x, y] = await evaluate(`glazier.screenOf(Glass.PANELS[5].x, Glass.PANELS[5].y)`);
  await click(x, y);
  check('clicking still reads the legend (Mayor Mittens)', await evaluate(`document.querySelector('#legend').dataset.key`) === 'mittens');
  check('no console errors', problems.length === 0, problems.join(' | '));
} catch (e) {
  check('the second inspection', false, e.stack);
} finally {
  await B?.close();
  server.close();
}

console.log(`\n${pass} glazed, ${fail} cracked. ${fail ? 'The glazier fetches more lead.' : 'The window is fit for His Mothship. Long may the lamp shine.'}`);
process.exit(fail ? 1 : 0);

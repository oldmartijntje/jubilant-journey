#!/usr/bin/env node
// The Rodeo Commission inspects the Lamp Rodeo. No dependencies.
//   node projects/lamp-rodeo/test/rodeo.test.mjs
//   NO_BROWSER=1 node projects/lamp-rodeo/test/rodeo.test.mjs     (only Part I, the physics)
//   SHOTS=1 node projects/lamp-rodeo/test/rodeo.test.mjs          (also saves screenshots in test/.shots/)
// Part I tests rodeo-physics.js in node. Part II drives headless Chromium (ALWAYS --mute-audio) over DevTools,
// with a fake gamepad and a fake pointer lock.
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const P = createRequire(import.meta.url)(path.join(ROOT, 'rodeo-physics.js'));
const CHROMIUM = process.env.CHROMIUM || '/usr/bin/chromium';
const PAGE = pathToFileURL(path.join(ROOT, 'index.html')).href;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  YEEHAW' : '  BUCKED'} ${name}${detail ? `  (${detail})` : ''}`);
};
const SEEDS = [1, 2, 3, 42, 99, 1234, 2026, 31337];

console.log('\nThe Rodeo Commission inspects the Lamp Rodeo');
console.log('\nI. The physics (pure, in node)');
{
  const a = P.simulate(42, P.steadyRider(), 60), b = P.simulate(42, P.steadyRider(), 60);
  check('same seed, same inputs, same ride (to the last step)', a.ride.steps === b.ride.steps && a.ride.tilt === b.ride.tilt && JSON.stringify(a.log) === JSON.stringify(b.log));
  const c = P.simulate(43, P.steadyRider(), 60);
  check('a different seed is a different lamp', c.ride.steps !== a.ride.steps || c.ride.tilt !== a.ride.tilt);
  check('the RNG is seedable and stays in [0, 1)', (() => { const r1 = P.rng(5), r2 = P.rng(5); const xs = Array.from({length: 1000}, r1); return xs.every(x => x >= 0 && x < 1) && xs[999] === Array.from({length: 1000}, r2)[999]; })());

  const still = P.createRide(1);
  for (let i = 0; i < 60; i++) P.step(still, {lean: 0});
  check('before the first buck, an upright moth with no input mostly stays put', Math.abs(still.tilt) < 0.3 && !still.thrown, still.tilt.toFixed(3));

  const idle = SEEDS.map(s => P.simulate(s, null, 120).time);
  check('a moth that does nothing is thrown within 4 seconds', idle.every(t => t < 4), idle.map(t => t.toFixed(2)).join(' '));
  const steady = SEEDS.map(s => P.simulate(s, P.steadyRider(), 120).time);
  check('a steady rider lasts at least 3x longer than doing nothing', steady.every((t, i) => t > idle[i] * 3), steady.map(t => t.toFixed(1)).join(' '));
  const flapper = SEEDS.map(s => P.simulate(s, r => ({lean: P.clamp(-(2.4 * r.tilt + 0.9 * r.omega), -1, 1), flap: r.flapCool <= 0 && Math.abs(r.omega) > 2}), 120).time);
  check('flapping at the right moments helps', flapper.reduce((x, y) => x + y) > steady.reduce((x, y) => x + y), flapper.map(t => t.toFixed(1)).join(' '));
  check('but everyone gets thrown eventually (no infinite rides)', flapper.every(t => t < 120));
  const wrong = SEEDS.map(s => P.simulate(s, r => ({lean: P.clamp(2.4 * r.tilt + 0.9 * r.omega, -1, 1)}), 120).time);
  check('leaning WITH the tilt throws you even faster than doing nothing', wrong.reduce((x, y) => x + y) < idle.reduce((x, y) => x + y));

  // a human-ish rider: arrow keys only, reacting 0.2s late
  const human = SEEDS.map(s => { const h = []; return P.simulate(s, r => { h.push([r.tilt, r.omega]); const [t, o] = h[Math.max(0, h.length - 13)]; const v = t + 0.4 * o; return {lean: Math.abs(v) < 0.08 ? 0 : -Math.sign(v)}; }, 120).time; });
  check('a keyboard rider with human reflexes can make an 8-second ride', human.some(t => t >= 8), human.map(t => t.toFixed(1)).join(' '));

  const ev = P.simulate(7, P.steadyRider(), 120).log;
  const types = new Set(ev.map(e => e.type));
  check('a ride has bucks, a milestone and ends with exactly one "thrown"', types.has('buck') && types.has('milestone') && ev.filter(e => e.type === 'thrown').length === 1 && ev.at(-1).type === 'thrown');
  const bucks = ev.filter(e => e.type === 'buck');
  check('bucks get stronger as the ride goes on', P.buckStrength({rules: P.RULES}, 30) > P.buckStrength({rules: P.RULES}, 0) * 2 && bucks.at(-1).strength > bucks[0].strength * 0.9);
  check('bucks go both ways', new Set(bucks.map(b => b.dir)).size === 2 || bucks.length < 4);

  const fr = P.createRide(3); fr.omega = 3; fr.tilt = 0.5;
  const e1 = P.step(fr, {lean: 0, flap: true});
  check('a flap kills most of the spin and straightens up', e1.some(e => e.type === 'flap') && Math.abs(fr.omega) < 1.5 && fr.tilt < 0.5, `omega ${fr.omega.toFixed(2)}`);
  const e2 = P.step(fr, {lean: 0, flap: true});
  check('a second flap straight away is too tired', e2.some(e => e.type === 'flap-tired') && fr.flaps === 1);
  for (let i = 0; i < 80; i++) P.step(fr, P.steadyRider()(fr));
  check('wings recover after the cooldown', !fr.thrown && fr.flapCool === 0);

  const th = P.createRide(9); th.tilt = 1.04; th.omega = 2;
  const e3 = P.step(th, {lean: 0});
  check('past the max tilt the moth is thrown, to the right side', th.thrown && th.thrownSide === 1 && e3.some(e => e.type === 'thrown' && e.side === 1));
  check('a thrown ride does not move any more', P.step(th, {lean: 1}).length === 0 && th.tilt === th.tilt);
  const wob = P.createRide(9); wob.tilt = -0.7;
  check('tilting past the wobble line says whoa, to the left', P.step(wob, {lean: 0}).some(e => e.type === 'wobble' && e.side === -1));
  check('lean input is clamped and NaN-proof', (() => { const r = P.createRide(1); P.step(r, {lean: 9}); const a = r.lean; P.step(r, {lean: NaN}); return a === 1 && r.lean === 0; })());

  check('deadzone: small stick wobbles are ignored', P.deadzone(0.1) === 0 && P.deadzone(-0.14) === 0);
  check('deadzone: rescaled, full tilt is 1', P.deadzone(1) === 1 && P.deadzone(-1) === -1 && Math.abs(P.deadzone(0.575) - 0.5) < 1e-9);
  check('pointer lean: movementX to the right leans right', P.pointerLean(0, 40, P.DT) > 0.3);
  check('pointer lean: it drifts back to centre on its own', (() => { let l = 0.8; for (let i = 0; i < 120; i++) l = P.pointerLean(l, 0, P.DT); return Math.abs(l) < 0.01; })());
  check('pointer lean: clamped to -1..1', P.pointerLean(0, -5000, P.DT) === -1);
  check('keys: left and right together cancel out', P.keyLean({left: true, right: true}) === 0 && P.keyLean({left: true}) === -1);
  check('mixing keys, stick and pointer clamps to 1', P.mixLean({keys: 1, stick: 0.8, pointer: 0.5}) === 1 && P.mixLean({keys: 0, stick: -0.25, pointer: 0}) === -0.25);

  let board = [];
  for (const [t, l] of [[3.2, 'A'], [12.5, 'B'], [8.04, 'C'], [1, 'D'], [20, 'E']]) board = P.addScore(board, {time: t, lamp: l, seed: 1}).board;
  check('the board keeps the best first', board.map(e => e.lamp).join('') === 'EBCAD');
  const r6 = P.addScore(board, {time: 0.5, lamp: 'F', seed: 1});
  check('a slow ride does not make a full board (rank 0)', r6.rank === 0 && r6.board.length === P.BOARD_SIZE);
  const r7 = P.addScore(board, {time: 30, lamp: 'G', seed: 1});
  check('a record goes in at rank 1 and pushes the slowest off', r7.rank === 1 && r7.board[0].lamp === 'G' && !r7.board.some(e => e.lamp === 'D'));
  check('a corrupt localStorage value gives an empty board', P.parseBoard('{nope').length === 0 && P.parseBoard('{"a":1}').length === 0);
  check('junk entries are dropped, the rest sorted', P.parseBoard(JSON.stringify([{time: 'x'}, {time: 2, lamp: 'L'}, null, {time: 5, lamp: 'M'}, {time: -1}])).map(e => e.lamp).join('') === 'ML');
  check('times are printed with two decimals', P.formatTime(8.0049) === '8.00s' && P.formatTime(12.3) === '12.30s');
  check('grades go from Greenhorn to Legend', P.grade(2) === 'Greenhorn' && P.grade(9) === 'Wrangler' && P.grade(20) === 'Lamp Whisperer' && P.grade(45) === 'Legend of the Lightbulb');

  check('the announcer is deterministic', P.announce('buck', 3, {lamp: 'Old Flicker', seed: 1}) === P.announce('buck', 3, {lamp: 'Old Flicker', seed: 1}));
  const thrownLine = P.announce('thrown', 1, {side: -1, time: '9.12s', grade: 'Wrangler', lamp: 'Shady Pete', seed: 4});
  check('the announcer fills in the blanks (no {braces} left)', !/[{}]/.test(thrownLine) && thrownLine.includes('9.12s'), thrownLine);
  check('every line template has every blank filled', Object.keys(P.LINES).every(k => P.LINES[k].every((_, i) => !/[{}]/.test(P.announce(k, i, {side: 1, time: '1s', grade: 'G', lamp: 'L', s: 10, n: 1, rank: 1})))));
  check('every seed gets a named lamp', SEEDS.every(s => P.LAMPS.includes(P.lampName(s))));
}

if (!process.env.NO_BROWSER) await browserPart();

console.log(`\n${pass} rides, ${fail} bucked off.`);
process.exit(fail ? 1 : 0);

/* ================================================================ II. the arena, in Chromium */
async function browserPart() {
  console.log('\nII. The arena (headless Chromium, muted, fake gamepad, fake pointer lock)');
  if (!fs.existsSync(CHROMIUM)) { check('chromium is available', false, CHROMIUM); return; }
  const profile = fs.mkdtempSync(path.join(HERE, '.profile-'));
  // --mute-audio: ALWAYS. Otherwise the tiny moth crowd cheers through the human's speakers.
  const chrome = spawn(CHROMIUM, ['--headless', '--mute-audio', '--no-first-run', '--no-default-browser-check',
    '--disable-gpu', '--allow-file-access-from-files', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'],
  {stdio: ['ignore', 'ignore', 'pipe']});
  try {
    const wsUrl = await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('chromium did not open a DevTools port')), 15000);
      let buf = '';
      chrome.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); res(m[1]); } });
    });
    const ws = new WebSocket(wsUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let nextId = 1; const pending = new Map(); const errors = [];
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { const {res, rej} = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text);
    };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
      const id = nextId++; pending.set(id, {res, rej}); ws.send(JSON.stringify({id, method, params, sessionId}));
    });
    const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
    const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
    const S = (m, p) => send(m, p, sessionId);
    await S('Runtime.enable'); await S('Log.enable'); await S('Page.enable');
    await S('Emulation.setDeviceMetricsOverride', {width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false});
    await S('Emulation.setFocusEmulationEnabled', {enabled: true});
    // Before the page loads: count AudioContexts, and fit a fake gamepad and a fake pointer lock.
    await S('Page.addScriptToEvaluateOnNewDocument', {source: `
      window.__contexts = 0;
      const Real = window.AudioContext;
      window.AudioContext = class extends Real { constructor(...a) { super(...a); window.__contexts++; } };

      // a fake gamepad: the test moves the stick and presses buttons through window.__pad
      window.__rumbles = [];
      window.__pad = {
        id: 'Fake Rodeo Pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
        axes: [0, 0, 0, 0],
        buttons: Array.from({length: 17}, () => ({pressed: false, touched: false, value: 0})),
        vibrationActuator: { type: 'dual-rumble', playEffect(type, params) { window.__rumbles.push({type, ...params}); return Promise.resolve('complete'); } },
      };
      window.__padPlugged = false;
      navigator.getGamepads = () => [window.__padPlugged ? window.__pad : null, null, null, null];
      window.__press = (i, on) => { window.__pad.buttons[i] = {pressed: on, touched: on, value: on ? 1 : 0}; };

      // a fake pointer lock: 'ok' locks, 'fail' fires pointerlockerror and rejects
      window.__lockMode = 'ok'; window.__lockCalls = 0;
      let locked = null;
      Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get() { return locked; } });
      Element.prototype.requestPointerLock = function () {
        window.__lockCalls++;
        if (window.__lockMode === 'fail') {
          setTimeout(() => document.dispatchEvent(new Event('pointerlockerror')), 0);
          return Promise.reject(new DOMException('no lock for you', 'NotSupportedError'));
        }
        locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange')), 0);
        return Promise.resolve();
      };
      Document.prototype.exitPointerLock = function () { if (locked) { locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange')), 0); } };
    `});
    // evaluate WITHOUT a user gesture, so the page can't sneak audio in through us
    const ev = async expr => {
      const r = await S('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true});
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const center = async sel => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({block: 'center'}); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.3]; })()`);
    const click = async sel => { // a real mouse click
      const [x, y] = await center(sel);
      for (const type of ['mousePressed', 'mouseReleased']) await S('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1});
    };
    const key = async (code, type = 'both') => {
      const keyName = {ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', Space: ' ', Enter: 'Enter', Escape: 'Escape', KeyP: 'p', KeyD: 'd'}[code];
      const vk = {ArrowLeft: 37, ArrowRight: 39, Space: 32, Enter: 13, Escape: 27, KeyP: 80, KeyD: 68}[code];
      if (type !== 'up') await S('Input.dispatchKeyEvent', {type: 'rawKeyDown', code, key: keyName, windowsVirtualKeyCode: vk});
      if (type !== 'down') await S('Input.dispatchKeyEvent', {type: 'keyUp', code, key: keyName, windowsVirtualKeyCode: vk});
    };
    const until = async (expr, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ev(expr)) return true; await sleep(50); } return false; };
    const shot = async name => {
      if (!process.env.SHOTS) return;
      const {data} = await S('Page.captureScreenshot', {format: 'png'});
      fs.mkdirSync(path.join(HERE, '.shots'), {recursive: true});
      fs.writeFileSync(path.join(HERE, '.shots', name), Buffer.from(data, 'base64'));
      console.log(`    screenshot: test/.shots/${name}`);
    };

    await S('Page.navigate', {url: PAGE + '?seed=42'});
    await until(`document.readyState === 'complete' && !!window.__rodeo && window.__rodeo.frames > 2`);
    await ev(`localStorage.clear()`);

    check('the arena opens idle with the gate up and an empty board', await ev(`__rodeo.mode === 'idle' && !document.querySelector('#gate').hidden && !!document.querySelector('#board .empty')`));
    check('rAF is running (the lamp breathes)', await until(`__rodeo.frames > 10`));
    check('no AudioContext before any click', (await ev(`window.__contexts`)) === 0);

    // --- keyboard only: Enter starts a ride, silently (no click yet)
    await ev(`document.activeElement && document.activeElement.blur()`);
    await key('Enter');
    check('Enter starts a ride from the keyboard', await until(`__rodeo.mode === 'riding'`, 3000));
    check('...and still no AudioContext (keys are not a click)', (await ev(`window.__contexts`)) === 0);
    check('the seed comes from ?seed=42', (await ev(`__rodeo.ride.seed`)) === 42 && (await ev(`__rodeo.ride.lamp`)) === P.lampName(42));
    check('the announcer opens the chute', /chute|BUCKING|gate/i.test(await ev(`document.querySelector('#announcer').textContent`)));
    await key('ArrowRight', 'down'); await sleep(120);
    check('holding → leans right', (await ev(`__rodeo.ride.lean`)) === 1);
    await key('ArrowRight', 'up'); await key('ArrowLeft', 'down'); await sleep(120);
    check('holding ← leans left', (await ev(`__rodeo.ride.lean`)) === -1);
    await key('ArrowLeft', 'up');
    await key('Space'); await sleep(100);
    check('Space flaps', (await ev(`__rodeo.ride.flaps`)) === 1);
    await key('KeyP'); await sleep(100);
    const tp = await ev(`__rodeo.ride.t`); await sleep(300);
    check('P pauses (time stands still)', (await ev(`__rodeo.mode`)) === 'paused' && (await ev(`__rodeo.ride.t`)) === tp);
    await key('KeyP');
    check('P again resumes', await until(`__rodeo.mode === 'riding' && __rodeo.ride.t > ${tp}`, 2000));
    check('with nobody steering, the moth is thrown', await until(`__rodeo.mode === 'thrown'`, 12000));
    const r1 = await ev(`({t: __rodeo.ride.t, board: __rodeo.board, stored: localStorage.getItem('lamp-rodeo-records'), rows: document.querySelectorAll('#board li:not(.empty)').length, line: document.querySelector('#announcer').textContent})`);
    check('the ride goes on the board and into localStorage', r1.rows === 1 && JSON.parse(r1.stored)[0].lamp === P.lampName(42) && Math.abs(r1.board[0].time - r1.t) < 0.02);
    check('the announcer calls the throw with the time', r1.line.includes(P.formatTime(r1.t)), r1.line);
    check('no sounds were played without a click', JSON.stringify(await ev(`__rodeo.sounds`)) === '{}');
    await shot('thrown.png');

    // --- the mouse: a click grabs the reins (pointer lock) and starts the sound
    await sleep(800);
    await click('#arena');
    check('clicking the arena creates exactly one AudioContext', await until(`window.__contexts === 1`, 2000));
    check('...asks for pointer lock and gets it', await until(`__rodeo.locked && document.querySelector('#rein-mouse').classList.contains('on')`, 2000) && (await ev(`window.__lockCalls`)) === 1);
    check('...and starts ride number two', (await ev(`__rodeo.mode`)) === 'riding');
    check('the crowd cheers the start (a sound, now that we clicked)', await until(`(__rodeo.sounds.cheer || 0) >= 1`, 2000));
    await ev(`for (let i = 0; i < 6; i++) document.dispatchEvent(new MouseEvent('mousemove', {movementX: 30, movementY: 0}))`);
    await sleep(60);
    check('movementX to the right leans right', (await ev(`__rodeo.inputs.pointer`)) > 0.4, String(await ev(`__rodeo.inputs.pointer`)));
    const flaps0 = await ev(`__rodeo.ride.flaps`);
    await click('#arena'); await sleep(100);
    check('a click while locked flaps (and does not start a new ride)', (await ev(`__rodeo.ride.flaps`)) === flaps0 + 1 && (await ev(`window.__lockCalls`)) === 1 && (await ev(`__rodeo.mode`)) === 'riding');
    // a mouse autopilot: steers ONLY by dispatching mousemove events with movementX, like a (very calm) hand
    await ev(`window.__auto = true; (function steer() {
      const r = __rodeo.ride;
      if (window.__auto && r && __rodeo.mode === 'riding') {
        const want = Math.max(-1, Math.min(1, -(2.4 * r.tilt + 0.9 * r.omega)));
        const dx = Math.round((want - __rodeo.inputs.pointer * 0.96) / 0.01);
        document.dispatchEvent(new MouseEvent('mousemove', {movementX: dx, movementY: 0}));
      }
      if (window.__auto) requestAnimationFrame(steer);
    })()`);
    check('steering with the locked mouse alone keeps the moth on past 5 seconds', await until(`__rodeo.mode !== 'riding' || __rodeo.ride.t > 5`, 9000) && (await ev(`__rodeo.mode`)) === 'riding', `t=${(await ev(`__rodeo.ride.t`)).toFixed(2)}`);
    check('the lamp bucked with a thump along the way', (await ev(`__rodeo.sounds.buck || 0`)) >= 1);
    if ((await ev(`__rodeo.mode`)) === 'riding') {
      await ev(`document.exitPointerLock()`);   // what Esc does
      check('letting go of the reins (Esc / lock lost) pauses the ride', await until(`__rodeo.mode === 'paused' && !__rodeo.locked`, 2000));
      check('the announcer says the reins were dropped', (await ev(`document.querySelector('#announcer').textContent`)).includes('reins'));
      await sleep(1500);
      check('...and the mouse lean drifts back to centre', Math.abs(await ev(`__rodeo.inputs.pointer`)) < 0.1);
      await shot('paused.png');
      await click('#arena');
      check('clicking the arena grabs the reins again and resumes', await until(`__rodeo.mode === 'riding' && __rodeo.locked`, 2000));
    } else check('(ride two ended before Esc could be tested)', false);
    await ev(`window.__auto = false`);
    check('ride two is thrown too', await until(`__rodeo.mode === 'thrown'`, 15000));
    check('the throw went whoa and BONK', await until(`(__rodeo.sounds.bonk || 0) >= 1 && (__rodeo.sounds.whoa || 0) >= 1`, 2000));
    check('the board has two rides, best first', await ev(`__rodeo.board.length === 2 && __rodeo.board[0].time >= __rodeo.board[1].time`));
    await ev(`document.exitPointerLock()`);
    await until(`!__rodeo.locked`, 1000);

    // --- the gamepad
    await ev(`window.__padPlugged = true; (() => { const e = new Event('gamepadconnected'); e.gamepad = window.__pad; window.dispatchEvent(e); })()`);
    check('a connected gamepad is noticed by name', await until(`__rodeo.pad.startsWith('Fake Rodeo Pad') && document.querySelector('#rein-pad').classList.contains('on')`, 1000));
    check('the announcer welcomes it', (await ev(`document.querySelector('#announcer').textContent`)).includes('gamepad'));
    await sleep(800);
    await ev(`__press(0, true)`); await sleep(80); await ev(`__press(0, false)`);
    check('A starts a ride', await until(`__rodeo.mode === 'riding'`, 2000));
    await ev(`__pad.axes[0] = 0.8`); await sleep(80);
    check('the left stick leans (with a deadzone)', Math.abs((await ev(`__rodeo.inputs.stick`)) - P.deadzone(0.8)) < 1e-9 && (await ev(`__rodeo.ride.lean`)) > 0.7);
    await ev(`__pad.axes[0] = 0.08`); await sleep(80);
    check('a tiny stick wobble is ignored', (await ev(`__rodeo.inputs.stick`)) === 0);
    await ev(`__pad.axes[0] = 0`);
    await ev(`__press(0, true)`); await sleep(80);
    check('A flaps', (await ev(`__rodeo.ride.flaps`)) === 1);
    await sleep(200);
    check('holding A is one flap, not a flurry', (await ev(`__rodeo.ride.flaps`)) === 1);
    await ev(`__press(0, false)`);
    check('the pad rumbles when the lamp bucks (guarded dual-rumble)', await until(`window.__rumbles.length >= 1`, 6000) && (await ev(`window.__rumbles[0].type === 'dual-rumble' && window.__rumbles[0].strongMagnitude > 0 && window.__rumbles[0].strongMagnitude <= 1`)));
    check('ride three is thrown', await until(`__rodeo.mode === 'thrown'`, 15000));
    check('...with a big rumble', await until(`window.__rumbles.some(r => r.strongMagnitude === 1 && r.duration >= 400)`, 1000));
    // a pad without a vibration motor (and one whose motor throws) must not break anything
    await ev(`window.__pad.vibrationActuator = { playEffect() { throw new Error('motor on fire'); } }`);
    await sleep(800);
    await ev(`__press(0, true)`); await sleep(80); await ev(`__press(0, false)`);
    check('a pad whose rumble motor throws still rides', await until(`__rodeo.mode === 'riding'`, 2000));
    await ev(`delete window.__pad.vibrationActuator`);
    check('a pad with no rumble at all still rides to the end', await until(`__rodeo.mode === 'thrown'`, 15000));
    await ev(`window.__padPlugged = false; (() => { const e = new Event('gamepaddisconnected'); e.gamepad = window.__pad; window.dispatchEvent(e); })()`);
    check('unplugging the pad is noticed', await until(`__rodeo.pad === '' && !document.querySelector('#rein-pad').classList.contains('on')`, 1000));

    // --- pointer lock refused: fall back to keys, announce once
    await ev(`window.__lockMode = 'fail'`);
    const linesBefore = await ev(`__rodeo.lines.filter(l => l.type === 'lockerror').length`);
    await sleep(800);
    await click('#arena');
    check('if pointer lock is refused, the ride starts anyway', await until(`__rodeo.mode === 'riding'`, 2000));
    await sleep(300);
    check('...and the announcer suggests the keyboard, exactly once', (await ev(`__rodeo.lines.filter(l => l.type === 'lockerror').length`)) === linesBefore + 1 && (await ev(`document.querySelector('#announcer').textContent`)).includes('arrow keys'));
    check('...still only one AudioContext', (await ev(`window.__contexts`)) === 1);
    await key('KeyD', 'down'); await sleep(100);
    check('D leans right too', (await ev(`__rodeo.ride.lean`)) === 1);
    await key('KeyD', 'up');
    await shot('riding.png');
    await until(`__rodeo.mode === 'thrown'`, 15000);

    // --- the board survives a reload, and a corrupt one doesn't crash
    const best = await ev(`__rodeo.board[0].time`);
    await S('Page.reload'); await until(`document.readyState === 'complete' && !!window.__rodeo && __rodeo.frames > 2`);
    check('records survive a reload', (await ev(`document.querySelectorAll('#board li:not(.empty)').length`)) === 5 && (await ev(`document.querySelector('#best').textContent`)) === P.formatTime(best));
    await click('#wipe');
    check('raking the sawdust clears the records', (await ev(`localStorage.getItem('lamp-rodeo-records')`)) === '[]' && !!(await ev(`document.querySelector('#board .empty')`)));
    await ev(`localStorage.setItem('lamp-rodeo-records', '{this is not json')`);
    await S('Page.reload'); await until(`document.readyState === 'complete' && !!window.__rodeo && __rodeo.frames > 2`);
    check('a corrupt record book shows an empty board instead of crashing', await ev(`!!document.querySelector('#board .empty') && document.querySelector('#best').textContent === '–'`));
    check('no AudioContext after a reload until clicked again', (await ev(`window.__contexts`)) === 0);
    await shot('arena.png');

    check('no errors in the console', errors.length === 0, errors.join(' | '));
    ws.close();
  } catch (e) {
    check('the browser inspection ran to the end', false, e.message);
  } finally {
    chrome.kill('SIGKILL');
    await sleep(200);
    fs.rmSync(profile, {recursive: true, force: true});
  }
}

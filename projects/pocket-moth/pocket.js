// Pocket Moth: the page. All the physics lives in physics.mjs (plain functions, tested under Node);
// this file wires it to the phone: DeviceOrientation/DeviceMotion, Vibration, Screen Wake Lock,
// Fullscreen, Screen Orientation and (very quiet) Web Audio. Nothing sounds or buzzes before a tap.
import * as P from './physics.mjs';

const $ = id => document.getElementById(id);
const stage = $('stage'), canvas = $('sky'), g = canvas.getContext('2d');
const app = $('app');
const MAX_GAIN = 0.08, GAIN = 0.06; // the human's speakers are sacred
const coarse = matchMedia('(pointer: coarse)').matches;

const state = {
  w: 0, h: 0, dpr: 1,
  orientation: 'portrait', screenType: '', screenAngle: 0,
  lampHome: { x: 0, y: 0 }, lamp: { x: 0, y: 0 },
  moth: null, mood: P.createMood(), temperament: 'calm',
  bloop: P.createBloop(), bloopAt: null, shake: P.createShake(), wiggle: P.createWiggle(),
  tilt: { x: 0, y: 0 }, neutral: P.NEUTRAL, lastOrient: null,
  steer: 'pointer', sensorsLive: false, motionLive: false, motionPermission: 'not-needed',
  bonks: 0, shakes: 0, armed: false, muted: false, buzzOn: true, buzzes: 0,
  wantLamp: false, wakeLockHeld: false, lampMode: false, fullscreen: false,
  sparks: [], time: 0,
};

// ---------------- sizing and orientation ----------------

function readOrientation() {
  const so = screen.orientation;
  if (so && so.type) { state.screenType = so.type; state.screenAngle = so.angle || 0; }
  else {
    state.screenAngle = typeof window.orientation === 'number' ? window.orientation : 0;
    state.screenType = matchMedia('(orientation: landscape)').matches ? 'landscape' : 'portrait';
  }
  state.orientation = state.screenType.startsWith('landscape') ? 'landscape' : 'portrait';
}

function resize() {
  const r = stage.getBoundingClientRect();
  const ow = state.w, oh = state.h, oldOrient = state.orientation;
  state.w = Math.max(1, r.width); state.h = Math.max(1, r.height);
  state.dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(state.w * state.dpr); canvas.height = Math.round(state.h * state.dpr);
  readOrientation();
  state.lampHome = P.lampPosition(state.w, state.h, state.orientation);
  if (!state.moth) state.moth = P.createMoth(state.w * 0.5, state.h * 0.82, 1);
  else if (ow && oh) state.moth = { ...state.moth, x: state.moth.x * state.w / ow, y: state.moth.y * state.h / oh };
  if (state.orientation !== oldOrient && ow) toast(state.orientation === 'landscape' ? 'Landscape: the lamp moves over.' : 'Portrait: the lamp hangs back up top.');
  state.lamp = P.bloopScene(state.bloop, state.lampHome, state.w, state.h, state.orientation).lamp;
  renderCaps();
}
addEventListener('resize', resize);
if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', resize);
else addEventListener('orientationchange', resize);

// ---------------- steering: sensors, or the pointer standing in ----------------

addEventListener('deviceorientation', e => {
  if (e.beta == null && e.gamma == null) return; // desktop Chrome fires one of these, full of nulls
  state.lastOrient = { beta: e.beta, gamma: e.gamma };
  if (!state.sensorsLive) { state.sensorsLive = true; state.steer = 'tilt'; renderCaps(); }
  state.tilt = P.tiltFromOrientation(e.beta, e.gamma, state.screenAngle, state.neutral);
});

addEventListener('devicemotion', e => {
  const mag = P.motionMagnitude(e.acceleration, e.accelerationIncludingGravity);
  if (!state.motionLive && (e.acceleration?.x != null || e.accelerationIncludingGravity?.x != null)) { state.motionLive = true; renderCaps(); }
  const r = P.feedShake(state.shake, mag, performance.now() / 1000);
  state.shake = r.shake;
  if (r.shook) doShake('phone');
});

function local(e) { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
stage.addEventListener('pointermove', e => {
  if (state.sensorsLive) return;
  const p = local(e);
  state.tilt = P.tiltFromPointer(p.x, p.y, state.w, state.h);
  const r = P.feedPointer(state.wiggle, p.x, e.timeStamp / 1000);
  state.wiggle = r.wiggle;
  if (r.shook) doShake('wiggle');
});
stage.addEventListener('pointerleave', () => { if (!state.sensorsLive) state.tilt = { x: 0, y: 0 }; });
stage.addEventListener('pointerdown', e => {
  const p = local(e), b = state.bloopAt;
  if (b && Math.hypot(p.x - b.x, p.y - b.y) < 48) {
    const was = state.bloop.phase;
    state.bloop = P.shooBloop(state.bloop);
    toast(was === 'carrying' ? 'Bloop drops the lamp and scarpers. The moth is very relieved.' : 'Bloop flees, empty-handed.', 'bloop');
    chirp();
  }
});

// ---------------- the tap that wakes everything ----------------

const needsPermission = typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
if (needsPermission) { state.motionPermission = 'needed'; $('wake-small').textContent = 'lets the moth feel your phone tilt, and turns on the (quiet) sound'; }

$('wake').addEventListener('click', async () => {
  state.armed = true;
  wakeAudio();
  $('wake').hidden = true;
  if (needsPermission) {
    // iOS: must be asked inside the tap, both at once, before any await
    const asks = [DeviceMotionEvent.requestPermission()];
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') asks.push(DeviceOrientationEvent.requestPermission());
    try {
      const answers = await Promise.all(asks);
      state.motionPermission = answers.every(a => a === 'granted') ? 'granted' : 'denied';
    } catch { state.motionPermission = 'denied'; }
    toast(state.motionPermission === 'granted' ? 'The moth can feel your phone now. Tilt it!' : 'No motion allowed, so drag your finger to steer.');
  } else toast(state.sensorsLive ? 'Awake! Tilt to steer, shake to bonk.' : 'Awake! Move your pointer to steer.');
  renderCaps();
});

// ---------------- sound (Web Audio, only after the tap, master gain at most 0.08) ----------------

let ac = null, master = null, noise = null;
function wakeAudio() {
  if (ac) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain();
  master.gain.value = state.muted ? 0 : GAIN;
  master.connect(ac.destination);
  noise = ac.createBuffer(1, Math.round(ac.sampleRate * 0.25), ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  if (ac.state === 'suspended') ac.resume().catch(() => {});
}
function setMasterGain() {
  if (!master) return;
  master.gain.cancelScheduledValues(0);
  master.gain.value = state.muted ? 0 : Math.min(GAIN, MAX_GAIN);
}
const quiet = () => !ac || state.muted;
function env(node, t, peak, dur) {
  node.gain.setValueAtTime(0.0001, t);
  node.gain.exponentialRampToValueAtTime(peak, t + 0.006);
  node.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}
function bonkSound(cause) {
  if (quiet()) return;
  const t = ac.currentTime;
  const o = ac.createOscillator(), og = ac.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(cause === 'shake' ? 300 : 240, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.18);
  env(og, t, 0.9, 0.22); o.connect(og).connect(master); o.start(t); o.stop(t + 0.25);
  const tk = ac.createOscillator(), tg = ac.createGain(); // the glass "tink" of a lamp
  tk.type = 'triangle'; tk.frequency.value = 1320;
  env(tg, t, 0.22, 0.1); tk.connect(tg).connect(master); tk.start(t); tk.stop(t + 0.12);
}
function flutterSound(speed) {
  if (quiet() || !noise) return;
  const t = ac.currentTime;
  const s = ac.createBufferSource(); s.buffer = noise;
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 600 + Math.min(speed, 800); f.Q.value = 1.3;
  const gn = ac.createGain(); env(gn, t, 0.1 + 0.3 * Math.min(1, speed / 500), 0.05);
  s.connect(f).connect(gn).connect(master); s.start(t, Math.random() * 0.15); s.stop(t + 0.06);
}
function chirp() { // Bloop's little "eep"
  if (quiet()) return;
  const t = ac.currentTime, o = ac.createOscillator(), og = ac.createGain();
  o.type = 'square'; o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(1600, t + 0.08);
  env(og, t, 0.12, 0.1); o.connect(og).connect(master); o.start(t); o.stop(t + 0.12);
}

// ---------------- wing-buzz (Vibration API) ----------------

let lastBuzz = -1e9;
function buzz(cause) {
  if (!state.armed || !state.buzzOn || typeof navigator.vibrate !== 'function') return;
  const now = performance.now();
  if (now - lastBuzz < 250) return; // never a constant rattle
  lastBuzz = now;
  try { if (navigator.vibrate(P.buzzPattern(cause)) !== false) state.buzzes++; } catch {}
}

// ---------------- screen wake lock ----------------

let sentinel = null;
const hasWakeLock = 'wakeLock' in navigator && navigator.wakeLock && typeof navigator.wakeLock.request === 'function';
async function acquireLock() {
  try {
    const s = await navigator.wakeLock.request('screen');
    if (!state.wantLamp || document.visibilityState === 'hidden') { s.release().catch(() => {}); return; }
    sentinel = s;
    s.addEventListener?.('release', () => { if (sentinel === s) sentinel = null; renderButtons(); });
  } catch (e) {
    state.wantLamp = false;
    toast("The lamp couldn't stay on: " + (e && (e.message || e.name)));
  }
  renderButtons();
}
function releaseLock() {
  const s = sentinel; sentinel = null;
  if (s) s.release().catch(() => {});
  renderButtons();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') releaseLock();
  else if (state.wantLamp && !sentinel) acquireLock();
});
$('keep').addEventListener('click', () => {
  if (!hasWakeLock) return;
  state.wantLamp = !state.wantLamp;
  if (state.wantLamp) { acquireLock(); toast('The lamp stays on: your screen won\'t dim while the moth plays.'); } else releaseLock();
  renderButtons();
});

// ---------------- lamp mode (Fullscreen API) ----------------

const canFull = !!(app.requestFullscreen || app.webkitRequestFullscreen) && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled ?? false);
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
function setLampMode(on) { state.lampMode = on; app.classList.toggle('lamp-mode', on); renderButtons(); requestAnimationFrame(resize); }
$('lampmode').addEventListener('click', async () => {
  if (!canFull) { setLampMode(!state.lampMode); return; } // no fullscreen (iPhone): just tidy the screen
  try {
    if (fsElement()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else await (app.requestFullscreen || app.webkitRequestFullscreen).call(app, { navigationUI: 'hide' });
  } catch (e) { setLampMode(!state.lampMode); }
});
const onFs = () => { state.fullscreen = fsElement() === app; setLampMode(state.fullscreen); };
document.addEventListener('fullscreenchange', onFs);
document.addEventListener('webkitfullscreenchange', onFs);

// ---------------- the other buttons ----------------

$('shake').addEventListener('click', () => doShake('button'));
$('mute').addEventListener('click', () => { state.muted = !state.muted; setMasterGain(); renderButtons(); });
$('buzz').addEventListener('click', () => {
  state.buzzOn = !state.buzzOn;
  if (!state.buzzOn && typeof navigator.vibrate === 'function') try { navigator.vibrate(0); } catch {}
  renderButtons();
});
$('level').addEventListener('click', () => {
  if (state.lastOrient) { state.neutral = P.rawTilt(state.lastOrient.beta, state.lastOrient.gamma, state.screenAngle); toast('Level! However you\'re holding it now counts as still.'); }
  else toast('No tilt sensor to level. (Your pointer is the tilt here: the middle is level.)');
});
addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input,textarea')) return;
  if (e.key === 's' || e.key === 'S') doShake('key');
  else if (e.key === 'm' || e.key === 'M') $('mute').click();
});

// ---------------- what happens ----------------

function doShake(source) {
  state.shakes++;
  state.mood = P.excite(state.mood, 'shake');
  state.moth = P.fling(state.moth, state.lamp);
  state.lastShakeSource = source;
  flutterSound(600);
}

function onBonk(ev) {
  state.bonks++;
  state.mood = P.excite(state.mood, 'bonk');
  $('bonks').textContent = state.bonks;
  bonkSound(ev.cause);
  buzz(ev.cause);
  const n = ev.cause === 'shake' ? 9 : 5;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 120;
    state.sparks.push({ x: state.moth.x, y: state.moth.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7 });
  }
  state.sparks.push({ x: state.moth.x, y: state.moth.y - 20, vx: 0, vy: -40, life: 0.9, word: ev.cause === 'shake' ? 'BONK!' : 'bonk' });
}

let lastPhase = state.bloop.phase, flapWraps = 0;
function step(dt) {
  state.time += dt;
  // Bloop
  state.bloop = P.stepBloop(state.bloop, dt);
  if (state.bloop.phase !== lastPhase) {
    if (state.bloop.phase === 'sneaking') { toast('Bloop is sneaking up on the lamp... tap him!', 'bloop'); chirp(); }
    if (state.bloop.phase === 'carrying') toast('Bloop has stolen the lamp! Tap Bloop to get it back.', 'bloop');
    if (lastPhase === 'carrying' && state.bloop.phase === 'returning' && !toastEl.textContent.startsWith('Bloop drops')) toast('Bloop gets bored and puts the lamp back.', 'bloop');
    lastPhase = state.bloop.phase;
  }
  const scene = P.bloopScene(state.bloop, state.lampHome, state.w, state.h, state.orientation);
  state.lamp = scene.lamp; state.bloopAt = scene.bloop;
  // mood
  state.mood = P.calmDown(state.mood, dt);
  const temper = P.temperamentOf(state.mood.excitement);
  if (temper !== state.temperament) {
    state.temperament = temper;
    $('mood').textContent = temper; $('mood-wrap').dataset.mood = temper;
    toast({ calm: 'The moth has calmed down.', giddy: 'The moth is giddy!', 'seeing stars': 'The moth is seeing stars.' }[temper]);
  }
  // the moth
  const prevFlap = state.moth.flap;
  const r = P.stepMoth(state.moth, { tilt: state.tilt, lamp: state.lamp, bounds: { w: state.w, h: state.h }, dt, dizzy: P.dizziness(state.mood.excitement) });
  state.moth = r.moth;
  r.events.forEach(onBonk);
  if (r.moth.flap < prevFlap && ++flapWraps % 2 === 0) {
    const sp = Math.hypot(r.moth.vx, r.moth.vy);
    if (sp > 60) flutterSound(sp);
  }
  // sparks
  for (const s of state.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.94; s.vy *= 0.94; s.life -= dt; }
  state.sparks = state.sparks.filter(s => s.life > 0);
}

// ---------------- drawing ----------------

const bgStars = Array.from({ length: 50 }, (_, i) => ({ x: (Math.sin(i * 91.7) + 1) / 2, y: (Math.cos(i * 37.3) + 1) / 2, r: 0.4 + ((i * 7) % 5) / 5 }));
function draw() {
  const { w, h, dpr, lamp, lampHome, moth } = state;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(243,234,216,.35)';
  for (const s of bgStars) { g.beginPath(); g.arc(s.x * w, s.y * h, s.r, 0, 7); g.fill(); }

  // the glow
  const flick = 1 + Math.sin(state.time * 13) * 0.02 + Math.sin(state.time * 3.1) * 0.03;
  const gr = g.createRadialGradient(lamp.x, lamp.y, 4, lamp.x, lamp.y, 190 * flick);
  gr.addColorStop(0, 'rgba(255,236,180,.55)'); gr.addColorStop(0.35, 'rgba(255,200,110,.16)'); gr.addColorStop(1, 'rgba(255,200,110,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  // the cord (it stretches comically when Bloop runs off with the lamp)
  g.strokeStyle = '#4a4150'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(lampHome.x, 0); g.quadraticCurveTo(lampHome.x, (lamp.y) * 0.6, lamp.x, lamp.y - 22); g.stroke();
  // the shade and the bulb
  g.fillStyle = '#3b2f45';
  g.beginPath(); g.moveTo(lamp.x - 10, lamp.y - 24); g.lineTo(lamp.x + 10, lamp.y - 24); g.lineTo(lamp.x + 26, lamp.y - 4); g.lineTo(lamp.x - 26, lamp.y - 4); g.closePath(); g.fill();
  g.fillStyle = '#fff3cf'; g.shadowColor = '#ffd27a'; g.shadowBlur = 24;
  g.beginPath(); g.arc(lamp.x, lamp.y + 4, 12, 0, 7); g.fill(); g.shadowBlur = 0;

  // Bloop
  const b = state.bloopAt;
  if (b) drawBloop(b.x, b.y, b.holding);

  drawMoth(moth);

  // sparks and bonk words
  for (const s of state.sparks) {
    g.globalAlpha = Math.max(0, Math.min(1, s.life / 0.5));
    if (s.word) { g.fillStyle = '#ff9f6b'; g.font = '800 18px ui-rounded, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(s.word, s.x, s.y); }
    else { g.fillStyle = '#ffd27a'; star(s.x, s.y, 3.5); }
  }
  g.globalAlpha = 1;
}
function star(x, y, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fill();
}
function drawMoth(m) {
  const open = 0.3 + 0.7 * Math.abs(Math.sin(m.flap * Math.PI * 2));
  g.save(); g.translate(m.x, m.y); g.rotate(m.heading + Math.PI / 2);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(3, 6, 14 * open, 7, 0, 0, 7); g.fill();
  for (const side of [-1, 1]) {
    g.save(); g.scale(side * open, 1);
    g.fillStyle = '#d9c7a6'; g.beginPath(); g.ellipse(9, -3, 10, 7, -0.5, 0, 7); g.fill();
    g.fillStyle = '#bfa983'; g.beginPath(); g.ellipse(7, 6, 7, 5, 0.5, 0, 7); g.fill();
    g.fillStyle = '#8c7a5c'; g.beginPath(); g.arc(10, -3, 2.2, 0, 7); g.fill();
    g.restore();
  }
  g.fillStyle = '#6e5c45'; g.beginPath(); g.ellipse(0, 1, 3.2, 9, 0, 0, 7); g.fill();
  g.strokeStyle = '#6e5c45'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(-1, -7); g.quadraticCurveTo(-5, -14, -7, -15); g.moveTo(1, -7); g.quadraticCurveTo(5, -14, 7, -15); g.stroke();
  g.restore();
  // dizzy stars: after a bonk, and always when it's seeing stars
  const n = state.temperament === 'seeing stars' ? 3 : m.stunned > 0 ? 2 : 0;
  g.fillStyle = '#ffd27a';
  for (let i = 0; i < n; i++) { const a = state.time * 5 + i * Math.PI * 2 / n; star(m.x + Math.cos(a) * 16, m.y - 18 + Math.sin(a) * 5, 3.5); }
}
function drawBloop(x, y, holding) {
  const bob = Math.sin(state.time * 18) * 1.5;
  g.save(); g.translate(x, y + bob);
  g.fillStyle = '#7be3a4';
  g.beginPath(); g.ellipse(0, 0, 18, 15, 0, 0, 7); g.fill();
  g.beginPath(); g.moveTo(-12, -9); g.lineTo(-16, -22); g.lineTo(-5, -13); g.moveTo(12, -9); g.lineTo(16, -22); g.lineTo(5, -13); g.fill(); // ears
  if (holding) { g.strokeStyle = '#7be3a4'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(10, -6); g.lineTo(24, -26); g.stroke(); }
  g.fillStyle = '#0d0b14';
  g.beginPath(); g.arc(-6, -3, 3, 0, 7); g.arc(6, -3, 3, 0, 7); g.fill();
  g.strokeStyle = '#0d0b14'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 3, 6, 0.2, Math.PI - 0.2); g.stroke();
  g.restore();
}

// ---------------- words on the page ----------------

const toastEl = $('toast');
let toastTimer = 0;
function toast(msg, kind = '') {
  toastEl.textContent = msg; toastEl.className = 'toast ' + kind; toastEl.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
}

function setBtn(id, pressed, label) {
  const el = $(id); el.setAttribute('aria-pressed', String(pressed));
  if (label) el.querySelector('.t').textContent = label;
}
function renderButtons() {
  state.wakeLockHeld = !!sentinel;
  setBtn('mute', state.muted, state.muted ? 'Muted' : 'Sound on');
  setBtn('buzz', state.buzzOn, state.buzzOn ? 'Buzz on' : 'Buzz off');
  setBtn('keep', state.wantLamp, state.wantLamp ? (sentinel ? 'Lamp stays on' : 'Lamp (paused)') : 'Keep the lamp on');
  setBtn('lampmode', state.lampMode, state.lampMode ? 'Leave lamp mode' : 'Lamp mode');
  $('keep').disabled = !hasWakeLock;
  renderCaps();
}

function renderCaps() {
  const pointerWord = coarse ? 'your finger' : 'your pointer';
  let steer;
  if (state.sensorsLive) steer = 'Tilt to steer, shake to bonk.';
  else if (state.motionPermission === 'needed' && !state.armed) steer = `If this is a phone, tap below so the moth can feel it tilt. Until then, ${pointerWord} stands in.`;
  else steer = `No tilt sensors here, so ${pointerWord} stands in for the phone: move it to tilt${coarse ? '' : ', wiggle it fast to shake'}.`;
  $('steer-note').textContent = steer;

  const secure = window.isSecureContext ? '' : ' (Phones only share their sensors over https, and this page is not on https.)';
  $('cap-tilt').textContent = state.sensorsLive ? 'Live! The moth is reading your phone\'s tilt (DeviceOrientation). "Level here" sets how you like to hold it.'
    : state.motionPermission === 'needed' ? `No tilt heard yet. Your browser may ask first (iPhones do): tap "Tap to wake the moth" and allow motion. Until then, ${pointerWord} stands in: its offset from the middle of the lamp's room is the tilt.`
    : state.motionPermission === 'denied' ? `Motion was not allowed, so ${pointerWord} stands in: its offset from the middle of the lamp's room is the tilt.`
    : `No tilt sensor heard (desktops have none), so ${pointerWord} stands in: its offset from the middle of the lamp's room is the tilt.` + secure;
  $('cap-shake').textContent = state.motionLive ? 'Live: shake your phone and the moth is flung into the lamp (DeviceMotion).'
    : 'No accelerometer heard, so press Shake!' + (coarse ? '' : ', press S, or wiggle your pointer fast from side to side') + '.';
  $('cap-buzz').textContent = typeof navigator.vibrate === 'function'
    ? `A tiny wing-buzz on every bonk (Vibration API), after your first tap, and never longer than 80 ms. Android phones feel it; desktops have no motor and quietly ignore it. The Buzz button turns it off.${state.buzzes ? ` Buzzed ${state.buzzes} times so far.` : ''}`
    : 'This browser has no Vibration API (iPhones don\'t, and some desktops), so the wing-buzz simply does nothing here.';
  $('cap-wake').textContent = hasWakeLock
    ? `Screen Wake Lock: "Keep the lamp on" stops your screen dimming while the moth plays. It lets go when you switch away and takes hold again when you come back.${state.wantLamp ? (sentinel ? ' Holding on now.' : ' Waiting for you to come back.') : ''}`
    : 'No Screen Wake Lock in this browser, so your screen may dim as usual.';
  $('cap-full').textContent = canFull ? 'Fullscreen: Lamp mode hides everything but the lamp, the moth and the bonk count.'
    : 'No fullscreen here (iPhone Safari only lets videos go fullscreen), so Lamp mode just tidies the screen instead. Add the page to your Home Screen for the full effect.';
  $('cap-orient').textContent = `Screen Orientation: you're in ${state.orientation} (${state.screenAngle}°). Turn the phone and the lamp moves.`;
}

// ---------------- go ----------------

resize();
renderButtons();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  step(dt); draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// a handle for the tests (and the curious)
window.__pocket = {
  loaded: true, state,
  advance(seconds) { for (let i = 0; i < Math.round(seconds * 60); i++) step(1 / 60); draw(); return true; },
  summonBloop() { state.bloop = P.summonBloop(state.bloop); return state.bloop.phase; },
  get audio() { return ac ? { made: true, gain: master.gain.value, state: ac.state } : { made: false }; },
  caps: { needsPermission, hasWakeLock, canFull, vibrate: typeof navigator.vibrate === 'function' },
};

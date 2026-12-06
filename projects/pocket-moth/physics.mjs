// Pocket Moth physics: plain functions, no DOM, no clocks, no Math.random unless you hand it one.
// Everything here runs under Node (see test/physics.test.mjs) and in the page (pocket.js).
// Units: pixels, seconds, and m/s² for the accelerometer. The screen's y axis points down.

export const G = 9.81;

export const TUNING = Object.freeze({
  tiltAccel: 720,     // px/s² at full tilt (tilt is -1..1 on each axis)
  attract: 260,       // px/s² pull toward the lamp when far away
  orbit: 90,          // the radius the moth likes to circle at
  swirl: 170,         // px/s² sideways, so it circles instead of diving in
  wobble: 120,        // px/s² of random jitter (multiplied when dizzy)
  drag: 1.6,          // 1/s
  maxSpeed: 900,      // px/s, except while flung by a shake
  lampRadius: 30,
  mothRadius: 14,
  bonkSpeed: 110,     // inward px/s needed for a lamp bonk to count
  bonkCooldown: 0.35, // s
  stun: 0.6,          // s of seeing-a-little-dizzy after a bonk
  wallBounce: 0.5,
  flapRate: 9,        // wingbeats per second at rest
});

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, u) => a + (b - a) * u;

// ---------- the lamp and the screen ----------

export function orientationOf(w, h) { return w > h ? 'landscape' : 'portrait'; }

// Portrait: the lamp hangs near the top middle. Landscape: it moves to the right, halfway up.
export function lampPosition(w, h, orientation = orientationOf(w, h)) {
  return orientation === 'landscape' ? { x: w * 0.72, y: h * 0.45 } : { x: w * 0.5, y: h * 0.3 };
}

// DeviceOrientation (beta = front/back, gamma = left/right, in degrees) to a "which way would a marble roll"
// vector in screen coordinates, each axis -1..1. 45° is full tilt. screenAngle is screen.orientation.angle
// (0, 90, 180, 270): the device's axes are rotated into the screen's. `neutral` is subtracted afterwards,
// in screen space, because people hold phones tipped back toward their face (about 35°, by default).
export const NEUTRAL = Object.freeze({ x: 0, y: 35 / 45 });
export function tiltFromOrientation(beta, gamma, screenAngle = 0, neutral = NEUTRAL, clamped = true) {
  if (beta == null || gamma == null || !isFinite(beta) || !isFinite(gamma)) return { x: 0, y: 0 };
  // beta past ±90 means the phone is upside down; fold it back so the marble still rolls the right way
  if (beta > 90) beta = 180 - beta; else if (beta < -90) beta = -180 - beta;
  const dx = gamma / 45, dy = beta / 45;
  const a = (((screenAngle % 360) + 360) % 360) * Math.PI / 180;
  const c = Math.round(Math.cos(a) * 1e9) / 1e9, s = Math.round(Math.sin(a) * 1e9) / 1e9;
  const sx = dx * c + dy * s, sy = -dx * s + dy * c;
  if (!clamped) return { x: sx - neutral.x, y: sy - neutral.y };
  return { x: clamp(sx - neutral.x, -1, 1), y: clamp(sy - neutral.y, -1, 1) };
}

// The raw screen-space tilt right now, for the "Level here" button (it becomes the new neutral).
export function rawTilt(beta, gamma, screenAngle = 0) { return tiltFromOrientation(beta, gamma, screenAngle, { x: 0, y: 0 }, false); }

// No sensors? The pointer stands in: its offset from the middle of the stage is the tilt.
export function tiltFromPointer(px, py, w, h) {
  if (!(w > 0 && h > 0)) return { x: 0, y: 0 };
  return { x: clamp((px - w / 2) / (w / 2), -1, 1), y: clamp((py - h / 2) / (h / 2), -1, 1) };
}

// How hard is the phone being shaken, in m/s²? Prefer `acceleration` (gravity already removed);
// otherwise take how far `accelerationIncludingGravity` strays from 1 g.
const num = v => typeof v === 'number' && isFinite(v);
export function motionMagnitude(acc, accG) {
  if (acc && num(acc.x) && num(acc.y) && num(acc.z)) return Math.hypot(acc.x, acc.y, acc.z);
  if (accG && num(accG.x) && num(accG.y) && num(accG.z)) return Math.abs(Math.hypot(accG.x, accG.y, accG.z) - G);
  return 0;
}

// ---------- the moth ----------

export function createMoth(x, y, spin = 1) {
  return { x, y, vx: 0, vy: 0, heading: 0, flap: 0, stunned: 0, cooldown: 0, flung: false, spin: spin < 0 ? -1 : 1 };
}

// One physics step. Returns a new moth and any events ({ type: 'bonk', cause: 'lamp' | 'shake', speed }).
// opts: { tilt, lamp, bounds: { w, h }, dt, rand, dizzy (wobble multiplier, 1 = sober), tuning }
export function stepMoth(moth, opts) {
  const T = opts.tuning || TUNING;
  const dt = clamp(opts.dt || 0, 0, 0.1);
  const rand = opts.rand || Math.random;
  const tilt = opts.tilt || { x: 0, y: 0 };
  const lamp = opts.lamp, { w, h } = opts.bounds;
  const dizzy = opts.dizzy == null ? 1 : opts.dizzy;
  const m = { ...moth };
  const events = [];
  if (dt === 0) return { moth: m, events };

  const tf = m.flung ? 0 : 1; // mid-fling, the tilt doesn't matter: it's a homing dive
  let ax = tilt.x * T.tiltAccel * tf, ay = tilt.y * T.tiltAccel * tf;
  const dx = lamp.x - m.x, dy = lamp.y - m.y;
  const d = Math.hypot(dx, dy) || 1e-6;
  const ux = dx / d, uy = dy / d;
  if (!m.flung) {
    // drawn toward the lamp when far, nudged out gently when too close, and swirling around it
    const pull = d > T.orbit ? T.attract * clamp((d - T.orbit) / 150, 0, 1) : -T.attract * 0.3 * (T.orbit - d) / T.orbit;
    ax += ux * pull; ay += uy * pull;
    if (m.stunned <= 0) { ax += -uy * T.swirl * m.spin; ay += ux * T.swirl * m.spin; }
    ax += (rand() * 2 - 1) * T.wobble * dizzy; ay += (rand() * 2 - 1) * T.wobble * dizzy;
  }

  m.vx += ax * dt; m.vy += ay * dt;
  if (m.flung) { const v = Math.max(Math.hypot(m.vx, m.vy), 300); m.vx = ux * v; m.vy = uy * v; }
  const k = Math.exp(-T.drag * dt * (m.flung ? 0.25 : 1));
  m.vx *= k; m.vy *= k;
  let speed = Math.hypot(m.vx, m.vy);
  if (!m.flung && speed > T.maxSpeed) { m.vx *= T.maxSpeed / speed; m.vy *= T.maxSpeed / speed; speed = T.maxSpeed; }
  m.x += m.vx * dt; m.y += m.vy * dt;

  // walls: a soft bounce, no bonk (the walls are padded, the lamp is not)
  const r = T.mothRadius;
  if (m.x < r) { m.x = r; m.vx = Math.abs(m.vx) * T.wallBounce; }
  if (m.x > w - r) { m.x = w - r; m.vx = -Math.abs(m.vx) * T.wallBounce; }
  if (m.y < r) { m.y = r; m.vy = Math.abs(m.vy) * T.wallBounce; }
  if (m.y > h - r) { m.y = h - r; m.vy = -Math.abs(m.vy) * T.wallBounce; }

  // the lamp
  m.cooldown = Math.max(0, m.cooldown - dt);
  m.stunned = Math.max(0, m.stunned - dt);
  const ldx = m.x - lamp.x, ldy = m.y - lamp.y;
  const ld = Math.hypot(ldx, ldy) || 1e-6;
  const hit = T.lampRadius + r;
  if (ld < hit) {
    const nx = ldx / ld, ny = ldy / ld;
    const inward = -(m.vx * nx + m.vy * ny); // speed toward the lamp's centre
    if (inward > 0) {
      // a shake always bonks (shakes have their own cooldown); a fly-by only if it's fast and not just bonked
      if (m.flung || (inward > T.bonkSpeed && m.cooldown <= 0)) {
        events.push({ type: 'bonk', cause: m.flung ? 'shake' : 'lamp', speed: Math.round(inward) });
        m.cooldown = T.bonkCooldown; m.stunned = T.stun;
        m.spin = -m.spin; // it comes back round the other way, confused
      }
      // reflect off the lamp, a bit bouncier than the walls
      const bounce = 1.6;
      m.vx += nx * inward * bounce; m.vy += ny * inward * bounce;
      if (m.flung) { m.vx *= 0.5; m.vy *= 0.5; }
    }
    m.flung = false;
    m.x = lamp.x + nx * hit; m.y = lamp.y + ny * hit;
  }

  speed = Math.hypot(m.vx, m.vy);
  if (speed > 5) m.heading = Math.atan2(m.vy, m.vx);
  m.flap = (m.flap + dt * T.flapRate * (1 + speed / 400) * (m.stunned > 0 ? 0.3 : 1)) % 1;
  return { moth: m, events };
}

// A shake flings the moth straight at the lamp, hard enough to get there through the drag.
export function fling(moth, lamp, tuning = TUNING) {
  const dx = lamp.x - moth.x, dy = lamp.y - moth.y;
  const d = Math.hypot(dx, dy) || 1e-6;
  const v = d * tuning.drag * 0.25 * 1.6 + 420;
  return { ...moth, vx: dx / d * v, vy: dy / d * v, flung: true, stunned: 0 };
}

// ---------- shake detection ----------

export const SHAKE = Object.freeze({ threshold: 13, cooldown: 0.45 }); // m/s² above which it counts, s between shakes

export function createShake() { return { last: -Infinity, peak: 0 }; }
// feed it a magnitude (from motionMagnitude) and the time in seconds
export function feedShake(shake, magnitude, now, cfg = SHAKE) {
  const s = { ...shake, peak: Math.max(magnitude, shake.peak * 0.9) };
  if (magnitude >= cfg.threshold && now - shake.last >= cfg.cooldown) { s.last = now; return { shake: s, shook: true }; }
  return { shake: s, shook: false };
}

// On a desktop, wiggling the pointer back and forth fast is a shake: three quick reversals within 0.6 s.
export const WIGGLE = Object.freeze({ minSpeed: 700, reversals: 3, window: 0.6, cooldown: 0.45 });
export function createWiggle() { return { x: null, t: null, dir: 0, flips: [], last: -Infinity }; }
export function feedPointer(wg, x, now, cfg = WIGGLE) {
  const s = { ...wg, flips: wg.flips.filter(t => now - t <= cfg.window) };
  let shook = false;
  if (wg.x != null && now > wg.t) {
    const v = (x - wg.x) / (now - wg.t);
    const dir = Math.abs(v) >= cfg.minSpeed ? Math.sign(v) : 0;
    if (dir && wg.dir && dir !== wg.dir) s.flips.push(now);
    if (dir) s.dir = dir;
    if (s.flips.length >= cfg.reversals && now - wg.last >= cfg.cooldown) { shook = true; s.last = now; s.flips = []; }
  }
  s.x = x; s.t = now;
  return { wiggle: s, shook };
}

// ---------- temperament ----------
// Excitement goes up a lot per shake and a little per bonk, and drains slowly when left alone.

export const MOOD = Object.freeze({ perShake: 1, perBonk: 0.35, decay: 0.12, giddy: 2.5, stars: 6, max: 10 });
export function createMood() { return { excitement: 0 }; }
export function excite(mood, kind, cfg = MOOD) {
  const add = kind === 'shake' ? cfg.perShake : kind === 'bonk' ? cfg.perBonk : 0;
  return { excitement: Math.min(cfg.max, mood.excitement + add) };
}
export function calmDown(mood, dt, cfg = MOOD) { return { excitement: Math.max(0, mood.excitement - cfg.decay * dt) }; }
export function temperamentOf(excitement, cfg = MOOD) {
  return excitement >= cfg.stars ? 'seeing stars' : excitement >= cfg.giddy ? 'giddy' : 'calm';
}
// how wobbly the flight is for each temperament
export function dizziness(excitement, cfg = MOOD) { return 1 + clamp(excitement / cfg.stars, 0, 1.5) * 2; }

// ---------- Bloop, who steals lamps ----------
// away -> sneaking (walks in to the lamp) -> carrying (runs off into a corner with it) -> returning (puts it back) -> away

export const BLOOP = Object.freeze({ minWait: 35, maxWait: 70, sneak: 1.6, carry: 7, ret: 1.4 });
export function createBloop(rand = Math.random, cfg = BLOOP) {
  return { phase: 'away', t: 0, nextIn: lerp(cfg.minWait, cfg.maxWait, rand()), u: 0, thefts: 0 };
}
export function stepBloop(b, dt, rand = Math.random, cfg = BLOOP) {
  const s = { ...b, t: b.t + dt };
  if (s.phase === 'away' && s.t >= s.nextIn) return { ...s, phase: 'sneaking', t: 0 };
  if (s.phase === 'sneaking' && s.t >= cfg.sneak) return { ...s, phase: 'carrying', t: 0, thefts: s.thefts + 1 };
  if (s.phase === 'carrying') {
    s.u = clamp(s.t / cfg.carry, 0, 1);
    if (s.t >= cfg.carry) return { ...s, phase: 'returning', t: 0 };
  }
  if (s.phase === 'returning' && s.t >= cfg.ret) return { ...createBloop(rand, cfg), thefts: s.thefts };
  return s;
}
// summon him right now (the test hook, and the "?" easter egg)
export function summonBloop(b) { return b.phase === 'away' ? { ...b, phase: 'sneaking', t: 0, u: 0 } : b; }
// tapping Bloop: if he is sneaking he runs off empty-handed; if carrying he drops the lamp and it floats home
export function shooBloop(b, rand = Math.random, cfg = BLOOP) {
  if (b.phase === 'sneaking') return { ...createBloop(rand, cfg), thefts: b.thefts };
  if (b.phase === 'carrying') return { ...b, phase: 'returning', t: 0 };
  return b;
}

const ease = u => u * u * (3 - 2 * u);
function hideout(w, h, orientation) { return orientation === 'landscape' ? { x: w * 0.14, y: h * 0.8 } : { x: w * 0.2, y: h * 0.84 }; }
function carryPos(u, home, w, h, orientation) {
  const to = hideout(w, h, orientation), p = ease(clamp(u / 0.35, 0, 1));
  return { x: lerp(home.x, to.x, p) + Math.sin(u * 25) * 10 * p, y: lerp(home.y, to.y, p) - Math.abs(Math.sin(u * 18)) * 8 * p };
}
// Where the lamp is and where Bloop is drawn, for a given Bloop state. `home` is lampPosition(...).
export function bloopScene(b, home, w, h, orientation = orientationOf(w, h), cfg = BLOOP) {
  const offstage = { x: -60, y: h * 0.9 };
  if (b.phase === 'away') return { lamp: home, bloop: null };
  if (b.phase === 'sneaking') {
    const p = ease(clamp(b.t / cfg.sneak, 0, 1));
    return { lamp: home, bloop: { x: lerp(offstage.x, home.x - 26, p), y: lerp(offstage.y, home.y + 34, p), holding: false } };
  }
  if (b.phase === 'carrying') {
    const lamp = carryPos(b.u, home, w, h, orientation);
    return { lamp, bloop: { x: lamp.x - 26, y: lamp.y + 34, holding: true } };
  }
  // returning: the lamp floats home from wherever it was dropped; Bloop scuttles off
  const p = ease(clamp(b.t / cfg.ret, 0, 1));
  const from = carryPos(b.u, home, w, h, orientation);
  return { lamp: { x: lerp(from.x, home.x, p), y: lerp(from.y, home.y, p) }, bloop: { x: lerp(from.x - 26, offstage.x, p), y: lerp(from.y + 34, offstage.y, p), holding: false } };
}

// A gentle wing-buzz for the Vibration API. Short: never more than 80 ms of motor in one pattern.
export function buzzPattern(cause) { return cause === 'shake' ? [18, 40, 22] : [14]; }

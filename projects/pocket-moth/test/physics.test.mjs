// Pocket Moth physics and temperament, under plain Node. No browser, no phone, no speakers.
// node projects/pocket-moth/test/physics.test.mjs
import * as P from '../physics.mjs';

let n = 0, failed = 0;
function t(name, fn) {
  n++;
  try { fn(); console.log('  bonk  ' + name); }
  catch (e) { failed++; console.log('  FIZZ  ' + name + '\n        ' + String(e.message || e)); }
}
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((what || '') + ' expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a)); };
const ok = (c, what) => { if (!c) throw new Error(what || 'not ok'); };
const near = (a, b, eps, what) => { if (Math.abs(a - b) > eps) throw new Error((what || '') + ` expected ~${b}, got ${a}`); };
// a seeded random, so every run of the moth is the same moth
const seeded = (seed = 1) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const still = () => 0.5; // rand() = 0.5 means zero wobble

const W = 390, H = 600;
function fly(moth, seconds, opts) {
  const events = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    const r = P.stepMoth(moth, { bounds: { w: W, h: H }, dt: 1 / 60, rand: still, ...opts });
    moth = r.moth; events.push(...r.events);
  }
  return { moth, events };
}

console.log('Pocket Moth physics, under Node');

// ---- the lamp and the screen ----
t('portrait vs landscape, and the lamp moves when the phone turns', () => {
  eq(P.orientationOf(390, 844), 'portrait');
  eq(P.orientationOf(844, 390), 'landscape');
  eq(P.orientationOf(500, 500), 'portrait', 'a square is a portrait');
  eq(P.lampPosition(400, 800), { x: 200, y: 240 });
  eq(P.lampPosition(800, 400), { x: 576, y: 180 });
});

t('tilt from DeviceOrientation: flat-ish is still, gamma rolls sideways, beta rolls up and down', () => {
  eq(P.tiltFromOrientation(35, 0), { x: 0, y: 0 }, 'held at the natural 35°');
  near(P.tiltFromOrientation(35, 22.5).x, 0.5, 1e-9, 'gamma 22.5° is half tilt right');
  near(P.tiltFromOrientation(35, -90).x, -1, 1e-9, 'clamped at -1');
  ok(P.tiltFromOrientation(70, 0).y > 0.7, 'tipping the top back rolls the moth down');
  ok(P.tiltFromOrientation(0, 0).y < -0.7, 'lying flat (from the natural hold) rolls it up');
  eq(P.tiltFromOrientation(null, null), { x: 0, y: 0 }, 'desktop Chrome sends nulls');
  eq(P.tiltFromOrientation(NaN, 3), { x: 0, y: 0 });
});

t('tilt is rotated into the screen for landscape (90 and 270) and upside-down (180)', () => {
  const none = { x: 0, y: 0 };
  // device rolled right (gamma +) with the phone turned 90° counter-clockwise: right edge is now "up"
  const r90 = P.tiltFromOrientation(0, 30, 90, none);
  near(r90.x, 0, 1e-9); near(r90.y, -30 / 45, 1e-9);
  const r270 = P.tiltFromOrientation(0, 30, 270, none);
  near(r270.y, 30 / 45, 1e-9);
  const r180 = P.tiltFromOrientation(20, 30, 180, none);
  near(r180.x, -30 / 45, 1e-9); near(r180.y, -20 / 45, 1e-9);
  const neg = P.tiltFromOrientation(0, 30, -90, none);
  near(neg.y, 30 / 45, 1e-9, '-90 is the same as 270');
  // upside down past 90° folds back instead of flipping direction
  ok(P.tiltFromOrientation(120, 0, 0, none).y > 0.9, 'beta 120 still rolls down');
});

t('"Level here": rawTilt becomes the neutral, so the current hold reads as still', () => {
  const neutral = P.rawTilt(50, -10, 0);
  eq(P.tiltFromOrientation(50, -10, 0, neutral), { x: 0, y: 0 });
});

t('the pointer stands in for tilt on desktops', () => {
  eq(P.tiltFromPointer(200, 300, 400, 600), { x: 0, y: 0 });
  eq(P.tiltFromPointer(400, 0, 400, 600), { x: 1, y: -1 });
  eq(P.tiltFromPointer(-50, 900, 400, 600), { x: -1, y: 1 }, 'clamped');
  eq(P.tiltFromPointer(1, 1, 0, 0), { x: 0, y: 0 }, 'zero-size stage');
});

t('motion magnitude prefers gravity-free acceleration, else strays from 1 g, else 0', () => {
  eq(P.motionMagnitude({ x: 3, y: 4, z: 0 }, { x: 0, y: 0, z: 30 }), 5);
  near(P.motionMagnitude(null, { x: 0, y: 0, z: 9.81 }), 0, 1e-9, 'resting phone');
  near(P.motionMagnitude({ x: null, y: null, z: null }, { x: 0, y: 30, z: 0 }), 30 - P.G, 1e-9, 'null fields fall through');
  eq(P.motionMagnitude(null, null), 0);
});

// ---- the moth ----
t('left alone, the moth is drawn to the lamp and settles into a circle around it (no bonking)', () => {
  const lamp = P.lampPosition(W, H);
  const { moth, events } = fly(P.createMoth(40, H - 40), 12, { lamp });
  const d = Math.hypot(moth.x - lamp.x, moth.y - lamp.y);
  ok(d < 160 && d > 40, 'orbiting distance ' + d.toFixed(1));
  ok(Math.hypot(moth.vx, moth.vy) > 30, 'still flying, not parked');
  eq(events.length, 0, 'no bonks from a calm orbit');
});

t('tilting right sends it right; tilting left sends it left', () => {
  const lamp = P.lampPosition(W, H);
  const start = P.createMoth(lamp.x, lamp.y + 90);
  const right = fly(start, 1.5, { lamp, tilt: { x: 1, y: 0 } }).moth;
  const left = fly(start, 1.5, { lamp, tilt: { x: -1, y: 0 } }).moth;
  ok(right.x > lamp.x + 100, 'right: x=' + right.x.toFixed(0));
  ok(left.x < lamp.x - 100, 'left: x=' + left.x.toFixed(0));
});

t('it never leaves the screen, whatever you do', () => {
  const lamp = P.lampPosition(W, H);
  let moth = P.createMoth(W / 2, H / 2);
  const rand = seeded(7);
  for (let i = 0; i < 2000; i++) {
    const tilt = { x: Math.sin(i / 40) * 1, y: Math.cos(i / 23) };
    moth = P.stepMoth(moth, { lamp, tilt, bounds: { w: W, h: H }, dt: 1 / 60, rand, dizzy: 3 }).moth;
    ok(moth.x >= P.TUNING.mothRadius && moth.x <= W - P.TUNING.mothRadius && moth.y >= P.TUNING.mothRadius && moth.y <= H - P.TUNING.mothRadius, 'escaped at step ' + i);
  }
});

t('flying fast into the lamp is a bonk: it bounces, gets stunned, and turns round', () => {
  const lamp = { x: 200, y: 200 };
  const moth = { ...P.createMoth(200, 300), vy: -400 };
  const { moth: after, events } = fly(moth, 0.5, { lamp });
  eq(events.length, 1);
  eq(events[0].type, 'bonk'); eq(events[0].cause, 'lamp');
  ok(events[0].speed > 110);
  ok(after.y > lamp.y + 44, 'bounced back out');
  eq(after.spin, -1, 'comes back round the other way');
});

t('drifting gently against the lamp is not a bonk', () => {
  const lamp = { x: 200, y: 200 };
  const moth = { ...P.createMoth(200, 250), vy: -60 };
  const r = P.stepMoth(moth, { lamp, bounds: { w: W, h: H }, dt: 1 / 60, rand: still });
  eq(r.events.length, 0);
  ok(Math.hypot(r.moth.x - lamp.x, r.moth.y - lamp.y) >= P.TUNING.lampRadius + P.TUNING.mothRadius - 1e-9, 'but it cannot pass through');
});

t('bonks have a cooldown, so one hit is one bonk', () => {
  const lamp = { x: 200, y: 200 };
  let moth = { ...P.createMoth(200, 246), vy: -500 };
  let bonks = 0;
  for (let i = 0; i < 5; i++) { // keep shoving it in
    moth = { ...moth, vy: -500, x: 200, y: 246 };
    bonks += P.stepMoth(moth, { lamp, bounds: { w: W, h: H }, dt: 1 / 60, rand: still }).events.length;
    moth = P.stepMoth(moth, { lamp, bounds: { w: W, h: H }, dt: 1 / 60, rand: still }).moth;
  }
  ok(bonks >= 1 && bonks <= 2, 'bonks ' + bonks);
});

t('a shake flings it into the lamp from anywhere on the screen, and that bonk is a "shake" bonk', () => {
  for (const [w, h] of [[390, 600], [1100, 700], [844, 390]]) {
    const lamp = P.lampPosition(w, h);
    for (const [x, y] of [[20, 20], [w - 20, h - 20], [20, h - 20], [lamp.x, lamp.y + 200]]) {
      const moth = P.fling(P.createMoth(x, y), lamp);
      ok(moth.flung);
      const events = [];
      let m = moth;
      for (let i = 0; i < 120 && !events.length; i++) {
        const r = P.stepMoth(m, { lamp, tilt: { x: -1, y: 1 }, bounds: { w, h }, dt: 1 / 60, rand: still }); m = r.moth; events.push(...r.events);
      }
      eq(events.map(e => e.cause), ['shake'], `from ${x},${y} on ${w}x${h}`);
      ok(!m.flung, 'fling over after the hit');
    }
  }
});

t('a shake bonks even straight after another bonk (shakes have their own cooldown)', () => {
  const lamp = { x: 200, y: 200 };
  let m = { ...P.createMoth(200, 300), vy: -400 };
  const first = fly(m, 0.3, { lamp });
  eq(first.events.length, 1);
  ok(first.moth.cooldown > 0, 'still cooling down');
  const second = fly(P.fling(first.moth, lamp), 0.3, { lamp });
  eq(second.events.map(e => e.cause), ['shake']);
});

t('flapping wings tick round and the heading follows the velocity', () => {
  const lamp = { x: 1000, y: 1000 };
  const r = P.stepMoth({ ...P.createMoth(100, 100), vx: 100 }, { lamp, bounds: { w: 2000, h: 2000 }, dt: 0.05, rand: still });
  ok(r.moth.flap > 0 && r.moth.flap < 1);
  near(r.moth.heading, 0, 0.6);
  eq(P.stepMoth(r.moth, { lamp, bounds: { w: 2000, h: 2000 }, dt: 0 }).moth, r.moth, 'dt 0 changes nothing');
});

// ---- shake detection ----
t('a shake is a spike over the threshold; resting and walking are not', () => {
  let s = P.createShake();
  let r = P.feedShake(s, 1.2, 0); eq(r.shook, false); s = r.shake;
  r = P.feedShake(s, 6, 0.1); eq(r.shook, false, 'walking'); s = r.shake;
  r = P.feedShake(s, 20, 0.2); eq(r.shook, true); s = r.shake;
  r = P.feedShake(s, 25, 0.3); eq(r.shook, false, 'cooldown'); s = r.shake;
  r = P.feedShake(s, 25, 0.7); eq(r.shook, true, 'after cooldown');
});

t('a fast pointer wiggle (three quick reversals) is a desktop shake; a slow wave is not', () => {
  let w = P.createWiggle(), shook = 0;
  for (let i = 0; i <= 8; i++) { const r = P.feedPointer(w, (i % 2) * 100, i * 0.05); w = r.wiggle; shook += r.shook; } // 2000 px/s
  eq(shook, 1, 'fast wiggle');
  w = P.createWiggle(); shook = 0;
  for (let i = 0; i <= 8; i++) { const r = P.feedPointer(w, (i % 2) * 100, i * 0.5); w = r.wiggle; shook += r.shook; } // 200 px/s
  eq(shook, 0, 'slow wave');
  w = P.createWiggle(); shook = 0;
  for (let i = 0; i <= 8; i++) { const r = P.feedPointer(w, i * 100, i * 0.05); w = r.wiggle; shook += r.shook; }
  eq(shook, 0, 'fast but one direction');
});

// ---- temperament ----
t('temperament: calm, then giddy, then seeing stars, the more you shake', () => {
  let m = P.createMood();
  eq(P.temperamentOf(m.excitement), 'calm');
  m = P.excite(m, 'shake'); m = P.excite(m, 'shake');
  eq(P.temperamentOf(m.excitement), 'calm', 'two shakes');
  m = P.excite(m, 'shake');
  eq(P.temperamentOf(m.excitement), 'giddy', 'three shakes');
  for (let i = 0; i < 3; i++) m = P.excite(m, 'shake');
  eq(P.temperamentOf(m.excitement), 'seeing stars', 'six shakes');
  for (let i = 0; i < 50; i++) m = P.excite(m, 'shake');
  eq(m.excitement, P.MOOD.max, 'capped');
  eq(P.excite(m, 'nonsense'), m);
});

t('bonks excite a little; time calms it down to zero, not below', () => {
  let m = P.createMood();
  for (let i = 0; i < 8; i++) m = P.excite(m, 'bonk');
  eq(P.temperamentOf(m.excitement), 'giddy', '8 lamp bonks');
  m = P.calmDown(m, 10);
  near(m.excitement, 8 * 0.35 - 1.2, 1e-9);
  eq(P.temperamentOf(m.excitement), 'calm');
  eq(P.calmDown(m, 1000).excitement, 0);
});

t('dizziness grows with excitement, which makes the flight wobblier', () => {
  eq(P.dizziness(0), 1);
  ok(P.dizziness(3) > 1 && P.dizziness(3) < P.dizziness(6));
  eq(P.dizziness(100), P.dizziness(9));
});

// ---- Bloop ----
t('Bloop waits a while, sneaks in, carries the lamp off into a corner, then puts it back', () => {
  let b = P.createBloop(() => 0);
  eq(b.phase, 'away'); eq(b.nextIn, P.BLOOP.minWait);
  const home = P.lampPosition(W, H);
  eq(P.bloopScene(b, home, W, H), { lamp: home, bloop: null });
  b = P.stepBloop(b, 34.9); eq(b.phase, 'away');
  b = P.stepBloop(b, 0.2); eq(b.phase, 'sneaking');
  let sc = P.bloopScene(b, home, W, H);
  eq(sc.lamp, home, 'lamp stays while he sneaks'); ok(sc.bloop && !sc.bloop.holding);
  b = P.stepBloop(b, P.BLOOP.sneak); eq(b.phase, 'carrying'); eq(b.thefts, 1);
  for (let i = 0; i < 30; i++) b = P.stepBloop(b, 0.1);
  sc = P.bloopScene(b, home, W, H);
  ok(sc.bloop.holding);
  ok(sc.lamp.y > home.y + 200 && sc.lamp.x < home.x - 60, 'lamp is off in the corner: ' + JSON.stringify(sc.lamp));
  b = P.stepBloop(b, P.BLOOP.carry); eq(b.phase, 'returning');
  b = P.stepBloop(b, P.BLOOP.ret); eq(b.phase, 'away'); eq(b.thefts, 1, 'remembers his crimes');
  eq(P.bloopScene(b, home, W, H).lamp, home, 'lamp home again');
});

t('tapping Bloop: sneaking, he flees empty-handed; carrying, he drops it and it floats home', () => {
  const home = P.lampPosition(W, H);
  let b = P.summonBloop(P.createBloop(() => 0.5));
  eq(b.phase, 'sneaking');
  eq(P.summonBloop(b), b, 'summoning twice does nothing');
  const fled = P.shooBloop(b, () => 0.5); eq(fled.phase, 'away'); eq(fled.thefts, 0);
  b = P.stepBloop(b, 5); b = P.stepBloop(b, 3); eq(b.phase, 'carrying');
  const dropped = P.shooBloop(b); eq(dropped.phase, 'returning');
  const mid = P.bloopScene(P.stepBloop(dropped, P.BLOOP.ret / 2), home, W, H).lamp;
  const start = P.bloopScene(dropped, home, W, H).lamp;
  ok(Math.hypot(mid.x - home.x, mid.y - home.y) < Math.hypot(start.x - home.x, start.y - home.y), 'getting closer to home');
  eq(P.shooBloop(P.createBloop()).phase, 'away', 'shooing nobody');
});

t('Bloop hides in a different corner in landscape', () => {
  let b = P.stepBloop(P.stepBloop(P.summonBloop(P.createBloop()), 2), 7 * 0.9);
  const port = P.bloopScene(b, P.lampPosition(390, 844), 390, 844).lamp;
  const land = P.bloopScene(b, P.lampPosition(844, 390), 844, 390).lamp;
  ok(port.y > 600, 'portrait: low down'); ok(land.x < 200 && land.y > 250, 'landscape: bottom left');
});

t('the buzz patterns are short and gentle (at most 80 ms of motor)', () => {
  for (const c of ['lamp', 'shake']) {
    const p = P.buzzPattern(c);
    const motor = p.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0);
    ok(motor > 0 && motor <= 80, c + ': ' + motor + ' ms');
    ok(p.reduce((a, b) => a + b, 0) <= 120, 'whole pattern under 120 ms');
  }
});

console.log(`\n${n - failed}/${n} physics checks passed` + (failed ? ` (${failed} fizzled)` : ', the moth is airworthy'));
process.exit(failed ? 1 : 0);

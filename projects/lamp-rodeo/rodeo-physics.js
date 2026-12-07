/* The Lamp Rodeo: the pure part (no DOM, no audio, no clocks).
 * A classic script so the page works from file://; also require()-able from node for the tests.
 * The moth balances on top of a bucking standard lamp like an inverted pendulum. Every ride is driven by a
 * seeded RNG and a fixed time step, so the same seed and the same inputs always give the same ride. */
(function (root) {
  'use strict';

  const DT = 1 / 60;
  const RULES = {
    gravity: 3.4,        // how eagerly a tilted moth keeps tilting (rad/s² at 90°)
    damping: 0.8,        // air resistance and dignity
    leanTorque: 6.5,     // how hard a full lean pushes back
    maxTilt: 1.05,       // ~60°: past this the moth is thrown
    wobbleAt: 0.62,      // the announcer starts yelling "whoa"
    wobbleReset: 0.42,
    swayAmp: 0.55,       // the lamp's constant gentle sway
    buckBase: 2.1,       // the first bucks are polite
    buckGrowth: 0.055,   // ... and grow by 5.5% of that per second
    buckFirst: 1.6,      // seconds until the first buck
    flapCooldown: 1.3,
    flapKeep: 0.35,      // a flap keeps this fraction of the spin
    flapStraighten: 0.85,
    milestoneEvery: 10,
  };

  /* mulberry32: tiny, seedable, good enough for a rodeo */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const lerp = (a, b, k) => a + (b - a) * k;

  const LAMPS = ['Old Flicker', 'The Tungsten Tornado', 'Bad Bulb Bertha', 'Forty Watt Fury', 'The Dimmer Switch Kid',
    'Lady Lumen', 'Shady Pete', 'The Halogen Hurricane', 'Little Edison', 'Wobbly Wanda'];
  const lampName = seed => LAMPS[(seed >>> 0) % LAMPS.length];

  function createRide(seed, rules) {
    const r = Object.assign({}, RULES, rules || {});
    const rand = rng(seed);
    return {
      seed: seed >>> 0, rules: r, rand, lamp: lampName(seed),
      t: 0, steps: 0,
      tilt: 0, omega: 0,           // the moth, relative to straight up
      lampAngle: 0, lampVel: 0,    // the lamp's own lean (mostly for show, but it shoves the moth)
      swayPhase: rand() * Math.PI * 2,
      nextBuck: r.buckFirst, bucks: 0, lastBuck: null,
      flapCool: 0, flaps: 0,
      wobbling: false, nextMilestone: r.milestoneEvery,
      thrown: false, thrownSide: 0, lean: 0,
    };
  }

  const buckStrength = (ride, t) => ride.rules.buckBase * (1 + ride.rules.buckGrowth * t);
  const buckGap = t => lerp(1.7, 0.75, Math.min(1, t / 60));

  /* Advance one fixed step. input = {lean: -1..1 (negative = lean left), flap: true on the frame it was pressed}.
   * Returns a list of events for the announcer, the speakers and the rumble motors. */
  function step(ride, input) {
    const ev = [];
    if (ride.thrown) return ev;
    const r = ride.rules, dt = DT;
    const lean = clamp(Number(input && input.lean) || 0, -1, 1);
    ride.lean = lean;
    ride.t += dt; ride.steps++;

    if (input && input.flap) {
      if (ride.flapCool <= 0) {
        ride.omega *= r.flapKeep; ride.tilt *= r.flapStraighten;
        ride.flapCool = r.flapCooldown; ride.flaps++;
        ev.push({type: 'flap'});
      } else ev.push({type: 'flap-tired'});
    }
    ride.flapCool = Math.max(0, ride.flapCool - dt);

    if (ride.t >= ride.nextBuck) {
      const dir = ride.rand() < 0.5 ? -1 : 1;
      const strength = buckStrength(ride, ride.t) * (0.65 + 0.7 * ride.rand());
      ride.omega += dir * strength;
      ride.lampVel -= dir * strength * 0.9;  // the lamp kicks one way, the moth flies the other
      ride.bucks++; ride.lastBuck = {dir, strength, t: ride.t};
      ride.nextBuck = ride.t + buckGap(ride.t) * (0.7 + 0.6 * ride.rand());
      ev.push({type: 'buck', dir, strength});
    }

    // the lamp: a damped spring around upright
    ride.lampVel += (-28 * ride.lampAngle - 5 * ride.lampVel) * dt;
    ride.lampAngle += ride.lampVel * dt;

    // the moth: an inverted pendulum that leans back against the lamp's sway
    const sway = r.swayAmp * Math.sin(ride.t * 2.3 + ride.swayPhase) * (1 + ride.t / 40);
    const alpha = r.gravity * Math.sin(ride.tilt) - r.damping * ride.omega + r.leanTorque * lean + sway;
    ride.omega += alpha * dt;
    ride.tilt += ride.omega * dt;

    const a = Math.abs(ride.tilt);
    if (!ride.wobbling && a > r.wobbleAt) { ride.wobbling = true; ev.push({type: 'wobble', side: Math.sign(ride.tilt)}); }
    else if (ride.wobbling && a < r.wobbleReset) { ride.wobbling = false; ev.push({type: 'recover'}); }

    if (ride.t >= ride.nextMilestone) { ev.push({type: 'milestone', seconds: ride.nextMilestone}); ride.nextMilestone += r.milestoneEvery; }

    if (a > r.maxTilt) {
      ride.thrown = true; ride.thrownSide = Math.sign(ride.tilt);
      ev.push({type: 'thrown', side: ride.thrownSide, time: ride.t});
    }
    return ev;
  }

  /* Run a whole ride with a controller(ride) -> input. Handy for tests and for the curious. */
  function simulate(seed, controller, maxSeconds, rules) {
    const ride = createRide(seed, rules);
    const log = [];
    const max = Math.round((maxSeconds || 120) / DT);
    for (let i = 0; i < max && !ride.thrown; i++) {
      for (const e of step(ride, controller ? controller(ride) : {lean: 0})) log.push(Object.assign({t: ride.t}, e));
    }
    return {ride, log, time: ride.t, thrown: ride.thrown};
  }

  /* A reasonable rider (a PD controller), used by the tests to prove the lamp can be ridden. */
  const steadyRider = (kp = 2.4, kd = 0.9) => ride => ({lean: clamp(-(kp * ride.tilt + kd * ride.omega), -1, 1)});

  /* ---------------------------------------------------------------- inputs */
  function deadzone(v, dz) {
    dz = dz == null ? 0.15 : dz;
    v = Number(v) || 0;
    const a = Math.abs(v);
    return a < dz ? 0 : Math.sign(v) * Math.min(1, (a - dz) / (1 - dz));
  }
  /* Pointer Lock: movementX nudges the lean, which drifts back to centre on its own. */
  function pointerLean(prev, dx, dt, sens) {
    const decay = Math.exp(-(dt == null ? DT : dt) * 2.5);
    return clamp((prev || 0) * decay + (Number(dx) || 0) * (sens == null ? 0.01 : sens), -1, 1);
  }
  function keyLean(keys) {
    let l = 0;
    if (keys.left) l -= 1;
    if (keys.right) l += 1;
    return l;
  }
  const mixLean = parts => clamp((parts.keys || 0) + (parts.stick || 0) + (parts.pointer || 0), -1, 1);

  /* ---------------------------------------------------------------- scoreboard */
  const BOARD_SIZE = 5;
  function parseBoard(json) {
    try {
      const list = JSON.parse(json);
      if (!Array.isArray(list)) return [];
      return list.filter(e => e && Number.isFinite(e.time) && e.time >= 0)
        .map(e => ({time: e.time, lamp: String(e.lamp || '?').slice(0, 40), seed: e.seed >>> 0, date: String(e.date || '').slice(0, 10)}))
        .sort((a, b) => b.time - a.time).slice(0, BOARD_SIZE);
    } catch (_) { return []; }
  }
  /* returns {board, rank} where rank is 1-based, or 0 if the ride didn't make the board */
  function addScore(board, entry) {
    const list = board.slice();
    const e = {time: Math.floor(entry.time * 100) / 100, lamp: entry.lamp, seed: entry.seed >>> 0, date: entry.date || ''};
    let i = list.findIndex(x => e.time > x.time);
    if (i < 0) i = list.length;
    list.splice(i, 0, e);
    const kept = list.slice(0, BOARD_SIZE);
    return {board: kept, rank: i < BOARD_SIZE ? i + 1 : 0};
  }
  const formatTime = s => `${(Math.floor(s * 100) / 100).toFixed(2)}s`;

  function grade(seconds) {
    if (seconds < 5) return 'Greenhorn';
    if (seconds < 15) return 'Wrangler';
    if (seconds < 30) return 'Lamp Whisperer';
    return 'Legend of the Lightbulb';
  }

  /* ---------------------------------------------------------------- the announcer */
  const LINES = {
    start: ['And out of chute number {n}, it\'s {lamp}! Hold on, little moth!', 'Ladies, gentlemen and larvae: {lamp} is BUCKING!',
      'The gate swings open and {lamp} wants that moth GONE!'],
    buck: ['Big buck!', 'Ooh, {lamp} kicks!', 'A sideways shimmy!', 'Look at that lampshade go!', 'Hoo-ee, that\'s a bucker!',
      'The cord is whipping around!', 'Easy, easy!'],
    wobble: ['WHOA! She\'s slipping {side}!', 'Whoa, whoa, WHOA! Leaning {side}!', 'Hang on! That moth is going {side}!',
      'Wings out! Tipping {side}!'],
    recover: ['What a save!', 'Back in the saddle!', 'Steady as a pilot light.', 'Ice-cold antennae on this one.'],
    flap: ['A flap! Smart rider.', 'Wings out for balance!', 'Flap flap, back on track.'],
    'flap-tired': ['Wings are still tired!', 'No flaps left, partner!'],
    milestone: ['{s} seconds! The crowd is buzzing!', '{s} seconds on {lamp}! Unbelievable!', '{s} seconds! Somebody fetch a bigger lamp!'],
    thrown: ['BONK! Thrown off {side} after {time}! {grade}!', 'And down goes the moth, {side}, at {time}! {grade}!',
      'That\'s the ride! {time} on {lamp}. {grade}!'],
    best: ['A NEW ARENA RECORD! {time}!', 'Number {rank} on the board! {time}!'],
    paused: ['The rider let go of the reins. Click the arena to grab them again.'],
    lockerror: ['The reins slipped! The mouse won\'t lock here, so ride with the arrow keys (or A/D) and Space to flap.'],
  };
  function hashStr(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h >>> 0;
  }
  /* Deterministic: the same event at the same count gets the same line. Does not touch the ride's RNG. */
  function announce(type, count, vars) {
    const list = LINES[type];
    if (!list) return '';
    vars = vars || {};
    const line = list[hashStr(type + ':' + (count || 0) + ':' + (vars.seed || 0)) % list.length];
    return line.replace(/\{(\w+)\}/g, (_, k) => k === 'side' ? (vars.side < 0 ? 'left' : 'right') : (vars[k] != null ? vars[k] : ''));
  }

  const RodeoPhysics = {
    DT, RULES, rng, clamp, createRide, step, simulate, steadyRider, buckStrength, lampName, LAMPS,
    deadzone, pointerLean, keyLean, mixLean,
    BOARD_SIZE, parseBoard, addScore, formatTime, grade, LINES, announce,
  };
  if (typeof module === 'object' && module.exports) module.exports = RodeoPhysics;
  else root.RodeoPhysics = RodeoPhysics;
})(typeof self !== 'undefined' ? self : this);

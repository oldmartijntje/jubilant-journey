// Dust Motes in a Sunbeam: the physics, as one plain function.
//
// This file is the reference implementation. shaders/step.wgsl is a line-by-line
// port of stepMote() below, and shaders/common.wgsl holds the same constants,
// the same PCG hash and the same beam() function. The tests check both ways:
// test/physics.test.mjs reads the WGSL constants and compares them with these,
// and test/browser.test.mjs runs one compute dispatch on a real GPU device (when
// headless Chromium has one) and compares every mote with the result of step().
//
// Units: the room is W x H world units (1.6 x 1.0), y points DOWN (the floor is
// y = H), time is in seconds. A mote is 8 floats, matching the WGSL struct:
//   p = (x, y, z, size)        z is depth 0..1 (only used for drawing)
//   v = (vx, vy, kind, settled) kind 1 is Bloop; settled 1 means on the floor

export const W = 1.6, H = 1.0;
export const FLOATS_PER_MOTE = 8;

// Physics constants. Keep these in sync with shaders/common.wgsl (a test checks).
export const DRAG = 1.5;          // how quickly a mote follows the air, 1/s
export const BROWN = 0.03;        // Brownian kick, units / s^1.5
export const SETTLE = 0.012;      // settling pull per unit size, units / s^2
export const CELL = 0.012;        // strength of the big convection cell (stream function amplitude)
export const PLUME = 0.05;        // warm air rising off the radiator, units / s
export const RAD_X = 0.27;        // radiator centre
export const RAD_HALF = 0.15;     // radiator half-width
export const LIFT = 0.08;         // a settled mote needs this much kick to take off again
export const WARM_FLOOR = 0.03;   // chance per second a mote on the warm floor by the radiator lifts off
export const BROOM_REACH = 0.12;  // half-width of the broom head
export const BROOM_HEIGHT = 0.16; // the broom only touches dust this close to the floor

// The sunbeam: light from the window travelling along SUN_DIR. It is a slanted band:
// BEAM_N0..BEAM_N1 are its edges measured along the normal (-dy, dx), and it starts
// once you are BEAM_T0 along SUN_DIR (just past the window glass). Same numbers in WGSL.
export const WINDOW = { x0: 0.18, y0: 0.10, x1: 0.52, y1: 0.46 };
export const SUN_DIR = (() => { const l = Math.hypot(1, 0.8); return [1 / l, 0.8 / l]; })();
export const BEAM_N0 = -0.2, BEAM_N1 = 0.2, BEAM_SOFT = 0.035;
export const BEAM_T0 = 0.42, BEAM_T_SOFT = 0.14;

// ------------------------------------------------------------- the hash (PCG)
// Same as pcg() in common.wgsl. u32 maths: Math.imul and >>> 0 everywhere.
export function pcg(v) {
  const s = (Math.imul(v >>> 0, 747796405) + 2891336453) >>> 0;
  const w = Math.imul(((s >>> ((s >>> 28) + 4)) ^ s) >>> 0, 277803737) >>> 0;
  return ((w >>> 22) ^ w) >>> 0;
}
// A random number in [0, 1) for mote i, draw k, on this frame with this seed.
// Stateless, so the GPU (one thread per mote) gets the same numbers.
export function rnd(i, k, frame, seed) {
  const h = pcg((i + pcg((frame + pcg(seed)) >>> 0)) >>> 0);
  return pcg((h + k) >>> 0) / 4294967296;
}

// ------------------------------------------------------------- the room
export function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
// How brightly the sunbeam lights the point (x, y): 0 in the shade, 1 in full sun.
export function beam(x, y) {
  const n = -SUN_DIR[1] * x + SUN_DIR[0] * y;
  const across = smoothstep(BEAM_N0 - BEAM_SOFT, BEAM_N0 + BEAM_SOFT, n) * (1 - smoothstep(BEAM_N1 - BEAM_SOFT, BEAM_N1 + BEAM_SOFT, n));
  const t = SUN_DIR[0] * x + SUN_DIR[1] * y;
  const after = smoothstep(BEAM_T0 - BEAM_T_SOFT, BEAM_T0 + BEAM_T_SOFT, t);
  const fade = 1 - 0.35 * smoothstep(0.3, 1.0, y);
  return across * after * fade;
}
// The still air of the room: one slow convection cell (a stream function, so it
// neither creates nor destroys air) plus the plume rising off the radiator.
export function air(x, y, convection) {
  const px = Math.PI / W, py = Math.PI / H;
  let u = CELL * py * Math.sin(px * x) * Math.cos(py * y);
  let v = -CELL * px * Math.cos(px * x) * Math.sin(py * y);
  const g = (x - RAD_X) / RAD_HALF;
  v -= PLUME * Math.exp(-g * g) * (y / H);
  return [u * convection, v * convection];
}

// ------------------------------------------------------------- the motes
export function createMotes(count, seed = 1, { bloop = true } = {}) {
  const m = new Float32Array(count * FLOATS_PER_MOTE);
  for (let i = 0; i < count; i++) {
    const o = i * FLOATS_PER_MOTE, r = k => rnd(i, k, 0xfffffff0, seed);
    m[o] = r(0) * W;
    m[o + 1] = 0.05 + r(1) * (H - 0.1);
    m[o + 2] = r(2);
    m[o + 3] = 0.5 + r(3);
    m[o + 4] = 0; m[o + 5] = 0; m[o + 6] = 0; m[o + 7] = 0;
  }
  if (bloop && count > 0) { // Bloop hides in the middle of the herd, in the sunbeam
    const o = Math.floor(count / 2) * FLOATS_PER_MOTE;
    m[o] = 0.62; m[o + 1] = 0.55; m[o + 2] = 0.9; m[o + 3] = 1.4; m[o + 6] = 1;
  }
  return m;
}

// Everything that changes from frame to frame. Mirrors struct Params in common.wgsl.
export function defaultParams(over = {}) {
  return {
    dt: 1 / 60, time: 0, motion: 1, convection: 1,
    frame: 0, seed: 1, count: 0,
    mouse: [-10, -10, 0, 0],      // x, y, vx, vy
    stir: [0.16, 1.5, 0, 0],      // radius, strength
    sneeze: [0, 0, 0, 0.5],       // x, y, strength, radius (strength 0 = no sneeze this frame)
    sneezeDir: [-1, 0, 0, 0],     // dx, dy
    broom: [0, 0, 1, 0],          // x, strength, direction (+1 right, -1 left)
    px: [900, 562],               // canvas size in device pixels (drawing only)
    ...over,
  };
}
// Pack params into the 128-byte uniform buffer (8 x vec4). Same order as the WGSL struct.
export function packParams(p, buf = new ArrayBuffer(128)) {
  const f = new Float32Array(buf), u = new Uint32Array(buf);
  f.set([p.dt, p.time, p.motion, p.convection], 0);
  u.set([p.frame >>> 0, p.seed >>> 0, p.count >>> 0, 0], 4);
  f.set(p.mouse, 8); f.set(p.stir, 12); f.set(p.sneeze, 16); f.set(p.sneezeDir, 20); f.set(p.broom, 24);
  f.set([W, H, p.px?.[0] ?? 900, p.px?.[1] ?? 562], 28);
  return buf;
}

// One mote, one step. Reads and writes m[o .. o+7]. Port of step() in step.wgsl.
export function stepMote(m, i, p) {
  const o = i * FLOATS_PER_MOTE;
  let x = m[o], y = m[o + 1];
  const size = m[o + 3];
  let vx = m[o + 4], vy = m[o + 5];
  let settled = m[o + 7] > 0.5;
  const h = p.dt * p.motion;
  if (h <= 0) return;
  const r = k => rnd(i, k, p.frame, p.seed);

  // the air here, stirred by the mouse
  let [ax, ay] = air(x, y, p.convection);
  const mdx = x - p.mouse[0], mdy = y - p.mouse[1];
  const md = Math.hypot(mdx, mdy), R = p.stir[0];
  let sx = 0, sy = 0;
  if (md < R) {
    const f = (1 - md / R) * (1 - md / R) * p.stir[1];
    sx = p.mouse[2] * f; sy = p.mouse[3] * f;
  }
  ax += sx; ay += sy;

  // one-off kicks: a sneeze, a broom
  let kx = 0, ky = 0;
  if (p.sneeze[2] > 0) {
    const dx = x - p.sneeze[0], dy = y - p.sneeze[1], d = Math.hypot(dx, dy);
    if (d < p.sneeze[3]) {
      const f = (1 - d / p.sneeze[3]) * p.sneeze[2], inv = 1 / Math.max(d, 1e-4);
      kx += (dx * inv * 0.6 + p.sneezeDir[0]) * f;
      ky += (dy * inv * 0.6 + p.sneezeDir[1]) * f;
    }
  }
  if (p.broom[1] > 0 && y > H - BROOM_HEIGHT && Math.abs(x - p.broom[0]) < BROOM_REACH) {
    kx += p.broom[2] * p.broom[1] * (0.5 + r(5));
    ky -= p.broom[1] * (0.3 + 0.7 * r(6));
  }

  if (settled) {
    const g = (x - RAD_X) / RAD_HALF;
    if (Math.hypot(kx, ky) + Math.hypot(sx, sy) > LIFT) settled = false;
    else if (Math.abs(g) < 1 && r(4) < WARM_FLOOR * h * p.convection) { settled = false; vy = -0.06; }
    if (settled) { m[o + 7] = 1; return; }
  }

  vx += kx; vy += ky;
  const follow = Math.min(1, DRAG * h);
  vx += (ax - vx) * follow;
  vy += (ay - vy) * follow;
  vy += SETTLE * size * h * (1 - m[o + 6]); // Bloop (kind 1) does not settle. He refuses.
  const b = BROWN * Math.sqrt(h);
  vx += (r(0) + r(1) - 1) * b;
  vy += (r(2) + r(3) - 1) * b;
  x += vx * h; y += vy * h;

  if (x < 0) { x = -x; vx = Math.abs(vx); }
  if (x > W) { x = 2 * W - x; vx = -Math.abs(vx); }
  x = Math.min(W, Math.max(0, x));
  if (y < 0) { y = -y; vy = Math.abs(vy); }
  if (y >= H) { y = H; vx = 0; vy = 0; settled = true; }

  m[o] = x; m[o + 1] = y; m[o + 4] = vx; m[o + 5] = vy; m[o + 7] = settled ? 1 : 0;
}

export function step(m, p) {
  const n = m.length / FLOATS_PER_MOTE;
  for (let i = 0; i < n; i++) stepMote(m, i, p);
}

// ------------------------------------------------------------- counting
export function census(m) {
  const n = m.length / FLOATS_PER_MOTE;
  let aloft = 0, floor = 0, lit = 0, energy = 0, bloop = null;
  for (let i = 0; i < n; i++) {
    const o = i * FLOATS_PER_MOTE;
    if (m[o + 7] > 0.5) floor++; else aloft++;
    if (beam(m[o], m[o + 1]) > 0.5) lit++;
    energy += 0.5 * (m[o + 4] * m[o + 4] + m[o + 5] * m[o + 5]);
    if (m[o + 6] > 0.5) bloop = [m[o], m[o + 1]];
  }
  return { total: n, aloft, floor, lit, energy, bloop };
}

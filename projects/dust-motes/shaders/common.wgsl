// Dust Motes in a Sunbeam: shared WGSL. Prepended to step.wgsl and draw.wgsl.
// Every constant and function here has a twin in physics.js with the same name.
// test/physics.test.mjs checks the constants match.

struct Mote {
  p: vec4f, // x, y, z (depth), size
  v: vec4f, // vx, vy, kind (1 = Bloop), settled (1 = on the floor)
}

struct Params {
  a: vec4f,         // dt, time, motion, convection
  b: vec4u,         // frame, seed, count, unused
  mouse: vec4f,     // x, y, vx, vy
  stir: vec4f,      // radius, strength
  sneeze: vec4f,    // x, y, strength, radius
  sneezeDir: vec4f, // dx, dy
  broom: vec4f,     // x, strength, direction
  view: vec4f,      // W, H
}

const W: f32 = 1.6;
const H: f32 = 1.0;
const PI: f32 = 3.14159265;

const DRAG: f32 = 1.5;
const BROWN: f32 = 0.03;
const SETTLE: f32 = 0.012;
const CELL: f32 = 0.012;
const PLUME: f32 = 0.05;
const RAD_X: f32 = 0.27;
const RAD_HALF: f32 = 0.15;
const LIFT: f32 = 0.08;
const WARM_FLOOR: f32 = 0.03;
const BROOM_REACH: f32 = 0.12;
const BROOM_HEIGHT: f32 = 0.16;

const SUN_DIR: vec2f = vec2f(0.780868809, 0.624695047);
const BEAM_N0: f32 = -0.2;
const BEAM_N1: f32 = 0.2;
const BEAM_SOFT: f32 = 0.035;
const BEAM_T0: f32 = 0.42;
const BEAM_T_SOFT: f32 = 0.14;

// PCG hash. u32 arithmetic wraps in WGSL, as Math.imul and >>> 0 do in JS.
fn pcg(v: u32) -> u32 {
  let s = v * 747796405u + 2891336453u;
  let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}

fn rnd(i: u32, k: u32, frame: u32, seed: u32) -> f32 {
  let h = pcg(i + pcg(frame + pcg(seed)));
  return f32(pcg(h + k)) / 4294967296.0;
}

fn beam(x: f32, y: f32) -> f32 {
  let n = -SUN_DIR.y * x + SUN_DIR.x * y;
  let across = smoothstep(BEAM_N0 - BEAM_SOFT, BEAM_N0 + BEAM_SOFT, n) * (1.0 - smoothstep(BEAM_N1 - BEAM_SOFT, BEAM_N1 + BEAM_SOFT, n));
  let t = SUN_DIR.x * x + SUN_DIR.y * y;
  let after = smoothstep(BEAM_T0 - BEAM_T_SOFT, BEAM_T0 + BEAM_T_SOFT, t);
  let fade = 1.0 - 0.35 * smoothstep(0.3, 1.0, y);
  return across * after * fade;
}

fn air(x: f32, y: f32, convection: f32) -> vec2f {
  let px = PI / W;
  let py = PI / H;
  var u = CELL * py * sin(px * x) * cos(py * y);
  var v = -CELL * px * cos(px * x) * sin(py * y);
  let g = (x - RAD_X) / RAD_HALF;
  v -= PLUME * exp(-g * g) * (y / H);
  return vec2f(u, v) * convection;
}

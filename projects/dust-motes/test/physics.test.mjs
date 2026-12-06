#!/usr/bin/env node
// The CPU physics, under plain Node. Run: node test/physics.test.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as P from "../physics.js";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
function check(name, ok, extra = "") {
  if (ok) { passed++; console.log(`  ok    ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra !== "" ? "  (" + extra + ")" : ""}`); }
}
const run = (m, frames, over = {}) => {
  const p = P.defaultParams({ count: m.length / 8, dt: 1 / 30, ...over });
  for (let f = 0; f < frames; f++) { p.frame = f; P.step(m, p); }
  return m;
};
const sameArray = (a, b) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

console.log("The hash");
check("pcg(0) matches the reference PCG hash", P.pcg(0) === 129708002, P.pcg(0));
check("pcg(1) matches the reference PCG hash", P.pcg(1) === 2831084092, P.pcg(1));
check("pcg always returns a u32", [0, 1, 2 ** 31, 2 ** 32 - 1, 123456789].every(v => { const h = P.pcg(v); return Number.isInteger(h) && h >= 0 && h < 2 ** 32; }));
{
  let sum = 0, lo = 1, hi = 0; const N = 20000;
  for (let i = 0; i < N; i++) { const r = P.rnd(i, 3, 17, 99); sum += r; lo = Math.min(lo, r); hi = Math.max(hi, r); }
  check("rnd stays in [0, 1)", lo >= 0 && hi < 1);
  check("rnd averages about a half", Math.abs(sum / N - 0.5) < 0.01, sum / N);
}

console.log("Making motes");
{
  const a = P.createMotes(500, 42), b = P.createMotes(500, 42), c = P.createMotes(500, 43);
  check("same seed, same motes", sameArray(a, b));
  check("different seed, different motes", !sameArray(a, c));
  check("eight floats per mote", a.length === 500 * 8);
  check("exactly one Bloop", Array.from({ length: 500 }, (_, i) => a[i * 8 + 6]).filter(k => k === 1).length === 1);
  check("Bloop starts in the sunbeam", P.beam(P.census(a).bloop[0], P.census(a).bloop[1]) > 0.5);
  check("nobody starts on the floor, nobody starts moving", P.census(a).floor === 0 && P.census(a).energy === 0);
  check("no Bloop if asked", P.census(P.createMotes(50, 1, { bloop: false })).bloop === null);
}

console.log("Bounds");
{
  const m = run(P.createMotes(1500, 5), 900, {
    sneeze: [1.38, 0.3, 0, 0.75], mouse: [0.8, 0.5, 2.5, -2.5], stir: [0.5, 1, 0, 0],
  });
  let inside = true, finite = true;
  for (let i = 0; i < 1500; i++) {
    const x = m[i * 8], y = m[i * 8 + 1];
    if (!(x >= 0 && x <= P.W && y >= 0 && y <= P.H)) inside = false;
    for (let k = 0; k < 8; k++) if (!Number.isFinite(m[i * 8 + k])) finite = false;
  }
  check("after 30 s of hard stirring every mote is still in the room", inside);
  check("and every number is finite", finite);
  const big = P.createMotes(300, 9);
  const p = P.defaultParams({ count: 300, dt: 1 / 30, sneeze: [0.8, 0.5, 40, 2] }); // a catastrophic sneeze
  P.step(big, p);
  for (let f = 1; f < 30; f++) { p.frame = f; p.sneeze = [0, 0, 0, 0.5]; P.step(big, p); }
  let ok = true;
  for (let i = 0; i < 300; i++) { const x = big[i * 8], y = big[i * 8 + 1]; if (!(x >= 0 && x <= P.W && y >= 0 && y <= P.H)) ok = false; }
  check("even a catastrophic sneeze keeps them in the room (walls bounce)", ok);
  check("motes on the floor sit exactly at y = H, and still", (() => {
    for (let i = 0; i < 1500; i++) if (m[i * 8 + 7] === 1 && (m[i * 8 + 1] !== P.H || m[i * 8 + 4] !== 0 || m[i * 8 + 5] !== 0)) return false;
    return true;
  })());
}

console.log("Determinism");
{
  const a = run(P.createMotes(800, 7), 300, { seed: 7 }), b = run(P.createMotes(800, 7), 300, { seed: 7 });
  check("same seed, same 300 frames, bit-identical motes", sameArray(a, b));
  const c = run(P.createMotes(800, 7), 300, { seed: 8 });
  check("a different physics seed gives a different room", !sameArray(a, c));
  const one = P.createMotes(800, 7), split = P.createMotes(800, 7);
  const p = P.defaultParams({ count: 800, dt: 1 / 30, frame: 4 });
  P.step(one, p);
  for (let i = 0; i < 800; i++) P.stepMote(split, i, p);
  check("step() is just stepMote() for every mote (one GPU thread each)", sameArray(one, split));
  const order = P.createMotes(800, 7);
  for (let i = 799; i >= 0; i--) P.stepMote(order, i, p);
  check("order does not matter (no mote reads another), as on the GPU", sameArray(one, order));
}

console.log("Motion and pause");
{
  const m = P.createMotes(400, 3), before = m.slice();
  run(m, 60, { motion: 0 });
  check("motion 0 (paused) leaves every mote exactly where it was", sameArray(m, before));
  const slow = run(P.createMotes(400, 3), 60, { motion: 0.06 }), fast = run(P.createMotes(400, 3), 60);
  const drift = mm => { let d = 0; for (let i = 0; i < 400; i++) d += Math.hypot(mm[i * 8] - before[i * 8], mm[i * 8 + 1] - before[i * 8 + 1]); return d / 400; };
  check("reduced motion (0.06) moves the motes far less than normal", drift(slow) < drift(fast) * 0.2, `${drift(slow).toFixed(5)} vs ${drift(fast).toFixed(5)}`);
  check("but they are not frozen", drift(slow) > 0);
}

console.log("The sneeze");
{
  const base = run(P.createMotes(1000, 11), 120);
  const calm = base.slice(), sneezed = base.slice();
  const p = P.defaultParams({ count: 1000, dt: 1 / 30, frame: 120 });
  P.step(calm, p);
  P.step(sneezed, { ...p, sneeze: [1.38, 0.3, 0.55, 0.75] });
  const e0 = P.census(calm).energy, e1 = P.census(sneezed).energy;
  check("a sneeze adds kinetic energy", e1 > e0 * 3, `${e0.toFixed(4)} -> ${e1.toFixed(4)}`);
  const far = i => Math.hypot(base[i * 8] - 1.38, base[i * 8 + 1] - 0.3) > 0.75;
  let untouched = true;
  for (let i = 0; i < 1000; i++) if (far(i) && (calm[i * 8] !== sneezed[i * 8] || calm[i * 8 + 1] !== sneezed[i * 8 + 1])) untouched = false;
  check("motes out of range of the sneeze do not feel it", untouched);
  let leftward = 0, n = 0;
  for (let i = 0; i < 1000; i++) if (!far(i) && sneezed[i * 8 + 7] === 0) { leftward += sneezed[i * 8 + 4] - calm[i * 8 + 4]; n++; }
  check("the sneeze blows them away from Dusty, to the left", n > 0 && leftward / n < -0.1, (leftward / n).toFixed(3));
  const later = sneezed.slice();
  run(later, 240);
  check("the air calms down again afterwards (drag)", P.census(later).energy < e1 * 0.5);
}

console.log("Settling");
{
  const still = { convection: 0 };
  const m = P.createMotes(1000, 13);
  const meanY = mm => { let s = 0; for (let i = 0; i < 1000; i++) s += mm[i * 8 + 1]; return s / 1000; };
  const y0 = meanY(m);
  run(m, 1800, still);
  const c1 = P.census(m), y1 = meanY(m);
  check("in still air the dust sinks", y1 > y0 + 0.05, `${y0.toFixed(3)} -> ${y1.toFixed(3)}`);
  check("and some of it lands on the floor", c1.floor > 50, c1.floor);
  run(m, 3600, still);
  const c2 = P.census(m);
  check("more lands the longer you wait", c2.floor > c1.floor, `${c1.floor} -> ${c2.floor}`);
  check("Bloop refuses to settle", c2.bloop[1] < P.H);
  const warm = run(P.createMotes(1000, 13), 5400);
  check("the radiator keeps more dust aloft than still air does", P.census(warm).floor < c2.floor, `${P.census(warm).floor} vs ${c2.floor}`);
  // big motes settle faster
  let bigFloor = 0, smallFloor = 0, bigN = 0, smallN = 0;
  for (let i = 0; i < 1000; i++) {
    if (m[i * 8 + 3] > 1.2) { bigN++; bigFloor += m[i * 8 + 7]; } else if (m[i * 8 + 3] < 0.8) { smallN++; smallFloor += m[i * 8 + 7]; }
  }
  check("big motes settle sooner than small ones", bigFloor / bigN > smallFloor / smallN, `${(bigFloor / bigN).toFixed(2)} vs ${(smallFloor / smallN).toFixed(2)}`);
}

console.log("The broom and the mouse");
{
  const m = run(P.createMotes(1000, 13), 3000, { convection: 0 });
  const onFloor = P.census(m).floor;
  const p = P.defaultParams({ count: 1000, dt: 1 / 30, convection: 0 });
  for (let f = 0; f < 72; f++) { p.frame = 4000 + f; p.broom = [0.05 + f / 72 * 1.5, 0.05, 1, 0]; P.step(m, p); }
  const after = P.census(m).floor;
  check("sweeping lifts dust off the floor (as brooms do)", after < onFloor * 0.6, `${onFloor} -> ${after}`);
  const s = P.createMotes(1000, 21), calm = s.slice();
  const q = P.defaultParams({ count: 1000, dt: 1 / 30, mouse: [0.8, 0.5, 2, 0] });
  for (let f = 0; f < 10; f++) { q.frame = f; P.step(s, q); P.step(calm, { ...q, mouse: [-10, -10, 0, 0] }); } // a third of a second of stirring
  let pushed = 0, n = 0;
  for (let i = 0; i < 1000; i++) if (Math.hypot(calm[i * 8] - 0.8, calm[i * 8 + 1] - 0.5) < 0.1) { pushed += s[i * 8 + 4] - calm[i * 8 + 4]; n++; }
  check("moving the mouse to the right stirs nearby motes to the right", n > 0 && pushed / n > 0.03, (pushed / n).toFixed(3));
  check("stirring adds energy", P.census(s).energy > P.census(calm).energy);
}

console.log("The sunbeam");
check("the window's lower half is lit", P.beam(0.45, 0.42) > 0.5, P.beam(0.45, 0.42));
check("the far corner of the room is in shade", P.beam(1.55, 0.1) === 0);
check("the radiator is in shade", P.beam(0.27, 0.68) < 0.05);
check("the beam reaches the floor near the plinth", P.beam(1.25, 0.97) > 0.4, P.beam(1.25, 0.97));
check("SUN_DIR is a unit vector", Math.abs(Math.hypot(...P.SUN_DIR) - 1) < 1e-12);

console.log("The WGSL twin");
{
  const common = readFileSync(join(here, "shaders/common.wgsl"), "utf8");
  const stepW = readFileSync(join(here, "shaders/step.wgsl"), "utf8");
  const drawW = readFileSync(join(here, "shaders/draw.wgsl"), "utf8");
  const consts = Object.fromEntries([...common.matchAll(/^const (\w+): f32 = ([-\d.e]+);/gm)].map(m => [m[1], Number(m[2])]));
  const names = ["W", "H", "DRAG", "BROWN", "SETTLE", "CELL", "PLUME", "RAD_X", "RAD_HALF", "LIFT", "WARM_FLOOR", "BROOM_REACH", "BROOM_HEIGHT", "BEAM_N0", "BEAM_N1", "BEAM_SOFT", "BEAM_T0", "BEAM_T_SOFT"];
  for (const k of names) check(`WGSL ${k} = physics.js ${k}`, consts[k] === P[k], `${consts[k]} vs ${P[k]}`);
  const sd = common.match(/const SUN_DIR: vec2f = vec2f\(([-\d.]+), ([-\d.]+)\)/);
  check("WGSL SUN_DIR matches to f32 precision", sd && Math.abs(+sd[1] - P.SUN_DIR[0]) < 1e-7 && Math.abs(+sd[2] - P.SUN_DIR[1]) < 1e-7);
  check("the PCG multipliers match", /747796405u \+ 2891336453u/.test(common) && /277803737u/.test(common));
  const fields = [...common.match(/struct Params \{([\s\S]*?)\}/)[1].matchAll(/(\w+): vec4/g)].map(m => m[1]);
  check("Params has 8 vec4 fields (128 bytes, as packParams writes)", fields.length === 8 && P.packParams(P.defaultParams()).byteLength === 128, fields.join(","));
  const u = new Uint32Array(P.packParams(P.defaultParams({ frame: 5, seed: 9, count: 77 })));
  check("packParams puts frame, seed and count in the vec4u", u[4] === 5 && u[5] === 9 && u[6] === 77);
  check("the compute shader uses every random draw the JS does (k = 0..6)", [0, 1, 2, 3, 4, 5, 6].every(k => stepW.includes(`rnd(i, ${k}u, frame, seed)`)));
  check("compute entry point is stepMotes, workgroup 64 (dust.js dispatches ceil(n/64))", /@compute @workgroup_size\(64\)\s*fn stepMotes/.test(stepW));
  check("Bloop refuses to settle in WGSL too", /SETTLE \* size \* h \* \(1\.0 - m\.v\.z\)/.test(stepW));
  check("draw.wgsl has a vertex and a fragment entry point", /@vertex\s*fn vs/.test(drawW) && /@fragment\s*fn fs/.test(drawW));
}

console.log("House rules");
{
  const all = ["index.html", "dust.js", "dust.css", "physics.js", "shaders/common.wgsl", "shaders/step.wgsl", "shaders/draw.wgsl"].map(f => readFileSync(join(here, f), "utf8")).join("\n");
  check("no remote URLs, no CDN, no packages", !/https?:\/\//.test(all));
  check("no PaymentRequest anywhere (the human said no)", !/PaymentRequest/.test(all));
  check("respects prefers-reduced-motion", /prefers-reduced-motion/.test(all));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

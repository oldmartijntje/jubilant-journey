// Dust Motes in a Sunbeam: the page. Picks an engine (WebGPU, else Canvas 2D),
// runs the frame loop and wires up the buttons. The physics lives in physics.js
// (JS) and shaders/*.wgsl (GPU); see README.md for how the two are kept the same.
import {
  W, H, FLOATS_PER_MOTE, SUN_DIR, BEAM_N0, BEAM_N1, BEAM_T0, BEAM_T_SOFT,
  createMotes, defaultParams, packParams, step, census, beam,
} from "./physics.js";

const $ = id => document.getElementById(id);
const qs = new URLSearchParams(location.search);
const stage = $("stage"), statusEl = $("status");
let canvas = $("motes"); // replaced with a fresh one if the GPU is lost and the broom takes over
const say = text => { statusEl.textContent = text; };
const fmt = n => n.toLocaleString("en-GB");

// ------------------------------------------------------------- the sunbeam picture
// Drawn from the same constants the physics uses, so the light and the glow agree.
(function paintBeam() {
  const [dx, dy] = SUN_DIR, nx = -dy, ny = dx;
  const at = (n, t) => [(n * nx + t * dx) * 1000, (n * ny + t * dy) * 1000];
  const tFloor = n => (H - n * ny) / dy;
  const t0 = BEAM_T0 - BEAM_T_SOFT;
  const pts = [at(BEAM_N0, t0), at(BEAM_N1, t0), at(BEAM_N1, tFloor(BEAM_N1)), at(BEAM_N0, tFloor(BEAM_N0))];
  $("beam").setAttribute("points", pts.map(p => p.join(",")).join(" "));
  const g = $("beamfill"), a = at(0, t0), b = at(0, tFloor(0));
  g.setAttribute("x1", a[0]); g.setAttribute("y1", a[1]); g.setAttribute("x2", b[0]); g.setAttribute("y2", b[1]);
  const fp = [at(BEAM_N0, tFloor(BEAM_N0)), at(BEAM_N1, tFloor(BEAM_N1))];
  $("floorpatch").setAttribute("points", [fp[0], fp[1], [fp[1][0] + 40, 1000], [fp[0][0] - 40, 1000]].map(p => p.join(",")).join(" "));
})();

// ------------------------------------------------------------- shared state
const reduceQuery = matchMedia("(prefers-reduced-motion: reduce)");
const params = defaultParams({ seed: (Number(qs.get("seed")) || 20261206) >>> 0 });
let paused = false;
const pending = { sneeze: 0, broomX: null, broomDir: 1 };
const mouse = { x: -10, y: -10, vx: 0, vy: 0, t: 0, seen: false };
let latest = { total: 0, aloft: 0, floor: 0, lit: 0, energy: 0, bloop: null };

function motionScale() { return reduceQuery.matches ? 0.06 : 1; }
function syncMotionNote() { $("motion-note").hidden = !reduceQuery.matches; }
reduceQuery.addEventListener?.("change", syncMotionNote);
syncMotionNote();

function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const r = stage.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(r.width * dpr));
  canvas.height = Math.max(1, Math.round(r.height * dpr));
  params.px = [canvas.width, canvas.height];
}
new ResizeObserver(resize).observe(stage);
resize();

// ------------------------------------------------------------- engine 1: WebGPU
async function loadWGSL() {
  const get = f => fetch(new URL(`./shaders/${f}`, import.meta.url)).then(r => { if (!r.ok) throw new Error(f + " " + r.status); return r.text(); });
  const [common, stepSrc, drawSrc] = await Promise.all([get("common.wgsl"), get("step.wgsl"), get("draw.wgsl")]);
  return { step: common + "\n" + stepSrc, draw: common + "\n" + drawSrc };
}

async function compile(device, code, label) {
  const mod = device.createShaderModule({ code, label });
  const info = await mod.getCompilationInfo();
  const errs = info.messages.filter(m => m.type === "error");
  if (errs.length) throw new Error(`${label}: ` + errs.map(m => `${m.lineNum}:${m.linePos} ${m.message}`).join("; "));
  return mod;
}

async function makeGPU(count) {
  if (!navigator.gpu) throw new Error("no navigator.gpu");
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error("no GPU adapter");
  const device = await adapter.requestDevice();
  const src = await loadWGSL();
  device.pushErrorScope("validation");
  const stepMod = await compile(device, src.step, "step.wgsl");
  const drawMod = await compile(device, src.draw, "draw.wgsl");
  const format = navigator.gpu.getPreferredCanvasFormat();
  const ctx = canvas.getContext("webgpu");
  ctx.configure({ device, format, alphaMode: "premultiplied" });

  const U = GPUBufferUsage;
  const uniform = device.createBuffer({ size: 128, usage: U.UNIFORM | U.COPY_DST });
  const motes = device.createBuffer({ size: count * FLOATS_PER_MOTE * 4, usage: U.STORAGE | U.COPY_DST | U.COPY_SRC });
  device.queue.writeBuffer(motes, 0, createMotes(count, params.seed));
  const tally = device.createBuffer({ size: 32, usage: U.STORAGE | U.COPY_DST | U.COPY_SRC });
  const readback = device.createBuffer({ size: 32, usage: U.MAP_READ | U.COPY_DST });

  const compute = device.createComputePipeline({ layout: "auto", compute: { module: stepMod, entryPoint: "stepMotes" } });
  const add = { srcFactor: "one", dstFactor: "one", operation: "add" };
  const render = device.createRenderPipeline({
    layout: "auto",
    vertex: { module: drawMod, entryPoint: "vs" },
    fragment: { module: drawMod, entryPoint: "fs", targets: [{ format, blend: { color: add, alpha: add } }] },
    primitive: { topology: "triangle-list" },
  });
  const computeGroup = device.createBindGroup({ layout: compute.getBindGroupLayout(0), entries: [
    { binding: 0, resource: { buffer: uniform } }, { binding: 1, resource: { buffer: motes } }, { binding: 2, resource: { buffer: tally } }] });
  const renderGroup = device.createBindGroup({ layout: render.getBindGroupLayout(0), entries: [
    { binding: 0, resource: { buffer: uniform } }, { binding: 1, resource: { buffer: motes } }] });
  const err = await device.popErrorScope();
  if (err) throw new Error(err.message);

  const zeros = new Uint32Array(8), packed = new ArrayBuffer(128);
  let reading = false;
  return {
    name: "WebGPU", label: "WebGPU (a WGSL compute shader)", count, device, adapter, // keep the adapter referenced
    frame(p) {
      device.queue.writeBuffer(uniform, 0, packParams(p, packed));
      device.queue.writeBuffer(tally, 0, zeros);
      const enc = device.createCommandEncoder();
      const cp = enc.beginComputePass();
      cp.setPipeline(compute); cp.setBindGroup(0, computeGroup);
      cp.dispatchWorkgroups(Math.ceil(count / 64));
      cp.end();
      const rp = enc.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } }] });
      rp.setPipeline(render); rp.setBindGroup(0, renderGroup);
      rp.draw(6, count);
      rp.end();
      const copy = !reading && p.frame % 10 === 0;
      if (copy) enc.copyBufferToBuffer(tally, 0, readback, 0, 32);
      device.queue.submit([enc.finish()]);
      if (copy) {
        reading = true;
        readback.mapAsync(GPUMapMode.READ).then(() => {
          const u = new Uint32Array(readback.getMappedRange().slice(0));
          readback.unmap();
          const f = new Float32Array(u.buffer);
          latest = { total: count, aloft: u[0], floor: u[1], lit: u[2], bloop: [f[3], f[4]] };
          reading = false;
        }, () => { reading = false; });
      }
    },
    async readMotes() {
      const n = count * FLOATS_PER_MOTE * 4;
      const out = device.createBuffer({ size: n, usage: U.MAP_READ | U.COPY_DST });
      const enc = device.createCommandEncoder();
      enc.copyBufferToBuffer(motes, 0, out, 0, n);
      device.queue.submit([enc.finish()]);
      await out.mapAsync(GPUMapMode.READ);
      const m = new Float32Array(out.getMappedRange().slice(0));
      out.destroy();
      return m;
    },
    // Run step.wgsl once on fresh motes and compare with step() from physics.js.
    async selfTest(n = 4096, over = {}) {
      const m0 = createMotes(n, 7);
      const p = defaultParams({ count: n, frame: 3, seed: 7, dt: 1 / 30, mouse: [0.8, 0.5, 0.6, -0.3],
        sneeze: [1.0, 0.5, 0.5, 0.6], broom: [0.5, 0.2, 1, 0], ...over });
      for (let i = 0; i < n; i += 5) { m0[i * 8 + 1] = H; m0[i * 8 + 7] = 1; } // some already on the floor
      const buf = device.createBuffer({ size: m0.byteLength, usage: U.STORAGE | U.COPY_DST | U.COPY_SRC });
      const ub = device.createBuffer({ size: 128, usage: U.UNIFORM | U.COPY_DST });
      const tb = device.createBuffer({ size: 32, usage: U.STORAGE | U.COPY_DST });
      const out = device.createBuffer({ size: m0.byteLength, usage: U.MAP_READ | U.COPY_DST });
      device.queue.writeBuffer(buf, 0, m0);
      device.queue.writeBuffer(ub, 0, packParams(p));
      const g = device.createBindGroup({ layout: compute.getBindGroupLayout(0), entries: [
        { binding: 0, resource: { buffer: ub } }, { binding: 1, resource: { buffer: buf } }, { binding: 2, resource: { buffer: tb } }] });
      const enc = device.createCommandEncoder();
      const cp = enc.beginComputePass(); cp.setPipeline(compute); cp.setBindGroup(0, g); cp.dispatchWorkgroups(Math.ceil(n / 64)); cp.end();
      enc.copyBufferToBuffer(buf, 0, out, 0, m0.byteLength);
      device.queue.submit([enc.finish()]);
      await out.mapAsync(GPUMapMode.READ);
      const gpu = new Float32Array(out.getMappedRange().slice(0));
      [buf, ub, tb, out].forEach(b => b.destroy());
      const cpu = m0.slice(); step(cpu, p);
      let maxDiff = 0, moved = 0, flags = 0;
      for (let i = 0; i < cpu.length; i++) {
        maxDiff = Math.max(maxDiff, Math.abs(cpu[i] - gpu[i]));
        if (i % 8 === 7 && cpu[i] !== gpu[i]) flags++;
      }
      for (let i = 0; i < n; i++) if (cpu[i * 8] !== m0[i * 8] || cpu[i * 8 + 1] !== m0[i * 8 + 1]) moved++;
      return { n, maxDiff, moved, settledFlagMismatches: flags };
    },
  };
}

// ------------------------------------------------------------- engine 2: a very patient broom
function sprite(rgb) {
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const g = c.getContext("2d"), grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, `rgba(${rgb},1)`); grad.addColorStop(0.45, `rgba(${rgb},0.45)`); grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad; g.fillRect(0, 0, 32, 32);
  return c;
}
function makeCanvas2D(count) {
  const g = canvas.getContext("2d");
  const m = createMotes(count, params.seed);
  const dust = sprite("255,219,153"), bloop = sprite("140,255,115");
  return {
    name: "Canvas 2D", label: "a very patient broom (Canvas 2D)", count,
    frame(p) {
      step(m, p);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.globalCompositeOperation = "lighter";
      const sx = canvas.width / W, sy = canvas.height / H, k = canvas.width / 900;
      for (let i = 0; i < count; i++) {
        const o = i * FLOATS_PER_MOTE, x = m[o], y = m[o + 1], isBloop = m[o + 6] > 0.5;
        const glow = beam(x, y);
        let r = (0.8 + 2.2 * m[o + 2]) * m[o + 3] * k * (isBloop ? 2.2 : 1);
        g.globalAlpha = Math.min(1, isBloop ? 0.25 + 0.75 * glow : 0.035 + 0.9 * glow);
        r *= 1.6; // the sprite's soft edge
        g.drawImage(isBloop ? bloop : dust, x * sx - r, y * sy - r, 2 * r, 2 * r);
      }
      g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
      if (p.frame % 10 === 0) latest = census(m);
    },
    async readMotes() { return m.slice(); },
  };
}

// ------------------------------------------------------------- picking an engine
let engine, engineError = null;
const want = qs.get("engine");
const asked = Number(qs.get("motes"));
try {
  if (want === "canvas") throw new Error("asked for the broom");
  engine = await makeGPU(asked > 0 ? Math.min(asked, 200000) : 30000);
} catch (e) {
  engineError = String(e.message || e);
  engine = makeCanvas2D(asked > 0 ? Math.min(asked, 20000) : 2500);
}
function announceEngine() {
  params.count = engine.count;
  $("engine").textContent = engine.label;
  $("engine").title = engineError ? `WebGPU was not available: ${engineError}` : "";
  $("count").textContent = fmt(engine.count);
  document.documentElement.dataset.engine = engine.name;
}
announceEngine();

// If the GPU goes away mid-visit (driver reset, a headless browser that cannot present),
// hand over to the broom on a fresh canvas rather than leave an empty room.
engine.device?.lost.then(info => {
  engineError = `the GPU device was lost (${info.reason}: ${info.message})`;
  console.warn("Dust Motes:", engineError, "Fetching the broom.");
  const fresh = canvas.cloneNode(false);
  canvas.replaceWith(fresh);
  canvas = fresh;
  resize();
  engine = makeCanvas2D(asked > 0 ? Math.min(asked, 20000) : 2500);
  announceEngine();
  say("The graphics card wandered off, so the broom has taken over. Fewer motes, same physics.");
});

// ------------------------------------------------------------- the frame loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000));
  last = now;
  // the mouse's wind fades when it stops moving
  const fade = Math.exp(-dt * 6);
  mouse.vx *= fade; mouse.vy *= fade;

  params.dt = dt;
  params.time += dt;
  params.motion = paused ? 0 : motionScale();
  params.mouse = [mouse.x, mouse.y, mouse.vx, mouse.vy];
  params.sneeze = [1.38, 0.3, pending.sneeze, 0.75];
  params.sneezeDir = [-1, 0.25, 0, 0];
  params.broom = pending.broomX === null ? [0, 0, 1, 0] : [pending.broomX, 0.05, pending.broomDir, 0];
  engine.frame(params);
  params.frame++;
  pending.sneeze = 0;
  stepBroom(dt);
  showCensus();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

let shownAt = 0;
function showCensus() {
  if (params.frame - shownAt < 15) return;
  shownAt = params.frame;
  $("aloft").textContent = fmt(latest.aloft);
  $("floor").textContent = fmt(latest.floor);
  $("lit").textContent = fmt(latest.lit);
}

// ------------------------------------------------------------- stirring
function toWorld(e) {
  const r = stage.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H];
}
stage.addEventListener("pointermove", e => {
  const [x, y] = toWorld(e), t = performance.now();
  if (mouse.seen) {
    const dt = Math.max(8, t - mouse.t) / 1000;
    const k = 0.5; // smoothing
    mouse.vx = mouse.vx * (1 - k) + Math.max(-3, Math.min(3, (x - mouse.x) / dt)) * k;
    mouse.vy = mouse.vy * (1 - k) + Math.max(-3, Math.min(3, (y - mouse.y) / dt)) * k;
  }
  mouse.x = x; mouse.y = y; mouse.t = t; mouse.seen = true;
});
stage.addEventListener("pointerleave", () => { mouse.seen = false; mouse.x = mouse.y = -10; });

// ------------------------------------------------------------- Dusty sneezes
const sneezes = ["Achoo!", "A-a-achoo!", "Achoo! (Dusty apologises.)", "ACHOO! Dusty says it is the radiator.", "Achoo. Dusty would like a tissue."];
let sneezeCount = 0;
function sneeze() {
  pending.sneeze = 0.55;
  const d = $("dusty");
  d.classList.remove("achoo"); void d.getBBox(); d.classList.add("achoo");
  say(sneezes[sneezeCount++ % sneezes.length]);
}
$("sneeze").addEventListener("click", sneeze);

// ------------------------------------------------------------- the broom
let broomT = null;
function sweep() {
  if (broomT !== null) return;
  broomT = 0; pending.broomDir = 1;
  say("Sweep, sweep. The broom, like every broom, mostly moves the dust somewhere else.");
}
function stepBroom(dt) {
  const el = $("broom");
  if (broomT === null) { pending.broomX = null; return; }
  broomT += (paused ? 0 : 1) * dt / 2.4;
  if (broomT >= 1) { broomT = null; pending.broomX = null; el.setAttribute("transform", "translate(-200 0)"); return; }
  const x = 0.05 + broomT * (W - 0.1);
  pending.broomX = x;
  const wobble = Math.sin(broomT * 40) * 0.015;
  el.setAttribute("transform", `translate(${(x + wobble) * 1000} 0)`);
}
$("broom-btn").addEventListener("click", sweep);

// ------------------------------------------------------------- pause
$("pause").addEventListener("click", e => {
  paused = !paused;
  e.currentTarget.setAttribute("aria-pressed", String(paused));
  e.currentTarget.textContent = paused ? "Let the air move" : "Pause the air";
  say(paused ? "The air holds its breath. Every mote stops where it is." : "The air breathes out again.");
});

// ------------------------------------------------------------- Bloop
function bloopAt() { return latest.bloop && Number.isFinite(latest.bloop[0]) ? latest.bloop : null; }
function ringBloop() {
  const b = bloopAt(), ring = $("bloop-ring");
  if (!b) return false;
  ring.setAttribute("cx", b[0] * 1000); ring.setAttribute("cy", b[1] * 1000);
  ring.setAttribute("opacity", "1");
  clearTimeout(ringBloop.t);
  ringBloop.t = setTimeout(() => ring.setAttribute("opacity", "0"), 2500);
  return true;
}
let looks = 0;
$("find-bloop").addEventListener("click", () => {
  looks++;
  if (looks < 3) { say(looks === 1 ? "One of the motes is not dust. It is small and green and holding a semicolon." : "Look for a green one. He glows brighter in the sunbeam."); return; }
  if (ringBloop()) say("There he is, in the dashed circle: Bloop, riding the air with a stolen semicolon.");
});
stage.addEventListener("click", e => {
  const b = bloopAt(); if (!b) return;
  const [x, y] = toWorld(e);
  if (Math.hypot(x - b[0], y - b[1]) < 0.045) { ringBloop(); say("You found Bloop! He was riding a mote, holding a semicolon he should not have. He is not sorry."); }
});

// ------------------------------------------------------------- for the tests (and the curious)
window.dust = {
  get engine() { return engine.name; },
  get engineError() { return engineError; },
  params,
  census: () => ({ ...latest }),
  sneeze, sweep,
  get paused() { return paused; },
  readMotes: () => engine.readMotes(),
  selfTest: (n, over) => engine.selfTest ? engine.selfTest(n, over) : Promise.reject(new Error("not on the GPU")),
  energy: async () => { const m = await engine.readMotes(); return census(m).energy; },
};

// The Royal Tapestry Works: the pattern book. The fractal and weave maths, as plain functions.
//
// Everything lives inside one self-contained function, WeaveLib, with no closures over the outside world.
// That lets the same source serve three masters:
//   - the page (a classic <script>, so it opens from file:// too): window.Weave = WeaveLib()
//   - each weaver-moth Worker: main.js builds the Worker from `(${WeaveLib})()` in a Blob, so there is no second file to fetch
//   - Node, for the tests: test/maths.mjs runs this file in a vm context and calls WeaveLib()
// eslint-disable-next-line no-unused-vars
function WeaveLib() {
  'use strict';

  /* ------------------------------------------------------------- the weavers of the Works */
  const WEAVERS = [
    {name: 'Weaver Agatha', note: 'forty years at the loom; never once hurried'},
    {name: 'Weaver Bloop', note: 'drops stitches, darns nothing, sings throughout'},
    {name: 'Weaver Cornelius', note: 'counts every thread aloud'},
    {name: 'Weaver Dorcas', note: 'keeps the good scissors'},
    {name: 'Weaver Ethelred', note: 'unready, but weaves anyway'},
    {name: 'Weaver Fenella', note: 'prefers the purple skeins'},
    {name: 'Weaver Gwendolyn', note: 'once wove a goose by accident'},
    {name: 'Weaver Humphrey', note: 'apprentice; very keen'},
  ];
  const MAX_WEAVERS = WEAVERS.length;

  /* ------------------------------------------------------------- dyed skeins */
  // Each palette: the dark of the set's interior, a run of skeins from dark to light (the hatching walks along it),
  // and the bare linen shown where a stitch was dropped.
  const PALETTES = {
    royal: {
      name: 'Royal Purple',
      inside: [30, 10, 40],
      linen: [222, 208, 178],
      skeins: [[48, 16, 72], [76, 24, 108], [108, 42, 144], [142, 70, 174], [180, 112, 198], [204, 152, 88], [232, 194, 110], [248, 232, 188]],
    },
    gerald: {
      name: 'Gerald Grey',
      inside: [30, 32, 36],
      linen: [214, 206, 188],
      skeins: [[54, 58, 64], [84, 89, 96], [114, 120, 128], [148, 152, 158], [184, 186, 190], [214, 214, 212], [240, 238, 230], [230, 138, 42]],
    },
    porch: {
      name: 'Porch Light',
      inside: [10, 12, 30],
      linen: [200, 190, 160],
      skeins: [[22, 30, 66], [36, 54, 106], [60, 86, 142], [112, 104, 120], [196, 140, 70], [236, 178, 80], [252, 214, 120], [255, 244, 204]],
    },
  };

  /* ------------------------------------------------------------- the sets themselves */
  // Iterate z -> z^2 + c from z0 = (zr, zi). Returns the number of iterations taken before |z|^2 > bail2,
  // or maxIter if it never got out. lastMag2 keeps |z|^2 at the end, for smooth colouring (no allocations in the hot loop).
  let lastMag2 = 0;
  function escapeCount(zr, zi, cr, ci, maxIter, bail2 = 4) {
    let n = 0, x2 = zr * zr, y2 = zi * zi;
    while (n < maxIter && x2 + y2 <= bail2) {
      zi = 2 * zr * zi + ci;
      zr = x2 - y2 + cr;
      x2 = zr * zr; y2 = zi * zi;
      n++;
    }
    lastMag2 = x2 + y2;
    return n;
  }
  const mandelbrotCount = (cr, ci, maxIter) => escapeCount(0, 0, cr, ci, maxIter);
  const juliaCount = (zr, zi, cr, ci, maxIter) => escapeCount(zr, zi, cr, ci, maxIter);

  // A continuous ("smooth") escape count, or -1 for a point that stayed inside. Bails out far away so the bands melt.
  function smoothCount(zr, zi, cr, ci, maxIter) {
    const n = escapeCount(zr, zi, cr, ci, maxIter, 65536);
    if (n >= maxIter) return -1;
    return Math.max(0, n + 1 - Math.log2(0.5 * Math.log(lastMag2)));
  }

  /* ------------------------------------------------------------- the view (where on the plane the tapestry looks) */
  // A view is {cx, cy, span}: the centre, and how many units of the complex plane fit across the full width.
  const HOME = {
    mandelbrot: {cx: -0.6, cy: 0, span: 3.4},
    julia: {cx: 0, cy: 0, span: 3.4},
  };
  function pixelToComplex(view, width, height, px, py) {
    const step = view.span / width;
    return [view.cx + (px + 0.5 - width / 2) * step, view.cy - (py + 0.5 - height / 2) * step];
  }
  // "Commission a detail": centre on the pixel that was clicked, and magnify.
  function zoomAt(view, width, height, px, py, factor) {
    const [cx, cy] = pixelToComplex(view, width, height, px, py);
    return {cx, cy, span: view.span / factor};
  }
  // Deeper details need more patience: more iterations as the span shrinks.
  function iterationsFor(view, kind = 'mandelbrot', base = 260) {
    const depth = Math.max(0, Math.log2(HOME[kind].span / view.span));
    return Math.min(5000, Math.round(base + 110 * depth));
  }
  // The Julia seed follows the pointer, gently: the pointer chooses a point on the Mandelbrot plane (home view)...
  function seedFromPointer(u, v, aspect) {
    const h = HOME.mandelbrot;
    return [h.cx + (u - 0.5) * h.span, h.cy - (v - 0.5) * h.span * aspect];
  }
  // ...and the seed eases towards it, a fraction of the way each frame.
  function ease(from, to, k) {
    return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
  }

  /* ------------------------------------------------------------- dividing the work */
  // Split `height` rows into n contiguous strips that cover every row exactly once. Never makes an empty strip.
  function splitStrips(height, n) {
    n = Math.max(1, Math.min(n | 0, height));
    const base = Math.floor(height / n), rem = height % n, strips = [];
    let y = 0;
    for (let i = 0; i < n; i++) {
      const h = base + (i < rem ? 1 : 0);
      strips.push({index: i, y0: y, y1: y + h});
      y += h;
    }
    return strips;
  }

  /* ------------------------------------------------------------- the weave */
  // A small integer hash in [0, 1): deterministic, so the same tapestry always has the same knots.
  function hash(x, y, salt = 0) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(salt | 0, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  // Which thread is on top at pixel (x, y), and how much light it catches. A 2/2 twill: the warp (vertical threads)
  // floats over two wefts, then dives under two, shifting one each row, so the cloth shows fine diagonal ribs.
  function weaveShade(x, y, cell = 4) {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    const i = x - cx * cell, j = y - cy * cell;
    const warp = ((cx + cy) & 3) < 2;
    const across = warp ? i : j, along = warp ? j : i;
    const t = (across + 0.5) / cell;
    let shade = 0.66 + 0.42 * Math.sin(Math.PI * t);      // a round thread: bright crown, dark edges
    shade *= 0.95 + 0.05 * ((across + along) & 1);         // the ply's twist catching the light
    return {warp, shade, cx, cy};
  }

  // Which skein a stitch uses. The smooth escape count walks up and back down the skeins (no seam), and a per-stitch
  // hatch nudges the choice, the way tapestry weavers blend two dyes by alternating threads.
  function skeinIndex(mu, count, cx, cy) {
    if (mu < 0) return -1;
    let f = (Math.sqrt(mu) * 0.19) % 1;
    f = 1 - Math.abs(2 * f - 1);
    const hatch = (hash(cx, cy, 3) - 0.5) * 0.9;
    return Math.max(0, Math.min(count - 1, Math.floor(f * (count - 1) + 0.5 + hatch)));
  }

  // The colour of one woven pixel. Pure: the same arguments always give the same thread.
  function stitchColour(paletteKey, mu, x, y, opts = {}) {
    const pal = PALETTES[paletteKey] ?? PALETTES.royal;
    const cell = opts.cell ?? 4;
    const {shade, cx, cy} = weaveShade(x, y, cell);
    let base, s = shade, kind = 'thread';
    if (opts.drops && hash(cx, cy, 17) < 0.006) {
      base = pal.linen; s = 0.78 + 0.22 * shade; kind = 'dropped';        // a dropped stitch: the bare linen shows
    } else {
      const k = skeinIndex(mu, pal.skeins.length, cx, cy);
      base = k < 0 ? pal.inside : pal.skeins[k];
      if (hash(cx, cy, 11) < 0.0015) {                                   // the odd knot: a raised, shiny lump
        const dx = x - (cx + 0.5) * cell + 0.5, dy = y - (cy + 0.5) * cell + 0.5;
        s = 1.05 + 0.4 * Math.max(0, 1 - (dx * dx + dy * dy) / (cell * cell * 0.4));
        kind = 'knot';
      }
    }
    return {rgb: [Math.min(255, base[0] * s) | 0, Math.min(255, base[1] * s) | 0, Math.min(255, base[2] * s) | 0], kind};
  }

  // Weave rows [ya, yb) of the whole tapestry. Returns RGBA pixels for just those rows, plus a tally.
  // job: {kind: 'mandelbrot'|'julia', view, width, height, maxIter, seed: [re, im], palette, drops, cell}
  function weaveRows(job, ya, yb) {
    const {width, height, view, maxIter} = job;
    const julia = job.kind === 'julia';
    const [sr, si] = job.seed ?? [-0.8, 0.156];
    const pixels = new Uint8ClampedArray(width * (yb - ya) * 4);
    const stats = {inside: 0, knots: 0, dropped: 0, pixels: 0};
    const step = view.span / width;
    const cell = job.cell ?? 4;
    const opts = {cell, drops: !!job.drops};
    let o = 0;
    for (let y = ya; y < yb; y++) {
      const im = view.cy - (y + 0.5 - height / 2) * step;
      for (let x = 0; x < width; x++) {
        const re = view.cx + (x + 0.5 - width / 2) * step;
        const mu = julia ? smoothCount(re, im, sr, si, maxIter) : smoothCount(0, 0, re, im, maxIter);
        const {rgb, kind} = stitchColour(job.palette, mu, x, y, opts);
        pixels[o] = rgb[0]; pixels[o + 1] = rgb[1]; pixels[o + 2] = rgb[2]; pixels[o + 3] = 255;
        o += 4;
        if (mu < 0) stats.inside++;
        if (x % cell === 0 && y % cell === 0) { if (kind === 'knot') stats.knots++; else if (kind === 'dropped') stats.dropped++; }
      }
    }
    stats.pixels = width * (yb - ya);
    return {pixels, stats};
  }

  // A fingerprint of some pixels (FNV-1a over RGBA), for telling two tapestries apart.
  function fingerprint(data) {
    let h = 0x811c9dc5;
    for (let i = 0; i < data.length; i += 7) { h ^= data[i]; h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  return {WEAVERS, MAX_WEAVERS, PALETTES, HOME, escapeCount, mandelbrotCount, juliaCount, smoothCount, pixelToComplex, zoomAt,
    iterationsFor, seedFromPointer, ease, splitStrips, hash, weaveShade, skeinIndex, stitchColour, weaveRows, fingerprint};
}

// The weaver-moth's soul: one message handler, shared by real Workers and by the lone main-thread weaver.
// `scope` is a Worker's `self`, or a stand-in with postMessage/onmessage. W is a WeaveLib().
// eslint-disable-next-line no-unused-vars
function weaverSpirit(scope, W) {
  'use strict';
  const canvases = {};               // strip index -> 2D context of a transferred OffscreenCanvas (if we were handed one)
  let current = -1;                  // the generation we are working on; older jobs are abandoned mid-row
  const pause = () => new Promise(r => setTimeout(r, 0));   // let messages in (and, on the main thread, let the shuttle fly)

  async function weave(gen, jobs, chunkRows) {
    for (const job of jobs) {
      const t0 = performance.now(), ctx = canvases[job.strip];
      const tally = {inside: 0, knots: 0, dropped: 0, pixels: 0};
      for (let y = job.y0; y < job.y1; y += chunkRows) {
        if (gen !== current) return;
        const yb = Math.min(job.y1, y + chunkRows);
        const {pixels, stats} = W.weaveRows(job, y, yb);
        for (const k in tally) tally[k] += stats[k];
        if (ctx) {
          ctx.putImageData(new ImageData(pixels, job.width, yb - y), 0, y - job.y0);
          scope.postMessage({type: 'progress', gen, strip: job.strip, done: yb - job.y0, of: job.y1 - job.y0});
        } else {
          // No canvas of our own: send the rows home by courier, handing over the buffer rather than copying it.
          scope.postMessage({type: 'rows', gen, strip: job.strip, yOff: y - job.y0, rows: yb - y, width: job.width,
            buffer: pixels.buffer, done: yb - job.y0, of: job.y1 - job.y0}, [pixels.buffer]);
        }
        await pause();
      }
      if (gen !== current) return;
      scope.postMessage({type: 'done', gen, strip: job.strip, ms: performance.now() - t0, stats: tally});
    }
  }

  scope.onmessage = ev => {
    const m = ev.data;
    if (m.type === 'canvas') {
      canvases[m.strip] = m.canvas.getContext('2d');
    } else if (m.type === 'weave') {
      current = m.gen;
      weave(m.gen, m.jobs, m.chunkRows ?? 16);
    } else if (m.type === 'inspect') {
      // Read back what is really on our OffscreenCanvas (the page cannot: its canvas is only a placeholder now).
      const ctx = canvases[m.strip];
      if (!ctx) { scope.postMessage({type: 'inspected', id: m.id, strip: m.strip, error: 'no canvas'}); return; }
      const {width, height} = ctx.canvas;
      const data = ctx.getImageData(0, 0, width, height).data;
      let opaque = 0;
      const colours = new Set();
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 255) opaque++;
        if (i % 64 === 0) colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      }
      scope.postMessage({type: 'inspected', id: m.id, strip: m.strip, opaque, total: width * height, colours: colours.size,
        print: W.fingerprint(data)});
    }
  };
}

if (typeof window !== 'undefined') window.Weave = WeaveLib();

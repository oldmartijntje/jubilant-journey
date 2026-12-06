#!/usr/bin/env node
// The pattern book, checked under Node: the fractal and weave maths from weave.js, with no browser and no dependencies.
//   node projects/tapestry-works/test/maths.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(HERE, '..', 'weave.js'), 'utf8');
const ctx = vm.createContext({});
vm.runInContext(src, ctx, {filename: 'weave.js'});
const W = ctx.WeaveLib();

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  WOVEN    ' : '  UNRAVELLED'} ${name}${detail ? `  (${detail})` : ''}`);
};

console.log('\nThe pattern book of the Royal Tapestry Works\n\nI. The Mandelbrot set');
const M = 1000;
for (const [re, im, why] of [[0, 0, 'the origin'], [-1, 0, 'the period-2 bulb'], [-0.5, 0.5, 'deep in the cardioid'], [0.25, 0, 'the cusp'],
  [-0.17, 0.2, 'the heart of the cardioid'], [-1.75, 0, 'the needle'], [-0.122, 0.745, 'the rabbit\'s home']]) {
  check(`(${re}, ${im}) is inside: ${why}`, W.mandelbrotCount(re, im, M) === M);
}
for (const [re, im, n, why] of [[2, 2, 1, 'far away, escapes at once'], [1, 0, 3, '0, 1, 2, 5: out on the third'], [0.5, 0, 5, 'drifts out slowly'],
  [-2.1, 0, 1, 'just past the needle tip'], [0, 1.1, 4, 'above the top']]) {
  const got = W.mandelbrotCount(re, im, M);
  check(`(${re}, ${im}) escapes after ${n}: ${why}`, got === n, `got ${got}`);
}
check('(0.26, 0) is outside, just past the cusp', W.mandelbrotCount(0.26, 0, M) < M);
check('escape counts never exceed maxIter', W.mandelbrotCount(0, 0, 37) === 37);
check('near the boundary takes longer than far away', W.mandelbrotCount(-0.75, 0.1, M) > W.mandelbrotCount(-0.75, 0.6, M));

console.log('\nII. Julia sets');
check('c = 0: the unit disc is inside', W.juliaCount(0.5, 0.5, 0, 0, M) === M && W.juliaCount(0, -0.99, 0, 0, M) === M);
check('c = 0: outside the unit circle escapes', W.juliaCount(1.01, 0, 0, 0, M) < M && W.juliaCount(0, -1.5, 0, 0, M) < M);
check('c = 0, z = 3: already outside, zero passes needed', W.juliaCount(3, 0, 0, 0, M) === 0);
check('c = -1 (the basilica): 0 is inside', W.juliaCount(0, 0, -1, 0, M) === M);
check('c = -1: z = 1.7 escapes', W.juliaCount(1.7, 0, -1, 0, M) < M);
check('Julia at c with z0 = 0 matches Mandelbrot at c', [[0.3, 0.5], [-0.8, 0.156], [0.1, -0.9]].every(([a, b]) => W.juliaCount(0, 0, a, b, 200) === W.mandelbrotCount(a, b, 200)));

console.log('\nIII. Smooth counts');
check('inside gives -1', W.smoothCount(0, 0, 0, 0, 200) === -1);
const s1 = W.smoothCount(0, 0, 0.3, 0.6, 500), s2 = W.smoothCount(0, 0, 0.3005, 0.6, 500);
check('outside gives a finite, non-negative value', Number.isFinite(s1) && s1 >= 0, s1.toFixed(3));
check('and it is continuous: a tiny step gives a nearby value', Math.abs(s1 - s2) < 0.5, `${s1.toFixed(3)} vs ${s2.toFixed(3)}`);

console.log('\nIV. Dividing the work into strips');
let allCovered = true, allNonEmpty = true, worstBalance = 0;
const odd = [];
for (const h of [1, 2, 7, 64, 640, 641, 997, 1000]) for (const n of [1, 2, 3, 5, 8, 16, 2000]) {
  const strips = W.splitStrips(h, n);
  const seen = new Uint8Array(h);
  for (const s of strips) { if (s.y1 <= s.y0) allNonEmpty = false; for (let y = s.y0; y < s.y1; y++) seen[y]++; }
  if (!seen.every(c => c === 1)) { allCovered = false; odd.push(`${h}/${n}`); }
  const sizes = strips.map(s => s.y1 - s.y0);
  worstBalance = Math.max(worstBalance, Math.max(...sizes) - Math.min(...sizes));
  if (strips.length !== Math.min(n, h)) { allCovered = false; odd.push(`${h}/${n} gave ${strips.length}`); }
}
check('every row of every tapestry is woven exactly once', allCovered, odd.join(' '));
check('no weaver is handed an empty strip (even with more weavers than rows)', allNonEmpty);
check('strips differ by at most one row', worstBalance <= 1, `worst ${worstBalance}`);
check('strips are numbered in order', W.splitStrips(640, 8).every((s, i) => s.index === i && s.y0 === i * 80));
// Pixel-level: weave each strip separately and stitch them; it must equal weaving the whole thing in one go.
const job = {kind: 'mandelbrot', view: {cx: -0.6, cy: 0, span: 3.4}, width: 48, height: 37, maxIter: 120, palette: 'royal', cell: 4};
const whole = W.weaveRows(job, 0, 37).pixels;
const sewn = new Uint8ClampedArray(whole.length);
let painted = new Uint8Array(48 * 37);
for (const s of W.splitStrips(37, 5)) {
  sewn.set(W.weaveRows(job, s.y0, s.y1).pixels, s.y0 * 48 * 4);
  for (let p = s.y0 * 48; p < s.y1 * 48; p++) painted[p]++;
}
check('every pixel is painted exactly once by the strips', painted.every(c => c === 1));
check('the strips, sewn together, equal the tapestry woven whole', whole.every((v, i) => v === sewn[i]));

console.log('\nV. The view');
const v = W.HOME.mandelbrot;
const [cr, ci] = W.pixelToComplex(v, 960, 640, 479.5, 319.5);
check('the centre pixel maps to the centre of the view', Math.abs(cr - v.cx) < 1e-12 && Math.abs(ci - v.cy) < 1e-12);
const [lr] = W.pixelToComplex(v, 960, 640, -0.5, 0), [rr] = W.pixelToComplex(v, 960, 640, 959.5, 0);
check('the full width spans `span` units', Math.abs(rr - lr - v.span) < 1e-12);
check('up the screen is up the imaginary axis', W.pixelToComplex(v, 960, 640, 100, 10)[1] > W.pixelToComplex(v, 960, 640, 100, 600)[1]);
const z = W.zoomAt(v, 960, 640, 700, 200, 3);
const [zr, zi] = W.pixelToComplex(v, 960, 640, 700, 200);
check('commissioning a detail centres on the clicked point and magnifies ×3', z.cx === zr && z.cy === zi && Math.abs(z.span - v.span / 3) < 1e-15);
check('deeper details get more iterations', W.iterationsFor(z) > W.iterationsFor(v) && W.iterationsFor({span: 1e-30}) <= 5000);
const seedC = W.seedFromPointer(0.5, 0.5, 640 / 960);
check('the pointer at the centre picks the Mandelbrot home centre as Julia seed', seedC[0] === v.cx && seedC[1] === v.cy);
const e = W.ease([0, 0], [1, -2], 0.25);
check('the seed eases a quarter of the way', e[0] === 0.25 && e[1] === -0.5);

console.log('\nVI. Skeins and the weave');
check('there are three palettes, named as commissioned', ['Royal Purple', 'Gerald Grey', 'Porch Light'].every(n => Object.values(W.PALETTES).some(p => p.name === n)));
const sample = key => Array.from({length: 400}, (_, i) => W.stitchColour(key, (i * 0.37) % 40 - (i % 23 === 0 ? 50 : 0), i * 3 % 97, i * 7 % 89).rgb.join(',')).join(' ');
check('palettes are deterministic: the same stitch twice is the same colour', ['royal', 'gerald', 'porch'].every(k => sample(k) === sample(k)));
check('and different palettes give different cloth', new Set(['royal', 'gerald', 'porch'].map(sample)).size === 3);
check('a re-woven strip is identical, pixel for pixel', W.fingerprint(W.weaveRows(job, 3, 20).pixels) === W.fingerprint(W.weaveRows(job, 3, 20).pixels));
check('the interior is woven in the palette\'s dark inside colour (shaded by the weave)', (() => {
  const {rgb, kind} = W.stitchColour('royal', -1, 1, 1); const ins = W.PALETTES.royal.inside;
  return kind !== 'thread' || rgb.every((c, i) => c <= ins[i] * 1.2 && c >= ins[i] * 0.5);
})());
check('skein choice stays within the skeins', Array.from({length: 2000}, (_, i) => W.skeinIndex(i * 0.13, 8, i, i * 3)).every(k => k >= 0 && k < 8));
check('the inside has no skein', W.skeinIndex(-1, 8, 0, 0) === -1);
const twill = Array.from({length: 8}, (_, cy) => Array.from({length: 8}, (_, cx) => W.weaveShade(cx * 4 + 1, cy * 4 + 1).warp ? 'X' : '.').join('')).join('/');
check('the weave is a 2/2 twill: diagonal ribs', twill.startsWith('XX..XX../X..XX..X/..XX..XX/.XX..XX.'), twill);
const crown = W.weaveShade(1, 0).shade, edge = W.weaveShade(0, 0).shade;
check('a thread is brightest at its crown and darker at its edge', W.weaveShade(1, 1).shade > W.weaveShade(0, 1).shade && crown > edge * 0.9);
check('the hash is deterministic and in [0, 1)', W.hash(5, 9, 2) === W.hash(5, 9, 2) && Array.from({length: 999}, (_, i) => W.hash(i, -i, 7)).every(h => h >= 0 && h < 1));
// Knots and dropped stitches: rare, deterministic, and dropped stitches only for Bloop.
const big = {...job, width: 400, height: 240, maxIter: 60};
const tidy = W.weaveRows(big, 0, 240).stats, bloop = W.weaveRows({...big, drops: true}, 0, 240).stats;
check('the odd knot appears, but only the odd one', tidy.knots > 0 && tidy.knots < 60, `${tidy.knots} knots in 6000 stitches`);
check('a tidy weaver drops nothing', tidy.dropped === 0);
check('Weaver Bloop drops a few stitches', bloop.dropped > 5 && bloop.dropped < 120, `${bloop.dropped} dropped`);
check('dropped stitches show the bare linen', (() => {
  for (let y = 0; y < 400; y += 4) for (let x = 0; x < 400; x += 4) {
    const s = W.stitchColour('royal', 3, x + 1, y + 1, {drops: true});
    if (s.kind === 'dropped') { const L = W.PALETTES.royal.linen; return s.rgb.every((c, i) => Math.abs(c - L[i]) <= L[i] * 0.25); }
  }
  return false;
})());
check('there are eight weavers, Agatha and Bloop among them', W.WEAVERS.length === 8 && W.WEAVERS[0].name === 'Weaver Agatha' && W.WEAVERS[1].name === 'Weaver Bloop');

console.log(`\n${pass} woven, ${fail} unravelled. ${fail ? 'The pattern book needs another look.' : 'The pattern book is in order.'}`);
process.exit(fail ? 1 : 0);

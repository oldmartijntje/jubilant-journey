// The Moth Synth under Node: the assembler, the bytes, and the song the bytes sing.
// node projects/moth-synth/test/synth.test.mjs
import { readFileSync } from 'node:fs';
import { assemble, explain, uleb, sleb, f32le, FUNCS, EXPORTS, GLOBALS, MOTH_SEED, OPS } from '../assemble.mjs';

let n = 0, failed = 0;
function t(name, fn) {
  n++;
  try { fn(); console.log('  bonk  ' + name); }
  catch (e) { failed++; console.log('  FIZZ  ' + name + '\n        ' + String(e.message || e)); }
}
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((what || '') + ' expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a)); };
const ok = (c, what) => { if (!c) throw new Error(what || 'not ok'); };
const throws = (fn, what) => { try { fn(); } catch { return; } throw new Error((what || 'it') + ' should have thrown'); };

// a reader that walks the module independently of the assembler, to check its sizes
const readU = (b, p) => { let r = 0, s = 0, x; do { x = b[p++]; r += (x & 0x7f) * 2 ** s; s += 7; } while (x & 0x80); return [r, p]; };

console.log('The Moth Synth, under Node');
const mod = assemble();
const { bytes, notes } = mod;
const fresh = () => new WebAssembly.Instance(new WebAssembly.Module(bytes), {}).exports;

// ---------- LEB128 and friends ----------
t('unsigned LEB128: the textbook cases', () => {
  eq(uleb(0), [0x00]); eq(uleb(1), [0x01]); eq(uleb(127), [0x7f]); eq(uleb(128), [0x80, 0x01]);
  eq(uleb(300), [0xac, 0x02]); eq(uleb(624485), [0xe5, 0x8e, 0x26]); eq(uleb(0xffffffff), [0xff, 0xff, 0xff, 0xff, 0x0f]);
});
t('signed LEB128: the sign bit lives in bit 6 of the last byte', () => {
  eq(sleb(0), [0x00]); eq(sleb(63), [0x3f]); eq(sleb(64), [0xc0, 0x00]); eq(sleb(-1), [0x7f]);
  eq(sleb(-64), [0x40]); eq(sleb(-65), [0xbf, 0x7f]); eq(sleb(-123456), [0xc0, 0xbb, 0x78]);
  eq(sleb(2147483647), [0xff, 0xff, 0xff, 0xff, 0x07]); eq(sleb(-2147483648), [0x80, 0x80, 0x80, 0x80, 0x78]);
});
t('LEB128 round trips, a few thousand times', () => {
  for (let i = 0; i < 3000; i++) {
    const v = Math.floor(Math.random() * 2 ** 32);
    eq(readU(uleb(v), 0)[0], v);
  }
});
t('LEB128 refuses nonsense (negative u32, fractional, too big)', () => {
  throws(() => uleb(-1)); throws(() => uleb(1.5)); throws(() => uleb(2 ** 32)); throws(() => sleb(2 ** 31));
});
t('f32 constants are IEEE 754, little-endian', () => {
  eq(f32le(1), [0x00, 0x00, 0x80, 0x3f]); eq(f32le(-0.5), [0x00, 0x00, 0x00, 0xbf]); eq(f32le(2), [0, 0, 0, 0x40]);
});

// ---------- the module ----------
t('WebAssembly.validate says yes', () => ok(WebAssembly.validate(bytes)));
t('the committed moth.wasm is exactly what the assembler writes', () => {
  const disk = readFileSync(new URL('../moth.wasm', import.meta.url));
  eq(disk.length, bytes.length, 'length');
  ok(disk.every((b, i) => b === bytes[i]), 'some byte differs; run node projects/moth-synth/assemble.mjs');
});
t('assembling twice gives the same bytes and notes', () => {
  const again = assemble();
  eq([...again.bytes], [...bytes]); eq(again.notes, notes);
});
t('magic and version', () => eq([...bytes.slice(0, 8)], [0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0]));
t('every section size is honest, the sections come in order, and they end exactly at the end', () => {
  let p = 8; const ids = [];
  while (p < bytes.length) {
    const id = bytes[p++]; let size; [size, p] = readU(bytes, p);
    ids.push(id); p += size;
  }
  eq(p, bytes.length, 'walked off the end');
  eq(ids, [1, 3, 5, 6, 7, 10, 0]);
});
t('every function body size is honest too', () => {
  const codeAt = notes.find(x => x.text === 'section 10: code').at;
  let [, p] = readU(bytes, codeAt + 1); let count; [count, p] = readU(bytes, p);
  eq(count, FUNCS.length);
  for (let i = 0; i < count; i++) { let size; [size, p] = readU(bytes, p); eq(bytes[p + size - 1], 0x0b, 'body ' + i + ' ends with end'); p += size; }
  eq(bytes[p], 0x00, 'then the custom section');
});
t('the notes cover every byte exactly once, in order, and each has words', () => {
  let p = 0;
  for (const x of notes) { eq(x.at, p, 'gap or overlap at ' + p); ok(x.len > 0 && x.text && x.kind && x.section, 'a note at ' + x.at + ' is incomplete'); p += x.len; }
  eq(p, bytes.length);
});
t('every opcode note really is that opcode', () => {
  const byCode = Object.fromEntries(Object.entries(OPS).map(([k, v]) => [v[0], k]));
  const ops = notes.filter(x => x.kind === 'op' && x.section === 'code' && !x.text.startsWith('end of'));
  ok(ops.length > 150, 'plenty of opcodes (' + ops.length + ')');
  for (const x of ops) eq(byCode[bytes[x.at]], x.text.split(':')[0], 'at 0x' + x.at.toString(16));
});
t('the exports are the ones on the placard, and the memory is one page', () => {
  const m = new WebAssembly.Module(bytes);
  eq(WebAssembly.Module.exports(m).map(e => e.name), EXPORTS);
  eq(fresh().memory.buffer.byteLength, 65536);
  eq(WebAssembly.Module.customSections(m, 'moth').length, 1);
  ok(/Flutter/.test(new TextDecoder().decode(WebAssembly.Module.customSections(m, 'moth')[0])));
});
t('the explain mode prints one line per note (and the reasons)', () => {
  const text = explain(mod);
  ok(text.includes('0000  00 61 73 6d'), 'starts with the magic');
  ok(text.includes('a kazoo of tremendous confidence'));
  ok(text.split('\n').filter(l => /^[0-9a-f]{4}  /.test(l)).length === notes.length);
});
t('the assembler refuses unknown opcodes and unknown locals (by trying a broken copy)', () => {
  const f = FUNCS[3], body = f.body;
  try { f.body = [['f32.sqrt']]; throws(() => assemble(), 'unknown opcode'); f.body = [['local.get', 'nope']]; throws(() => assemble(), 'unknown local'); }
  finally { f.body = body; }
});

// ---------- the sound ----------
const RATE = 48000;
function sing({ freq = 440, wave = 0, amp = 1, flutter = 0, frames = RATE, warm = RATE / 4, bonkAt = -1, x = fresh() } = {}) {
  x.render(0, warm, freq, wave, amp, flutter, 1 / RATE);
  const out = new Float32Array(frames); const chunk = 2048;
  for (let i = 0; i < frames; i += chunk) {
    const k = Math.min(chunk, frames - i);
    if (bonkAt >= i && bonkAt < i + k) x.bonk();
    x.render(0, k, freq, wave, amp, flutter, 1 / RATE);
    out.set(new Float32Array(x.memory.buffer, 0, k), i);
  }
  return out;
}
const upCrossings = s => { let c = 0; for (let i = 1; i < s.length; i++) if (s[i - 1] < 0 && s[i] >= 0) c++; return c; };
const peak = s => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

t('the polynomial sine is within 0.1% of Math.sin', () => {
  const x = fresh(); let worst = 0;
  for (let i = 0; i < 1000; i++) { const p = i / 1000; worst = Math.max(worst, Math.abs(x.sine(p) - Math.sin(2 * Math.PI * p))); }
  ok(worst < 0.002, 'worst error ' + worst);
});
for (const [wave, name] of [[0, 'sine'], [1, 'square'], [2, 'saw'], [3, 'triangle']]) {
  t(`${name}: one second at 440 Hz has 440 upward zero crossings (±1), and stays in [-1, 1]`, () => {
    const s = sing({ wave, freq: 440 });
    const c = upCrossings(s); ok(Math.abs(c - 440) <= 1, c + ' crossings');
    ok(peak(s) <= 1, 'peak ' + peak(s)); ok(peak(s) > 0.45, 'and actually audible: ' + peak(s));
  });
}
t('other notes too: 261.63 Hz (C4) and 880 Hz', () => {
  ok(Math.abs(upCrossings(sing({ freq: 261.63 })) - 262) <= 1);
  ok(Math.abs(upCrossings(sing({ freq: 880, wave: 2 })) - 880) <= 1);
});
t('amp 0 is silence (after the glide down), and amp glides rather than clicks', () => {
  const x = fresh(); sing({ x, amp: 1, frames: 4800 });
  const down = sing({ x, amp: 0, warm: 0, frames: 48000 });
  ok(Math.abs(down[1] - down[0]) < 0.1, 'no click at the start of the glide');
  ok(peak(down.slice(-4800)) < 1e-4, 'quiet in the end: ' + peak(down.slice(-4800)));
  const up = sing({ amp: 1, warm: 0, frames: 64 });
  ok(peak(up) < 0.2, 'the first samples are soft: ' + peak(up));
});
t('the moth-wing flutter wobbles the loudness at 7 Hz', () => {
  const s = sing({ wave: 0, freq: 1000, flutter: 1, frames: RATE });
  const win = RATE / 100, env = [];
  for (let i = 0; i < s.length; i += win) env.push(peak(s.slice(i, i + win)));
  const mid = (Math.max(...env) + Math.min(...env)) / 2;
  let wobbles = 0; for (let i = 1; i < env.length; i++) if (env[i - 1] < mid && env[i] >= mid) wobbles++;
  ok(Math.abs(wobbles - 7) <= 1, wobbles + ' wobbles');
  ok(Math.min(...env) < 0.15, 'deep at full flutter: ' + Math.min(...env));
  const calm = sing({ wave: 0, freq: 1000, flutter: 0, frames: RATE / 2 });
  ok(peak(calm.slice(0, 2400)) > 0.95, 'no flutter, no wobble');
});
t('xorshift noise: deterministic, the textbook sequence, and spread over [-1, 1)', () => {
  const ref = (seed, raw) => { let x = raw ? seed : seed | 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return Math.fround((x | 0) * Math.fround(1 / 2147483648)); }; };
  const a = fresh(), b = fresh(); a.seed(42); b.seed(42);
  const r = ref(42), xs = [];
  for (let i = 0; i < 1000; i++) { const v = a.noise(); eq(v, b.noise(), 'same seed, same noise'); eq(v, r(), 'matches the JS reference at ' + i); xs.push(v); }
  ok(Math.min(...xs) < -0.95 && Math.max(...xs) > 0.95, 'covers the range');
  const mean = xs.reduce((s, v) => s + v, 0) / xs.length; ok(Math.abs(mean) < 0.1, 'mean ' + mean);
  const c = fresh(); c.seed(7); ok(c.noise() !== xs[0], 'another seed, another noise');
  eq(GLOBALS.find(g => g.name === 'rng').init, MOTH_SEED);
  const d = fresh(), e = ref(MOTH_SEED, true); eq(d.noise(), e(), 'the default seed is "moth" (as is, no seed() needed)');
});
t('a lamp bonk is a loud thud that dies away in a few tens of milliseconds', () => {
  const s = sing({ amp: 0, warm: 0, frames: RATE / 2, bonkAt: 4096 });
  ok(peak(s.slice(0, 4096)) === 0, 'silence before');
  ok(peak(s.slice(4096, 4096 + 480)) > 0.3, 'bonk! ' + peak(s.slice(4096, 4096 + 480)));
  ok(peak(s.slice(4096 + 9600)) < 0.01, 'gone after 200 ms: ' + peak(s.slice(4096 + 9600)));
  const t2 = sing({ amp: 0, warm: 0, frames: RATE / 2, bonkAt: 4096 });
  eq([...s.slice(4096, 4200)], [...t2.slice(4096, 4200)], 'the same bonk every time (same seed)');
});
t('a bonk on top of a full square still never leaves [-1, 1]', () => {
  ok(peak(sing({ wave: 1, bonkAt: 100, frames: 9600 })) <= 1);
});
t('render writes exactly frames floats at ptr, and nothing past them', () => {
  const x = fresh(); const m = new Float32Array(x.memory.buffer);
  m.fill(9); x.render(1024, 128, 440, 1, 1, 0, 1 / RATE);
  eq(m[255], 9, 'before'); ok(m[256] !== 9 && m[256 + 127] !== 9, 'inside'); eq(m[256 + 128], 9, 'after');
});

console.log('\n' + (n - failed) + '/' + n + ' passed' + (failed ? ', ' + failed + ' fizzled' : '. The moth sang, and nobody heard it.'));
process.exit(failed ? 1 : 0);

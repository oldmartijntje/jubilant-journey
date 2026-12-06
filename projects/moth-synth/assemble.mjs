// The Moth Synth assembler: writes a WebAssembly module byte by byte, by hand, with a note for every byte.
// No wat2wasm was harmed (none was installed). Works in Node and in the browser.
//   node projects/moth-synth/assemble.mjs           -> writes moth.wasm next to this file
//   node projects/moth-synth/assemble.mjs --explain -> prints the annotated bytes
//   import { assemble } from './assemble.mjs'       -> { bytes: Uint8Array, notes: [...] }
// Every note is { at, len, text, kind, section, why?, depth? }; together the notes cover every byte exactly once.

// ---------- the little encoders ----------
export function uleb(n) {
  if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) throw new RangeError('uleb wants a u32, got ' + n);
  const out = [];
  do { let b = n & 0x7f; n = Math.floor(n / 128); if (n) b |= 0x80; out.push(b); } while (n);
  return out;
}
export function sleb(n) {
  if (!Number.isInteger(n) || n < -0x80000000 || n > 0x7fffffff) throw new RangeError('sleb wants an i32, got ' + n);
  const out = [];
  for (;;) {
    const b = n & 0x7f; n >>= 7;
    if ((n === 0 && !(b & 0x40)) || (n === -1 && (b & 0x40))) { out.push(b); return out; }
    out.push(b | 0x80);
  }
}
export function f32le(v) {
  const dv = new DataView(new ArrayBuffer(4)); dv.setFloat32(0, v, true);
  return [0, 1, 2, 3].map(i => dv.getUint8(i));
}
const utf8 = s => [...new TextEncoder().encode(s)];
const hex = b => b.toString(16).padStart(2, '0');

// a byte buffer that remembers why each byte is there
class Writer {
  constructor() { this.bytes = []; this.notes = []; }
  emit(bytes, text, kind, extra = {}) {
    if (!bytes.length) return;
    this.notes.push({ at: this.bytes.length, len: bytes.length, text, kind, ...extra });
    for (const b of bytes) this.bytes.push(b);
  }
  append(w, extra = {}) {
    const off = this.bytes.length;
    for (const n of w.notes) this.notes.push({ ...n, ...extra, at: n.at + off });
    for (const b of w.bytes) this.bytes.push(b);
  }
  name(s, what) {
    const b = utf8(s);
    this.emit(uleb(b.length), `${what} length: ${b.length} byte${b.length === 1 ? '' : 's'}`, 'size');
    this.emit(b, `"${s}" (UTF-8)`, 'name');
  }
  vecLen(n, what) { this.emit(uleb(n), `${n} ${what}`, 'count'); }
}

// ---------- the opcodes the moth knows ----------
export const VALTYPE = { i32: 0x7f, i64: 0x7e, f32: 0x7d, f64: 0x7c };
export const OPS = {
  'block': [0x02, 'bt'], 'loop': [0x03, 'bt'], 'br': [0x0c, 'label'], 'br_if': [0x0d, 'label'],
  'br_table': [0x0e, 'table'], 'end': [0x0b], 'call': [0x10, 'func'], 'select': [0x1b],
  'local.get': [0x20, 'local'], 'local.set': [0x21, 'local'], 'local.tee': [0x22, 'local'],
  'global.get': [0x23, 'global'], 'global.set': [0x24, 'global'],
  'f32.store': [0x38, 'memarg'],
  'i32.const': [0x41, 'i32'], 'f32.const': [0x43, 'f32'],
  'i32.ge_s': [0x4e], 'f32.lt': [0x5d],
  'i32.add': [0x6a], 'i32.or': [0x72], 'i32.xor': [0x73], 'i32.shl': [0x74], 'i32.shr_u': [0x76],
  'f32.abs': [0x8b], 'f32.floor': [0x8e], 'f32.add': [0x92], 'f32.sub': [0x93], 'f32.mul': [0x94],
  'f32.min': [0x96], 'f32.max': [0x97], 'f32.convert_i32_s': [0xb2],
};
const OP_WHAT = {
  'block': 'start a block (a place to break out to)', 'loop': 'start a loop (br 0 jumps back to the top)',
  'br': 'branch', 'br_if': 'branch if the top of the stack is not zero', 'br_table': 'jump table: pick a branch by number',
  'end': 'end', 'call': 'call a function', 'select': 'pick one of two values by a condition',
  'local.get': 'push a local', 'local.set': 'pop into a local', 'local.tee': 'copy the top into a local (and keep it)',
  'global.get': 'push a global', 'global.set': 'pop into a global', 'f32.store': 'store a float in linear memory',
  'i32.const': 'push an i32', 'f32.const': 'push an f32', 'i32.ge_s': 'a >= b (signed)', 'f32.lt': 'a < b',
  'i32.add': 'a + b', 'i32.or': 'a | b', 'i32.xor': 'a ^ b', 'i32.shl': 'a << b', 'i32.shr_u': 'a >>> b',
  'f32.abs': '|a|', 'f32.floor': 'floor(a)', 'f32.add': 'a + b', 'f32.sub': 'a - b', 'f32.mul': 'a * b',
  'f32.min': 'min(a, b)', 'f32.max': 'max(a, b)', 'f32.convert_i32_s': 'signed int to float',
};

// ---------- the module itself ----------
const TWO_TO_MINUS_31 = 1 / 2147483648;
export const MOTH_SEED = 0x6d6f7468; // "moth" in ASCII

export const GLOBALS = [
  { name: 'phase', type: 'f32', init: 0, why: 'where the main oscillator is in its cycle (0 to 1)' },
  { name: 'wing', type: 'f32', init: 0, why: 'where the moth-wing flutter is in its 7 Hz cycle' },
  { name: 'bonkEnv', type: 'f32', init: 0, why: 'how loud the lamp bonk still is (it decays)' },
  { name: 'rng', type: 'i32', init: MOTH_SEED, why: 'the xorshift32 noise state, seeded with "moth" in ASCII' },
  { name: 'level', type: 'f32', init: 0, why: 'the smoothed loudness, so notes never click' },
  { name: 'thud', type: 'f32', init: 0, why: 'low-passed noise, so a bonk is a thud and not a hiss' },
];

// Bodies are lists of instructions; a bare string is a comment that explains the next instruction.
export const FUNCS = [
  {
    name: 'sine', params: [['p', 'f32']], results: ['f32'], locals: [['t', 'f32'], ['y', 'f32']],
    why: 'sin(2πp) for p in [0, 1), with a parabola and one correction (no tables, no Math.sin)',
    body: [
      't = 1 - 2p, so t runs from 1 down to -1',
      ['f32.const', 1], ['f32.const', 2], ['local.get', 'p'], ['f32.mul'], ['f32.sub'], ['local.set', 't'],
      'y = 4t(1 - |t|): a parabola that looks quite like a sine if you squint',
      ['f32.const', 4], ['local.get', 't'], ['f32.mul'], ['f32.const', 1], ['local.get', 't'], ['f32.abs'], ['f32.sub'], ['f32.mul'],
      ['local.tee', 'y'],
      'y + 0.225(y|y| - y): the squint correction (error under 0.1%)',
      ['local.get', 'y'], ['local.get', 'y'], ['f32.abs'], ['f32.mul'], ['local.get', 'y'], ['f32.sub'],
      ['f32.const', 0.225], ['f32.mul'], ['f32.add'],
    ],
  },
  {
    name: 'noise', params: [], results: ['f32'], locals: [['x', 'i32']],
    why: 'xorshift32: the lamp-bonk noise, deterministic for a given seed',
    body: [
      'x ^= x << 13',
      ['global.get', 'rng'], ['global.get', 'rng'], ['i32.const', 13], ['i32.shl'], ['i32.xor'], ['local.tee', 'x'],
      'x ^= x >>> 17',
      ['local.get', 'x'], ['i32.const', 17], ['i32.shr_u'], ['i32.xor'], ['local.tee', 'x'],
      'x ^= x << 5',
      ['local.get', 'x'], ['i32.const', 5], ['i32.shl'], ['i32.xor'], ['local.tee', 'x'],
      ['global.set', 'rng'],
      'as a float in [-1, 1)',
      ['local.get', 'x'], ['f32.convert_i32_s'], ['f32.const', TWO_TO_MINUS_31], ['f32.mul'],
    ],
  },
  {
    name: 'seed', params: [['s', 'i32']], results: [], locals: [],
    why: 'reseed the noise (forced odd, because xorshift stuck at zero is just silence)',
    body: [['local.get', 's'], ['i32.const', 1], ['i32.or'], ['global.set', 'rng']],
  },
  {
    name: 'bonk', params: [], results: [], locals: [],
    why: 'fly into the lamp: the bonk envelope jumps to 1',
    body: [['f32.const', 1], ['global.set', 'bonkEnv']],
  },
  {
    name: 'render',
    params: [['ptr', 'i32'], ['frames', 'i32'], ['freq', 'f32'], ['wave', 'i32'], ['amp', 'f32'], ['flutter', 'f32'], ['invRate', 'f32']],
    results: [], locals: [['i', 'i32'], ['s', 'f32'], ['tmp', 'f32']],
    why: 'fill frames floats at ptr with moth song: one oscillator, wing tremolo, lamp bonks',
    body: [
      'the way out of the sample loop',
      ['block'],
      ['loop'],
      'stop when i >= frames',
      ['local.get', 'i'], ['local.get', 'frames'], ['i32.ge_s'], ['br_if', 1],
      'five nested blocks make a switch on wave',
      ['block'], ['block'], ['block'], ['block'], ['block'],
      ['local.get', 'wave'], ['br_table', [0, 1, 2, 3], 0],
      ['end'],
      'wave 0, "a moonlit hum": sine',
      ['global.get', 'phase'], ['call', 'sine'], ['local.set', 's'], ['br', 3],
      ['end'],
      'wave 1, "a kazoo of tremendous confidence": square, at half height because it is very confident',
      ['f32.const', 0.5], ['f32.const', -0.5], ['global.get', 'phase'], ['f32.const', 0.5], ['f32.lt'], ['select'], ['local.set', 's'], ['br', 2],
      ['end'],
      'wave 2, "an indignant bee": saw, 2·phase - 1',
      ['global.get', 'phase'], ['f32.const', 2], ['f32.mul'], ['f32.const', 1], ['f32.sub'], ['local.set', 's'], ['br', 1],
      ['end'],
      'wave 3, "a polite recorder": triangle, 4|phase - ½| - 1',
      ['global.get', 'phase'], ['f32.const', 0.5], ['f32.sub'], ['f32.abs'], ['f32.const', 4], ['f32.mul'], ['f32.const', 1], ['f32.sub'], ['local.set', 's'],
      ['end'],
      'level += (amp - level) · 0.002 (a gentle glide, no clicks)',
      ['global.get', 'level'], ['local.get', 'amp'], ['global.get', 'level'], ['f32.sub'], ['f32.const', 0.002], ['f32.mul'], ['f32.add'], ['global.set', 'level'],
      'wing += 7 Hz / rate, wrapped to [0, 1)',
      ['global.get', 'wing'], ['f32.const', 7], ['local.get', 'invRate'], ['f32.mul'], ['f32.add'], ['local.tee', 'tmp'], ['local.get', 'tmp'], ['f32.floor'], ['f32.sub'], ['global.set', 'wing'],
      's = s · level · (1 - flutter · ½(1 + sine(wing))): the moth-wing tremolo',
      ['local.get', 's'], ['global.get', 'level'], ['f32.mul'],
      ['f32.const', 1], ['local.get', 'flutter'], ['f32.const', 0.5], ['f32.mul'], ['f32.const', 1], ['global.get', 'wing'], ['call', 'sine'], ['f32.add'], ['f32.mul'], ['f32.sub'],
      ['f32.mul'], ['local.set', 's'],
      'thud += (noise() - thud) · 0.3: low-passed xorshift',
      ['global.get', 'thud'], ['call', 'noise'], ['global.get', 'thud'], ['f32.sub'], ['f32.const', 0.3], ['f32.mul'], ['f32.add'], ['global.set', 'thud'],
      's += thud · bonkEnv · 1.5: the lamp, bonked',
      ['local.get', 's'], ['global.get', 'thud'], ['global.get', 'bonkEnv'], ['f32.mul'], ['f32.const', 1.5], ['f32.mul'], ['f32.add'], ['local.set', 's'],
      'bonkEnv *= 1 - 25/rate (fades in about 40 ms)',
      ['global.get', 'bonkEnv'], ['f32.const', 1], ['f32.const', 25], ['local.get', 'invRate'], ['f32.mul'], ['f32.sub'], ['f32.mul'], ['global.set', 'bonkEnv'],
      'memory[ptr + 4i] = clamp(s, -1, 1)',
      ['local.get', 'ptr'], ['local.get', 'i'], ['i32.const', 2], ['i32.shl'], ['i32.add'],
      ['local.get', 's'], ['f32.const', -1], ['f32.max'], ['f32.const', 1], ['f32.min'],
      ['f32.store', 2, 0],
      'phase += freq / rate, wrapped to [0, 1)',
      ['global.get', 'phase'], ['local.get', 'freq'], ['local.get', 'invRate'], ['f32.mul'], ['f32.add'], ['local.tee', 'tmp'], ['local.get', 'tmp'], ['f32.floor'], ['f32.sub'], ['global.set', 'phase'],
      'i += 1, and round again',
      ['local.get', 'i'], ['i32.const', 1], ['i32.add'], ['local.set', 'i'], ['br', 0],
      ['end'],
      ['end'],
    ],
  },
];
export const EXPORTS = ['memory', 'render', 'bonk', 'seed', 'noise', 'sine'];
export const CUSTOM = { name: 'moth', text: 'Assembled by hand by Flutter, a moth. Bonk.' };

const sigKey = f => f.params.map(p => p[1]).join(',') + '->' + f.results.join(',');
const sigText = f => `(${f.params.map(p => p[1]).join(', ')}) -> (${f.results.join(', ')})`;

function encodeBody(f, funcIndex) {
  const w = new Writer();
  const localNames = [...f.params, ...f.locals].map(l => l[0]);
  // locals are declared in runs of the same type
  const runs = [];
  for (const [, t] of f.locals) { const last = runs[runs.length - 1]; if (last && last.t === t) last.n++; else runs.push({ t, n: 1 }); }
  w.vecLen(runs.length, runs.length === 1 ? 'run of locals' : 'runs of locals');
  let li = f.params.length;
  for (const r of runs) {
    const names = localNames.slice(li, li + r.n); li += r.n;
    w.emit(uleb(r.n), `${r.n} local${r.n === 1 ? '' : 's'} (${names.join(', ')})…`, 'count');
    w.emit([VALTYPE[r.t]], `…of type ${r.t}`, 'type');
  }
  let depth = 0, why = null;
  for (const ins of f.body) {
    if (typeof ins === 'string') { why = ins; continue; }
    const [op, ...args] = ins;
    const spec = OPS[op]; if (!spec) throw new Error('the moth does not know the opcode ' + op);
    const [code, imm] = spec;
    if (op === 'end') depth--;
    const extra = { depth: Math.max(depth, 0) }; if (why) { extra.why = why; why = null; }
    w.emit([code], `${op}: ${OP_WHAT[op]}`, 'op', extra);
    const d = { depth: Math.max(depth, 0) };
    if (imm === 'bt') w.emit([0x40], 'block type: empty (nothing comes out)', 'imm', d);
    else if (imm === 'label') w.emit(uleb(args[0]), `to label ${args[0]} (${args[0] === 0 ? 'the innermost block' : args[0] + ' block' + (args[0] === 1 ? '' : 's') + ' out'})`, 'imm', d);
    else if (imm === 'table') {
      const [labels, def] = args;
      w.emit(uleb(labels.length), `${labels.length} labels in the table`, 'count', d);
      labels.forEach((l, k) => w.emit(uleb(l), `wave ${k} → label ${l}`, 'imm', d));
      w.emit(uleb(def), `anything else → label ${def} (the default)`, 'imm', d);
    } else if (imm === 'func') {
      const i = FUNCS.findIndex(g => g.name === args[0]); if (i < 0) throw new Error('no function ' + args[0]);
      w.emit(uleb(i), `function ${i} (${args[0]})`, 'imm', d);
    } else if (imm === 'local') {
      const i = localNames.indexOf(args[0]); if (i < 0) throw new Error('no local ' + args[0] + ' in ' + f.name);
      w.emit(uleb(i), `local ${i} (${args[0]})`, 'imm', d);
    } else if (imm === 'global') {
      const i = GLOBALS.findIndex(g => g.name === args[0]); if (i < 0) throw new Error('no global ' + args[0]);
      w.emit(uleb(i), `global ${i} (${args[0]})`, 'imm', d);
    } else if (imm === 'memarg') {
      w.emit(uleb(args[0]), `alignment 2^${args[0]} = ${2 ** args[0]} bytes`, 'imm', d);
      w.emit(uleb(args[1]), `offset ${args[1]}`, 'imm', d);
    } else if (imm === 'i32') w.emit(sleb(args[0]), `${args[0]} (signed LEB128)`, 'imm', d);
    else if (imm === 'f32') w.emit(f32le(args[0]), `${Math.fround(args[0])} (IEEE 754, little-endian)`, 'imm', d);
    if (op === 'block' || op === 'loop') depth++;
  }
  if (depth !== 0) throw new Error(f.name + ': unbalanced blocks (' + depth + ')');
  w.emit([0x0b], `end of ${f.name}`, 'op', { depth: 0 });
  return w;
}

export function assemble() {
  const out = new Writer();
  out.emit([0x00, 0x61, 0x73, 0x6d], 'magic: "\\0asm"', 'magic', { section: 'header' });
  out.emit([0x01, 0x00, 0x00, 0x00], 'version 1', 'magic', { section: 'header' });

  const section = (id, label, build) => {
    const body = new Writer(); build(body);
    const w = new Writer();
    w.emit([id], `section ${id}: ${label}`, 'section');
    w.emit(uleb(body.bytes.length), `section size: ${body.bytes.length} bytes`, 'size');
    w.append(body);
    out.append(w, { section: label });
  };

  // 1: types (each distinct signature once)
  const sigs = [];
  for (const f of FUNCS) if (!sigs.some(s => sigKey(s) === sigKey(f))) sigs.push(f);
  section(1, 'type', w => {
    w.vecLen(sigs.length, 'function types');
    sigs.forEach((f, i) => {
      w.emit([0x60], `type ${i}: a function ${sigText(f)}`, 'type');
      w.vecLen(f.params.length, f.params.length === 1 ? 'parameter' : 'parameters');
      for (const [n, t] of f.params) w.emit([VALTYPE[t]], `${t} (${n})`, 'type');
      w.vecLen(f.results.length, f.results.length === 1 ? 'result' : 'results');
      for (const t of f.results) w.emit([VALTYPE[t]], t, 'type');
    });
  });
  // 3: functions -> types
  section(3, 'function', w => {
    w.vecLen(FUNCS.length, 'functions');
    FUNCS.forEach((f, i) => {
      const ti = sigs.findIndex(s => sigKey(s) === sigKey(f));
      w.emit(uleb(ti), `function ${i} (${f.name}) has type ${ti}`, 'imm');
    });
  });
  // 5: memory, exactly one page
  section(5, 'memory', w => {
    w.vecLen(1, 'memory');
    w.emit([0x01], 'limits: a minimum and a maximum', 'imm');
    w.emit(uleb(1), 'minimum: 1 page (64 KiB)', 'imm');
    w.emit(uleb(1), 'maximum: 1 page (a moth needs no more)', 'imm');
  });
  // 6: globals
  section(6, 'global', w => {
    w.vecLen(GLOBALS.length, 'globals');
    GLOBALS.forEach((g, i) => {
      w.emit([VALTYPE[g.type]], `global ${i} (${g.name}): ${g.type}`, 'type', { why: g.why });
      w.emit([0x01], 'mutable', 'imm');
      if (g.type === 'f32') { w.emit([0x43], 'init: f32.const', 'op'); w.emit(f32le(g.init), String(g.init), 'imm'); }
      else { w.emit([0x41], 'init: i32.const', 'op'); w.emit(sleb(g.init), `${g.init} (0x${g.init.toString(16)}, signed LEB128)`, 'imm'); }
      w.emit([0x0b], 'end of init', 'op');
    });
  });
  // 7: exports
  section(7, 'export', w => {
    w.vecLen(EXPORTS.length, 'exports');
    for (const e of EXPORTS) {
      w.name(e, 'export name');
      if (e === 'memory') { w.emit([0x02], 'kind: memory', 'imm'); w.emit(uleb(0), 'memory 0', 'imm'); }
      else { const i = FUNCS.findIndex(f => f.name === e); w.emit([0x00], 'kind: function', 'imm'); w.emit(uleb(i), `function ${i} (${e})`, 'imm'); }
    }
  });
  // 10: code
  section(10, 'code', w => {
    w.vecLen(FUNCS.length, 'function bodies');
    FUNCS.forEach((f, i) => {
      const body = encodeBody(f, i);
      w.emit(uleb(body.bytes.length), `body of function ${i} (${f.name}): ${body.bytes.length} bytes`, 'size', { why: f.why, func: f.name });
      w.append(body, { func: f.name });
    });
  });
  // 0: a custom section, for the placard
  section(0, 'custom', w => {
    w.name(CUSTOM.name, 'custom section name');
    w.emit(utf8(CUSTOM.text), `"${CUSTOM.text}"`, 'name');
  });

  return { bytes: Uint8Array.from(out.bytes), notes: out.notes };
}

// a plain-text explain mode, like the MIDI Forge's
export function explain({ bytes, notes }) {
  const lines = [];
  let sec = null;
  for (const n of notes) {
    if (n.section !== sec) { sec = n.section; lines.push('', `== ${sec} ==`); }
    if (n.why) lines.push(`${' '.repeat(26)}; ${n.why}`);
    const hx = [...bytes.slice(n.at, n.at + n.len)].map(hex).join(' ');
    lines.push(`${n.at.toString(16).padStart(4, '0')}  ${hx.padEnd(18).slice(0, Math.max(18, hx.length))}  ${'  '.repeat(n.depth || 0)}${n.text}`);
  }
  return lines.join('\n').trim();
}

// ---------- CLI ----------
if (typeof process !== 'undefined' && process.argv && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1] || '').href) {
  const { writeFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const mod = assemble();
  if (process.argv.includes('--explain')) console.log(explain(mod));
  else {
    const file = fileURLToPath(new URL('./moth.wasm', import.meta.url));
    writeFileSync(file, mod.bytes);
    console.log(`Wrote ${mod.bytes.length} bytes to moth.wasm (${mod.notes.length} notes). valid: ${WebAssembly.validate(mod.bytes)}`);
  }
}

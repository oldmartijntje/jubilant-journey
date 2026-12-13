// wat.mjs: a small WAT-to-wasm assembler for exactly the WebAssembly text that queue.wat uses.
// No wabt here (and nothing may be installed), so this turns the text format into bytes itself,
// the way wabt's wat2wasm would: types in order of first use, minimal LEB128s, no name section.
// A GitHub workflow (.github/workflows/slide-queue.yml) runs the real wat2wasm and compares.
//
//   node projects/slide-queue/wat.mjs            -> writes queue.wasm from queue.wat
//   node projects/slide-queue/wat.mjs --check    -> exits 1 if queue.wasm is not what queue.wat makes
//   import { assemble } from './wat.mjs'         -> assemble(watText) gives a Uint8Array
//
// What it knows: one module; (memory N [M]); (global $g (mut i32) (i32.const N)); (data (i32.const N)
// "strings" ...); (func $f (param $p i32)* (result i32)? (local $l i32)* plain instructions);
// (export "x" (func $f)) and (export "x" (memory 0)). Instructions are the flat (not folded)
// kind, with block/loop/if/else/end, labels by name, and i32 values only. Anything else is refused.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------- reading the text ----------
export function tokenize(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (src.startsWith(';;', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (src.startsWith('(;', i)) {
      let depth = 0;
      do {
        if (src.startsWith('(;', i)) { depth++; i += 2; } else if (src.startsWith(';)', i)) { depth--; i += 2; } else i++;
        if (i >= src.length) throw new SyntaxError('a block comment never ends');
      } while (depth);
      continue;
    }
    if (c === '(' || c === ')') { out.push(c); i++; continue; }
    if (c === '"') {
      const bytes = [];
      i++;
      for (;;) {
        if (i >= src.length) throw new SyntaxError('a string never ends');
        const d = src[i];
        if (d === '"') { i++; break; }
        if (d === '\\') {
          const e = src[i + 1];
          const simple = { n: 10, t: 9, r: 13, '"': 34, "'": 39, '\\': 92 };
          if (e in simple) { bytes.push(simple[e]); i += 2; continue; }
          if (/[0-9a-fA-F]{2}/.test(src.slice(i + 1, i + 3))) { bytes.push(parseInt(src.slice(i + 1, i + 3), 16)); i += 3; continue; }
          throw new SyntaxError('an escape this assembler does not know: \\' + e);
        }
        const cp = src.codePointAt(i);
        for (const b of new TextEncoder().encode(String.fromCodePoint(cp))) bytes.push(b);
        i += cp > 0xffff ? 2 : 1;
      }
      out.push({ str: bytes });
      continue;
    }
    let j = i;
    while (j < src.length && !/[\s()";]/.test(src[j])) j++;
    out.push(src.slice(i, j));
    i = j;
  }
  return out;
}

// tokens -> nested lists
export function parse(tokens) {
  let i = 0;
  function item() {
    const t = tokens[i++];
    if (t === '(') {
      const list = [];
      while (tokens[i] !== ')') {
        if (i >= tokens.length) throw new SyntaxError('a ( is never closed');
        list.push(item());
      }
      i++;
      return list;
    }
    if (t === ')') throw new SyntaxError('a ) with no (');
    return t;
  }
  const top = item();
  if (i !== tokens.length) throw new SyntaxError('text after the module');
  return top;
}

// ---------- the little encoders ----------
export function uleb(n) {
  if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) throw new RangeError('uleb wants a u32, got ' + n);
  const out = [];
  do { let b = n & 0x7f; n = Math.floor(n / 128); if (n) b |= 0x80; out.push(b); } while (n);
  return out;
}
export function sleb(n) {
  if (!Number.isInteger(n) || n < -0x80000000 || n > 0xffffffff) throw new RangeError('sleb wants an i32, got ' + n);
  n |= 0; // 0x80000000 .. 0xffffffff are written as the negative i32 they are
  const out = [];
  for (;;) {
    const b = n & 0x7f; n >>= 7;
    if ((n === 0 && !(b & 0x40)) || (n === -1 && (b & 0x40))) { out.push(b); return out; }
    out.push(b | 0x80);
  }
}
const vec = items => [...uleb(items.length), ...items.flat()];
const name = s => { const b = [...new TextEncoder().encode(s)]; return [...uleb(b.length), ...b]; };
const section = (id, body) => (body.length ? [id, ...uleb(body.length), ...body] : []);
const I32 = 0x7f;

function int(t) {
  if (typeof t !== 'string' || !/^[+-]?(0x[0-9a-fA-F_]+|[0-9_]+)$/.test(t)) throw new SyntaxError('wanted a number, got ' + JSON.stringify(t));
  const neg = t.startsWith('-');
  const v = Number(t.replace(/^[+-]/, '').replace(/_/g, ''));
  return neg ? -v : v;
}

// ---------- the instructions it knows ----------
export const PLAIN = {
  'unreachable': 0x00, 'nop': 0x01, 'return': 0x0f, 'drop': 0x1a, 'select': 0x1b,
  'i32.eqz': 0x45, 'i32.eq': 0x46, 'i32.ne': 0x47, 'i32.lt_s': 0x48, 'i32.lt_u': 0x49, 'i32.gt_s': 0x4a,
  'i32.gt_u': 0x4b, 'i32.le_s': 0x4c, 'i32.le_u': 0x4d, 'i32.ge_s': 0x4e, 'i32.ge_u': 0x4f,
  'i32.add': 0x6a, 'i32.sub': 0x6b, 'i32.mul': 0x6c, 'i32.div_s': 0x6d, 'i32.div_u': 0x6e,
  'i32.rem_s': 0x6f, 'i32.rem_u': 0x70, 'i32.and': 0x71, 'i32.or': 0x72, 'i32.xor': 0x73,
  'i32.shl': 0x74, 'i32.shr_s': 0x75, 'i32.shr_u': 0x76,
};
export const MEMORY = { 'i32.load': [0x28, 2], 'i32.load8_u': [0x2d, 0], 'i32.load8_s': [0x2c, 0], 'i32.store': [0x36, 2], 'i32.store8': [0x3a, 0] };
const LOCAL = { 'local.get': 0x20, 'local.set': 0x21, 'local.tee': 0x22 };
const GLOBAL = { 'global.get': 0x23, 'global.set': 0x24 };
const BLOCK = { 'block': 0x02, 'loop': 0x03, 'if': 0x04 };

function lookup(map, t, what) {
  if (typeof t !== 'string') throw new SyntaxError(`wanted a ${what}, got a list`);
  if (t.startsWith('$')) { if (!(t in map)) throw new SyntaxError(`no ${what} called ${t}`); return map[t]; }
  return int(t);
}

// ---------- the module ----------
export function assemble(src) {
  const mod = parse(tokenize(src));
  if (mod[0] !== 'module') throw new SyntaxError('wanted (module ...)');
  const fields = mod.slice(1);
  if (typeof fields[0] === 'string' && fields[0].startsWith('$')) fields.shift();

  const funcs = [], globals = [], memories = [], exports = [], datas = [];
  const funcIndex = {}, globalIndex = {};
  for (const f of fields) {
    if (!Array.isArray(f)) throw new SyntaxError('wanted a module field, got ' + f);
    const kind = f[0];
    if (kind === 'func') {
      const fn = { params: [], results: [], locals: [], localIndex: {}, body: [] };
      let k = 1;
      if (typeof f[k] === 'string' && f[k].startsWith('$')) { funcIndex[f[k]] = funcs.length; fn.id = f[k++]; }
      for (; k < f.length; k++) {
        const x = f[k];
        if (Array.isArray(x) && x[0] === 'param') {
          if (x.length === 3 && x[1].startsWith('$')) { fn.localIndex[x[1]] = fn.params.length; fn.params.push(x[2]); }
          else for (const t of x.slice(1)) fn.params.push(t);
        } else if (Array.isArray(x) && x[0] === 'result') fn.results.push(...x.slice(1));
        else if (Array.isArray(x) && x[0] === 'local') {
          if (x.length === 3 && x[1].startsWith('$')) { fn.localIndex[x[1]] = fn.params.length + fn.locals.length; fn.locals.push(x[2]); }
          else for (const t of x.slice(1)) fn.locals.push(t);
        } else if (Array.isArray(x) && x[0] === 'export') throw new SyntaxError('inline exports: please write (export ...) on its own');
        else break;
      }
      fn.body = f.slice(k);
      for (const t of [...fn.params, ...fn.results, ...fn.locals]) if (t !== 'i32') throw new SyntaxError('only i32 here, not ' + t);
      if (fn.results.length > 1) throw new SyntaxError('one result at most');
      funcs.push(fn);
    } else if (kind === 'global') {
      let k = 1;
      if (typeof f[k] === 'string' && f[k].startsWith('$')) globalIndex[f[k++]] = globals.length;
      const ty = f[k++];
      const mut = Array.isArray(ty) && ty[0] === 'mut';
      if ((mut ? ty[1] : ty) !== 'i32') throw new SyntaxError('only i32 globals');
      const init = f[k];
      if (!Array.isArray(init) || init[0] !== 'i32.const') throw new SyntaxError('a global starts as (i32.const N)');
      globals.push({ mut, value: int(init[1]) });
    } else if (kind === 'memory') {
      const nums = f.slice(1).filter(x => typeof x === 'string' && !x.startsWith('$'));
      memories.push({ min: int(nums[0]), max: nums[1] === undefined ? null : int(nums[1]) });
    } else if (kind === 'data') {
      let k = 1;
      const off = f[k++];
      if (!Array.isArray(off) || off[0] !== 'i32.const') throw new SyntaxError('data wants an (i32.const N) offset');
      const bytes = [];
      for (; k < f.length; k++) { if (!f[k] || !f[k].str) throw new SyntaxError('data wants strings'); bytes.push(...f[k].str); }
      datas.push({ offset: int(off[1]), bytes });
    } else if (kind === 'export') {
      const [, nm, what] = f;
      if (!nm || !nm.str) throw new SyntaxError('an export wants a "name"');
      exports.push({ name: new TextDecoder().decode(new Uint8Array(nm.str)), kind: what[0], ref: what[1] });
    } else throw new SyntaxError('a module field this assembler does not know: ' + kind);
  }

  // types, in order of first use, the same signature shared (as wabt does)
  const types = [], typeKeys = [];
  for (const fn of funcs) {
    const key = fn.params.join(',') + '->' + fn.results.join(',');
    let t = typeKeys.indexOf(key);
    if (t < 0) { t = typeKeys.length; typeKeys.push(key); types.push([0x60, ...vec(fn.params.map(() => [I32])), ...vec(fn.results.map(() => [I32]))]); }
    fn.type = t;
  }

  const code = funcs.map(fn => {
    const out = [];
    const labels = []; // innermost last
    const body = fn.body;
    for (let k = 0; k < body.length; k++) {
      const op = body[k];
      if (Array.isArray(op)) throw new SyntaxError('folded instructions are not known here: (' + op[0] + ' ...)');
      if (typeof op !== 'string') throw new SyntaxError('a string where an instruction should be');
      if (op in PLAIN) out.push(PLAIN[op]);
      else if (op === 'i32.const') out.push(0x41, ...sleb(int(body[++k])));
      else if (op in LOCAL) out.push(LOCAL[op], ...uleb(lookup(fn.localIndex, body[++k], 'local')));
      else if (op in GLOBAL) out.push(GLOBAL[op], ...uleb(lookup(globalIndex, body[++k], 'global')));
      else if (op === 'call') out.push(0x10, ...uleb(lookup(funcIndex, body[++k], 'function')));
      else if (op in BLOCK) {
        let label = null;
        if (typeof body[k + 1] === 'string' && body[k + 1].startsWith('$')) label = body[++k];
        let bt = 0x40;
        if (Array.isArray(body[k + 1]) && body[k + 1][0] === 'result') {
          const r = body[++k];
          if (r.length !== 2 || r[1] !== 'i32') throw new SyntaxError('a block may give one i32 at most');
          bt = I32;
        }
        labels.push(label);
        out.push(BLOCK[op], bt);
      } else if (op === 'else') {
        if (typeof body[k + 1] === 'string' && body[k + 1].startsWith('$')) k++;
        out.push(0x05);
      } else if (op === 'end') {
        if (!labels.length) throw new SyntaxError('an end with nothing to end');
        if (typeof body[k + 1] === 'string' && body[k + 1].startsWith('$')) k++;
        labels.pop();
        out.push(0x0b);
      } else if (op === 'br' || op === 'br_if') {
        const t = body[++k];
        let depth;
        if (t.startsWith('$')) {
          depth = labels.length - 1 - labels.lastIndexOf(t);
          if (labels.lastIndexOf(t) < 0) throw new SyntaxError('no label called ' + t);
        } else depth = int(t);
        out.push(op === 'br' ? 0x0c : 0x0d, ...uleb(depth));
      } else if (op in MEMORY) {
        const [code, natural] = MEMORY[op];
        let offset = 0, align = natural;
        while (typeof body[k + 1] === 'string' && /^(offset|align)=/.test(body[k + 1])) {
          const [key, v] = body[++k].split('=');
          if (key === 'offset') offset = int(v);
          else align = Math.log2(int(v));
        }
        out.push(code, ...uleb(align), ...uleb(offset));
      } else throw new SyntaxError('an instruction this assembler does not know: ' + op);
    }
    if (labels.length) throw new SyntaxError('a block in ' + (fn.id || 'a function') + ' is never ended');
    out.push(0x0b);
    // locals: runs of the same type share one entry (all i32 here, so one run)
    const locals = fn.locals.length ? vec([[...uleb(fn.locals.length), I32]]) : [0];
    const whole = [...locals, ...out];
    return [...uleb(whole.length), ...whole];
  });

  const expKind = { func: 0x00, memory: 0x02, global: 0x03 };
  const exportBytes = exports.map(e => {
    let idx;
    if (e.kind === 'func') idx = lookup(funcIndex, e.ref, 'function');
    else if (e.kind === 'global') idx = lookup(globalIndex, e.ref, 'global');
    else if (e.kind === 'memory') idx = int(e.ref);
    else throw new SyntaxError('an export of a kind not known here: ' + e.kind);
    return [...name(e.name), expKind[e.kind], ...uleb(idx)];
  });

  const bytes = [
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ...(types.length ? section(1, vec(types)) : []),
    ...(funcs.length ? section(3, vec(funcs.map(f => uleb(f.type)))) : []),
    ...(memories.length ? section(5, vec(memories.map(m => m.max === null ? [0x00, ...uleb(m.min)] : [0x01, ...uleb(m.min), ...uleb(m.max)]))) : []),
    ...(globals.length ? section(6, vec(globals.map(g => [I32, g.mut ? 1 : 0, 0x41, ...sleb(g.value), 0x0b]))) : []),
    ...(exports.length ? section(7, vec(exportBytes)) : []),
    ...(funcs.length ? section(10, vec(code)) : []),
    ...(datas.length ? section(11, vec(datas.map(d => [0x00, 0x41, ...sleb(d.offset), 0x0b, ...vec(d.bytes.map(b => [b]))]))) : []),
  ];
  return new Uint8Array(bytes);
}

// ---------- run as a script ----------
const here = path.dirname(fileURLToPath(import.meta.url));
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const made = assemble(fs.readFileSync(path.join(here, 'queue.wat'), 'utf8'));
  const file = path.join(here, 'queue.wasm');
  if (process.argv.includes('--check')) {
    const have = fs.readFileSync(file);
    const same = have.length === made.length && have.every((b, i) => b === made[i]);
    console.log(same ? `queue.wasm is what queue.wat makes (${made.length} bytes).` : 'queue.wasm is NOT what queue.wat makes: run node wat.mjs');
    process.exit(same ? 0 : 1);
  }
  fs.writeFileSync(file, made);
  console.log(`queue.wasm: ${made.length} bytes`);
}

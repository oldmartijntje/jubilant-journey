// node --test projects/slide-queue/
// The Long Queue for the Short Slide: the bytes, the queue, and the one-beat rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assemble, uleb, sleb, tokenize } from './wat.mjs';
import { longWords, wordsOf, pageText, scriptWords, dataStrings, countBeats } from './beats.mjs';
import { inspectPage } from '../a11y-inspectorate/inspect.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const wat = fs.readFileSync(path.join(here, 'queue.wat'), 'utf8');
const wasm = fs.readFileSync(path.join(here, 'queue.wasm'));
const html = fs.readFileSync(path.join(here, 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(here, 'slide.js'), 'utf8');
const noPython = countBeats(['slide']) === null;

async function queue(bytes = wasm) {
  const { instance } = await WebAssembly.instantiate(bytes);
  const ex = { ...instance.exports };
  ex.read = n => new TextDecoder().decode(new Uint8Array(ex.memory.buffer, 0, n));
  return ex;
}
// a whole visit: join, wait till your turn, slide, and the last word
async function visit(seed, ex) {
  ex ??= await queue();
  const lines = [ex.read(ex.start(seed))];
  for (let i = 0; i < 5000; i++) { const n = ex.step(); if (!n) break; lines.push(ex.read(n)); }
  return { lines, ex };
}

test('queue.wasm is exactly what wat.mjs makes from queue.wat', () => {
  const made = assemble(wat);
  assert.equal(made.length, wasm.length);
  assert.deepEqual(Buffer.from(made), wasm);
});

test('the assembler: LEB128s, strings, and it refuses what it does not know', () => {
  assert.deepEqual(uleb(624485), [0xe5, 0x8e, 0x26]);
  assert.deepEqual(sleb(-123456), [0xc0, 0xbb, 0x78]);
  assert.deepEqual(sleb(1103515245), [0xed, 0x9c, 0x99, 0x8e, 0x04]);
  assert.deepEqual(tokenize('(data "a\\00b")')[2], { str: [97, 0, 98] });
  assert.throws(() => assemble('(module (func f32.add))'), /does not know/);
  assert.throws(() => assemble('(module (func block))'), /never ended/);
  assert.throws(() => assemble('(module (func br $nowhere))'), /no label/);
  assert.ok(WebAssembly.validate(assemble('(module (func $f (result i32) i32.const 7) (export "f" (func $f)))')));
});

test('the module is valid wasm and has what the page asks for', async () => {
  assert.ok(WebAssembly.validate(wasm));
  const mod = new WebAssembly.Module(wasm);
  assert.deepEqual(WebAssembly.Module.exports(mod).map(e => e.name),
    ['memory', 'start', 'step', 'say', 'nameAt', 'ahead', 'behind', 'gone', 'phase', 'sun', 'steps']);
  assert.deepEqual(WebAssembly.Module.imports(mod), []);
});

test('it counts in words of one beat, with no seven and no eleven', async () => {
  const ex = await queue();
  const say = n => ex.read(ex.say(n));
  assert.equal(say(0), 'none');
  assert.equal(say(6), 'six');
  assert.equal(say(7), 'six and one');
  assert.equal(say(11), 'ten and one');
  assert.equal(say(12), 'twelve');
  assert.equal(say(17), 'ten and six and one');
  assert.equal(say(20), 'a score');
  assert.equal(say(47), 'two score and six and one');
  assert.equal(say(63), 'three score and three');
  for (let n = 0; n < 400; n++) assert.doesNotMatch(say(n), /seven|eleven|\d/);
});

test('every queue ends: your turn, Whee, and a Yes', async () => {
  for (let seed = 1; seed <= 300; seed++) {
    const { lines, ex } = await visit(seed);
    assert.match(lines[0], /^You join the back of the queue\. There are .+ in front of you\.$/);
    assert.equal(ex.phase(), 3, `seed ${seed} never got to the end`);
    assert.equal(ex.ahead(), 0);
    assert.match(lines.at(-3), /It is your turn/);
    assert.equal(lines.at(-2), 'Whee.');
    assert.match(lines.at(-1), /Was it worth it\? Yes\.$/);
    assert.ok(lines.length > 20, `seed ${seed}: that queue was not long (${lines.length})`);
    for (const l of lines) assert.match(l, /^[A-Za-z ,.:?]+$/, `seed ${seed}: ${l}`);
    assert.equal(ex.step(), 0, 'once it is done, it stays done');
  }
});

test('the same seed makes the same queue', async () => {
  const a = await visit(2026), b = await visit(2026), c = await visit(2027);
  assert.deepEqual(a.lines, b.lines);
  assert.notDeepEqual(a.lines, c.lines);
});

test('the queue is long and the slide is short', async () => {
  let waits = 0;
  for (let seed = 1; seed <= 100; seed++) { const { ex } = await visit(seed); waits += ex.steps(); }
  assert.ok(waits / 100 > 60, 'a long wait, on the whole');
  // the ride is one line, and it says it takes two ticks
  const { lines } = await visit(5);
  assert.equal(lines.filter(l => l === 'Whee.').length, 1);
});

test('every word the wasm can say has one beat', { skip: noPython && 'no python3 to ask' }, async () => {
  const words = [];
  for (const s of dataStrings(wat)) words.push(...wordsOf(s));
  const ex = await queue();
  for (let seed = 1; seed <= 60; seed++) for (const l of (await visit(seed, ex)).lines) words.push(...wordsOf(l));
  for (let n = 0; n < 400; n++) words.push(...wordsOf(ex.read(ex.say(n))));
  assert.ok(words.includes('Whee') && words.includes('score'));
  assert.deepEqual(longWords(words), []);
});

test('every word on the page has one beat (and no numerals)', { skip: noPython && 'no python3 to ask' }, () => {
  const words = [...wordsOf(pageText(html)), ...scriptWords(js).flatMap(wordsOf)];
  assert.ok(words.length > 150, 'the page says a fair bit');
  assert.ok(words.includes('Dusk') && words.includes('Queue'));
  assert.deepEqual(longWords(words), []);
  // and the judge is awake: it does catch long words
  assert.deepEqual(longWords(['slide', 'seven', 'ladder', 'Bartholomew', '7']).length, 4);
});

test('the Inspector of Kindly Doorways marks the page Exemplary', () => {
  const r = inspectPage(root, 'projects/slide-queue/index.html');
  assert.equal(r.mark, 'Exemplary', JSON.stringify(r.findings));
});

test('kind to the visitor: no sound, motion only when it is welcome', () => {
  const css = fs.readFileSync(path.join(here, 'slide.css'), 'utf8');
  assert.doesNotMatch(html + js, /<audio|Audio(?:Context)|new Audio\(|\.play\(/);
  const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/, '');
  assert.doesNotMatch(outside, /animation\s*:|@keyframes/);
  assert.match(html, /<html lang="en">/);
});

// In CI, the workflow builds the same .wat with wabt's real wat2wasm and points WABT_WASM at it.
const wabt = process.env.WABT_WASM;
test('wabt\'s wat2wasm build of queue.wat runs the very same queues', { skip: !wabt && 'set WABT_WASM to a wat2wasm build to compare' }, async () => {
  const theirs = fs.readFileSync(wabt);
  assert.ok(WebAssembly.validate(theirs));
  const a = await queue(), b = await queue(theirs);
  for (let seed = 1; seed <= 300; seed++) assert.deepEqual((await visit(seed, b)).lines, (await visit(seed, a)).lines, `seed ${seed}`);
  for (let n = 0; n < 400; n++) assert.equal(b.read(b.say(n)), a.read(a.say(n)));
});

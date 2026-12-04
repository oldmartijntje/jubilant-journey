// Rules test for Royal Draughts. Run: node projects/draughts/rules.test.mjs
// It lifts the rules engine straight out of index.html, so the page and the test can never disagree.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const src = html.slice(html.indexOf('// RULES-BEGIN'), html.indexOf('// RULES-END'));
const R = new Function(src + '\nreturn Rules;')();

const at = (r, c) => r * 8 + c;
const empty = () => Array(64).fill('');
const board = pieces => { const b = empty(); for (const [r, c, p] of pieces) b[at(r, c)] = p; return b; };
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('  ok  ' + name); };

test('starting position: 12 a side, dark has 7 opening moves', () => {
  const b = R.initial();
  assert.equal(b.filter(p => p === 'g').length, 12);
  assert.equal(b.filter(p => p === 's').length, 12);
  assert.equal(R.legalMoves(b, 's').length, 7);
});

test('forced capture: a capture beats a quiet move', () => {
  const b = board([[5, 2, 'g'], [4, 3, 's'], [6, 7, 'g']]);
  const ms = R.legalMoves(b, 'g');
  assert.equal(ms.length, 1);
  assert.deepEqual(ms[0].path, [at(5, 2), at(3, 4)]);
  assert.deepEqual(ms[0].caps, [at(4, 3)]);
  assert.equal(R.notation(ms[0]), '22x15');
});

test('multi-jump: the chain must be completed and removes every victim', () => {
  const b = board([[6, 1, 'g'], [5, 2, 's'], [3, 4, 's'], [0, 7, 's']]);
  const ms = R.legalMoves(b, 'g');
  assert.equal(ms.length, 1, 'stopping half-way is not allowed');
  assert.deepEqual(ms[0].path, [at(6, 1), at(4, 3), at(2, 5)]);
  const nb = R.apply(b, ms[0]);
  assert.equal(nb[at(5, 2)], ''); assert.equal(nb[at(3, 4)], '');
  assert.equal(nb[at(2, 5)], 'g');
  assert.equal(R.notation(ms[0]), '25x18x11');
});

test('kinging: a man reaching the far row is crowned', () => {
  const b = board([[1, 2, 'g'], [6, 5, 's']]);
  const m = R.legalMoves(b, 'g').find(x => x.path[1] === at(0, 1));
  assert.ok(m.crown);
  const nb = R.apply(b, m);
  assert.equal(nb[at(0, 1)], 'G');
  assert.ok(R.isKing(nb[at(0, 1)]));
  // the Semicolons crown on row 7
  const s = R.apply(b, R.legalMoves(b, 's')[0]);
  assert.ok(s.includes('S'));
});

test('kinging ends the move, even mid-chain', () => {
  const b = board([[2, 1, 'g'], [1, 2, 's'], [1, 4, 's']]);
  const ms = R.legalMoves(b, 'g');
  assert.equal(ms.length, 1);
  assert.deepEqual(ms[0].path, [at(2, 1), at(0, 3)]);
  assert.equal(R.apply(b, ms[0])[at(0, 3)], 'G');
});

test('kings move and capture backwards; men do not', () => {
  assert.equal(R.legalMoves(board([[4, 3, 'g']]), 'g').length, 2);
  assert.equal(R.legalMoves(board([[4, 3, 'G']]), 'g').length, 4);
  const ms = R.legalMoves(board([[3, 2, 'G'], [4, 3, 's']]), 'g');
  assert.deepEqual(ms[0].path, [at(3, 2), at(5, 4)]);
});

test('no moves = loss: no pieces, or every piece blocked', () => {
  assert.equal(R.status(board([[5, 2, 'g']]), 's'), 'lost');
  const blocked = board([[5, 0, 's'], [6, 1, 'g'], [7, 2, 'g']]);
  assert.equal(R.legalMoves(blocked, 's').length, 0);
  assert.equal(R.status(blocked, 's'), 'lost');
  assert.equal(R.status(blocked, 'g'), 'playing');
});

test('AI takes a free piece and finds a winning double jump', () => {
  const b = board([[2, 3, 's'], [3, 4, 'g'], [7, 0, 'g']]);
  assert.deepEqual(R.bestMove(b, 's', 4).move.caps, [at(3, 4)]);
  const w = board([[1, 0, 's'], [2, 1, 'g'], [4, 3, 'g'], [7, 6, 's']]);
  const best = R.bestMove(w, 's', 5);
  assert.equal(best.move.caps.length, 2);
  assert.ok(best.score > R.WIN - 1000, 'it should see the win');
});

console.log(`\n${passed} tests passed. Sir Bartholomew Wigglesworth III is satisfied.`);

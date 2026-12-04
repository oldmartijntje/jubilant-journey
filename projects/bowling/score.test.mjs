// Run: node projects/bowling/score.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scoreFrames, frameComplete, frameMarks } from './score.mjs';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('  ok  ' + name); };
const F = (...fs) => fs;

t('gutter game is 0', () => assert.equal(scoreFrames(Array(10).fill([0, 0])).total, 0));
t('all ones is 20', () => assert.equal(scoreFrames(Array(10).fill([1, 1])).total, 20));
t('perfect game is 300', () => {
  const g = [...Array(9).fill([10]), [10, 10, 10]];
  const r = scoreFrames(g);
  assert.equal(r.total, 300);
  assert.deepEqual(r.cum, [30, 60, 90, 120, 150, 180, 210, 240, 270, 300]);
});
t('all 5/5 spares + 5 is 150', () => assert.equal(scoreFrames([...Array(9).fill([5, 5]), [5, 5, 5]]).total, 150));
t('all 9-0 is 90', () => assert.equal(scoreFrames(Array(10).fill([9, 0])).total, 90));
t('spare bonus counts next roll', () => assert.deepEqual(scoreFrames(F([7, 3], [4, 2])).cum, [14, 20]));
t('strike bonus counts next two rolls', () => assert.deepEqual(scoreFrames(F([10], [3, 6])).cum, [19, 28]));
t('turkey-in-progress is pending', () => assert.deepEqual(scoreFrames(F([10], [10])).cum, [null, null]));
t('double then a roll', () => assert.deepEqual(scoreFrames(F([10], [10], [4])).cum, [24, null, null]));
t('spare waits for its bonus', () => assert.deepEqual(scoreFrames(F([6, 4])).cum, [null]));
t('classic example game is 133', () => {
  const g = F([1, 4], [4, 5], [6, 4], [5, 5], [10], [0, 1], [7, 3], [6, 4], [10], [2, 8, 6]);
  assert.deepEqual(scoreFrames(g).cum, [5, 14, 29, 49, 60, 61, 77, 97, 117, 133]);
});
t('tenth frame strike, then 2 rolls', () => assert.equal(scoreFrames([...Array(9).fill([0, 0]), [10, 3, 4]]).total, 17));
t('frameComplete rules', () => {
  assert.equal(frameComplete(0, [10]), true);
  assert.equal(frameComplete(0, [3]), false);
  assert.equal(frameComplete(9, [10, 10]), false);
  assert.equal(frameComplete(9, [3, 7]), false);
  assert.equal(frameComplete(9, [3, 6]), true);
  assert.equal(frameComplete(9, [3, 7, 2]), true);
});
t('marks', () => {
  assert.deepEqual(frameMarks(0, [10]), ['', 'X']);
  assert.deepEqual(frameMarks(0, [7, 3]), ['7', '/']);
  assert.deepEqual(frameMarks(0, [0, 0]), ['-', '-']);
  assert.deepEqual(frameMarks(9, [10, 10, 10]), ['X', 'X', 'X']);
  assert.deepEqual(frameMarks(9, [10, 3, 7]), ['X', '3', '/']);
  assert.deepEqual(frameMarks(9, [3, 7, 10]), ['3', '/', 'X']);
  assert.deepEqual(frameMarks(9, [0, 10, 5]), ['-', '/', '5']);
});
t('index.html inline copy matches score.mjs', () => {
  const grab = (s) => s.slice(s.indexOf('// SCORE-BEGIN'), s.indexOf('// SCORE-END')).trim();
  const here = new URL('.', import.meta.url);
  const a = grab(readFileSync(new URL('score.mjs', here), 'utf8'));
  const b = grab(readFileSync(new URL('index.html', here), 'utf8')).split('\n').map((l) => l.replace(/^ {2}/, '')).join('\n');
  assert.ok(a.length > 100);
  assert.equal(b, a);
});
console.log(`\n${n} tests passed. Bloop is proud (Bloop ate the 11th test).`);

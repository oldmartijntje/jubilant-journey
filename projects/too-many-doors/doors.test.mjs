// node --test projects/too-many-doors/   The rules of Too Many Doors, loaded straight from the userscript.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const D = require('./too-many-doors.user.js');
const source = fs.readFileSync(path.join(here, 'too-many-doors.user.js'), 'utf8');

const door = (id, top, more = {}) => Object.assign({ id, top, height: 100, open: false, gallery: 1, tags: [] }, more);

test('the userscript header is a proper one', () => {
  const head = source.match(/^\/\/ ==UserScript==\n([\s\S]*?)\n\/\/ ==\/UserScript==/);
  assert.ok(head, 'header block');
  const keys = [...head[1].matchAll(/^\/\/ @(\S+)\s+(.*)$/gm)].map(m => [m[1], m[2].trim()]);
  const one = k => keys.filter(([n]) => n === k).map(([, v]) => v);
  for (const k of ['name', 'namespace', 'version', 'description', 'grant', 'run-at']) assert.equal(one(k).length, 1, k);
  assert.match(one('version')[0], /^\d+\.\d+\.\d+$/);
  assert.deepEqual(one('grant'), ['none']);
  assert.ok(one('match').includes('https://oldmartijntje.github.io/jubilant-journey/*'));
  assert.ok(one('match').length >= 2);
  assert.deepEqual(one('require'), [], 'no remote code');
});

test('it never sends anything anywhere and never stores anything', () => {
  for (const bad of [/\bfetch\s*\(/, /XMLHttpRequest/, /sendBeacon/, /WebSocket/, /GM_xmlhttpRequest/, /localStorage/, /sessionStorage/,
    /document\.cookie/, /\beval\s*\(/, /new Function\b/, /<script/i]) {
    assert.doesNotMatch(source, bad);
  }
});

test('roman numerals', () => {
  assert.equal(D.romanToInt('I'), 1);
  assert.equal(D.romanToInt('IV'), 4);
  assert.equal(D.romanToInt('XLIX'), 49);
  assert.equal(D.romanToInt('CCXI'), 211);
  assert.equal(D.romanToInt('MCMXC'), 1990);
  assert.equal(D.romanToInt('BONK'), null);
});

test('gallery numbers come off the meta line', () => {
  assert.equal(D.galleryNumber('an ESPHome config · The Bee Pool, Gallery CCVII'), 207);
  assert.equal(D.galleryNumber('Gallery I'), 1);
  assert.equal(D.galleryNumber('no number here'), null);
  assert.equal(D.galleryNumber(''), null);
});

test('DCs: 4 at Gallery I, one more every 20 galleries, at most 19, +2 for a goose', () => {
  assert.equal(D.dcFor({ gallery: 1 }), 4);
  assert.equal(D.dcFor({ gallery: 19 }), 4);
  assert.equal(D.dcFor({ gallery: 20 }), 5);
  assert.equal(D.dcFor({ gallery: 211 }), 14, 'the newest doors have the freshest paint');
  assert.equal(D.dcFor({ gallery: 9999 }), 19);
  assert.equal(D.dcFor({ gallery: null }), 10);
  assert.equal(D.dcFor({ gallery: 1, tags: ['gerald'] }), 6);
  assert.equal(D.dcFor({ gallery: 9999, tags: ['gerald'] }), 19, 'never above 19, so a 19 can still open it');
  for (let g = 1; g < 400; g++) {
    const dc = D.dcFor({ gallery: g, tags: g % 2 ? ['gerald'] : [] });
    assert.ok(dc >= 4 && dc <= 19);
  }
});

test('a d20 is 1 to 20, all of them, fairly', () => {
  const rng = D.seeded(211);
  const counts = new Array(21).fill(0);
  for (let i = 0; i < 20000; i++) counts[D.rollD20(rng)]++;
  assert.equal(counts[0], 0);
  for (let f = 1; f <= 20; f++) assert.ok(counts[f] > 800 && counts[f] < 1200, `face ${f}: ${counts[f]}`);
  assert.equal(D.rollD20(() => 0), 1);
  assert.equal(D.rollD20(() => 0.999999), 20);
});

test('the seeded rng is the same every time', () => {
  const a = D.seeded(7), b = D.seeded(7);
  for (let i = 0; i < 50; i++) assert.equal(a(), b());
});

test('what a roll does', () => {
  assert.equal(D.resolve(1, 2), 'bonk', 'a natural 1 bonks even against an easy door');
  assert.equal(D.resolve(20, 19), 'everything');
  assert.equal(D.resolve(12, 12), 'open', 'meeting the DC opens it');
  assert.equal(D.resolve(11, 12), 'stuck');
  assert.equal(D.resolve(19, 19), 'open');
});

test('the nearest shut door', () => {
  const doors = [door(0, 0), door(1, 300), door(2, 600, { open: true }), door(3, 900)];
  assert.equal(D.nearest(doors, 50).id, 0);
  assert.equal(D.nearest(doors, 640).id, 1, 'the open one does not count');
  assert.equal(D.nearest(doors, 2000).id, 3);
  assert.equal(D.nearest([door(0, 0), door(1, 200)], 150).id, 0, 'a tie goes to the higher door');
  assert.equal(D.nearest([door(0, 0, { open: true })], 0), null);
});

test('a row is the doors at the same height', () => {
  const doors = [door(0, 100), door(1, 102), door(2, 100), door(3, 400)];
  assert.deepEqual(D.rowOf(doors, doors[0]).map(d => d.id), [0, 1, 2]);
  assert.deepEqual(D.rowOf(doors, doors[3]).map(d => d.id), [3]);
});

test('a turn: open, stuck and bonk change one door at most', () => {
  const doors = [door(0, 0, { gallery: 1 }), door(1, 0, { gallery: 200 })];
  let t = D.play(doors, 5, 0, 0);
  assert.deepEqual([t.outcome, t.dc, t.opened], ['open', 4, [0]]);
  t = D.play(doors, 5, 1, 0);
  assert.deepEqual([t.outcome, t.dc, t.opened], ['stuck', 14, []]);
  t = D.play(doors, 1, 0, 0);
  assert.deepEqual([t.outcome, t.opened], ['bonk', []]);
  assert.equal(doors.every(d => !d.open), true, 'play changes nothing by itself');
});

test('a natural 20 opens every shut door in the row, and only the row', () => {
  const doors = [door(0, 0), door(1, 0, { open: true }), door(2, 1), door(3, 500)];
  const t = D.play(doors, 20, 2, 0);
  assert.equal(t.outcome, 'everything');
  assert.deepEqual(t.opened, [0, 2]);
  const after = D.apply(doors, t);
  assert.deepEqual(after.map(d => d.open), [true, true, true, false]);
  assert.equal(doors[0].open, false, 'apply makes a new list');
});

test('with no door picked, the nearest one is tried', () => {
  const doors = [door(0, 0), door(1, 1000)];
  assert.equal(D.play(doors, 10, null, 1040).target, 1);
});

test('a picked door that is already open falls back to nothing, not to another door', () => {
  const doors = [door(0, 0, { open: true }), door(1, 1000)];
  assert.equal(D.play(doors, 10, 0, 0).outcome, 'none');
});

test('when every door is open there is nothing to roll for', () => {
  const doors = [door(0, 0, { open: true })];
  const t = D.play(doors, 20, null, 0);
  assert.deepEqual([t.outcome, t.opened], ['none', []]);
  assert.match(D.say(t, ''), /no shut doors left/);
});

test('the tally', () => {
  const doors = [door(0, 0), door(1, 0), door(2, 0, { open: true })];
  assert.equal(D.shut(doors), 2);
  assert.equal(D.tally(doors), '2 doors still shut, of 3. Too many doors.');
  assert.match(D.tally([door(0, 0)]), /^1 door still shut/);
  assert.match(D.tally([door(0, 0, { open: true })]), /^Every door is open/);
});

test('the narrator', () => {
  assert.match(D.say({ outcome: 'bonk', roll: 1, dc: 9, opened: [] }, 'bee-pool'), /Natural 1! .*BONK.*bee-pool stays shut/);
  assert.match(D.say({ outcome: 'everything', roll: 20, dc: 9, opened: [1, 2, 3] }, 'x'), /Natural 20! .*3 doors\./);
  assert.match(D.say({ outcome: 'everything', roll: 20, dc: 9, opened: [1] }, 'x'), /1 door\./);
  assert.match(D.say({ outcome: 'open', roll: 14, dc: 9, opened: [4] }, 'x'), /^You roll 14 against DC 9\. The door to x creaks open\.$/);
  assert.match(D.say({ outcome: 'stuck', roll: 3, dc: 9, opened: [] }, 'x'), /stuck/);
});

test('a whole evening of rolling opens every door in the end', () => {
  const rng = D.seeded(2026);
  let doors = Array.from({ length: 214 }, (_, i) => door(i, Math.floor(i / 3) * 300, { gallery: i + 1, tags: i % 9 ? [] : ['gerald'] }));
  let rolls = 0;
  while (D.shut(doors) && rolls < 100000) {
    doors = D.apply(doors, D.play(doors, D.rollD20(rng), null, 0));
    rolls++;
  }
  assert.equal(D.shut(doors), 0);
  assert.ok(rolls > 214 / 3, 'it took a while');
});

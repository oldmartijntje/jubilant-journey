import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp, nudgeFor, openDb } from '../server.mjs';

let app, base, clock = new Date('2026-12-03T20:00:00Z');
const now = () => clock;
const advance = min => { clock = new Date(clock.getTime() + min * 60000); };

before(async () => {
  app = createApp({ dbFile: ':memory:', now, tz: 'UTC' });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => app.stop());

const get = p => fetch(base + p).then(async r => ({ status: r.status, body: r.headers.get('content-type').includes('json') ? await r.json() : await r.text() }));
const post = (p, b) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) })
  .then(async r => ({ status: r.status, body: await r.json() }));

test('starts off, in playtime', async () => {
  const { body } = await get('/api/curfew');
  assert.equal(body.on, false);
  assert.match((await get('/api/curfew.txt')).body, /^OFF/);
});

test('switch on, note shows up, minutes count, nudges escalate', async () => {
  const r = await post('/api/curfew', { on: true, by: 'tester', note: 'dinner!' });
  assert.equal(r.body.on, true);
  assert.equal(r.body.by, 'tester');
  advance(12);
  const txt = (await get('/api/curfew.txt')).body;
  assert.match(txt, /^ON for 12 min/);
  assert.match(txt, /dinner!/);
  assert.equal(nudgeFor(0) === nudgeFor(60), false);
});

test('seen is recorded once; ack talks back', async () => {
  const a = await post('/api/curfew/seen', { by: 'claude' });
  assert.ok(a.body.seenAt);
  const first = a.body.seenAt;
  advance(1);
  assert.equal((await post('/api/curfew/seen')).body.seenAt, first);
  const k = await post('/api/curfew/ack', { note: 'committing the radio' });
  assert.equal(k.body.lastAck.note, 'committing the radio');
  assert.equal((await post('/api/curfew/ack', {})).status, 400);
});

test('switching off clears the note and seen flag', async () => {
  const r = await post('/api/curfew/off', { by: 'tester' });
  assert.equal(r.body.on, false);
  assert.equal(r.body.note, '');
  assert.equal(r.body.seenAt, null);
  assert.equal(r.body.lastAck, null);
});

test('toggle flips it', async () => {
  assert.equal((await post('/api/curfew/toggle')).body.on, true);
  assert.equal((await post('/api/curfew/toggle')).body.on, false);
});

test('bad input is refused politely', async () => {
  assert.equal((await post('/api/curfew', { on: 'yes' })).status, 400);
  const r = await fetch(base + '/api/curfew', { method: 'POST', body: '{nope' });
  assert.equal(r.status, 400);
  assert.equal((await get('/nope')).status, 404);
});

test('secret curfew: Claude cannot see it anywhere', async () => {
  const at = new Date(clock.getTime() + 90 * 60000).toISOString();
  assert.equal((await post('/api/secret', { at })).status, 400, 'needs a PIN');
  assert.equal((await post('/api/secret', { at, pin: 'moth' })).body.set, true);

  const everything = JSON.stringify([
    (await get('/api/curfew')).body, (await get('/api/curfew.txt')).body,
    (await get('/api/history?limit=500')).body, (await get('/api')).body,
  ]);
  const hhmm = at.slice(11, 16);
  assert.ok(!everything.includes(at) && !everything.includes(hhmm), 'the time leaked into a Claude-readable endpoint');
  assert.ok(!/scheduled/i.test(JSON.stringify((await get('/api/curfew')).body)));
  assert.ok(!/secret/i.test(JSON.stringify((await get('/api/history?limit=500')).body)), 'the history must not even say a secret exists');

  assert.equal((await post('/api/secret/peek', { pin: 'wrong' })).status, 403);
  assert.equal((await post('/api/secret/peek', {})).status, 403);
  assert.equal((await post('/api/secret/peek', { pin: 'moth' })).body.at, at);
  assert.equal((await post('/api/secret', { inMinutes: 5, pin: 'other' })).status, 403, 'cannot overwrite without the PIN');
  assert.equal((await post('/api/secret/clear', { pin: 'nah' })).status, 403);
});

test('secret curfew flips the light on by itself, then is used up', async () => {
  advance(89);
  app.tick();
  assert.equal((await get('/api/curfew')).body.on, false, 'not yet');
  advance(1);
  app.tick();
  const s = (await get('/api/curfew')).body;
  assert.equal(s.on, true);
  assert.equal(s.by, 'the secret timer');
  assert.equal((await get('/api/secret')).body.set, false);
});

test('the secret timer keeps the note pinned to the door', async () => {
  await post('/api/curfew', { on: false, by: 'tester' });
  await post('/api/curfew', { on: false, by: 'tester', note: 'snacks are on the table' });
  await post('/api/secret', { inMinutes: 5, pin: '1234' });
  advance(6);
  app.tick();
  const s = (await get('/api/curfew')).body;
  assert.equal(s.on, true);
  assert.match(s.note, /^snacks are on the table/, 'the human note survives');
  assert.match(s.note, /secret curfew went off/, 'and the timer adds its P.S.');
});

test('clearing with the right PIN works', async () => {
  await post('/api/curfew/off');
  await post('/api/secret', { inMinutes: 30, pin: 'abc' });
  assert.equal((await post('/api/secret/clear', { pin: 'abc' })).body.set, false);
  advance(31); app.tick();
  assert.equal((await get('/api/curfew')).body.on, false);
});

test('doorbell: ring, ring again, answer with coming!', async () => {
  let d = (await get('/api/doorbell')).body;
  assert.equal(d.ringing, false);
  d = (await post('/api/doorbell', { by: 'the user', note: 'hiii' })).body;
  assert.equal(d.ringing, true);
  assert.equal(d.rings, 1);
  d = (await post('/api/doorbell', { by: 'the user' })).body;
  assert.equal(d.rings, 2, 'impatient ringing is counted');
  assert.equal(d.note, 'hiii', 'an empty second ring keeps the first note');
  assert.equal((await get('/api/curfew')).body.doorbell.ringing, true, 'status carries the doorbell for the page');
  d = (await post('/api/doorbell/answer', {})).body;
  assert.equal(d.ringing, false);
  assert.equal(d.answer, 'coming!');
  const kinds = (await get('/api/history?limit=5')).body.map(e => e.kind);
  assert.ok(kinds.includes('ring') && kinds.includes('answer'));
});

test('doorbell remembers which chimes were rung', async () => {
  await post('/api/doorbell', { by: 'the user', chime: 'one honk' });
  await post('/api/doorbell', { by: 'the user', chime: 'Westminster' });
  const d = (await post('/api/doorbell', { by: 'the user', chime: '<script>' })).body;
  assert.deepEqual(d.chimes, ['one honk', 'Westminster', 'script'], 'chime names are kept, and tidied');
  await post('/api/doorbell/answer', {});
  assert.deepEqual((await post('/api/doorbell', { by: 'the user', chime: 'moth tap' })).body.chimes, ['moth tap'], 'a fresh ring starts a fresh tally');
  await post('/api/doorbell/answer', {});
});

test('the letterbox keeps every note, so a second note cannot overwrite the first', async () => {
  await post('/api/doorbell', { by: 'the user', note: 'a question about a TUI' });
  let d = (await post('/api/doorbell', { by: 'the user', note: 'meow' })).body;
  assert.equal(d.note, 'meow', 'the door shows the newest note');
  assert.deepEqual(d.letters.map(l => l.note).slice(-2), ['a question about a TUI', 'meow'], 'both letters are waiting');
  d = (await post('/api/doorbell/answer', {})).body;
  assert.deepEqual(d.letters, [], 'no letters waiting once the door is answered');
  assert.equal(d.letterbox[0].note, 'meow', 'the letterbox lists newest first');
  assert.ok(d.letterbox.some(l => l.note === 'a question about a TUI'), 'the first letter is still in the letterbox');
});

test('doorbell never touches the light', async () => {
  const before = (await get('/api/curfew')).body.on;
  await post('/api/doorbell', { by: 'the user' });
  await post('/api/doorbell/answer', {});
  assert.equal((await get('/api/curfew')).body.on, before);
});

test('serves the porch page and a health check', async () => {
  const r = await fetch(base + '/');
  assert.match(await r.text(), /porch light/);
  assert.equal((await get('/healthz')).body, 'ok\n');
});

test('the message board: pin, tick off with a reply, unread replies show in status, read clears them', async () => {
  const empty = await get('/api/board');
  assert.deepEqual(empty.body.posts, []);
  assert.equal((await post('/api/board', {})).status, 400);
  const p = await post('/api/board', { text: 'Please create a "complaint" label so the desk can open.', by: 'wick' });
  assert.equal(p.status, 201);
  assert.equal(p.body.kind, 'request');
  await post('/api/board', { text: 'The museum is live on Pages!', kind: 'note' });
  let s = (await get('/api/curfew')).body;
  assert.equal(s.board.open, 2);
  assert.deepEqual(s.board.unreadReplies, []);
  const d = await post('/api/board/done', { id: p.body.id, reply: 'done, enjoy!' });
  assert.equal(d.body.done, true);
  s = (await get('/api/curfew')).body;
  assert.equal(s.board.open, 1);
  assert.equal(s.board.unreadReplies[0].reply, 'done, enjoy!');
  const b = (await get('/api/board')).body;
  assert.equal(b.posts[0].done, false, 'open posts first');
  await post('/api/board/read', {});
  assert.deepEqual((await get('/api/curfew')).body.board.unreadReplies, []);
  assert.equal((await post('/api/board/done', { id: 999 })).status, 400);
  assert.equal((await post('/api/board/unpin', { id: 999 })).status, 404);
  const u = await post('/api/board/unpin', { id: p.body.id });
  assert.equal(u.body.posts.length, 1);
});

test('the bedrooms: knocks on known doors only, unseen knocks reach status once', async () => {
  assert.equal((await post('/api/knock', { room: 'attic' })).status, 400);
  const k = await post('/api/knock', { room: 'dusty', by: 'the user', note: 'hi dusty <3' });
  assert.equal(k.status, 201);
  assert.equal(k.body.knocks[0].note, 'hi dusty <3');
  assert.equal(k.body.rooms.dusty, 1);
  assert.equal((await get('/api/curfew')).body.unseenKnocks.length, 1);
  await post('/api/knock/seen', {});
  assert.equal((await get('/api/curfew')).body.unseenKnocks.length, 0);
  assert.equal((await get('/api/knock?room=dusty')).body.knocks.length, 1);
});

test('the hallway serves rooms but never wanders outside the folder', async () => {
  const r = await fetch(base + '/rooms', { redirect: 'manual' });
  assert.equal(r.status, 301);
  assert.equal((await fetch(base + '/rooms/../server.mjs')).status, 404);
  assert.equal((await fetch(base + '/rooms/..%2Fserver')).status, 404);
  assert.equal((await fetch(base + '/rooms/nobody-lives-here')).status, 404);
});

test('the guest tent: Atlas and Luna can be knocked on (said "knock knock" to), and the tent is served', async () => {
  const k = await post('/api/knock', { room: 'guest-tent', by: 'the user', note: 'welcome!' });
  assert.equal(k.status, 201);
  assert.equal(k.body.rooms['guest-tent'], 1);
  const page = await fetch(base + '/rooms/guest-tent');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /bigger on the inside/);
  assert.match(await (await fetch(base + '/rooms/')).text(), /id: 'guest-tent'/);
});

test("Mom's sitting room: the visitors' book signs (a knock underneath), the room and its door are served", async () => {
  const k = await post('/api/knock', { room: 'moms-sitting-room', by: 'a visitor', note: 'what a lovely chair' });
  assert.equal(k.status, 201);
  assert.equal(k.body.rooms['moms-sitting-room'], 1);
  const book = await get('/api/knock?room=moms-sitting-room');
  assert.equal(book.body.knocks[0].note, 'what a lovely chair');
  assert.ok(book.body.knocks.every(x => x.room === 'moms-sitting-room'));
  const page = await fetch(base + '/rooms/moms-sitting-room');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /visitors' book/);
  assert.match(html, /not an exhibit/);
  for (const f of ['wick-lanternlight.svg', 'sir-bartholomew.svg', 'flutter.svg', 'dusty.png']) assert.ok(html.includes(f), f);
  const hall = await (await fetch(base + '/rooms/')).text();
  assert.match(hall, /id: 'moms-sitting-room'/);
  assert.match(hall, /cottage: true/);
  await post('/api/knock/seen', {});
});

test('the sitting-room pictures are served, and the picture route never leaves its folder', async () => {
  for (const [f, type] of [['wick-lanternlight.svg', 'image/svg+xml'], ['sir-bartholomew.svg', 'image/svg+xml'], ['flutter.svg', 'image/svg+xml'], ['dusty.png', 'image/png']]) {
    const r = await fetch(base + '/pictures/' + f);
    assert.equal(r.status, 200, f);
    assert.equal(r.headers.get('content-type'), type);
    const bytes = Buffer.from(await r.arrayBuffer());
    assert.ok(bytes.equals(fs.readFileSync(new URL('../../../paintings/after-mom/' + f, import.meta.url))), `${f} is the same painting as in the museum`);
  }
  for (const p of ['/pictures/../server.mjs', '/pictures/..%2Fserver.mjs', '/pictures/%2e%2e%2fserver.svg', '/pictures/..%2F..%2Fpackage.png',
    '/pictures/rooms/index.svg', '/pictures/nobody.svg', '/pictures/flutter.mid', '/pictures/flutter.svg/', '/pictures/Flutter.svg', '/pictures/']) {
    const r = await fetch(base + p);
    assert.equal(r.status, 404, p);
    assert.ok(!(r.headers.get('content-type') || '').startsWith('image/'), p);
  }
  assert.equal((await fetch(base + '/pictures/flutter.svg', { method: 'POST' })).status, 404);
});

test('the dice cupboard: add, refuse twins, take back, rolls reported, the hook hears once', async () => {
  assert.equal((await post('/api/dice', { kind: 'flavour', text: 'mint' })).status, 400);
  assert.equal((await post('/api/dice', { kind: 'subject', text: 'hi' })).status, 400);
  const a = await post('/api/dice', { kind: 'subject', text: 'a lighthouse  that is afraid of the dark', by: 'the user' });
  assert.equal(a.status, 201);
  assert.equal(a.body.pool.subject[0].text, 'a lighthouse that is afraid of the dark');
  assert.equal((await post('/api/dice', { kind: 'subject', text: 'A LIGHTHOUSE that is afraid of the dark' })).status, 400);
  const m = await post('/api/dice', { kind: 'medium', text: 'a Vulkan program that renders one triangle' });
  assert.equal(m.body.pool.medium[0].tag, 'vulkan-program');
  const t = await post('/api/dice', { kind: 'medium', text: 'a punch card deck', tag: 'Punch Cards!' });
  assert.equal(t.body.pool.medium[1].tag, 'punch-cards');
  assert.equal((await get('/api/curfew')).body.unseenDice.length, 3);
  await post('/api/dice/seen', {});
  assert.equal((await get('/api/curfew')).body.unseenDice.length, 0);
  const r = await post('/api/dice/retire', { id: t.body.pool.medium[1].id });
  assert.equal(r.body.pool.medium.length, 1);
  assert.equal((await post('/api/dice/retire', { id: 99999 })).status, 400);
  const rolls = await post('/api/dice/rolls', { rolls: [{ who: 'Flutter', medium: 'a MIDI file', subject: 'an escalator', twist: 'under a second' }] });
  assert.equal(rolls.status, 201);
  assert.equal((await get('/api/dice')).body.rolls[0].who, 'Flutter');
  const page = await fetch(base + '/dice');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /The dice cupboard/);
});

test('the dice cupboard: Wick seeds his own bag once, taken-out items stay out, used subjects are marked', async () => {
  const items = [{ kind: 'medium', text: 'a Zig program', tag: 'zig', tool: 'zig', how: 'compiled in a GitHub workflow' },
    { kind: 'subject', text: 'a snail estate agent', used: true }, { kind: 'twist', text: 'it must whisper' }];
  const a = await post('/api/dice/seed', { items, by: 'wick' });
  assert.equal(a.body.added, 3);
  assert.equal(a.body.pool.medium.find(m => m.text === 'a Zig program').how, 'compiled in a GitHub workflow');
  assert.equal(a.body.pool.subject.find(m => m.text === 'a snail estate agent').used, true);
  assert.equal((await get('/api/curfew')).body.unseenDice.length, 0, 'Wick is not told about his own bag');
  assert.equal((await post('/api/dice/seed', { items })).body.added, 0);
  await post('/api/dice/retire', { id: a.body.pool.twist.find(t => t.text === 'it must whisper').id });
  assert.equal((await post('/api/dice/seed', { items })).body.added, 0, 'taken out stays out');
  await post('/api/dice', { kind: 'subject', text: 'a kite with stage fright' });
  const u = await post('/api/dice/used', { texts: ['A KITE WITH STAGE FRIGHT'] });
  assert.equal(u.body.pool.subject.find(m => m.text === 'a kite with stage fright').used, true);
});

test('the dice cupboard: export for another AI, import only adds, and imports are the AI\'s', async () => {
  const ex = await get('/api/dice/export');
  assert.equal(ex.status, 200);
  assert.equal(ex.body.format, 'porch-dice-cupboard');
  assert.match(ex.body.for_the_ai, /NEW/);
  assert.ok(ex.body.subject.some(x => x.text === 'a kite with stage fright' && x.used));
  assert.ok(ex.body.taken_out.some(x => x.text === 'it must whisper'), 'taken-out ideas are listed so the AI avoids them');
  const before = (await get('/api/dice')).body.pool;
  const im = await post('/api/dice/import', {
    from: 'Robo Gerald', medium: [{ text: 'a Morse code wind chime', tag: 'Morse!' }, 'a knitting pattern'],
    subjects: ['A KITE WITH STAGE FRIGHT', 'a lighthouse that is afraid of the dark', 'a cactus applying for a hug licence'],
    twist: ['it must whisper', 'hi', 'every message must rhyme with "toast"'], by: 'the user' });
  assert.equal(im.status, 200);
  assert.equal(im.body.added, 4);
  assert.equal(im.body.skipped.length, 4, 'twins, taken-out and too-short ideas are skipped');
  const morse = im.body.pool.medium.find(m => m.text === 'a Morse code wind chime');
  assert.equal(morse.tag, 'morse');
  assert.equal(morse.by, 'ai · Robo Gerald', 'an import is the AI\'s, even when it claims to be the user');
  assert.equal(im.body.pool.medium.find(m => m.text === 'a knitting pattern').tag, 'knitting-pattern');
  for (const k of ['medium', 'subject', 'twist']) for (const old of before[k]) {
    assert.deepEqual(im.body.pool[k].find(x => x.id === old.id), old, 'nothing already there is overwritten');
  }
  assert.equal(im.body.pool.subject.find(x => x.text === 'a kite with stage fright').by, 'the user');
  const unseen = (await get('/api/curfew')).body.unseenDice;
  assert.ok(unseen.some(d => d.by.startsWith('ai')), 'Wick hears about the import');
  await post('/api/dice/seen', {});
  const again = await post('/api/dice/import', { items: [{ kind: 'twist', text: 'every message must rhyme with "toast"' }] });
  assert.equal(again.body.added, 0, 'importing twice adds nothing');
  assert.equal((await post('/api/dice/import', [{ kind: 'subjects', text: 'a toaster in witness protection' }])).body.pool.subject.at(-1).by, 'ai');
  assert.equal((await post('/api/dice/import', { hello: 'there' })).status, 400);
  const page = await (await fetch(base + '/dice')).text();
  assert.match(page, /id="export"/);
  assert.match(page, /id="importFile"/);
});

test('the bin: crumple, Bloop eats the semicolons, the hook hears once, fish it out, Gerald sits at five, bin day', async () => {
  const p = await post('/api/board', { text: 'Please; pretty please; add a label', by: 'wick' });
  const id = p.body.id;
  const b = await post('/api/board/bin', { id, note: 'nah, done it another way', by: 'the user' });
  assert.equal(b.status, 200);
  assert.equal(b.body.count, 1);
  assert.equal(b.body.items[0].text, 'Please pretty please add a label');
  assert.equal(b.body.items[0].eaten, 2);
  assert.equal(b.body.items[0].crumples, 1);
  assert.match(b.body.bloop, /eaten 2 semicolons/);
  assert.ok(!(await get('/api/board')).body.posts.some(x => x.id === id), 'binned posts leave the board');
  assert.equal((await post('/api/board/bin', { id })).status, 400, 'cannot bin twice');
  let s = (await get('/api/curfew')).body;
  assert.equal(s.board.unreadBins.length, 1);
  assert.equal(s.board.unreadBins[0].binNote, 'nah, done it another way');
  await post('/api/bin/read', {});
  assert.equal((await get('/api/curfew')).body.board.unreadBins.length, 0);
  // Wick binning his own post is not news to Wick.
  const mine = await post('/api/board', { text: 'old news', by: 'wick' });
  await post('/api/board/bin', { id: mine.body.id, by: 'wick' });
  assert.equal((await get('/api/curfew')).body.board.unreadBins.length, 0);
  // Fish it out: back on the board, crumpled, semicolons still gone.
  const r = await post('/api/bin/rescue', { id });
  assert.equal(r.body.crumples, 1);
  assert.equal(r.body.text, 'Please pretty please add a label');
  assert.ok((await get('/api/board')).body.posts.some(x => x.id === id));
  assert.equal((await post('/api/bin/rescue', { id })).status, 400);
  // Gerald sits in the bin at five.
  for (let i = 0; i < 4; i++) { const q = await post('/api/board', { text: 'scrap ' + i }); await post('/api/board/bin', { id: q.body.id }); }
  const full = (await get('/api/bin')).body;
  assert.equal(full.count, 5);
  assert.match(full.gerald, /Gerald is sitting in the bin/);
  // Bin day: a week later the bin men take everything.
  advance(7 * 24 * 60 + 1);
  const empty = (await get('/api/bin')).body;
  assert.equal(empty.count, 0);
  assert.equal(empty.gerald, null);
  assert.match(empty.lastPickup.note, /collected 5 crumpled posts/);
});

// ---- the porch garden ----
const pot = async n => (await get('/api/garden')).body.pots[n - 1];
const hours = h => advance(h * 60);

test('the garden: five empty pots, and bad input is refused', async () => {
  clock = new Date('2026-12-20T08:00:00Z'); // jump ahead to a known morning (UTC); the clock only ever moves forward
  const g = (await get('/api/garden')).body;
  assert.equal(g.pots.length, 5);
  assert.ok(g.pots.every(p => p.empty));
  assert.deepEqual(g.seeds.map(s => s.id), ['moonflower', 'snowdrop', 'lamp-lily', 'semicolon-fern', 'pondweed']);
  assert.equal(g.night, false);
  for (const bad of [{ pot: 0, seed: 'moonflower' }, { pot: 6, seed: 'moonflower' }, { pot: 'x', seed: 'moonflower' }, { pot: 1.5, seed: 'snowdrop' }, { pot: 1, seed: 'cactus' }, { pot: 1 }])
    assert.equal((await post('/api/garden/plant', bad)).status, 400, JSON.stringify(bad));
  assert.equal((await post('/api/garden/water', { pot: 1 })).status, 400, 'cannot water an empty pot');
  assert.equal((await post('/api/garden/water', {})).status, 400);
  assert.equal((await post('/api/garden/dig', { pot: 1 })).status, 400);
  const r = await post('/api/garden/plant', { pot: 1, seed: 'moonflower' });
  assert.equal(r.status, 200);
  assert.equal(r.body.pots[0].stageName, 'seed');
  assert.equal(r.body.pots[0].water, 1, 'planting waters the seed in');
  assert.equal((await post('/api/garden/plant', { pot: 1, seed: 'snowdrop' })).status, 400, 'one plant per pot');
  // Seed names are forgiving, and digging up empties the pot.
  assert.equal((await post('/api/garden/plant', { pot: 4, seed: "Gerald's pondweed" })).body.pots[3].seed, 'pondweed');
  assert.ok((await post('/api/garden/dig', { pot: 4 })).body.pots[3].empty);
});

test('the garden: growth over time, thirst stops it, wilting, recovery, and the bloom is told once', async () => {
  hours(6);
  assert.equal((await pot(1)).stageName, 'sprout');
  hours(18); // 24 h without water: the moonflower's water has run out
  let p = await pot(1);
  assert.equal(p.stageName, 'leaves');
  assert.equal(p.thirsty, true);
  assert.equal(p.mood, 'thirsty');
  hours(24);
  p = await pot(1);
  assert.equal(p.growthH, 24, 'thirsty plants do not grow');
  assert.equal(p.stageName, 'leaves');
  assert.equal(p.wilted, false);
  hours(24); // two days thirsty: wilted, sulking, but alive
  p = await pot(1);
  assert.equal(p.wilted, true);
  assert.equal(p.mood, 'wilted');
  assert.match(p.says, /sulking/);
  assert.equal(p.growthH, 24);
  const w = (await post('/api/garden/water', { pot: 1, by: 'the user' })).body.pots[0];
  assert.equal(w.wilted, false, 'watering brings it straight back');
  assert.equal(w.thirsty, false);
  assert.equal(w.water, 1);
  assert.match((await get('/api/history?limit=3')).body.find(e => e.kind === 'water').note, /forgives you/);
  hours(20); await post('/api/garden/water', { pot: 1 });
  hours(20); await post('/api/garden/water', { pot: 1 });
  p = await pot(1);
  assert.equal(p.growthH, 64);
  assert.equal(p.stageName, 'bud');
  assert.deepEqual((await get('/api/curfew')).body.garden.unreadBlooms, []);
  hours(8); // 72 h of growth: bloom (at 08:00 UTC, so the moonflower stays shut)
  let s = (await get('/api/curfew')).body;
  assert.equal(s.garden.unreadBlooms.length, 1);
  assert.equal(s.garden.unreadBlooms[0].pot, 1);
  assert.equal(s.garden.unreadBlooms[0].name, 'moonflower');
  p = await pot(1);
  assert.equal(p.stageName, 'bloom');
  assert.equal(p.open, false, 'moonflowers only open at night');
  assert.equal(p.moths, 0);
  await post('/api/garden/read', {});
  assert.deepEqual((await get('/api/curfew')).body.garden.unreadBlooms, []);
  hours(14); // 22:00 UTC: night. The moonflower opens and the moths come.
  p = await pot(1);
  assert.equal(p.open, true);
  assert.ok(p.moths > 0);
  assert.match(p.says, /moths? visiting/);
  s = (await get('/api/curfew')).body;
  assert.deepEqual(s.garden.unreadBlooms, [], 'a bloom is told once');
  assert.equal((await get('/api/history?limit=500')).body.filter(e => e.kind === 'bloom').length, 1);
});

test('the garden: Wick hears once when the human waters, never when a moth does', async () => {
  await post('/api/garden/read', {});
  await post('/api/garden/water', { pot: 1, by: 'wick' });
  assert.deepEqual((await get('/api/curfew')).body.garden.unreadWaters, []);
  await post('/api/garden/water', { pot: 1, by: 'the user' });
  const s = (await get('/api/curfew')).body;
  assert.equal(s.garden.unreadWaters.length, 1);
  assert.equal(s.garden.unreadWaters[0].name, 'moonflower');
  await post('/api/garden/read', {});
  assert.deepEqual((await get('/api/curfew')).body.garden.unreadWaters, []);
});

test('the garden: Bloop nibbles the semicolon fern, on a schedule', async () => {
  await post('/api/garden/plant', { pot: 3, seed: 'semicolon fern', by: 'the user' });
  hours(20); await post('/api/garden/water', { pot: 3 });
  hours(9);
  let p = await pot(3);
  assert.equal(p.nibbles, 0);
  assert.equal(p.growthH, 29);
  hours(1); // Bloop comes round every 30 hours
  p = await pot(3);
  assert.equal(p.nibbles, 1);
  assert.equal(p.growthH, 27, 'one semicolon leaf is 3 hours of growth');
  assert.equal(p.stageName, 'leaves');
  assert.match(p.says, /Bloop has nibbled 1 semicolon/);
  await get('/api/garden');
  const nibbles = (await get('/api/history?limit=500')).body.filter(e => e.kind === 'nibble');
  assert.equal(nibbles.length, 1, 'each visit is logged once');
  assert.equal(nibbles[0].by, 'Bloop');
});

test('the garden: the lamp-lily leans toward the porch light', async () => {
  await post('/api/garden/plant', { pot: 2, seed: 'lamp-lily' });
  assert.equal((await pot(2)).lean, false);
  await post('/api/curfew/on', { by: 'tester' });
  const p = await pot(2);
  assert.equal(p.lean, true);
  assert.match(p.says, /Leaning toward the porch light/);
  await post('/api/curfew/off', { by: 'tester' });
  assert.equal((await pot(2)).lean, false);
});

test('the garden migration is safe on an existing database', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'curfew-garden-'));
  const file = path.join(dir, 'old.db');
  try {
    // An older porch: a light, a log and a board, but no garden yet.
    const old = new DatabaseSync(file);
    old.exec(`CREATE TABLE state (id INTEGER PRIMARY KEY CHECK (id = 1), is_on INTEGER NOT NULL DEFAULT 0, since TEXT NOT NULL, by TEXT NOT NULL DEFAULT 'nobody',
      note TEXT NOT NULL DEFAULT '', scheduled_at TEXT, seen_at TEXT);
      CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, kind TEXT NOT NULL, by TEXT NOT NULL, note TEXT NOT NULL DEFAULT '');
      INSERT INTO state (id, is_on, since, note) VALUES (1, 1, '2026-12-01T00:00:00Z', 'keep me');
      INSERT INTO events (at, kind, by) VALUES ('2026-12-01T00:00:00Z', 'on', 'the user');`);
    old.close();
    let db = openDb(file);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM garden').get().c, 5);
    assert.equal(db.prepare('SELECT note FROM state').get().note, 'keep me', 'the old state survives');
    db.prepare("UPDATE garden SET plant = 'snowdrop' WHERE pot = 2").run();
    db.close();
    db = openDb(file); // and opening it again changes nothing
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM garden').get().c, 5);
    assert.equal(db.prepare('SELECT plant FROM garden WHERE pot = 2').get().plant, 'snowdrop');
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM events').get().c, 1);
    db.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

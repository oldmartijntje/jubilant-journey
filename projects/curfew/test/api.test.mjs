import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, nudgeFor } from '../server.mjs';

let app, base, clock = new Date('2026-12-03T20:00:00Z');
const now = () => clock;
const advance = min => { clock = new Date(clock.getTime() + min * 60000); };

before(async () => {
  app = createApp({ dbFile: ':memory:', now });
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

// node --test projects/streetlight-swap/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { acceptKey, encodeFrame, FrameReader, OP, CLOSE, WsError, checkHandshake, closePayload } from './ws.mjs';
import { Town, POSTS, TITLES, wrongTitle, isTheirs, seeded, cleanClaim } from './town.mjs';
import { startTown, parseArgs, isLoopback, runDemo } from './server.mjs';
import { inspectHtml, markFor } from '../a11y-inspectorate/inspect.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

test("the accept key for the RFC's own example key (RFC 6455 section 1.3)", () => {
  assert.equal(acceptKey('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
});

test('a handshake is checked politely: version, key, upgrade, path, method, origin', () => {
  const ok = { method: 'GET', url: '/town', headers: { host: '127.0.0.1:1', upgrade: 'websocket', connection: 'keep-alive, Upgrade',
    'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==' } };
  assert.deepEqual(checkHandshake(ok), { ok: true, accept: 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=' });
  const bad = change => checkHandshake({ ...ok, ...change, headers: { ...ok.headers, ...(change.headers || {}) } });
  assert.equal(bad({ headers: { 'sec-websocket-version': '8' } }).status, 426);
  assert.equal(bad({ headers: { 'sec-websocket-version': '8' } }).headers['Sec-WebSocket-Version'], '13');
  assert.equal(bad({ headers: { 'sec-websocket-key': 'lamp' } }).status, 400);
  assert.equal(bad({ headers: { 'sec-websocket-key': 'AAAAAAAAAAAAAAAAAAAAAAAA' } }).status, 400, 'eighteen bytes is not sixteen');
  assert.equal(bad({ headers: { upgrade: 'h2c' } }).status, 400);
  assert.equal(bad({ url: '/elsewhere' }).status, 404);
  assert.equal(bad({ method: 'POST' }).status, 405);
  assert.equal(bad({ headers: { origin: 'http://evil.example' } }).status, 403);
  assert.equal(bad({ headers: { origin: 'http://127.0.0.1:1' } }).ok, true);
  for (const r of [bad({ url: '/x' }), bad({ headers: { 'sec-websocket-key': '' } })]) assert.match(r.message, /\./, 'refusals are sentences');
});

test('frames: encode and decode, masked, 7/16/64-bit lengths', () => {
  const mask = Buffer.from([0x37, 0xfa, 0x21, 0x3d]);
  // RFC 6455 section 5.7's own examples.
  assert.deepEqual(encodeFrame(OP.TEXT, 'Hello'), Buffer.from([0x81, 0x05, 0x48, 0x65, 0x6c, 0x6c, 0x6f]));
  assert.deepEqual(encodeFrame(OP.TEXT, 'Hello', { mask }), Buffer.from([0x81, 0x85, 0x37, 0xfa, 0x21, 0x3d, 0x7f, 0x9f, 0x4d, 0x51, 0x58]));
  for (const n of [0, 125, 126, 65535, 65536, 70000]) {
    const text = 'x'.repeat(n);
    const f = encodeFrame(OP.TEXT, text, { mask: true });
    assert.equal(f[1] & 0x7f, n > 65535 ? 127 : n > 125 ? 126 : n);
    const r = new FrameReader({ requireMask: true, maxFrame: 1 << 20, maxMessage: 1 << 20 });
    // Fed a byte or a few at a time, as a slow network might.
    let got = [];
    for (let i = 0; i < f.length; i += 997) got = got.concat(r.push(f.subarray(i, i + 997)));
    assert.deepEqual(got, [{ type: 'text', text }]);
  }
  const unmasked = new FrameReader({ requireMask: false });
  assert.deepEqual(unmasked.push(encodeFrame(OP.TEXT, 'lamp')), [{ type: 'text', text: 'lamp' }]);
});

test('fragmentation, with a ping in the middle; ping, pong and close', () => {
  const r = new FrameReader();
  const bytes = Buffer.concat([
    encodeFrame(OP.TEXT, 'Old ', { fin: false, mask: true }),
    encodeFrame(OP.PING, 'lit?', { mask: true }),
    encodeFrame(OP.CONTINUATION, 'Cr', { fin: false, mask: true }),
    encodeFrame(OP.CONTINUATION, 'umb', { mask: true }),
    encodeFrame(OP.PONG, '', { mask: true }),
    encodeFrame(OP.CLOSE, closePayload(1000, 'goodnight'), { mask: true }),
  ]);
  const got = r.push(bytes);
  assert.equal(got[0].type, 'ping');
  assert.equal(got[0].data.toString(), 'lit?');
  assert.deepEqual(got[1], { type: 'text', text: 'Old Crumb' });
  assert.equal(got[2].type, 'pong');
  assert.deepEqual(got[3], { type: 'close', code: 1000, reason: 'goodnight' });
});

test('bad frames are refused with the right close code', () => {
  const refuses = (bytes, code, opts) => {
    assert.throws(() => new FrameReader(opts).push(bytes), e => e instanceof WsError && e.code === code);
  };
  refuses(encodeFrame(OP.TEXT, 'hi'), CLOSE.PROTOCOL);                                     // unmasked from a client
  refuses(encodeFrame(OP.TEXT, 'x'.repeat(5000), { mask: true }), CLOSE.TOO_BIG);
  const huge = Buffer.alloc(14); huge[0] = 0x81; huge[1] = 0x80 | 127; huge.writeUInt32BE(1, 2);
  refuses(huge, CLOSE.TOO_BIG);                                                             // refused from the header alone
  refuses(encodeFrame(OP.BINARY, Buffer.from([1, 2]), { mask: true }), CLOSE.UNSUPPORTED);
  refuses(encodeFrame(OP.TEXT, Buffer.from([0xff, 0xfe]), { mask: true }), CLOSE.BAD_DATA);
  refuses(encodeFrame(OP.CONTINUATION, 'x', { mask: true }), CLOSE.PROTOCOL);
  refuses(encodeFrame(OP.PING, 'x', { fin: false, mask: true }), CLOSE.PROTOCOL);
  refuses(encodeFrame(OP.PING, 'x'.repeat(126), { mask: true }), CLOSE.PROTOCOL);
  refuses(Buffer.concat([encodeFrame(OP.TEXT, 'a', { fin: false, mask: true }), encodeFrame(OP.TEXT, 'b', { mask: true })]), CLOSE.PROTOCOL);
  const rsv = encodeFrame(OP.TEXT, 'x', { mask: true }); rsv[0] |= 0x40;
  refuses(rsv, CLOSE.PROTOCOL);
  const big = 'x'.repeat(3000);
  refuses(Buffer.concat([encodeFrame(OP.TEXT, big, { fin: false, mask: true }), encodeFrame(OP.CONTINUATION, big, { mask: true })]), CLOSE.TOO_BIG);
});

test('the wrong-title rule: never theirs, never the same twice in a row', () => {
  assert.ok(isTheirs('Madam Mayor', 'mayor'));
  assert.ok(isTheirs('Lady Mayoress', 'Madam Mayor'));
  assert.ok(isTheirs('Doctor', 'Dr.'));
  assert.ok(isTheirs('Vice-Admiral', 'admiral'));
  assert.ok(isTheirs('Your Grace', 'GRACE'));
  assert.ok(!isTheirs('Admiral', 'Professor'));
  for (const claim of ['', 'Professor', 'Admiral', 'Madam Mayor', 'Lamp', 'your grace', 'Dr', 'The Lamplighter', 'Captain Sir Admiral Lamp']) {
    const rng = seeded(claim.length + 9);
    const who = { claim, lastTitle: null };
    let last = null;
    for (let i = 0; i < 500; i++) {
      const t = wrongTitle(who, rng);
      assert.notEqual(t, last, `"${t}" twice in a row for "${claim}"`);
      assert.ok(!isTheirs(t, claim || 'Lamplighter'), `"${t}" is what "${claim}" said they were`);
      last = t;
    }
  }
  // Somebody claims to be absolutely everything: the town improvises, still wrongly, still never twice.
  const greedy = { claim: TITLES.join(' '), lastTitle: null };
  const a = wrongTitle(greedy, Math.random), b = wrongTitle(greedy, Math.random);
  assert.match(a, /^Deputy Lamp-Post No\. \d+$/);
  assert.notEqual(a, b);
  assert.equal(cleanClaim('  Grand\u0000Moth \n'.padEnd(80, '!')).length <= 40, true);
});

test('the town: every light starts lost, swaps put them home, promises are kept, dawn comes', () => {
  const town = new Town({ seed: 3 });
  assert.ok(POSTS.every(p => !town.isHome(p.id)), 'nobody starts at home');
  const { player } = town.join();
  const promised = POSTS.find(p => !town.isHome(p.id));
  town.keep(player.id, promised.id);
  const refused = town.swap(player.id, promised.id, POSTS.find(p => p.id !== promised.id).id);
  assert.match(refused.say[0].text, /promised/);
  town.keep(player.id, promised.id, false);
  let guard = 0;
  while (!town.dawn && guard++ < 20) {
    const w = town.snapshot();
    const wrong = w.posts.find(p => !p.home);
    const where = w.posts.find(p => p.place === wrong.light.belongs);
    const r = town.swap(player.id, wrong.id, where.id);
    if (town.dawn) assert.match(r.say.at(-1).text, /^Dawn, \{T\}/);
  }
  assert.ok(town.dawn && guard <= 7, 'eight lights, at most seven swaps');
  assert.match(town.swap(player.id, 'bakery', 'bridge').say[0].text, /morning/);
});

/** A Node WebSocket client that keeps what it hears and can wait for something. */
function client(url) {
  const ws = new WebSocket(url);
  const heard = [];
  const waiters = [];
  ws.addEventListener('message', e => {
    heard.push(JSON.parse(e.data));
    for (const w of waiters.splice(0)) if (!w.check()) waiters.push(w);
  });
  const until = pred => new Promise((resolve, reject) => {
    const check = () => { const m = heard.find(pred); if (m) { resolve(m); return true; } return false; };
    if (!check()) { waiters.push({ check }); setTimeout(() => reject(new Error('waited too long')), 5000).unref(); }
  });
  return { ws, heard, until, send: o => ws.send(JSON.stringify(o)), open: new Promise(r => ws.addEventListener('open', r)) };
}

test('a real town on 127.0.0.1 with two real clients who see each other move', async () => {
  const lit = await startTown({ host: '127.0.0.1', port: 0, seed: 21 });
  try {
    assert.match(lit.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    const page = await (await fetch(lit.url)).text();
    assert.match(page, /The Night the Streetlights Swapped Places/);
    const url = lit.url.replace('http', 'ws') + 'town';
    const a = client(url); await a.open;
    await a.until(m => m.t === 'world');
    const b = client(url); await b.open;
    await a.until(m => m.t === 'world' && m.world.players.length === 2);
    a.send({ t: 'title', title: 'Admiral' });
    await a.until(m => m.t === 'say' && /Noted/.test(m.text));
    const w = (await b.until(m => m.t === 'world' && m.world.players.length === 2)).world;
    const wrong = w.posts.find(p => !p.home);
    const where = w.posts.find(p => p.place === wrong.light.belongs);
    a.send({ t: 'swap', a: wrong.id, b: where.id });
    const seen = await b.until(m => m.t === 'world' && m.world.swaps === 1);
    assert.equal(seen.world.posts.find(p => p.id === where.id).home, true, "B sees A's light go home");
    const news = await b.until(m => m.t === 'say' && /green scarf swaps/.test(m.text));
    assert.ok(news.text.startsWith(news.title));
    // And the other way round.
    const w2 = seen.world, wrong2 = w2.posts.find(p => !p.home);
    b.send({ t: 'swap', a: wrong2.id, b: w2.posts.find(p => p.place === wrong2.light.belongs).id });
    await a.until(m => m.t === 'world' && m.world.swaps === 2);
    await a.until(m => m.t === 'say' && /red scarf swaps/.test(m.text));
    // Every title A was given: never Admiral (after she said so), never the same twice running.
    const titles = a.heard.filter(m => m.t === 'say').map(m => m.title);
    const after = titles.slice(titles.findIndex((t, i) => a.heard.filter(m => m.t === 'say')[i].text.startsWith('Noted')));
    assert.ok(after.every(t => t !== 'Admiral' && t !== 'Vice-Admiral'));
    for (let i = 1; i < titles.length; i++) assert.notEqual(titles[i], titles[i - 1]);
    a.ws.close(); b.ws.close();
  } finally { await lit.close(); }
});

/** Sends raw bytes and returns all that came back. */
function raw(port, chunks) {
  return new Promise(resolve => {
    const s = net.connect(port, '127.0.0.1'), got = [];
    s.on('data', d => got.push(d));
    s.on('close', () => resolve(Buffer.concat(got)));
    s.on('error', () => resolve(Buffer.concat(got)));
    s.on('connect', () => { for (const c of chunks) s.write(c); });
  });
}

test('the server refuses bad handshakes and oversized frames politely, and answers pings', async () => {
  const lit = await startTown({ host: '127.0.0.1', port: 0, seed: 2 });
  try {
    const head = key => `GET /town HTTP/1.1\r\nHost: 127.0.0.1:${lit.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${key}\r\n\r\n`;
    const bad = (await raw(lit.port, [head('lamp')])).toString();
    assert.match(bad, /^HTTP\/1\.1 400 Bad Request/);
    assert.match(bad, /sixteen bytes/);
    const plain = await fetch(lit.url + 'town');
    assert.equal(plain.status, 426);
    const key = 'dGhlIHNhbXBsZSBub25jZQ==';
    const big = Buffer.alloc(14); big[0] = 0x81; big[1] = 0x80 | 127; big.writeUInt32BE(70000, 6);
    const back = await raw(lit.port, [head(key), big]);
    assert.match(back.toString('latin1'), /Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=/);
    const frames = new FrameReader({ requireMask: false, maxFrame: 1 << 20, maxMessage: 1 << 20 }).push(back.subarray(back.indexOf('\r\n\r\n') + 4));
    const close = frames.find(f => f.type === 'close');
    assert.equal(close.code, 1009);
    assert.match(close.reason, /most we carry/);
    // A ping is answered with a pong carrying the same words; an unmasked frame is a protocol error.
    const pinged = await raw(lit.port, [head(key), encodeFrame(OP.PING, 'lit?', { mask: true }), encodeFrame(OP.CLOSE, closePayload(1000), { mask: true })]);
    const pf = new FrameReader({ requireMask: false, maxFrame: 1 << 20, maxMessage: 1 << 20 }).push(pinged.subarray(pinged.indexOf('\r\n\r\n') + 4));
    assert.equal(pf.find(f => f.type === 'pong').data.toString(), 'lit?');
    assert.equal(pf.find(f => f.type === 'close').code, 1000);
    const naked = await raw(lit.port, [head(key), encodeFrame(OP.TEXT, '{}')]);
    const nf = new FrameReader({ requireMask: false, maxFrame: 1 << 20, maxMessage: 1 << 20 }).push(naked.subarray(naked.indexOf('\r\n\r\n') + 4));
    assert.equal(nf.find(f => f.type === 'close').code, 1002);
  } finally { await lit.close(); }
});

test('it refuses 0.0.0.0 (or any address but loopback) without --lan', async () => {
  assert.ok(isLoopback('127.0.0.1') && isLoopback('::1') && isLoopback('localhost') && !isLoopback('0.0.0.0') && !isLoopback('192.168.1.5'));
  assert.match(parseArgs(['--host', '0.0.0.0']).error, /unless you add --lan/);
  assert.match(parseArgs(['--host', '192.168.1.5']).error, /--lan/);
  assert.deepEqual(parseArgs([]).host, '127.0.0.1');
  assert.equal(parseArgs(['--lan']).host, '0.0.0.0');
  assert.equal(parseArgs(['--lan', '--host', '0.0.0.0']).error, undefined);
  await assert.rejects(startTown({ host: '0.0.0.0', port: 0 }), /--lan/);
  const run = spawnSync(process.execPath, [path.join(here, 'server.mjs'), '--host', '0.0.0.0', '--port', '0'], { encoding: 'utf8', timeout: 10000 });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /Streetlights stay on 127\.0\.0\.1 unless you add --lan/);
});

test('the demo night: two bots on loopback reach dawn, wrongly addressed throughout', async () => {
  const lines = [];
  await runDemo({ seed: 18, print: l => lines.push(l) });
  const text = lines.join('\n');
  assert.match(text, /127\.0\.0\.1:\d+ \(loopback only\)/);
  assert.match(text, /Dawn, /);
  assert.match(text, /was promised it could stay/);
  assert.match(text, /400 Bad Request/);
  assert.match(text, /closes the door with 1009/);
  assert.doesNotMatch(text, /Noted, Professor\.|Noted, Madam Mayor\./);
});

test('the page is kind: labels, reduced motion, no sound, and the Inspector says Exemplary', () => {
  const html = fs.readFileSync(path.join(here, 'index.html'), 'utf8');
  const { findings } = inspectHtml(html, { pageAbs: path.join(here, 'index.html'), root: path.resolve(here, '../..') });
  assert.equal(markFor(findings), 'Exemplary');
  const css = fs.readFileSync(path.join(here, 'town.css'), 'utf8');
  assert.match(css, /prefers-reduced-motion: no-preference[\s\S]*@keyframes/);
  const all = ['index.html', 'town.js', 'town.css', 'server.mjs', 'town.mjs', 'ws.mjs'].map(f => fs.readFileSync(path.join(here, f), 'utf8')).join('\n');
  assert.doesNotMatch(all, /Audio[C]ontext|new Audio\(|<audio|<video|\.play\(\)/, 'it never makes a sound');
  assert.match(fs.readFileSync(path.join(here, 'town.js'), 'utf8'), /new WebSocket\(/, "the browser's own WebSocket");
  assert.doesNotMatch(fs.readFileSync(path.join(here, 'server.mjs'), 'utf8'), /from ['"](?!node:|\.\/)/, 'no packages');
});

#!/usr/bin/env node
// The Archivist's examination, under Node (which has CompressionStream too): round trips, base64url, the gzip header,
// CRC-32, Bloop's nibbles, the palace cap, and untrusted links. No browser, no dependencies.
//   node projects/royal-archive/test/archive.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {fileURLToPath} from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(HERE, '..', 'archive.js'), 'utf8');
const A = new Function(`${src}; return ArchiveLib();`)();

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  SEALED ' : '  TORN   '} ${name}${detail ? `  (${detail})` : ''}`);
};
const refused = async (fn, kind) => {
  try { await fn(); return {ok: false, why: 'it unrolled'}; } catch (e) { return {ok: e.kind === kind, why: `${e.kind}: ${e.message}`, e}; }
};
const enc = new TextEncoder();

console.log('\nThe Archivist\'s examination\n\nI. base64url');
for (const n of [0, 1, 2, 3, 4, 5, 255, 256, 70000]) {
  const b = new Uint8Array(n).map((_, i) => (i * 37 + n) & 255);
  const t = A.toBase64Url(b);
  const back = A.fromBase64Url(t);
  check(`${n} bytes round trip`, back.length === n && back.every((x, i) => x === b[i]) && /^[A-Za-z0-9_-]*$/.test(t), `${t.length} characters`);
}
check('no padding, and - and _ in place of + and /', A.toBase64Url(new Uint8Array([0xfb, 0xff, 0xbf])) === '-_-_' && A.toBase64Url(new Uint8Array([1])) === 'AQ');
check('agrees with Node\'s own base64url', (() => { const b = new Uint8Array(1000).map((_, i) => i * 7919 & 255); return A.toBase64Url(b) === Buffer.from(b).toString('base64url'); })());
for (const bad of ['a+b', 'ab/c', 'abc=', 'a b', 'x', 'é']) {
  check(`refuses ${JSON.stringify(bad)}`, (await refused(() => A.fromBase64Url(bad), 'not-a-scroll')).ok);
}

console.log('\nII. CRC-32');
check('the check value: crc32("123456789") = cbf43926', A.crc32(enc.encode('123456789')) === 0xcbf43926);
check('the empty scroll sums to 0', A.crc32(new Uint8Array(0)) === 0);
check('agrees with zlib.crc32', (() => { const b = enc.encode('The Lamp Accord, clause IV'.repeat(50)); return A.crc32(b) === zlib.crc32(b); })());

console.log('\nIII. Round trips');
const sample = {decree: 'Let it be known that the moths of the Court shall have the warm spot by the lamp on alternate Tuesdays.\n'.repeat(3) + 'Signed with a flourish. 🦋 Ünïcødé is welcome.', petitioner: 'Sir Bartholomew Wigglesworth III', colour: '#7A1F2B', date: '2026-12-06'};
for (const fmt of ['gzip', 'deflate-raw']) {
  const s = await A.seal(sample, fmt);
  const u = await A.unroll('#' + s.fragment);
  check(`${fmt}: seal, then unroll from the link`, u.payload.d === sample.decree && u.payload.p === sample.petitioner && u.payload.c === '#7a1f2b' && u.payload.t === '2026-12-06' && u.format === fmt);
  check(`${fmt}: the link is base64url after #scroll=${fmt === 'gzip' ? 'g' : 'd'}.`, new RegExp(`^scroll=${fmt[0]}\\.[A-Za-z0-9_-]+$`).test(s.fragment));
  check(`${fmt}: a repetitive decree shrinks, and the ceremony says so`, s.pct > 30 && new RegExp(`reduced by ${s.pct}%`).test(s.line), s.line);
  check(`${fmt}: the Archive's roll agrees with Node's zlib`, (fmt === 'gzip' ? zlib.gunzipSync(s.bytes) : zlib.inflateRawSync(s.bytes)).toString() === new TextDecoder().decode(s.raw));
}
const g = await A.seal(sample, 'gzip'), d = await A.seal(sample, 'deflate-raw');
check('gzip is exactly 18 bytes heavier than deflate-raw (10 header + 8 trailer)', g.bytes.length - d.bytes.length === 18, `${g.bytes.length} vs ${d.bytes.length}`);
check('the same decree always rolls into the same scroll (mtime is zero)', (await A.seal(sample, 'gzip')).fragment === g.fragment);
const tiny = await A.seal({decree: 'Hi.', petitioner: 'Mom', colour: '#ffaacc'});
check('a tiny decree grows, and the Archivist is embarrassed', tiny.pct < 0 && /grown by \d+%\. The Archivist is embarrassed/.test(tiny.line), tiny.line);
check('ceremony wording: 64% pleases', A.ceremony(100, 36).line === 'The decree is reduced by 64%. The Archivist is delighted.' && A.ceremony(100, 60).line === 'The decree is reduced by 40%. The Archivist is pleased.');

console.log('\nIV. The gzip header');
const h = g.header;
check('magic 1f 8b', g.bytes[0] === 0x1f && g.bytes[1] === 0x8b && h.fields[0].value === '1f 8b');
check('method 8 = deflate', h.fields[1].value === '8 = deflate');
check('no flags; header is 10 bytes', h.flags === 0 && h.headerLength === 10 && h.fields.length === 6);
check('mtime not recorded (zero)', h.mtime === 0 && /not recorded/.test(h.fields[3].value));
check('an OS byte is named', typeof h.os === 'number' && h.fields[5].value.startsWith(`${h.os} = `), h.fields[5].value);
check('the trailer: CRC-32 of the decree and its length', h.trailer.crc === A.crc32(g.raw) && h.trailer.isize === g.raw.length, `crc ${h.trailer.crcHex}, ${h.trailer.isize} bytes`);
{
  // Build a header with FNAME + FCOMMENT + FHCRC + FEXTRA by hand, around a real deflate body.
  const body = zlib.deflateRawSync(Buffer.from('The Soup Ban'));
  const crc = zlib.crc32(Buffer.from('The Soup Ban'));
  const head = [0x1f, 0x8b, 8, 4 | 8 | 16 | 2, 0x00, 0x5e, 0x0b, 0x2f, 2, 7, 3, 0, 0x61, 0x62, 0x63, ...Buffer.from('decree.txt'), 0, ...Buffer.from('hush'), 0];
  const hcrc = zlib.crc32(Buffer.from(head));
  head.push(hcrc & 255, hcrc >>> 8 & 255);
  const trailer = [crc & 255, crc >>> 8 & 255, crc >>> 16 & 255, crc >>> 24 & 255, 12, 0, 0, 0];
  const bytes = new Uint8Array([...head, ...body, ...trailer]);
  const p = A.parseGzip(bytes);
  check('a scroll with every flag set is parsed field by field', p.headerLength === head.length && p.fields.map(f => f.name.match(/\((\w+)\)/)?.[1]).slice(6).join() === 'FEXTRA,FNAME,FCOMMENT,FHCRC',
    p.fields.slice(6).map(f => f.name).join(', '));
  check('its mtime is read little-endian', p.mtime === 0x2f0b5e00 && /^1995-01-05T02:48:32Z$/.test(p.fields[3].value), p.fields[3].value);
  check('max-compression XFL and Macintosh OS byte', /slowest/.test(p.fields[4].note) && p.fields[5].value === '7 = Macintosh');
  check('Node\'s DecompressionStream agrees it is a fine scroll', new TextDecoder().decode(await A.decompress(bytes, 'gzip')) === 'The Soup Ban');
}
for (const [why, bytes] of [['too short', g.bytes.subarray(0, 17)], ['wrong magic', Uint8Array.of(0x1f, 0x8c, ...g.bytes.subarray(2))],
  ['method 7', Uint8Array.of(0x1f, 0x8b, 7, ...g.bytes.subarray(3))], ['reserved flag', Uint8Array.of(0x1f, 0x8b, 8, 0x80, ...g.bytes.subarray(4))]]) {
  check(`not a scroll: ${why}`, (await refused(() => A.parseGzip(bytes), 'not-a-scroll')).ok);
}

console.log('\nV. Bloop nibbles');
const n = await A.nibble(g.bytes, 'gzip');
check('Bloop nibbles exactly one byte', n.bytes.filter((b, i) => b !== g.bytes[i]).length === 1 && n.before !== n.after, `byte ${n.index}: ${A.hex(n.before)} -> ${A.hex(n.after)}, ${n.how}`);
check('the original is untouched', A.crc32(g.bytes) === A.crc32((await A.seal(sample, 'gzip')).bytes));
check('Bloop prefers the decree itself, so only the checksum can tell', n.how === 'a byte of the decree itself' && n.index >= 10 && n.index < g.bytes.length - 8);
const r = await refused(() => A.unroll(A.refragment(n.bytes, 'gzip')), 'crc');
check('the nibbled scroll is refused: the seal is broken', r.ok && r.e.message === 'The seal is broken. This scroll has been nibbled.', r.why);
check('the detail gives both checksums', r.e && r.e.detail.includes(h.trailer.crcHex) && r.e.detail.includes(A.hex(r.e.info.computedCrc, 8)) && /tooth marks/.test(r.e.detail));
check('and records what the browser itself said', r.e && /Error/.test(r.e.info.browserSays), r.e?.info.browserSays);
check('Node\'s gunzip also refuses it (incorrect data check)', (() => { try { zlib.gunzipSync(n.bytes); return false; } catch (e) { return /check/.test(e.message); } })());
{
  const t = g.bytes.slice(); t[t.length - 6] ^= 0xff;
  check('a nibbled checksum is caught too', (await refused(() => A.unroll(A.refragment(t, 'gzip')), 'crc')).ok);
  const s = g.bytes.slice(); s[s.length - 3] ^= 0x01;
  const rs = await refused(() => A.unroll(A.refragment(s, 'gzip')), 'length');
  check('a nibbled length is caught: the scroll is the wrong length', rs.ok, rs.why);
  const torn = g.bytes.slice(0, 30);
  check('a scroll cut short is torn', (await refused(() => A.unroll(A.refragment(torn, 'gzip')), 'torn')).ok);
}
const nd = await A.nibble(d.bytes, 'deflate-raw');
const rd = await refused(() => A.unroll(A.refragment(nd.bytes, 'deflate-raw')), '?');
check('an economy roll (deflate-raw) has no checksum: a nibble shows only as damage, or slips through', rd.e ? ['torn', 'garbled', 'not-a-scroll'].includes(rd.e.kind) : true, rd.why);
check('the Treaty of Cheese, on the historic shelf, is refused for its broken seal', (await refused(() => A.unroll(A.HISTORIC.find(x => x.expect === 'crc').fragment), 'crc')).ok);

console.log('\nVI. The palace');
const bomb = A.HISTORIC.find(x => x.expect === 'palace');
const rb = await refused(() => A.unroll(bomb.fragment), 'palace');
check('the Endless Decree is refused: longer than the palace', rb.ok && rb.e.message === 'The Archivist refuses to unroll a scroll longer than the palace.', rb.why);
check('the bomb\'s link is small, its contents are not', bomb.fragment.length < 3000 && zlib.gunzipSync(A.fromBase64Url(bomb.fragment.slice(9))).length > 900000, `${bomb.fragment.length} characters`);
check('the Archivist stopped soon after the wall, without unrolling the lot', /still unrolling at [\d,]+ bytes/.test(rb.e.detail) && Number(rb.e.detail.match(/at ([\d,]+) bytes/)[1].replace(/,/g, '')) < 200000, rb.e.detail);
check('a custom cap is honoured', (await refused(() => A.unroll(g.fragment, {cap: 100}), 'palace')).ok);
{
  const just = await A.compress(new Uint8Array(A.PALACE), 'gzip');
  check('exactly a palace long is allowed', (await A.decompress(just, 'gzip')).length === A.PALACE);
  const over = await A.compress(new Uint8Array(A.PALACE + 1), 'gzip');
  check('one byte more is not', (await refused(() => A.decompress(over, 'gzip'), 'palace')).ok);
  const econ = await A.compress(new Uint8Array(5e6), 'deflate-raw');
  check('an economy-roll bomb is refused too', (await refused(() => A.unroll(A.refragment(econ, 'deflate-raw')), 'palace')).ok);
}
check('a link too long to lift is refused before anything is decoded', (await refused(() => A.unroll('scroll=g.' + 'A'.repeat(A.SHELF_LIMIT)), 'heavy')).ok);

console.log('\nVII. Untrusted links');
const evil = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
const se = await A.seal({decree: evil, petitioner: '<b>Bloop</b>', colour: '#000000'});
const ue = await A.unroll(se.fragment);
check('HTML in a decree comes back exactly as text, for textContent', ue.payload.d === evil && ue.payload.p === '<b>Bloop</b>');
const forge = async obj => A.refragment(await A.compress(enc.encode(JSON.stringify(obj)), 'gzip'), 'gzip');
for (const [why, obj] of [
  ['a colour that is not a colour', {v: 1, d: 'x', p: 'Bloop', c: 'red" onload="alert(1)'}],
  ['a colour in url() clothing', {v: 1, d: 'x', p: 'Bloop', c: 'url(#evil)'}],
  ['no decree', {v: 1, d: '   ', p: 'Bloop', c: '#000000'}],
  ['a decree that is not a string', {v: 1, d: {toString: 1}, p: 'Bloop', c: '#000000'}],
  ['an unknown version', {v: 2, d: 'x', p: 'Bloop', c: '#000000'}],
  ['a name too long', {v: 1, d: 'x', p: 'B'.repeat(61), c: '#000000'}],
  ['a decree too long', {v: 1, d: 'x'.repeat(4001), p: 'Bloop', c: '#000000'}],
  ['a date that is not a date', {v: 1, d: 'x', p: 'Bloop', c: '#000000', t: '<script>'}],
  ['an array', [1, 2, 3]],
]) check(`refused: ${why}`, (await refused(async () => A.unroll(await forge(obj)), 'not-a-scroll')).ok);
{
  const extra = await A.unroll(await forge({v: 1, d: 'x', p: 'Bloop', c: '#000000', __proto__x: 1, onclick: 'alert(1)'}));
  check('extra fields are dropped', Object.keys(extra.payload).join() === 'v,d,p,c,t');
  const notJson = A.refragment(await A.compress(enc.encode('<html>hello</html>'), 'gzip'), 'gzip');
  check('writing that is not a decree is not a scroll', (await refused(() => A.unroll(notJson), 'not-a-scroll')).ok);
  const latin = A.refragment(await A.compress(Uint8Array.of(0xff, 0xfe, 0x80), 'gzip'), 'gzip');
  check('bytes that are not UTF-8: the ink has run', (await refused(() => A.unroll(latin), 'garbled')).ok);
  for (const f of ['', '#', '#hello', '#scroll=x.AAAA', '#scroll=g.', '#scroll=g.%3Cscript%3E']) {
    check(`not a scroll: ${JSON.stringify(f)}`, (await refused(() => A.unroll(f), 'not-a-scroll')).ok);
  }
}

console.log('\nVIII. Initials and history');
for (const [name, want] of [['Sir Bartholomew Wigglesworth III', 'SBW'], ['Mom', 'M'], ['the Lord High Exchequer', 'LHE'], ['  ', '?'], ['Émilie du Châtelet', 'ÉC'], ['<b>Bloop</b>', 'BBB'], ['Duke of Soup', 'DS']]) {
  check(`${JSON.stringify(name)} -> ${want}`, A.initials(name) === want, A.initials(name));
}
for (const hd of A.HISTORIC.filter(x => x.expect === 'ok')) {
  const u = await A.unroll(hd.fragment);
  check(`${hd.title} unrolls`, u.payload.d.startsWith(hd.title.toUpperCase()), `${u.payload.p}, ${u.payload.t}`);
}

console.log(`\n${pass} sealed, ${fail} torn. ${fail ? 'The Archivist sends for fresh wax.' : 'Every scroll is in order. The Archivist is pleased.'}`);
process.exit(fail ? 1 : 0);

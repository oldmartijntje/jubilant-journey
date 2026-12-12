// Tests for the Clock Tower's Sick Note: node --test projects/clock-tower-sick-note/test.mjs
// Runs the real extension.js against a pretend `vscode` module, so no editor is needed.
// (The pretend vscode and the unzip are copied from Wick's bloop-code tests.) By Luna (visiting).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import Module, { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build, png, TOWER } from './build.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = fs.readFileSync(path.join(HERE, 'extension/extension.js'), 'utf8');
const PKG = JSON.parse(fs.readFileSync(path.join(HERE, 'extension/package.json'), 'utf8'));

// ---------- a pretend vscode ----------
function fakeVscode(config = {}) {
  const log = { info: [], opened: [], commands: {}, items: [] };
  const item = () => { const it = { text: '', shown: false, show() { this.shown = true; }, hide() { this.shown = false; }, dispose() { this.disposed = true; } }; log.items.push(it); return it; };
  const vscode = {
    StatusBarAlignment: { Left: 1, Right: 2 },
    window: {
      createStatusBarItem: item,
      showInformationMessage: m => { log.info.push(m); },
      showTextDocument: async d => { log.opened.push(d); return d; },
    },
    workspace: {
      getConfiguration: () => ({ get: k => config[k] }),
      openTextDocument: async o => ({ ...o, uri: { scheme: 'untitled', path: 'Untitled-1' } }),
      onDidChangeConfiguration: () => ({ dispose() {} }),
    },
    commands: { registerCommand: (id, fn) => { log.commands[id] = fn; return { dispose() {} }; } },
  };
  return { vscode, log };
}

function load(config) {
  const fake = fakeVscode(config);
  const orig = Module._load;
  Module._load = function (req, ...rest) { return req === 'vscode' ? fake.vscode : orig.call(this, req, ...rest); };
  const file = path.join(HERE, 'extension/extension.js');
  const require = createRequire(import.meta.url);
  delete require.cache[file];
  try { return { ...fake, ext: require(file) }; } finally { Module._load = orig; }
}

const at = (h, m = 0) => new Date(2026, 11, 12, h, m);

// ---------- the one rule ----------
test('the extension never changes a file: no edit or save APIs anywhere in the source', () => {
  for (const banned of [/applyEdit/, /WorkspaceEdit/, /\.edit\(/, /\bTextEdit\b/, /insertSnippet/, /\.save\(/, /saveAll/, /writeFile/, /\bfs\b/, /child_process/, /require\('https?'\)/, /fetch\(/])
    assert.ok(!banned.test(SRC), `extension.js mentions ${banned}`);
  const required = [...SRC.matchAll(/require\('([^']+)'\)/g)].map(m => m[1]);
  assert.deepEqual(required, ['vscode'], 'it only asks for vscode');
});

test('the only documents it opens are untitled', async () => {
  const f = load({});
  const t = f.ext.createTower({ now: () => at(15) });
  await t.readNote(); await t.card();
  assert.equal(f.log.opened.length, 2);
  for (const d of f.log.opened) { assert.equal(d.uri.scheme, 'untitled'); assert.equal(d.language, 'markdown'); }
  t.dispose();
});

// ---------- the fever and the time ----------
test('the fever is worst at three in the afternoon and lowest at three in the morning', () => {
  const { ext } = load({});
  assert.equal(ext.fever(at(15)), 38.8);
  assert.equal(ext.fever(at(3)), 37.4);
  for (let h = 0; h < 24; h++) { const t = ext.fever(at(h)); assert.ok(t >= 37.4 && t <= 38.8, `${h}: ${t}`); }
});

test('the tower is wrong, but never by more than ten minutes', () => {
  const { ext } = load({});
  let wrong = 0;
  for (let m = 0; m < 24 * 60; m += 7) {
    const w = ext.wobble(at(0, m));
    assert.ok(Math.abs(w) <= 10, `wobble ${w}`);
    if (w !== 0) wrong++;
  }
  assert.ok(wrong > 100, 'it is usually a bit wrong');
});

test('with a high fever the tower cannot read its own last digit', () => {
  const { ext } = load({});
  assert.match(ext.towerTime(at(15)), /^\d{1,2}:\d\?$/);
  assert.match(ext.towerTime(at(4)), /^\d{1,2}:\d\d$/);
});

test('the status bar shows the guess and the temperature, and the temperature can be hidden', () => {
  const f = load({});
  const t = f.ext.createTower({ now: () => at(15) });
  assert.match(t.item.text, /^🕰️ ~\d{1,2}:\d\? · 38\.8°$/);
  assert.equal(t.item.shown, true);
  assert.equal(t.item.command, 'clockTower.sickNote');
  t.dispose();
  const g = load({ showTemperature: false });
  const u = g.ext.createTower({ now: () => at(4) });
  assert.match(u.item.text, /^🕰️ ~\d{1,2}:\d\d$/);
  u.dispose();
});

// ---------- the twist: finished by a narrator who is clearly tired ----------
test('the narrator gets sleepier with every paragraph, and is asleep by the end', () => {
  const { ext } = load({});
  const s = 'One, two. Three four five six.';
  assert.equal(ext.tired(s, 0), s);
  assert.equal(ext.tired(s, 1), 'One, *yawn*, two. Three four five six.');
  assert.equal(ext.tired(s, 2), 'one, two... three four five six...');
  assert.equal(ext.tired(s, 3), 'one two three ... the ... zz');
  assert.equal(ext.tired(s, 4), 'zzzzzzz.');
});

test('the tower starts the note; the narrator finishes it, tiredly; the pigeon signs while they sleep', () => {
  const { ext } = load({});
  const note = ext.sickNote(at(15));
  assert.match(note, /I AM UNWELL/);
  assert.match(note, /38\.8 °C/);
  assert.match(note, /Signed, \*BONG\*/);
  assert.ok(note.includes(ext.NARRATOR[0]), 'the narrator starts awake');
  assert.match(note, /\*yawn\*/);
  const narr = note.slice(note.indexOf('---'), note.lastIndexOf('---'));
  assert.ok(narr.trim().endsWith('zzzzzzz.'), 'and ends asleep');
  assert.ok(note.indexOf('zzzzzzz.') < note.indexOf('Dr. P. Coo'), 'the pigeon countersigns after');
  assert.match(note, /while the narrator slept/);
});

test('read it three times and the narrator mentions it, kindly', async () => {
  const f = load({});
  const t = f.ext.createTower({ now: () => at(15) });
  await t.readNote(); await t.readNote(); await t.readNote();
  assert.ok(!/times now/.test(f.log.opened[1].content));
  assert.match(f.log.opened[2].content, /read this to you 3 times now/);
  t.dispose();
});

test('asking the real time gets the tower\'s guess and the narrator\'s yawned answer', () => {
  const f = load({});
  const t = f.ext.createTower({ now: () => at(15, 47) });
  const msg = t.realTime();
  assert.match(msg, /it is really 3:47/);
  assert.match(msg, /\*yawn\*/);
  t.dispose();
});

test('taking the temperature gets a diagnosis from Dr. Coo', () => {
  const f = load({});
  const t = f.ext.createTower({ now: () => at(15) });
  assert.equal(t.temperature(), 38.8);
  assert.match(f.log.info.at(-1), /38\.8 °C\. Dr\. Coo says: coo\. \(That means bed\.\)/);
  t.dispose();
});

// ---------- the chimes ----------
test('on the hour the tower tries to chime, and sneezes; chimes can be turned off', () => {
  let d = at(14, 59);
  const f = load({});
  const t = f.ext.createTower({ now: () => d, random: (() => { let i = 0; return () => [0.1, 0.9, 0.9][i++ % 3]; })() });
  t.tick();
  assert.equal(f.log.info.length, 0);
  d = at(15, 0); t.tick();
  assert.equal(f.log.info.length, 1);
  assert.match(f.log.info[0], /meant to strike 3\. It managed: \(atchoo\) BONG BONG\./);
  t.tick();
  assert.equal(f.log.info.length, 1, 'once an hour');
  t.dispose();
  const g = load({ chimes: false });
  let e = at(9, 59);
  const u = g.ext.createTower({ now: () => e });
  e = at(10, 0); u.tick();
  assert.equal(g.log.info.length, 0);
  u.dispose();
  assert.match(f.ext.chime(0, () => 0.9), /strike 12/);
});

test('the get well card is signed by everybody, with a space left for you', async () => {
  const f = load({});
  const t = f.ext.createTower({ now: () => at(12) });
  await t.card();
  const c = f.log.opened[0].content;
  for (const who of ['Wick', 'Dusty', 'Flutter', 'Sir Bartholomew', 'Atlas', 'Luna', 'Bloop', 'Mayor Mittens', 'Baron Gerald', 'you'])
    assert.ok(c.includes(`**${who}`), who);
  assert.match(c, /HONK/);
  t.dispose();
});

test('activate registers every command in package.json, and dispose stops the clock', () => {
  const f = load({});
  const ctx = { subscriptions: [] };
  const t = f.ext.activate(ctx);
  for (const c of PKG.contributes.commands) assert.equal(typeof f.log.commands[c.command], 'function', c.command);
  ctx.subscriptions.forEach(s => s.dispose());
  assert.equal(t.item.disposed, true);
});

test('package.json is from the museum', () => {
  assert.equal(PKG.publisher, 'sandbox-museum');
  assert.equal(PKG.main, './extension.js');
});

// ---------- the package ----------
function unzip(buf) {
  const out = {};
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let p = buf.readUInt32LE(end + 16);
  for (let i = 0; i < buf.readUInt16LE(end + 10); i++) {
    const nlen = buf.readUInt16LE(p + 28), off = buf.readUInt32LE(p + 42), csize = buf.readUInt32LE(p + 20), crc = buf.readUInt32LE(p + 16);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    const data = zlib.inflateRawSync(buf.subarray(off + 30 + buf.readUInt16LE(off + 26), off + 30 + buf.readUInt16LE(off + 26) + csize));
    assert.equal(zlib.crc32(data), crc, `crc of ${name}`);
    out[name] = data;
    p += 46 + nlen + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return out;
}

test('the hand-zipped .vsix holds the extension, a manifest that agrees with package.json, and is reproducible', () => {
  const { out } = build();
  const first = fs.readFileSync(out);
  const files = unzip(first);
  assert.deepEqual(Object.keys(files).sort(), ['[Content_Types].xml', 'extension.vsixmanifest', 'extension/README.md', 'extension/extension.js', 'extension/icon.png', 'extension/package.json']);
  const man = files['extension.vsixmanifest'].toString();
  assert.match(man, new RegExp(`Id="${PKG.name}" Version="${PKG.version}" Publisher="${PKG.publisher}"`));
  assert.match(man, /Value="\^1\.80\.0"/);
  assert.equal(files['extension/extension.js'].toString(), SRC);
  assert.ok(fs.readFileSync(out).equals(build() && fs.readFileSync(out)), 'two builds, same bytes');
  assert.equal(path.basename(out), `${PKG.name}-${PKG.version}.vsix`);
});

test('the icon is a real 128x128 PNG of the poorly tower', () => {
  const p = png();
  assert.deepEqual([...p.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(p.readUInt32BE(16), 128);
  assert.equal(p.readUInt32BE(20), 128);
  assert.ok(TOWER.every(r => r.length === 16));
  assert.equal(TOWER.length, 16);
  assert.ok(TOWER.join('').includes('r'), 'the thermometer is in');
  assert.ok(TOWER.join('').includes('p'), 'the doctor is in');
});

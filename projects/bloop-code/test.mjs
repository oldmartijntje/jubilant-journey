// Tests for Bloop in Your Editor: node --test projects/bloop-code/test.mjs
// Runs the real extension.js against a pretend `vscode` module, so no editor is needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import Module, { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build, png, BLOOP } from './build.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = fs.readFileSync(path.join(HERE, 'extension/extension.js'), 'utf8');
const PKG = JSON.parse(fs.readFileSync(path.join(HERE, 'extension/package.json'), 'utf8'));

// ---------- a pretend vscode ----------
function fakeVscode(config = {}) {
  const log = { info: [], warn: [], decorations: [], opened: [], commands: {}, items: [] };
  class Position {
    constructor(line, character) { this.line = line; this.character = character; }
    translate(dl = 0, dc = 0) { return new Position(this.line + dl, this.character + dc); }
  }
  class Range { constructor(start, end) { this.start = start; this.end = end; } }
  const item = () => { const it = { text: '', shown: false, show() { this.shown = true; }, hide() { this.shown = false; }, dispose() {} }; log.items.push(it); return it; };
  const vscode = {
    Position, Range,
    StatusBarAlignment: { Left: 1, Right: 2 },
    window: {
      activeTextEditor: undefined,
      createStatusBarItem: item,
      createTextEditorDecorationType: o => ({ o, dispose() {} }),
      showInformationMessage: m => { log.info.push(m); },
      showWarningMessage: m => { log.warn.push(m); },
      showTextDocument: async d => { log.opened.push(d); return d; },
    },
    workspace: {
      getConfiguration: () => ({ get: k => config[k] }),
      openTextDocument: async o => ({ ...o, uri: { scheme: 'untitled', path: 'Untitled-1' } }),
      onDidChangeTextDocument: () => ({ dispose() {} }),
      onDidSaveTextDocument: () => ({ dispose() {} }),
      onDidChangeConfiguration: () => ({ dispose() {} }),
    },
    commands: { registerCommand: (id, fn) => { log.commands[id] = fn; return { dispose() {} }; } },
  };
  return { vscode, log, Position, Range };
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

function editorFor(text, fake) {
  const doc = {
    uri: { scheme: 'file', path: '/home/somebody/thing.js' },
    getText: () => text,
    positionAt: i => { const before = text.slice(0, i).split('\n'); return new fake.Position(before.length - 1, before.at(-1).length); },
  };
  return { document: doc, setDecorations: (t, r) => fake.log.decorations.push(r.length) };
}
const typed = (doc, fake, s, line = 0, ch = 5) => ({ document: doc, contentChanges: [{ text: s, range: { start: new fake.Position(line, ch) } }] });

// ---------- the one rule ----------
test('Bloop never changes a file: no edit APIs anywhere in the source', () => {
  for (const banned of [/applyEdit/, /WorkspaceEdit/, /\.edit\(/, /\bTextEdit\b/, /insertSnippet/, /\.save\(/, /saveAll/, /writeFile/, /\bfs\b/, /child_process/])
    assert.ok(!banned.test(SRC), `extension.js mentions ${banned}`);
});

test('the porch is only ever asked for /api/curfew, never the secret', () => {
  assert.ok(SRC.includes("'http://localhost:7433/api/curfew'"));
  const paths = SRC.match(/\/api\/[\w/]*/g);
  assert.deepEqual([...new Set(paths)], ['/api/curfew']);
  assert.ok(!/secret|peek/i.test(SRC));
});

// ---------- behaviour ----------
test('typing a semicolon fills the belly and nibbles it', () => {
  const f = load({});
  const b = f.ext.createBloop({ now: () => 0, random: () => 0 });
  const ed = editorFor('let a = 1', f); f.vscode.window.activeTextEditor = ed;
  b.onChange(typed(ed.document, f, ';'));
  assert.equal(b.st.belly, 1);
  assert.equal(b.st.eaten, 1);
  assert.deepEqual(f.log.decorations, [1]);
  assert.match(b.item.text, /👾 ●/);
  assert.match(b.st.diary[0].where, /thing\.js:1/);
  b.dispose();
});

test('a paste full of semicolons is not a meal', () => {
  const f = load({});
  const b = f.ext.createBloop({ now: () => 0 });
  const ed = editorFor('', f); f.vscode.window.activeTextEditor = ed;
  b.onChange(typed(ed.document, f, 'a; b; c; d;'));
  assert.equal(b.st.eaten, 0);
  b.dispose();
});

test('thirteen semicolons and Bloop naps; semicolons typed during the nap are safe', () => {
  let t = 0;
  const f = load({});
  const b = f.ext.createBloop({ now: () => t, random: () => 0 });
  const ed = editorFor('', f); f.vscode.window.activeTextEditor = ed;
  for (let i = 0; i < 13; i++) b.onChange(typed(ed.document, f, ';'));
  assert.equal(b.item.text, '💤 Bloop');
  assert.ok(f.log.info.some(m => /nap/.test(m) && /unchanged/.test(m)));
  b.onChange(typed(ed.document, f, ';'));
  assert.equal(b.st.eaten, 13);
  t = 61_000; b.render();
  assert.match(b.item.text, /^👾/);
  b.onChange(typed(ed.document, f, ';'));
  assert.equal(b.st.eaten, 14);
  b.dispose();
});

test('fullAfter and nibbles settings are respected', () => {
  const f = load({ fullAfter: 2, nibbles: true });
  const b = f.ext.createBloop({ now: () => 0 });
  const ed = editorFor('', f); f.vscode.window.activeTextEditor = ed;
  b.onChange(typed(ed.document, f, ';')); b.onChange(typed(ed.document, f, ';'));
  assert.equal(b.item.text, '💤 Bloop');
  b.dispose();
  const g = load({ nibbles: false });
  const c = g.ext.createBloop({ now: () => 0 });
  c.onChange(typed(editorFor('', g).document, g, ';'));
  assert.equal(c.st.eaten, 0);
  c.dispose();
});

test('the raid counts real semicolons and leaves strings and comments alone', () => {
  assert.equal(load({}).ext.countSemicolons('a; b; "x;y"; // z;\nc;'), 4);
  const f = load({});
  const b = f.ext.createBloop({ now: () => 0 });
  f.vscode.window.activeTextEditor = editorFor('a;\nb;\nc;', f);
  assert.equal(b.raid(), 3);
  assert.match(f.log.info.at(-1), /found 3 semicolons in thing\.js/);
  f.vscode.window.activeTextEditor = editorFor('print("python")', f);
  b.raid();
  assert.match(f.log.info.at(-1), /no semicolons at all/);
  b.dispose();
});

test('Baron Gerald reads TODOs, at most once every ten minutes, and can be turned off', () => {
  let t = 0;
  const f = load({});
  const b = f.ext.createBloop({ now: () => t, random: () => 0 });
  const doc = { getText: () => '// TODO: feed the goose' };
  b.onSave(doc); b.onSave(doc);
  assert.equal(f.log.warn.length, 1);
  t = 11 * 60_000; b.onSave(doc);
  assert.equal(f.log.warn.length, 2);
  b.onSave({ getText: () => 'all done' }); t *= 3; b.onSave({ getText: () => 'TODOS are fine' });
  assert.equal(f.log.warn.length, 2);
  b.dispose();
  const g = load({ gerald: false });
  const c = g.ext.createBloop({ now: () => 0, random: () => 0 });
  c.onSave(doc);
  assert.equal(g.log.warn.length, 0);
  c.dispose();
});

test('the diary opens as an untitled markdown tab and lists what was eaten', async () => {
  const f = load({});
  const b = f.ext.createBloop({ now: () => 0, random: () => 0 });
  assert.match(b.diaryText(), /nobody typed a single semicolon/);
  b.feed();
  await b.diary();
  const d = f.log.opened[0];
  assert.equal(d.language, 'markdown');
  assert.equal(d.uri.scheme, 'untitled');
  assert.match(d.content, /one semicolon at `your hand`\. crunchy\./);
  b.dispose();
});

test('the lantern shows only when the porch light is on, and hides when the porch is away', async () => {
  const f = load({});
  const b = f.ext.createBloop({ now: () => 0, httpGet: async () => ({ on: true }) });
  await b.pollPorch();
  assert.equal(b.lantern.shown, true);
  await b.pollPorch(async () => ({ on: false }));
  assert.equal(b.lantern.shown, false);
  await b.pollPorch(async () => { throw new Error('ECONNREFUSED'); });
  assert.equal(b.lantern.shown, false);
  b.dispose();
  const g = load({ porchLight: false });
  const c = g.ext.createBloop({ now: () => 0 });
  await c.pollPorch(async () => ({ on: true }));
  assert.equal(c.lantern.shown, false);
  c.dispose();
});

test('activate registers every command in package.json', () => {
  const f = load({});
  const ctx = { subscriptions: [] };
  const b = f.ext.activate(ctx);
  for (const c of PKG.contributes.commands) assert.equal(typeof f.log.commands[c.command], 'function', c.command);
  ctx.subscriptions.forEach(s => s.dispose());
  b.dispose();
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

test('the icon is a real 128x128 PNG of Bloop', () => {
  const p = png();
  assert.deepEqual([...p.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(p.readUInt32BE(16), 128);
  assert.equal(p.readUInt32BE(20), 128);
  assert.ok(BLOOP.every(r => r.length === 16));
  assert.ok(BLOOP.join('').includes('w'), 'Bloop has teeth');
});

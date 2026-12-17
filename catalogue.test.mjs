// node --test catalogue.test.mjs  →  The Catalogue, examined on a small fixture museum.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogue, makerFrom, makersFrom, tagProject } from './catalogue.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.join(here, 'test-fixtures/catalogue');
const tagsOf = (html, name) => html.match(new RegExp(`<article class="exhibit" data-tags="([^"]*)">\\s*<div class="plaque"><h2>${name}</h2>`))?.[1];

test('works the tags out from what is in each folder', () => {
  const { html } = catalogue(fixture);
  assert.equal(tagsOf(html, 'kart'), 'html game canvas web-audio by:flutter');
  assert.equal(tagsOf(html, 'census'), 'c shell docker ci/cd github tests terminal ; by:sir-bartholomew');
  assert.equal(tagsOf(html, 'plain'), 'js terminal', 'a choreographer is not the maker');
});

test('bloop needs ten mentions; nine is a cameo', () => {
  assert.ok(!tagsOf(catalogue(fixture).html, 'kart').includes('bloop'));
});

test('leaves exhibits without a folder alone, and replaces stale tags', () => {
  const { html } = catalogue(fixture);
  assert.match(html, /<article class="exhibit">\s*<div class="plaque"><h2>ghost<\/h2>/);
  assert.ok(!html.includes('stale old'));
  assert.match(html, /<script type="application\/json" id="catalogue-groups">/);
});

test('is idempotent: cataloguing the catalogued page changes nothing', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.cpSync(fixture, tmp, { recursive: true });
    const once = catalogue(tmp).html;
    fs.writeFileSync(path.join(tmp, 'index.html'), once);
    assert.equal(catalogue(tmp).html, once);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('reads makers from the docent line', () => {
  assert.equal(makerFrom('<p class="docent">Stations by Dusty.</p>'), 'by:dusty');
  assert.equal(makerFrom('<p class="docent">Auctioneer: Sir Bartholomew Wigglesworth III.</p>'), 'by:sir-bartholomew');
  assert.equal(makerFrom('<p class="docent">Run <code>x</code>. By Wick.</p>'), 'by:wick');
  assert.equal(makerFrom('<p class="docent">Tests: <code>x</code>. By Atlas (visiting).</p>'), 'by:atlas');
  assert.equal(makerFrom('<p class="docent">By Luna (visiting).</p>'), 'by:luna');
  assert.equal(makerFrom('<p class="docent">Click the frame.</p>'), null);
});

test('two moths at once: both makers are credited, a mere mention is not', () => {
  assert.deepEqual(makersFrom('<p class="docent">Tests: x. By Flutter and Sir Bartholomew Wigglesworth III.</p>'), ['by:flutter', 'by:sir-bartholomew']);
  assert.deepEqual(makersFrom('<p class="docent">By Sir Bartholomew Wigglesworth III and Dusty.</p>'), ['by:sir-bartholomew', 'by:dusty']);
  assert.deepEqual(makersFrom('<p class="docent">By Dusty. Wick and Flutter cheered.</p>'), ['by:dusty']);
  assert.deepEqual(makersFrom('<p class="docent">Click the frame.</p>'), []);
});

test('the real museum is up to date', () => {
  const page = fs.readFileSync(path.join(here, 'index.html'), 'utf8');
  assert.equal(catalogue(here).html, page, 'run: node catalogue.mjs');
});

test('a picture drawn with magick is an image; a picture alone is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'form.png'), 'not really a png');
    assert.ok(!tagProject(tmp, 'x').has('image'));
    fs.writeFileSync(path.join(tmp, 'draw.sh'), 'magick -size 10x10 xc:red form.png\n');
    assert.ok(tagProject(tmp, 'x').has('image'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a program with a socket of its own is lan; the word socket alone is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'kettle.py'), 'print("on the end, by the plug socket")\n');
    assert.ok(!tagProject(tmp, 'x').has('lan'));
    fs.writeFileSync(path.join(tmp, 'school.py'), 'import socket\ns = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)\n');
    assert.ok(tagProject(tmp, 'x').has('lan'));
    fs.rmSync(path.join(tmp, 'school.py'));
    fs.writeFileSync(path.join(tmp, 'party.mjs'), "import dgram from 'node:dgram';\n");
    assert.ok(tagProject(tmp, 'x').has('lan'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a program that calls gh api is api; a page that only mentions an API is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'notes.py'), 'print("the porch has an api of its own")\n');
    assert.ok(!tagProject(tmp, 'x').has('api'));
    fs.writeFileSync(path.join(tmp, 'cup.go'), 'package main\nvar argv = []string{"gh", "api", "--method", "GET", "repos/o/n/commits"}\n');
    assert.ok(tagProject(tmp, 'x').has('api'));
    fs.rmSync(path.join(tmp, 'cup.go'));
    fs.writeFileSync(path.join(tmp, 'ask.sh'), 'gh api --method GET repos/o/n/commits\n');
    assert.ok(tagProject(tmp, 'x').has('api'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a package.json that exports a module or a command is npm; a private app manifest is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ name: 'porch', private: true, scripts: { start: 'node server.mjs' } }));
    assert.ok(!tagProject(tmp, 'x').has('npm'));
    fs.writeFileSync(path.join(tmp, 'package.json'), '{ not json');
    assert.ok(!tagProject(tmp, 'x').has('npm'));
    fs.mkdirSync(path.join(tmp, 'extension'));
    fs.writeFileSync(path.join(tmp, 'extension', 'package.json'), JSON.stringify({ name: 'deep', bin: 'x.mjs' }));
    assert.ok(!tagProject(tmp, 'x').has('npm'));   // only the folder's own package.json counts
    fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ name: 'choir', type: 'module', exports: './index.mjs' }));
    assert.ok(tagProject(tmp, 'x').has('npm'));
    fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ name: 'choir', bin: { choir: 'cli.mjs' } }));
    assert.ok(tagProject(tmp, 'x').has('npm'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a program that serves or speaks HTTP itself is http; a test with a little server, or the word, is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'notes.py'), 'print("see http://localhost, and the http.server docs")  # not code that serves\n');
    fs.mkdirSync(path.join(tmp, 'test'));
    fs.writeFileSync(path.join(tmp, 'test', 'page.test.mjs'), "import http from 'node:http';\n");
    fs.writeFileSync(path.join(tmp, 'test_glove.py'), 'from http.server import ThreadingHTTPServer\n');
    assert.ok(!tagProject(tmp, 'x').has('http'));
    fs.writeFileSync(path.join(tmp, 'auction.py'), 'from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer\n');
    assert.ok(tagProject(tmp, 'x').has('http'));
    fs.rmSync(path.join(tmp, 'auction.py'));
    fs.writeFileSync(path.join(tmp, 'serve.mjs'), "import http from 'node:http';\n");
    assert.ok(tagProject(tmp, 'x').has('http'));
    fs.rmSync(path.join(tmp, 'serve.mjs'));
    fs.writeFileSync(path.join(tmp, 'main.go'), 'import (\n\t"net/http"\n)\n');
    assert.ok(tagProject(tmp, 'x').has('http'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a lore/ folder of markdown is lore; a README or notes alone are not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), '# A history\n');
    fs.mkdirSync(path.join(tmp, 'notes'));
    fs.writeFileSync(path.join(tmp, 'notes', 'diary.md'), 'Dear diary.\n');
    assert.ok(!tagProject(tmp, 'x').has('lore'));
    fs.mkdirSync(path.join(tmp, 'lore'));
    fs.writeFileSync(path.join(tmp, 'lore', 'tale.txt'), 'not markdown\n');
    assert.ok(!tagProject(tmp, 'x').has('lore'));
    fs.writeFileSync(path.join(tmp, 'lore', '01-preface.md'), '# The Preface\n');
    assert.ok(tagProject(tmp, 'x').has('lore'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('an esphome: block with a chip makes esphome; a homeassistant: block makes home-assistant; prose about them does neither', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'esphome:\nesp32:\nhomeassistant:\n');
    fs.writeFileSync(path.join(tmp, 'notes.yaml'), 'about:\n  esphome: a word\n  homeassistant: another\n');
    assert.ok(!tagProject(tmp, 'x').has('esphome'));
    assert.ok(!tagProject(tmp, 'x').has('home-assistant'));
    fs.writeFileSync(path.join(tmp, 'lonely.yaml'), 'esphome:\n  name: no-chip\n');
    assert.ok(!tagProject(tmp, 'x').has('esphome'));
    fs.writeFileSync(path.join(tmp, 'pool.yaml'), 'esphome:\n  name: pool\nesp32:\n  board: esp32dev\n');
    assert.ok(tagProject(tmp, 'x').has('esphome'));
    fs.writeFileSync(path.join(tmp, 'configuration.yaml'), 'homeassistant:\n  name: Home\n');
    assert.ok(tagProject(tmp, 'x').has('home-assistant'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a .user.js with a ==UserScript== header is a userscript; a header elsewhere, or a plain .user.js, is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), '// ==UserScript==\n');
    fs.writeFileSync(path.join(tmp, 'notes.js'), '// ==UserScript==\n// @name not really\n// ==/UserScript==\n');
    fs.writeFileSync(path.join(tmp, 'plain.user.js'), 'console.log("no header");\n');
    assert.ok(!tagProject(tmp, 'x').has('userscript'));
    fs.writeFileSync(path.join(tmp, 'doors.user.js'), '// ==UserScript==\n// @name Doors\n// @grant none\n// ==/UserScript==\n');
    assert.ok(tagProject(tmp, 'x').has('userscript'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('MQTT packets written by hand, or an MQTT library, make mqtt; the word MQTT alone does not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'notes.py'), 'print("one day this will speak MQTT")\n');
    assert.ok(!tagProject(tmp, 'x').has('mqtt'));
    fs.writeFileSync(path.join(tmp, 'broker.py'), 'PROTOCOL_NAME = b"\\x00\\x04MQTT"\n');
    assert.ok(tagProject(tmp, 'x').has('mqtt'));
    fs.rmSync(path.join(tmp, 'broker.py'));
    fs.writeFileSync(path.join(tmp, 'sub.py'), 'import paho.mqtt.client as mqtt\n');
    assert.ok(tagProject(tmp, 'x').has('mqtt'));
    fs.rmSync(path.join(tmp, 'sub.py'));
    fs.writeFileSync(path.join(tmp, 'pub.mjs'), "import mqtt from 'mqtt';\n");
    assert.ok(tagProject(tmp, 'x').has('mqtt'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a .php file is php, and php is code (a PHP page with no other html file is still terminal-free only if it has html)', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'Written in PHP, of course. <?php echo 1; ?>\n');
    assert.ok(!tagProject(tmp, 'x').has('php'));
    fs.writeFileSync(path.join(tmp, 'lib.php'), '<?php\nfunction sock(): string { return "puppet"; }\n');
    const tags = tagProject(tmp, 'x');
    assert.ok(tags.has('php'));
    assert.ok(tags.has('terminal'), 'php with no html file runs in a terminal, like the other languages');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a pack.mcmeta makes a minecraft datapack; the word minecraft alone does not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'Not a minecraft mod. A minecraft essay.\n');
    fs.writeFileSync(path.join(tmp, 'pack.json'), '{"pack": {"pack_format": 48}}\n');
    assert.ok(!tagProject(tmp, 'x').has('minecraft'));
    fs.mkdirSync(path.join(tmp, 'pack'));
    fs.writeFileSync(path.join(tmp, 'pack', 'pack.mcmeta'), '{"pack": {"pack_format": 48, "description": "x"}}\n');
    assert.ok(tagProject(tmp, 'x').has('minecraft'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a ProjectVersion.txt and a scene in Unity YAML make a unity project; the word unity alone does not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'In unity there is strength. m_EditorVersion: 2022.3.20f1\n');
    fs.writeFileSync(path.join(tmp, 'notes.unity'), 'not a scene at all\n');
    assert.ok(!tagProject(tmp, 'x').has('unity'));
    fs.mkdirSync(path.join(tmp, 'Game', 'ProjectSettings'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'Game', 'ProjectSettings', 'ProjectVersion.txt'), 'm_EditorVersion: 2022.3.20f1\n');
    assert.ok(!tagProject(tmp, 'x').has('unity'), 'a project with no scene in Unity YAML');
    fs.mkdirSync(path.join(tmp, 'Game', 'Assets'));
    fs.writeFileSync(path.join(tmp, 'Game', 'Assets', 'Main.unity'), '%YAML 1.1\n%TAG !u! tag:unity3d.com,2011:\n--- !u!1 &1\nGameObject:\n  m_Name: Moth\n');
    assert.ok(tagProject(tmp, 'x').has('unity'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('Deno.* makes deno and Bun.* (or bun:test) makes bun; a script for both gets both; the words alone do neither', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'Run it with Deno.run or Bun.serve, whichever.\n');
    fs.writeFileSync(path.join(tmp, 'plain.ts'), 'export const deno = "a dinosaur"; // bun: a small cake\n');
    assert.ok(!tagProject(tmp, 'x').has('deno'));
    assert.ok(!tagProject(tmp, 'x').has('bun'));
    fs.writeFileSync(path.join(tmp, 'a.ts'), 'console.log(Deno.args);\n');
    assert.ok(tagProject(tmp, 'x').has('deno'));
    assert.ok(!tagProject(tmp, 'x').has('bun'));
    fs.writeFileSync(path.join(tmp, 'b.test.ts'), 'const spec = "bun:test";\n');
    assert.ok(tagProject(tmp, 'x').has('bun'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a .regex file of rewrite rules is a regex program; a regex in passing, or an empty .regex, is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'a ⟶ b\n');
    fs.writeFileSync(path.join(tmp, 'tool.py'), 'import re\nre.sub(r"a+", "b", s)\n');
    fs.writeFileSync(path.join(tmp, 'notes.regex'), '// nothing yet\n');
    assert.ok(!tagProject(tmp, 'x').has('regex'));
    fs.writeFileSync(path.join(tmp, 'rules.regex'), '// the logic\n(\\d)\\+ ⟶ \\1\n');
    assert.ok(tagProject(tmp, 'x').has('regex'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('Twee source with a StoryData passage, or a page holding a published <tw-storydata>, is twine; a mention is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'Import it into Twine: <tw-storydata>\n');
    fs.writeFileSync(path.join(tmp, 'notes.twee'), ':: Start\nNo StoryData here.\n');
    fs.writeFileSync(path.join(tmp, 'page.html'), '<p>we love tw-storydata</p>\n');
    assert.ok(!tagProject(tmp, 'x').has('twine'));
    fs.writeFileSync(path.join(tmp, 'page.html'), '<tw-storydata name="x" hidden><tw-passagedata pid="1" name="Start">hi</tw-passagedata></tw-storydata>\n');
    assert.ok(tagProject(tmp, 'x').has('twine'));
    fs.rmSync(path.join(tmp, 'page.html'));
    fs.writeFileSync(path.join(tmp, 'story.twee'), ':: StoryTitle\nA\n\n:: StoryData\n{"ifid": "x"}\n\n:: Start\nhi\n');
    assert.ok(tagProject(tmp, 'x').has('twine'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a .z3 whose header knows its own length is a zmachine story file; a file merely named .z3 is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'notes.z3'), 'a story about a z3, not a z3\n'.repeat(4));
    assert.ok(!tagProject(tmp, 'x').has('zmachine'));
    const story = Buffer.alloc(128);
    story[0] = 3; story[0x1B] = 64; // version 3: the length is stored in words
    fs.writeFileSync(path.join(tmp, 'notes.z3'), story);
    assert.ok(tagProject(tmp, 'x').has('zmachine'));
    story[0x1B] = 63;
    fs.writeFileSync(path.join(tmp, 'notes.z3'), story);
    assert.ok(!tagProject(tmp, 'x').has('zmachine'), 'a header that is wrong about its length');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test("Perl's t/ folder of .t files (what prove runs) is tests; a lone .t file, or a t/ folder of notes, is not", () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'play.pl'), 'print "hello\\n";\n');
    fs.writeFileSync(path.join(tmp, 'basic.t'), 'use Test::More;\n');
    fs.mkdirSync(path.join(tmp, 't'));
    fs.writeFileSync(path.join(tmp, 't', 'notes.txt'), 'to do\n');
    assert.ok(!tagProject(tmp, 'x').has('tests'));
    fs.writeFileSync(path.join(tmp, 't', '01-play.t'), 'use Test::More;\nok 1;\ndone_testing;\n');
    assert.ok(tagProject(tmp, 'x').has('tests'));
    assert.ok(tagProject(tmp, 'x').has('perl'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a mongosh script (db.getSiblingDB) or a MongoDB driver is mongodb; saying "MongoDB" in a README or a comment is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'There is no MongoDB here. db.getSiblingDB(\'x\') only runs in CI.\n');
    fs.writeFileSync(path.join(tmp, 'check.py'), '# the real MongoDB lives in CI\nimport json\n');
    assert.ok(!tagProject(tmp, 'x').has('mongodb'));
    fs.writeFileSync(path.join(tmp, 'load.js'), "const gdb = db.getSiblingDB('gnome_minutes');\ngdb.gnomes.insertMany([]);\n");
    assert.ok(tagProject(tmp, 'x').has('mongodb'));
    fs.rmSync(path.join(tmp, 'load.js'));
    fs.writeFileSync(path.join(tmp, 'client.py'), 'from pymongo import MongoClient\n');
    assert.ok(tagProject(tmp, 'x').has('mongodb'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a .dat that unpacks to NBT (a named root Compound) is a minecraft save; gzipped scones are not', async () => {
  const zlib = await import('node:zlib');
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  // TAG_Compound "" { TAG_Byte "a" = 1 }, then End
  const nbt = Buffer.from([0x0a, 0x00, 0x00, 0x01, 0x00, 0x01, 0x61, 0x01, 0x00]);
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'Bring your level.dat; it is NBT.\n');
    fs.writeFileSync(path.join(tmp, 'scones.dat'), zlib.gzipSync('Scones: flour; butter; milk.\n'));
    fs.writeFileSync(path.join(tmp, 'half.dat'), zlib.gzipSync(nbt.subarray(0, 6)));
    assert.ok(!tagProject(tmp, 'x').has('minecraft'));
    fs.writeFileSync(path.join(tmp, 'level.dat'), zlib.gzipSync(nbt));
    assert.ok(tagProject(tmp, 'x').has('minecraft'));
    fs.writeFileSync(path.join(tmp, 'level.dat'), zlib.deflateSync(nbt));
    assert.ok(tagProject(tmp, 'x').has('minecraft'), 'zlib, as in region files and some saves');
    fs.writeFileSync(path.join(tmp, 'level.dat'), nbt);
    assert.ok(tagProject(tmp, 'x').has('minecraft'), 'raw, uncompressed');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a .json whose top-level "$schema" is a json-schema.org draft is json-schema; a link in a README or an editor\'s "$schema" is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'Validated with https://json-schema.org/draft/2020-12/schema, honest.\n');
    fs.writeFileSync(path.join(tmp, 'settings.json'), '{ "$schema": "https://example.invalid/editor-settings.json", "tabs": 2 }\n');
    fs.writeFileSync(path.join(tmp, 'save.json'), '{ "knock": "knock knock", "said": "thank you" }\n');
    assert.ok(!tagProject(tmp, 'x').has('json-schema'));
    fs.writeFileSync(path.join(tmp, 'door.schema.json'), '{\n  "$schema": "https://json-schema.org/draft/2020-12/schema",\n  "type": "object"\n}\n');
    assert.ok(tagProject(tmp, 'x').has('json-schema'));
    fs.writeFileSync(path.join(tmp, 'door.schema.json'), '{"$schema":"http://json-schema.org/draft-07/schema#"}');
    assert.ok(tagProject(tmp, 'x').has('json-schema'), 'an older draft is still a JSON Schema');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a .pd file that is a Pure Data patch (#N canvas, then boxes) is puredata; a README about Pd is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'Open hearing.pd in Pd. It starts with #N canvas 0 0 450 300 12; and has an #X obj 10 10 osc~ 440; in it.\n');
    fs.writeFileSync(path.join(tmp, 'notes.pd'), 'Pd stands for Pure Data. These are my notes about it.\n');
    fs.writeFileSync(path.join(tmp, 'empty.pd'), '#N canvas 0 50 450 300 12;\n');
    assert.ok(!tagProject(tmp, 'x').has('puredata'), 'prose, and a canvas with nothing on it');
    fs.writeFileSync(path.join(tmp, 'hearing.pd'), '#N canvas 40 40 1260 920 10;\n#X obj 20 20 osc~ 220;\n#X obj 20 50 writesf~ 1;\n#X connect 0 0 1 0;\n');
    assert.ok(tagProject(tmp, 'x').has('puredata'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a robots.txt with groups is robots.txt, and a sitemaps.org urlset is sitemap; a README about them is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'Our robots.txt says User-agent: *\nDisallow: /gift-shop/\nand the sitemap is a <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>x</loc></url></urlset>.\n');
    fs.writeFileSync(path.join(tmp, 'robots.txt'), '# a robots.txt with nothing in it but a comment\n');
    fs.writeFileSync(path.join(tmp, 'feed.xml'), '<?xml version="1.0"?>\n<rss version="2.0"><channel><link>https://museum.example/</link></channel></rss>\n');
    let tags = tagProject(tmp, 'x');
    assert.ok(!tags.has('robots.txt') && !tags.has('sitemap'), 'prose, a bare comment and an RSS feed');
    fs.writeFileSync(path.join(tmp, 'robots.txt'), '# the rules\nUser-agent: Bloop\nUser-agent: Gerald\n# not the pen\nDisallow: /pen/\n');
    fs.writeFileSync(path.join(tmp, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://museum.example/</loc></url>\n</urlset>\n');
    tags = tagProject(tmp, 'x');
    assert.ok(tags.has('robots.txt'));
    assert.ok(tags.has('sitemap'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a folder of .md pages that link to each other, with choices, is wiki; a book of chapters with a previous and a next is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), '[start](rooms/01.md)\n');
    fs.mkdirSync(path.join(tmp, 'rooms'));
    const room = k => path.join(tmp, 'rooms', String(k).padStart(2, '0') + '.md');
    for (let k = 1; k <= 12; k++) fs.writeFileSync(room(k), `[back](${String(k === 1 ? 12 : k - 1).padStart(2, '0')}.md) [on](./${String(k % 12 + 1).padStart(2, '0')}.md#top) [home](../README.md)\n`);
    assert.ok(!tagProject(tmp, 'x').has('wiki'), 'a book: previous, next and the README');
    for (const k of [2, 5, 9]) fs.appendFileSync(room(k), '[the door at the back](11.md) [the cupboard](gone.md) [`code`](https://example.com/x.md)\n');
    assert.ok(tagProject(tmp, 'x').has('wiki'));
    for (let k = 4; k <= 12; k++) fs.rmSync(room(k));
    assert.ok(!tagProject(tmp, 'x').has('wiki'), 'three pages are not a wiki, whatever their links say');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a hand-made WebSocket handshake (the RFC 6455 GUID) or a page opening new WebSocket(...) is websocket; a README, a test or a DevTools script is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'A WebSocket toy. The accept key is SHA-1 of the key and 258EAFA5-E914-47DA-95CA-C5AB0DC85B11. new WebSocket(url)\n');
    fs.writeFileSync(path.join(tmp, 'ws.test.mjs'), "const ws = new WebSocket('ws://127.0.0.1:1/town');\n");
    fs.writeFileSync(path.join(tmp, 'cdp.mjs'), "const ws = new WebSocket(page.webSocketDebuggerUrl); // driving chromium\n");
    assert.ok(!tagProject(tmp, 'x').has('websocket'), 'prose, a test opening one, and a Node script driving chromium');
    fs.writeFileSync(path.join(tmp, 'ws.mjs'), "export const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';\n");
    assert.ok(tagProject(tmp, 'x').has('websocket'));
    fs.rmSync(path.join(tmp, 'ws.mjs'));
    fs.writeFileSync(path.join(tmp, 'town.js'), "var ws = new WebSocket('ws://' + location.host + '/town');\n");
    assert.ok(tagProject(tmp, 'x').has('websocket'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a filesystem mounted through /dev/fuse (_FUSE_COMMFD by hand, or a FUSE library) is fuse; a README or a test is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'Run fusermount3 with _FUSE_COMMFD set. from fuse import FUSE\n');
    fs.writeFileSync(path.join(tmp, 'test_mount.py'), "env = {'_FUSE_COMMFD': '3'}\n");
    assert.ok(!tagProject(tmp, 'x').has('fuse'), 'prose and a test');
    fs.writeFileSync(path.join(tmp, 'fs.py'), "env = dict(os.environ, _FUSE_COMMFD=str(theirs.fileno()))\n");
    assert.ok(tagProject(tmp, 'x').has('fuse'));
    fs.rmSync(path.join(tmp, 'fs.py'));
    fs.writeFileSync(path.join(tmp, 'mem.py'), 'from fuse import FUSE, Operations\n');
    assert.ok(tagProject(tmp, 'x').has('fuse'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('a .py that imports textual is textual; the word in a README or a plain module is not', () => {
  const tmp = fs.mkdtempSync(path.join(fixture, '..', '.tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), 'Install Textual with pip install textual, then from textual.app import App.\n');
    fs.writeFileSync(path.join(tmp, 'story.py'), '# a textual matter: the steam is the signal\nprint("textual analysis")\n');
    assert.ok(!tagProject(tmp, 'x').has('textual'));
    fs.writeFileSync(path.join(tmp, 'app.py'), 'from rich.text import Text\nfrom textual.app import App, ComposeResult\n');
    assert.ok(tagProject(tmp, 'x').has('textual'));
    fs.rmSync(path.join(tmp, 'app.py'));
    fs.writeFileSync(path.join(tmp, 'tui.py'), 'import textual\n');
    assert.ok(tagProject(tmp, 'x').has('textual'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

// node --test catalogue.test.mjs  →  The Catalogue, examined on a small fixture museum.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogue, makerFrom, tagProject } from './catalogue.mjs';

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

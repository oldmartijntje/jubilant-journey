// node --test projects/pond-gazette/   The Pond Gazette's paper, loaded straight from the userscript.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { inspectHtml, markFor } from '../a11y-inspectorate/inspect.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const museum = path.resolve(here, '../..');
const require = createRequire(import.meta.url);
const G = require('./pond-gazette.user.js');
const source = fs.readFileSync(path.join(here, 'pond-gazette.user.js'), 'utf8');

const words = html => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, ' ').replace(/&(quot|#39|amp|lt|gt);/g, ' ');
const allReturned = () => { let s = G.blank(); for (const i of G.ITEMS) s = G.handIn(G.pickUp(s, i.id)); return s; };
const states = () => { const out = [G.blank()]; let s = G.blank(); for (const i of G.ITEMS) { out.push(s = G.pickUp(s, i.id)); out.push(s = G.handIn(s)); } return out; };

test('the userscript header is a proper one, with the museum\'s own @match lines and nothing remote', () => {
  const head = source.match(/^\/\/ ==UserScript==\n([\s\S]*?)\n\/\/ ==\/UserScript==/);
  assert.ok(head, 'header block');
  const keys = [...head[1].matchAll(/^\/\/ @(\S+)\s+(.*)$/gm)].map(m => [m[1], m[2].trim()]);
  const all = k => keys.filter(([n]) => n === k).map(([, v]) => v);
  for (const k of ['name', 'namespace', 'version', 'description', 'run-at', 'noframes']) assert.ok(all(k).length <= 1 && (k === 'noframes' || all(k).length === 1), k);
  assert.match(all('version')[0], /^\d+\.\d+\.\d+$/);
  assert.deepEqual(all('grant'), ['GM_getValue', 'GM_setValue', 'GM_registerMenuCommand']);
  const doors = fs.readFileSync(path.join(museum, 'projects/too-many-doors/too-many-doors.user.js'), 'utf8');
  const theirs = [...doors.matchAll(/^\/\/ @match\s+(.*)$/gm)].map(m => m[1].trim());
  assert.deepEqual(all('match'), theirs, 'the very same @match lines as Too Many Doors');
  for (const k of ['require', 'resource', 'connect', 'include']) assert.deepEqual(all(k), [], `no @${k}`);
});

test('it never sends anything anywhere', () => {
  for (const bad of [/\bfetch\s*\(/, /XMLHttpRequest/, /sendBeacon/, /WebSocket/, /GM_xmlhttpRequest/, /GM_download/, /document\.cookie/,
    /\beval\s*\(/, /new Function\b/, /<script/i, /\bimport\s*\(/, /navigator\.clipboard/]) {
    assert.doesNotMatch(source, bad);
  }
});

test('it only delivers to museum pages: the front page or a /projects/<name>/ page', () => {
  assert.equal(G.pageOf('/jubilant-journey/', true), '');
  assert.equal(G.pageOf('/jubilant-journey/index.html', true), '');
  assert.equal(G.pageOf('/jubilant-journey/projects/reading-room/', false), 'reading-room');
  assert.equal(G.pageOf('/x/projects/reading-room/index.html', false), 'reading-room');
  assert.equal(G.pageOf('/home/someone/Downloads/recipe.html', false), null, 'a stray local file is left alone');
  assert.equal(G.pageOf('/x/projects/reading-room/notes/other.html', false), null);
});

test('it finds the museum\'s front door from any page', () => {
  assert.equal(G.rootOf('https://example.test/m/projects/lighthouse/index.html#x'), 'https://example.test/m/');
  assert.equal(G.rootOf('file:///a/b/index.html?order=oldest'), 'file:///a/b/');
  assert.equal(G.rootOf('http://localhost:8000/'), 'http://localhost:8000/');
});

test('the lost things turn up one at a time, each only on its own page, and must be carried home', () => {
  let s = G.blank();
  assert.equal(G.nextLost(s).id, 'q');
  assert.equal(G.itemHere(s, ''), null, 'never on the front page');
  assert.equal(G.itemHere(s, 'lighthouse'), null, 'the spectacles are not lost yet, as far as anyone knows');
  assert.equal(G.itemHere(s, 'reading-room').id, 'q');
  assert.equal(G.pickUp(s, 'spectacles'), s, 'you cannot pick up what is not there');
  assert.equal(G.handIn(s), s, 'nothing to hand in');
  s = G.pickUp(s, 'q');
  assert.equal(s.pocket, 'q');
  assert.equal(G.itemHere(s, 'reading-room'), null, 'once it is in your pocket it is not on the floor');
  assert.equal(G.pickUp(s, 'q'), s);
  s = G.handIn(s);
  assert.deepEqual(s.returned, ['q']);
  assert.equal(s.pocket, null);
  assert.equal(G.itemHere(s, 'lighthouse').id, 'spectacles');
  s = G.handIn(G.pickUp(s, 'spectacles'));
  assert.equal(G.itemHere(s, 'greenhouse').id, 'bonnet');
  s = G.handIn(G.pickUp(s, 'bonnet'));
  assert.equal(G.nextLost(s), null);
  for (const p of ['', 'reading-room', 'lighthouse', 'greenhouse']) assert.equal(G.itemHere(s, p), null);
  assert.equal(G.itemHere({ ...G.blank(), stopped: true }, 'reading-room'), null, 'a stopped paper hides nothing');
});

test('stored state is only trusted as far as it can be checked', () => {
  assert.deepEqual(G.tidy(null), G.blank());
  assert.deepEqual(G.tidy('nonsense'), G.blank());
  assert.deepEqual(G.tidy({ returned: ['spectacles'] }).returned, [], 'returned out of order');
  assert.deepEqual(G.tidy({ returned: ['q', 'q', 'kale'] }).returned, ['q']);
  assert.equal(G.tidy({ returned: [], pocket: 'bonnet' }).pocket, null, 'a pocket holding something not yet lost');
  assert.equal(G.tidy({ returned: ['q'], pocket: 'spectacles' }).pocket, 'spectacles');
  assert.equal(G.tidy({ stopped: 'yes' }).stopped, false);
  assert.equal(G.tidy({ stopped: true }).stopped, true);
});

test('while the Q is lost, the paper cannot print one anywhere; afterwards it cannot stop', () => {
  const s = G.blank();
  for (const ctx of [{ page: '', root: 'file:///m/' }, { page: 'lighthouse', root: 'file:///m/' }]) {
    assert.doesNotMatch(words(G.renderShell(s, ctx)), /q/i);
  }
  assert.match(words(G.renderPaper(s, {})), /uality of this paper/);
  const held = G.pickUp(s, 'q');
  assert.doesNotMatch(words(G.renderPaper(held, {})), /q/i, 'not even while you are carrying it');
  const back = G.handIn(held);
  assert.match(words(G.renderPaper(back, {})), /Q RETURNED: PAPER QUITE QUACKERS WITH JOY/);
  assert.match(words(G.renderPaper(back, {})), /quality of this paper|questions, queues, quiche and quacking/);
});

test('each lost thing changes the paper while it is missing, and the paper notices when it comes home', () => {
  let s = G.blank();
  assert.match(words(G.renderPaper(s, {})), /\[smudge\]/);
  assert.match(words(G.renderPaper(s, {})), /lost her rain bonnet/);
  s = G.handIn(G.pickUp(s, 'q'));
  s = G.handIn(G.pickUp(s, 'spectacles'));
  assert.doesNotMatch(words(G.renderPaper(s, {})), /\[smudge\]/);
  assert.match(words(G.renderPaper(s, {})), /NEWT SEES AGAIN/);
  assert.match(words(G.renderPaper(s, {})), /it was a stick/);
  s = G.handIn(G.pickUp(s, 'bonnet'));
  const last = words(G.renderPaper(s, {}));
  assert.match(last, /VISITOR MADE FRIEND OF THE POND/);
  assert.match(last, /except on top/);
  assert.match(last, /Nothing lost/);
  assert.equal(G.edition(s).no, 4);
});

test('the Lost Property column points at a real gallery, and the hand-in desk opens when you carry something', () => {
  let s = G.blank();
  for (const item of G.ITEMS) {
    const page = path.join(museum, 'projects', item.page, 'index.html');
    assert.ok(fs.existsSync(page), `${item.page} is a real museum page`);
    const html = G.renderPaper(s, { page: '', root: 'file:///m/' });
    assert.ok(html.includes(`href="file:///m/projects/${item.page}/index.html"`), item.page);
    const there = G.renderPaper(s, { page: item.page, root: 'file:///m/' });
    assert.ok(!there.includes('href="file:///m/projects/'), 'no link to where you already are');
    assert.match(words(there), /Have a look on the floor/);
    s = G.pickUp(s, item.id);
    assert.match(G.renderPaper(s, {}), /data-act="hand-in"/);
    s = G.handIn(s);
  }
});

test('the Inspector of Kindly Doorways finds nothing to note, in every edition, with and without a lost thing on the floor', () => {
  for (const s of states()) {
    for (const page of ['', 'reading-room', 'lighthouse', 'greenhouse']) {
      const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>a museum page</title><style>${G.CSS}</style></head>`
        + `<body><h1>A museum page</h1>${G.renderShell(s, { page, root: 'file:///m/' })}</body></html>`;
      const { findings } = inspectHtml(html);
      assert.deepEqual(findings, [], `${JSON.stringify(s)} on ${page || 'the front page'}`);
      assert.equal(markFor(findings), 'Exemplary');
    }
  }
});

test('the lost things are labelled for a screen reader and keyboard-reachable, and the motion is opt-in', () => {
  for (const item of G.ITEMS) {
    const b = G.renderItem(item);
    assert.match(b, /^<button type="button"[^>]*aria-label="[^"]{20,}"/);
    assert.doesNotMatch(b, /tabindex/);
  }
  const moving = G.CSS.slice(G.CSS.indexOf('@media (prefers-reduced-motion: no-preference)'));
  assert.match(moving, /animation:/);
  assert.doesNotMatch(G.CSS.slice(0, G.CSS.indexOf('@media (prefers-reduced-motion')), /animation/);
  assert.doesNotMatch(G.CSS, /outline:\s*(none|0)/);
});

test('everything is escaped', () => {
  assert.equal(G.esc(`<b a="1">'&`), '&lt;b a=&quot;1&quot;&gt;&#39;&amp;');
  const html = G.renderPaper(G.blank(), { root: 'file:///m/"><img src=x onerror=1>/' });
  assert.doesNotMatch(html, /<img/);
});

test('the pond\'s own people are new to the museum', () => {
  const cast = ['Marguerite Dabchick', 'Dabchick', 'Ignatius Newt', 'Thaddeus Stickleback', 'Stickleback'];
  for (const name of cast) assert.ok(source.includes(name), `${name} is in the paper`);
  const skip = new Set(['.git', 'node_modules', 'work', 'pond-gazette']);
  const hits = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (skip.has(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile() && fs.statSync(p).size < 4_000_000) {
        const text = fs.readFileSync(p, 'latin1');
        for (const name of ['Dabchick', 'Ignatius', 'Thaddeus', 'Stickleback']) if (text.includes(name)) hits.push(`${name} in ${path.relative(museum, p)}`);
      }
    }
  })(museum);
  // index.html may mention them on the plaque, which is the paper's own frame
  assert.deepEqual(hits.filter(h => !h.endsWith(' in index.html')), []);
});

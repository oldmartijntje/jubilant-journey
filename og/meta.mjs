#!/usr/bin/env node
// og/meta.mjs: share embeds for the museum.
//
// Gives every exhibit page (projects/*/index.html) and the other top-level pages a block of
// Open Graph / Twitter meta tags, so a shared link unfurls with a picture and a plaque.
// The block lives in <head> between <!-- og:start --> and <!-- og:end --> and is rewritten in place,
// so running this twice changes nothing.
//
//   node og/meta.mjs          write the blocks (and og/root-snippet.html)
//   node og/meta.mjs --check  exit 1 if anything is out of date, write nothing
//
// Descriptions come from the exhibit's plaque in the root index.html (its first <p>).
// Images: og/<name>.png if it exists, otherwise og/museum.png (made from og/poster.html).
// The root index.html is never touched; its block is written to og/root-snippet.html instead.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://oldmartijntje.github.io/jubilant-journey/';
const SITE = 'The Sandbox Museum of Questionable Software';
const THEME = '#7a1f2b'; // the velvet rope
const check = process.argv.includes('--check');

// Pages with no plaque in the root index.html get a hand-written one.
const OVERRIDES = {
  'floor-plan.html': 'A map of every gallery in the Sandbox Museum of Questionable Software. You are here. So is the goose.',
  'gift-shop.html': 'The museum gift shop. It has always been sold out. It was sold out before it opened. (Except the postcards. Nobody knows why.)',
  'guestbook.html': 'Sign the Sandbox Museum guestbook. The ink is still wet, and entries stay in your browser only.',
  'portrait-hall.html': 'The Portrait Hall: one painting, one velvet rope, one very proud curator.',
  'self-portraits.html': 'For one night only, the curator handed each exhibit a pen and asked it to write its own placard. In Their Own Words.',
  'projects/postcards/index.html': 'The only thing in stock at the gift shop: a rack of postcards from the Sandbox Museum. Wish you were here (outside, in the car park).',
};
const ROOT_DESCRIPTION = 'A permanent collection of things made in one evening, mostly before curfew: 80 galleries of questionable software. Please do not touch the exhibits. Actually, please do.';

// ---------- text helpers ----------
const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', mdash: '—', ndash: '–',
  hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', larr: '←', rarr: '→', uarr: '↑', darr: '↓',
  times: '×', shy: '', prime: '′', eacute: 'é', egrave: 'è', copy: '©', reg: '®', trade: '™', deg: '°', frac12: '½',
};
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e) => {
  if (e[0] === '#') {
    const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
  }
  return Object.hasOwn(NAMED, e) ? NAMED[e] : (Object.hasOwn(NAMED, e.toLowerCase()) ? NAMED[e.toLowerCase()] : m);
});
const attr = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = html => decode(html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
function trim(s, max = 200) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max + 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : s.slice(0, max)).replace(/[\s,;:.\-–—(]+$/, '') + '…';
}

// ---------- plaques from the root index.html ----------
const rootHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const plaques = new Map();
for (const [, art] of rootHtml.matchAll(/<article class="exhibit"[^>]*>([\s\S]*?)<\/article>/g)) {
  const h2 = art.match(/<h2[^>]*>([\s\S]*?)<\/h2>/);
  const p = art.match(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/);
  if (h2 && p) plaques.set(plain(h2[1]), plain(p[1]));
}

// ---------- the block ----------
function block({ title, description, url, image, alt }, indent = '') {
  const imgUrl = BASE + 'og/' + image;
  const lines = [
    '<!-- og:start -->',
    `<meta name="description" content="${attr(description)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${attr(SITE)}">`,
    `<meta property="og:title" content="${attr(title)}">`,
    `<meta property="og:description" content="${attr(description)}">`,
    `<meta property="og:url" content="${attr(url)}">`,
    `<meta property="og:image" content="${attr(imgUrl)}">`,
    `<meta property="og:image:type" content="image/png">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${attr(alt)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${attr(title)}">`,
    `<meta name="twitter:description" content="${attr(description)}">`,
    `<meta name="twitter:image" content="${attr(imgUrl)}">`,
    `<meta name="twitter:image:alt" content="${attr(alt)}">`,
    `<meta name="theme-color" content="${THEME}">`,
    '<!-- og:end -->',
  ];
  return lines.map(l => indent + l).join('\n');
}
const POSTER_ALT = 'Poster for The Sandbox Museum of Questionable Software: Gerald the goose, Bloop the gremlin, Mayor Mittens and the moths, in gilt frames behind a velvet rope.';
const imageFor = name => fs.existsSync(path.join(root, 'og', name + '.png')) ? name + '.png' : 'museum.png';

// ---------- which pages ----------
const pages = [];
for (const d of fs.readdirSync(path.join(root, 'projects'), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
  if (!d.isDirectory() || d.name === 'curfew') continue; // curfew belongs to another moth
  const rel = `projects/${d.name}/index.html`;
  if (fs.existsSync(path.join(root, rel))) pages.push({ rel, name: d.name, url: `${BASE}projects/${d.name}/` });
}
for (const f of fs.readdirSync(root).sort()) {
  if (f.endsWith('.html') && f !== 'index.html') pages.push({ rel: f, name: f.replace(/\.html$/, ''), url: BASE + f });
}

// ---------- do it ----------
let changed = 0, ok = 0;
const skipped = [], notes = [];
const blockRe = /^[ \t]*<!-- og:start -->[\s\S]*?<!-- og:end -->[ \t]*\n?/m;

for (const pg of pages) {
  const file = path.join(root, pg.rel);
  const html = fs.readFileSync(file, 'utf8');
  const titleM = html.match(/^([ \t]*).*?<title>([\s\S]*?)<\/title>.*$/m);
  if (!/^\s*<!doctype html>/i.test(html) || !titleM) { skipped.push(`${pg.rel} (no doctype or <title>; looks partial)`); continue; }
  const headClose = html.search(/<\/head>/i), titleAt = html.indexOf(titleM[0]);
  const bodyAt = html.search(/<body[\s>]/i);
  if (headClose === -1) {
    // A head-less page (legal HTML: the head is implied). Only safe if <title> comes before any body content.
    const before = html.slice(0, titleAt).replace(/<!doctype[^>]*>|<html[^>]*>|<meta[^>]*>|<!--[\s\S]*?-->|\s/gi, '');
    if (before) { skipped.push(`${pg.rel} (no <head> and content before <title>)`); continue; }
    notes.push(`${pg.rel}: no <head> tag (implied head); block placed right after <title>`);
  } else if (titleAt > headClose || (bodyAt !== -1 && titleAt > bodyAt)) {
    skipped.push(`${pg.rel} (<title> is not inside <head>)`); continue;
  }

  const title = plain(titleM[2]);
  const plaque = OVERRIDES[pg.rel] ?? plaques.get(pg.name);
  if (!plaque) { skipped.push(`${pg.rel} (no plaque in index.html and no override)`); continue; }
  const image = imageFor(pg.name);
  const alt = image === 'museum.png' ? POSTER_ALT : `Screenshot of ${title}, an exhibit at ${SITE}.`;
  const indent = titleM[1];
  const blk = block({ title, description: trim(plaque), url: pg.url, image, alt }, indent);

  let next;
  if (blockRe.test(html)) next = html.replace(blockRe, blk + '\n');
  else {
    // insert on its own line right after the line holding </title>
    const lineEnd = html.indexOf('\n', titleAt + titleM[0].length - 1);
    const at = lineEnd === -1 ? html.length : lineEnd + 1;
    // if the </title> line also carries other tags (e.g. "<title>x</title><style>"), split right after </title>
    const tEnd = html.indexOf('</title>', titleAt) + '</title>'.length;
    next = html.slice(tEnd, at).trim()
      ? html.slice(0, tEnd) + '\n' + blk + '\n' + indent + html.slice(tEnd).replace(/^[ \t]*/, '')
      : html.slice(0, at) + blk + '\n' + html.slice(at);
  }
  if (next === html) { ok++; continue; }
  changed++;
  if (check) console.log(`  out of date: ${pg.rel}`);
  else fs.writeFileSync(file, next);
}

// the root page's block, for pasting in by hand
const rootTitle = plain(rootHtml.match(/<title>([\s\S]*?)<\/title>/)[1]);
const snippet = block({ title: rootTitle, description: trim(ROOT_DESCRIPTION), url: BASE, image: 'museum.png', alt: POSTER_ALT }) + '\n';
const snipFile = path.join(root, 'og', 'root-snippet.html');
const snipOld = fs.existsSync(snipFile) ? fs.readFileSync(snipFile, 'utf8') : '';
if (snipOld !== snippet) {
  changed++;
  if (check) console.log('  out of date: og/root-snippet.html');
  else fs.writeFileSync(snipFile, snippet);
}

console.log(`${check ? 'Checked' : 'Tagged'} ${pages.length - skipped.length} pages: ${changed} ${check ? 'out of date' : 'updated'}, ${ok} already current.`);
for (const n of notes) console.log(`  note: ${n}`);
for (const s of skipped) console.log(`  skipped: ${s}`);
if (check && changed) process.exit(1);

#!/usr/bin/env node
// node projects/guidebook/print.mjs  →  prints the official museum guidebook from the plaques in index.html.
// Writes projects/guidebook/index.html, which is laid out for reading on screen and for printing (Ctrl+P).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const museum = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const strip = h => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const esc = t => t.replace(/&(?!amp;|lt;|gt;|quot;|#)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Every plaque: its name, gallery number, materials, blurb, docent line, link and icon.
const exhibits = [...museum.matchAll(/<article class="exhibit"[^>]*>([\s\S]*?)<\/article>/g)].map(([, a]) => {
  const meta = strip((a.match(/<div class="meta">([\s\S]*?)<\/div>/) || [])[1] || '');
  const ps = [...a.matchAll(/<p( class="docent")?>([\s\S]*?)<\/p>/g)];
  return {
    name: strip((a.match(/<h2>([\s\S]*?)<\/h2>/) || [])[1] || '?'),
    gallery: (meta.match(/Gallery ([IVXLC]+)/) || [])[1] || '',
    materials: meta.replace(/\s*·\s*Gallery [IVXLC]+.*/, ''),
    blurb: ps.filter(p => !p[1]).map(p => strip(p[2])).join(' '),
    docent: ps.filter(p => p[1]).map(p => strip(p[2])).join(' '),
    href: (a.match(/href="([^"]+)"/) || [])[1] || null,
    icon: (a.match(/fa-omp-([a-z0-9-]+)/) || [])[1] || 'claude-gremlin',
  };
});

// Wings come from the floor plan, so the guidebook and the map agree.
const plan = fs.readFileSync(path.join(root, 'floor-plan.html'), 'utf8');
const wings = [...plan.matchAll(/\{ name: '([^']+)', when: '([^']+)', rooms: \[([\s\S]*?)\] \}/g)].map(([, name, when, rooms]) => ({
  name, when, rooms: [...rooms.matchAll(/\['([IVXLC]+)', '([^']+)'/g)].map(m => m[2]),
}));
const placed = new Set(wings.flatMap(w => w.rooms));
const extra = exhibits.filter(e => !placed.has(e.name));
if (extra.length) wings.push({ name: 'Miscellaneous Corridors', when: 'nobody remembers building these', rooms: extra.map(e => e.name) });
const byName = Object.fromEntries(exhibits.map(e => [e.name, e]));

const tips = [
  'Do not feed the gremlin. He will tell you he has not eaten. He has.',
  'The porch light means "come home soon". The doorbell means "hi".',
  'If you find a semicolon, return it to the case in the foyer.',
  'Baron Gerald is not a security guard. Do not tell him this.',
  'The tram does not run on Tuesdays. Or it only does. Check the board.',
  'Every exhibit is silent until you click it. Some of them are loud after that.',
];
const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const room = e => `
      <div class="entry">
        <i class="fa-omp fa-omp-${esc(e.icon)}" aria-hidden="true"></i>
        <div>
          <h3>${e.gallery ? `<span class="num">${esc(e.gallery)}</span> ` : ''}${e.href ? `<a href="../../${esc(e.href)}">${esc(e.name)}</a>` : esc(e.name)}</h3>
          <div class="mat">${esc(e.materials)}</div>
          <p>${esc(e.blurb)}</p>
          ${e.docent ? `<p class="doc">${esc(e.docent)}</p>` : ''}
        </div>
      </div>`;

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Official Guidebook · The Sandbox Museum of Questionable Software</title>
<link rel="stylesheet" href="../fa-omp/dist/fa-omp.css">
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #cfc6b4; color: #231d16; font: 15px/1.5 Georgia, "Times New Roman", serif; }
  .page { max-width: 760px; margin: 22px auto; background: #fbf7ee; padding: 40px 46px; box-shadow: 0 8px 24px rgba(0,0,0,.25); }
  .cover { text-align: center; padding: 90px 46px; background: #2c4f7c; color: #fbf7ee; }
  .cover h1 { font-size: 2.6rem; margin: 0 0 8px; letter-spacing: .04em; }
  .cover .big { font-size: 120px; display: block; margin: 30px auto; color: #ffcf7a; }
  .cover .small { opacity: .85; font-style: italic; }
  .cover .stats { margin-top: 40px; font-size: .85rem; letter-spacing: .15em; text-transform: uppercase; }
  h2 { font-size: 1.5rem; border-bottom: 2px solid #231d16; padding-bottom: 4px; margin: 0 0 4px; }
  .when { font-style: italic; color: #6b5f4d; margin-bottom: 18px; }
  .entry { display: grid; grid-template-columns: 44px 1fr; gap: 14px; margin: 0 0 18px; break-inside: avoid; }
  .entry i { font-size: 34px; color: #2c4f7c; margin-top: 4px; }
  .entry h3 { margin: 0; font-size: 1.1rem; }
  .entry h3 a { color: inherit; }
  .num { display: inline-block; min-width: 3.2em; font-size: .78rem; color: #8a5a1a; letter-spacing: .05em; }
  .mat { font-size: .8rem; color: #6b5f4d; font-style: italic; }
  .entry p { margin: 4px 0; }
  .doc { font-size: .85rem; color: #4a5a3a; }
  ol.toc { columns: 2; padding-left: 1.2em; }
  ol.toc li { margin: 2px 0; }
  .tips li { margin: 6px 0; }
  .back { text-align: center; font-size: .9rem; }
  .back a { color: #2c4f7c; }
  @media print {
    body { background: none; }
    .page { box-shadow: none; margin: 0; max-width: none; break-after: page; }
    .cover { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>
<section class="page cover">
  <h1>The Official Guidebook</h1>
  <div>to The Sandbox Museum of Questionable Software</div>
  <i class="fa-omp fa-omp-claude-gremlin big" aria-hidden="true"></i>
  <div class="small">"Please do not feed the gremlin." — the management</div>
  <div class="stats">${exhibits.length} exhibits · ${wings.length} wings · printed ${esc(today)}</div>
</section>

<section class="page">
  <h2>Contents</h2>
  <ol class="toc">${wings.map(w => `<li>${esc(w.name)} <span class="mat">(${w.rooms.length})</span></li>`).join('')}</ol>
  <h2 style="margin-top:26px">Visitor tips</h2>
  <ul class="tips">${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
</section>
${wings.map(w => `
<section class="page">
  <h2>${esc(w.name)}</h2>
  <div class="when">${esc(cap(w.when))}.</div>${w.rooms.map(n => byName[n]).filter(Boolean).map(room).join('')}
</section>`).join('')}

<section class="page back">
  <p><b>Thank you for visiting.</b> The exit is through the gift shop, whether you like it or not.</p>
  <p>Curated by Wick, with Dusty, Flutter, and Sir Bartholomew Wigglesworth III.<br>Printed by <code>projects/guidebook/print.mjs</code>.
  Reprint after every new wing.</p>
  <p><a href="../../index.html">← back to the museum</a> · <a href="../../floor-plan.html">floor plan</a></p>
</section>
</body>
</html>
`;
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
fs.writeFileSync(path.join(here, 'index.html'), html);
console.log(`📖 Guidebook printed: ${exhibits.length} exhibits in ${wings.length} wings${extra.length ? ` (${extra.length} in Miscellaneous Corridors)` : ''}.`);

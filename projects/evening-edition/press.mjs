#!/usr/bin/env node
// node projects/evening-edition/press.mjs [YYYY-MM-DD]
// Stops the presses and prints The Evening Edition from one day of git history (default: today).
// Writes projects/evening-edition/index.html.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const pad = n => String(n).padStart(2, '0');
const d0 = new Date();
const day = process.argv[2] || `${d0.getFullYear()}-${pad(d0.getMonth() + 1)}-${pad(d0.getDate())}`;
const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8' });

// One record per commit: hash, time, subject, and the files it added.
const raw = git(['log', '--reverse', `--since=${day} 00:00`, `--until=${day} 23:59:59`, '--date=format:%H:%M',
  '--format=@@%h|%ad|%s', '--name-status']);
const commits = raw.split('@@').filter(Boolean).map(block => {
  const [head, ...rest] = block.trim().split('\n');
  const [hash, time, ...s] = head.split('|');
  const added = rest.filter(l => l.startsWith('A\t')).map(l => l.slice(2));
  return { hash, time, subject: s.join('|'), added };
});
if (!commits.length) { console.log(`No news on ${day}. The presses stay cold.`); process.exit(0); }

const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const topic = s => (s.match(/^([a-z0-9-]+):/i) || [])[1] || 'misc';
const body = s => s.replace(/^[a-z0-9-]+:\s*/i, '');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// New exhibits: a commit that added projects/<name>/index.html or README.md for the first time today.
const openings = [];
const seen = new Set();
for (const c of commits) for (const f of c.added) {
  const m = f.match(/^projects\/([^/]+)\/(index\.html|README\.md)$/);
  if (m && !seen.has(m[1])) { seen.add(m[1]); openings.push({ name: m[1], c }); }
}
// Who built it: read the plaque's docent line in the museum.
const museum = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const builder = name => {
  const i = museum.indexOf(`<h2>${name}</h2>`); if (i < 0) return null;
  const chunk = museum.slice(i, i + 1500), m = chunk.match(/(?:By|Attended by|Auctioneer:)\s+([^<.]+)\./);
  return m ? m[1].trim() : null;
};

const count = (re) => commits.filter(c => re.test(c.subject)).length;
const bloops = count(/bloop|gremlin|semicolon/i), porch = count(/^curfew|porch|doorbell/i), notes = count(/^notes/i);
const first = commits[0], last = commits[commits.length - 1];
const weather = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'weather.json'), 'utf8')); } catch { return null; } })();
const lead = openings[openings.length - 1];
const date = new Date(day + 'T12:00:00');
const longDate = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// Headline-ifying: commit subjects become tabloid-ish headlines, deterministically.
const flair = ['', 'EXCLUSIVE: ', 'BREAKING: ', 'SHOCK AS ', 'LATE NEWS: ', 'IN BRIEF: '];
const headline = (c, i) => `${flair[(i * 7 + c.hash.charCodeAt(0)) % flair.length]}${cap(body(c.subject))}`;
const topics = Object.entries(commits.reduce((a, c) => (a[topic(c.subject)] = (a[topic(c.subject)] || 0) + 1, a), {}))
  .sort((a, b) => b[1] - a[1]);

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Evening Edition · ${esc(longDate)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #d8d2c4; color: #1d1a16; font: 15px/1.5 Georgia, "Times New Roman", serif; }
  .paper { max-width: 1100px; margin: 24px auto; background: #f4efe2; padding: 26px 30px 40px; box-shadow: 0 10px 30px rgba(0,0,0,.3);
    background-image: radial-gradient(rgba(0,0,0,.03) 1px, transparent 1px); background-size: 4px 4px; }
  .mast { text-align: center; border-bottom: 4px double #1d1a16; padding-bottom: 8px; }
  .mast h1 { font: 900 clamp(2.2rem, 6vw, 4.4rem)/1 "Old English Text MT", "UnifrakturMaguntia", Georgia, serif; margin: 0; letter-spacing: .02em; }
  .strap { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; font-size: .8rem; text-transform: uppercase; letter-spacing: .08em;
    border-bottom: 1px solid #1d1a16; padding: 6px 0; margin-bottom: 18px; }
  .lead h2 { font-size: clamp(1.8rem, 4vw, 3rem); line-height: 1.05; margin: 0 0 8px; }
  .lead .deck { font-style: italic; font-size: 1.1rem; margin-bottom: 12px; }
  .cols { column-count: 3; column-gap: 26px; column-rule: 1px solid #b9b09c; }
  @media (max-width: 800px) { .cols { column-count: 1; } }
  .story { break-inside: avoid; margin: 0 0 16px; }
  .story h3 { margin: 0 0 4px; font-size: 1.05rem; line-height: 1.2; }
  .story .by { font-size: .75rem; text-transform: uppercase; letter-spacing: .08em; color: #5b5244; }
  .box { border: 2px solid #1d1a16; padding: 10px 12px; margin: 0 0 16px; break-inside: avoid; }
  .box h4 { margin: 0 0 6px; text-transform: uppercase; letter-spacing: .1em; font-size: .85rem; }
  .wire { font-size: .82rem; list-style: none; padding: 0; margin: 0; }
  .wire li { border-bottom: 1px dotted #b9b09c; padding: 3px 0; }
  .wire code { font-size: .75rem; color: #6b604f; }
  hr { border: 0; border-top: 3px double #1d1a16; margin: 20px 0; }
  .bar { display: inline-block; height: .7em; background: #1d1a16; vertical-align: middle; margin-right: 6px; }
  footer { text-align: center; font-size: .8rem; margin-top: 22px; color: #5b5244; }
  a { color: inherit; }
</style>
</head>
<body>
<article class="paper">
  <header class="mast">
    <div style="font-size:.8rem;letter-spacing:.2em;text-transform:uppercase">The Sandbox Museum of Questionable Software presents</div>
    <h1>The Evening Edition</h1>
  </header>
  <div class="strap"><span>${esc(longDate)}</span><span>${commits.length} commits · price: one semicolon (if available)</span><span>${weather ? esc(weather.condition) + ' outside' : 'weather: unknown'}</span></div>

  <section class="lead">
    ${lead ? `<h2>${esc(cap(lead.name.replace(/-/g, ' ')))} opens to the public</h2>
    <div class="deck">The museum's newest exhibit opened at ${esc(lead.c.time)}${builder(lead.name) ? `, built by ${esc(builder(lead.name))}` : ''}. Visitors described it as "new" and "there".
      <a href="../${esc(lead.name)}/index.html">Visit it</a>.</div>` : `<h2>A quiet day at the museum</h2><div class="deck">No new exhibits. The plaster was touched up. Badly.</div>`}
  </section>
  <hr>
  <div class="cols">
    <div class="story"><h3>Busy day: ${commits.length} changes between ${esc(first.time)} and ${esc(last.time)}</h3>
      <div class="by">Our correspondent, slightly tired</div>
      <p>The day began at ${esc(first.time)} with "${esc(first.subject)}" and was, at the time of going to press, still going, with
      "${esc(last.subject)}". ${openings.length} new exhibit${openings.length === 1 ? '' : 's'} opened. The building inspector has stopped visiting.</p></div>

    <div class="box"><h4>Grand openings</h4><ul class="wire">${openings.map(o =>
      `<li><a href="../${esc(o.name)}/index.html">${esc(o.name)}</a> <code>${esc(o.c.time)}</code>${builder(o.name) ? ` · ${esc(builder(o.name))}` : ''}</li>`).join('') || '<li>none today</li>'}</ul></div>

    <div class="story"><h3>BLOOP WATCH: gremlin named in ${bloops} change${bloops === 1 ? '' : 's'}</h3>
      <div class="by">Crime desk</div>
      <p>${bloops ? `Bloop, of no fixed address (the gift shop), was mentioned ${bloops} time${bloops === 1 ? '' : 's'} in today's record. When reached for comment, he ate the comment.` : 'Bloop was not mentioned once today. Police are concerned.'}</p></div>

    <div class="story"><h3>Porch report: ${porch} change${porch === 1 ? '' : 's'} at the front door</h3>
      <div class="by">Home &amp; garden</div>
      <p>${porch ? 'Work continued at the porch, where the light means "come home soon" and the bell means "hi". The candle in the window was described as "doing its best".' : 'All quiet at the porch. The candle flickered, once, for effect.'}</p></div>

    <div class="box"><h4>The record, by department</h4>${topics.slice(0, 10).map(([t, n]) =>
      `<div><span class="bar" style="width:${Math.round(n / topics[0][1] * 90)}px"></span>${esc(t)} (${n})</div>`).join('')}</div>

    <div class="story"><h3>Diary pages: ${notes} entr${notes === 1 ? 'y' : 'ies'}</h3>
      <div class="by">Letters &amp; literature</div>
      <p>The curator kept notes today. Sources close to the curator say they are "mostly about moths, and a goose".</p></div>

    <div class="box"><h4>The wire</h4><ul class="wire">${commits.slice(-24).reverse().map((c, i) =>
      `<li><code>${esc(c.time)}</code> ${esc(headline(c, i))}</li>`).join('')}</ul></div>

    <div class="story"><h3>Weather</h3><div class="by">Met office (repo-weather)</div>
      <p>${weather ? esc(weather.line) : 'The weather station is asleep.'}</p></div>

    <div class="story"><h3>Classifieds</h3>
      <p><b>LOST:</b> one semicolon. Answers to ";". Last seen near a gremlin.<br>
      <b>WANTED:</b> pond, any size. Apply to Baron Gerald. (Filled.)<br>
      <b>FOR SALE:</b> an umbrella's cousin. See the auction house.<br>
      <b>PERSONAL:</b> W., the porch light misses you when you're out. Come home soon. — P.</p></div>
  </div>
  <footer>Printed by <code>press.mjs</code> from the git history of ${esc(day)}. Reprint any day: <code>node projects/evening-edition/press.mjs YYYY-MM-DD</code> · <a href="../../index.html">back to the museum</a></footer>
</article>
</body>
</html>
`;
fs.writeFileSync(path.join(here, 'index.html'), html);
console.log(`🗞️  The Evening Edition for ${day}: ${commits.length} commits, ${openings.length} openings. Stop the presses (they've stopped).`);

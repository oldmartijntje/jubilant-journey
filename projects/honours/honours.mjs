#!/usr/bin/env node
// The Sandbox Honours List. Usage: node honours.mjs [--date YYYY-MM-DD] [--help]
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('usage: node honours.mjs [--date YYYY-MM-DD]\nAnnounces the Sandbox Honours List from git history.');
  process.exit(0);
}
let date = new Date().toLocaleDateString('en-CA');
const di = args.findIndex(a => a === '--date' || a.startsWith('--date='));
if (di >= 0) {
  date = args[di].includes('=') ? args[di].split('=')[1] : args[di + 1];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || isNaN(new Date(date))) {
    console.error('Her Majesty regrets: --date must look like YYYY-MM-DD.');
    process.exit(2);
  }
}

const git = (...a) => execFileSync('git', a, { cwd: here, encoding: 'utf8', maxBuffer: 1 << 28 });
let root;
try { root = git('rev-parse', '--show-toplevel').trim(); } catch { console.error('No git history to honour. The Palace is empty.'); process.exit(1); }
const gitR = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });

// colour only on a TTY, or when FORCE_COLOR is set
const useColor = (process.stdout.isTTY && !process.env.NO_COLOR) || (process.env.FORCE_COLOR && process.env.FORCE_COLOR !== '0');
const c = (code, s) => useColor ? `\x1b[${code}m${s}\x1b[0m` : s;
const gold = s => c('33;1', s), dim = s => c('2', s), bold = s => c('1', s), ital = s => c('3', s);

// ---- read history ----
const raw = gitR('log', '--no-renames', '--numstat', '--date=short',
  '--format=%x1e%H%x1f%ad%x1f%an%x1f%s%x1f%b%x1f');
const commits = [];
for (const rec of raw.split('\x1e').slice(1)) {
  const [hash, d, author, subject, body, rest = ''] = rec.split('\x1f');
  if (d > date) continue;
  const files = [];
  for (const l of rest.trim().split('\n')) {
    const m = l.match(/^(\d+|-)\t(\d+|-)\t(.+)$/);
    if (m) files.push({ add: m[1] === '-' ? 0 : +m[1], del: m[2] === '-' ? 0 : +m[2], path: m[3] });
  }
  commits.push({ hash, date: d, author, subject, body, files, coauth: /^Co-Authored-By:/mi.test(body) });
}
if (!commits.length) { console.log(`No commits on or before ${date}. The honours list is, regrettably, blank.`); process.exit(0); }

const projOf = p => { const m = p.match(/^projects\/([^/]+)\//); return m ? m[1] : null; };
const tally = (m, k, n = 1) => m.set(k, (m.get(k) || 0) + n);
const top = m => [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(b[0]))[0];

const projCommitsToday = new Map(), projAdds = new Map(), projCommits = new Map();
const fileDel = new Map(), lastTouch = new Map(), projFirst = new Map(), projFix = new Map();
let todayCount = 0, coauthCount = 0;
for (const cm of commits) { // newest first
  if (cm.date === date) todayCount++;
  if (cm.coauth) coauthCount++;
  const ps = new Set();
  for (const f of cm.files) {
    const p = projOf(f.path);
    if (p) { ps.add(p); tally(projAdds, p, f.add); projFirst.set(p, cm); }
    tally(fileDel, f.path, f.del);
    if (!lastTouch.has(f.path)) lastTouch.set(f.path, cm.date);
  }
  const fix = /\bfix(e[sd])?\b/i.test(cm.subject);
  for (const p of ps) {
    tally(projCommits, p);
    if (cm.date === date) tally(projCommitsToday, p);
    if (fix) tally(projFix, p);
  }
}

// files that still exist
let live = [];
try { live = gitR('ls-files').split('\n').filter(Boolean); } catch {}
const liveSet = new Set(live);
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);

// ---- moths ----
const mothRe = { Dusty: /dusty/i, Flutter: /flutter(?!by)/i, 'Sir Bartholomew Wigglesworth III': /bartholomew|wigglesworth/i };
const byLine = /\b(?:by|hosted by|made by|written by|narrated by)\s+(?:sir\s+)?(dusty|flutter|bartholomew)/i;
const mothProjects = { Dusty: new Set(), Flutter: new Set(), 'Sir Bartholomew Wigglesworth III': new Set() };
const keyOf = n => /dusty/i.test(n) ? 'Dusty' : /flutter/i.test(n) ? 'Flutter' : 'Sir Bartholomew Wigglesworth III';
const projDir = join(root, 'projects');
if (existsSync(projDir)) for (const p of readdirSync(projDir)) {
  const rd = join(projDir, p, 'README.md');
  if (!existsSync(rd) || !statSync(rd).isFile()) continue;
  for (const l of readFileSync(rd, 'utf8').split('\n').slice(0, 30)) {
    const m = l.match(byLine);
    if (m && !/thank you|imported from/i.test(l)) mothProjects[keyOf(m[1])].add(p);
  }
}
for (const cm of commits) {
  const p = [...new Set(cm.files.map(f => projOf(f.path)).filter(Boolean))];
  if (p.length === 1 && /\bby (dusty|flutter|bartholomew)\b/i.test(cm.subject)) mothProjects[keyOf(cm.subject.match(byLine)?.[1] || 'dusty')].add(p[0]);
}
const mothMentions = n => commits.filter(cm => mothRe[n].test(cm.subject)).length;

// ---- the awards ----
const awards = [];
const add = (order, who, citation) => who && awards.push({ order, who, citation });
const P = n => `projects/${n}`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

const [tp, tn] = top(projCommitsToday) || [];
add('The Order of the Porch Light, First Class', tp && P(tp),
  `for ${plural(tn, 'commit')} on ${date} alone, and for leaving the light on throughout.`);

const longest = [...commits].sort((a, b) => b.subject.length - a.subject.length)[0];
add("The Sommelier's Cup for the Long Rambling Nose", `${longest.author} (commit ${longest.hash.slice(0, 7)})`,
  `for a subject line of ${longest.subject.length} characters, beginning "${longest.subject.slice(0, 60)}${longest.subject.length > 60 ? '...' : ''}", with notes of ambition and a finish that does not end.`);

const [ap, an] = top(projAdds) || [];
add('The Most Distinguished Order of the Semicolon', ap && P(ap), `for ${an.toLocaleString('en')} lines added, none of them regretted, several of them load-bearing.`);

const [cp, cn] = top(projCommits) || [];
add('The Goose Medal for Conspicuous Honking', cp && P(cp), `for ${plural(cn, 'commit')} touching it, an unbroken honk across the whole history.`);

const [df, dn] = top(new Map([...fileDel].filter(([, v]) => v > 0))) || [];
if (df) add("The Moth's Cross for Flying Too Close to the Lamp", df,
  `for having ${dn.toLocaleString('en')} lines deleted from it over its career${liveSet.has(df) ? ', and yet it endures' : ', and for departing in a blaze of glory'}.`);

const newest = [...projFirst.entries()].sort((a, b) => b[1].date.localeCompare(a[1].date) || 0);
// projFirst holds the oldest touching commit (loop ran newest first, so last set wins)
if (newest.length) {
  const [np, ncm] = newest[0];
  add('The Ribbon of the Freshly Hung Exhibit', P(np), `as the newest arrival, hung ${ncm.date === date ? 'today' : 'on ' + ncm.date}, and still smelling faintly of paint.`);
}

const old = live.filter(f => lastTouch.has(f) && !f.startsWith('.') && !f.includes('__pycache__')).sort((a, b) => lastTouch.get(a).localeCompare(lastTouch.get(b)) || a.localeCompare(b))[0];
if (old) add('The Medal for Patience', old, `for ${plural(days(lastTouch.get(old), date), 'day')} untouched (last disturbed ${lastTouch.get(old)}), waiting with great dignity.`);

const fixes = commits.filter(cm => /\bfix(e[sd])?\b/i.test(cm.subject));
const [fp, fn] = top(projFix) || [];
if (fixes.length) add('The Order of the Spanner, for Services to Repair', fp ? P(fp) : fixes[0].author,
  `for ${plural(fp ? fn : fixes.length, 'fix')}${fp ? '' : ''}, mending what others merely admired. (${plural(fixes.length, 'repair')} sandbox-wide.)`);

if (coauthCount) add('The Companions of the Double Signature', 'Wick and Co.',
  `for ${coauthCount} of ${commits.length} commits (${Math.round(100 * coauthCount / commits.length)}%) signed by a second hand, and for never once working alone.`);

add('The Bar to the Order of Busy Hands', `${top(new Map(commits.map(x => [x.author, 0]).map(([a]) => [a, commits.filter(y => y.author === a).length])))[0]}`,
  `for ${plural(commits.length, 'commit')} to the realm, ${todayCount} of them on ${date}. The nation is exhausted and grateful.`);

const quiet = [...projCommits.entries()].filter(([, v]) => v === 1).length;
if (quiet) add('The Quiet Pride Rosette', `${quiet} one-commit projects`, 'for arriving fully formed in a single commit and declining to discuss it.');

// moth honours
const mothCit = {
  Dusty: ['The Dusty Wing of Honour', 'for a good ear, a steady counter of syllables, and the hosting of Porch Crickets'],
  Flutter: ['The Flutter Star with Clicking Bar', 'for being unable to stop clicking, and for lamps that sing back'],
  'Sir Bartholomew Wigglesworth III': ['The Black Ribbon of Gentle Tragedy', 'for the eulogy, and for returning the election with grave composure']
};
for (const n of Object.keys(mothProjects)) {
  const ps = [...mothProjects[n]].sort();
  const [order, line] = mothCit[n];
  const where = ps.length ? ` (${ps.join(', ')})` : '';
  const ment = mothMentions(n);
  add(order, `${n}${where}`, `${line}${ment ? `; named in ${plural(ment, 'commit subject')}` : ''}.`);
}

// ---- the gazette ----
const W = 72;
const centre = s => ' '.repeat(Math.max(0, Math.floor((W - s.length) / 2))) + s;
const wrap = (s, w, ind) => { const out = []; let line = ''; for (const t of s.split(' ')) { if ((line + ' ' + t).trim().length > w) { out.push(line); line = t; } else line = (line + ' ' + t).trim(); } out.push(line); return out.map(l => ind + l).join('\n'); };
const out = [];
const rule = '=' .repeat(W);
out.push(gold(rule));
out.push(gold(centre('THE SANDBOX GAZETTE')));
out.push(centre('Supplement to the Honours List'));
out.push(dim(centre(`Published on ${new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}`)));
out.push(gold(rule));
out.push('');
out.push(wrap('The Sovereign Moth has been graciously pleased to confer the following honours, upon the advice of the git log:', W, ''));
out.push('');
for (const a of awards) {
  out.push(bold(a.order.toUpperCase()));
  out.push('  ' + gold(a.who));
  out.push(ital(wrap(a.citation.replace(/^for /, 'For ').replace(/^as /, 'As '), W - 4, '    ')));
  out.push('');
}
out.push(dim('-'.repeat(W)));
out.push(dim(centre(`${commits.length} commits examined. No moths were harmed in the making of this list.`)));
out.push(dim(centre('God save the Porch Light.')));
console.log(out.join('\n'));

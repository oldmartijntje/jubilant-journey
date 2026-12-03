#!/usr/bin/env node
// Lost & Found: reward posters for lines of code that were deleted somewhere in this repo's history.
//   node projects/lost-and-found/lost.mjs        one poster
//   node projects/lost-and-found/lost.mjs 3      three posters
//   node projects/lost-and-found/lost.mjs board  the whole noticeboard, tallied by file
//   --no-color for a black-and-white photocopy
import { execFileSync } from 'node:child_process';

const color = !process.argv.includes('--no-color') && process.stdout.isTTY !== false;
const c = (n, s) => (color ? `\x1b[${n}m${s}\x1b[0m` : s);
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const pick = a => a[Math.floor(Math.random() * a.length)];

let raw = '';
try {
  raw = execFileSync('git', ['log', '-p', '--no-color', '--format=@@COMMIT %h %ad %s', '--date=short', '--', ':/'],
    { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
} catch { console.error('📋 The noticeboard has fallen off the wall. (Is this a git repo?)'); process.exit(1); }

const lost = [];
let commit = null, file = null;
for (const line of raw.split('\n')) {
  if (line.startsWith('@@COMMIT ')) { const [, h, d, ...s] = line.split(' '); commit = { h, d, s: s.join(' ') }; continue; }
  if (line.startsWith('--- a/')) { file = line.slice(6); continue; }
  if (line.startsWith('-') && !line.startsWith('---')) {
    const text = line.slice(1).trim();
    if (/\.(svg|json|lock|css)$|\/dist\//.test(file)) continue;
    if (text.length >= 12 && text.length <= 90 && /[a-z]/i.test(text) && commit && file) lost.push({ text, file, ...commit });
  }
}

if (!lost.length) { console.log(c(2, '\n  📋 Nothing has ever been lost here. Suspicious. Bloop is being questioned.\n')); process.exit(0); }

const answersTo = t => /^(const|let|var|function)\b/.test(t) ? 'its full name, which it will not shut up about'
  : /^\/\/|^#|^<!--/.test(t) ? 'being ignored (it was a comment)'
  : /^(if|for|while|switch)\b/.test(t) ? 'a condition'
  : /^</.test(t) ? 'angle brackets'
  : /^[-*] /.test(t) ? 'being on a list'
  : /return/.test(t) ? '"come back", ironically'
  : 'nothing in particular';
const reward = () => pick(['3 semicolons', 'one (1) good soup', 'a pat on the head from Bloop (bites)', 'a free postcard',
  'a knighthood (see peerage)', 'a glass of Fixeaux Noir', 'eternal gratitude, some of it sincere', 'a moth (used)']);
const lastSeen = () => pick(['being refactored away', 'boarding a revert', 'near the kale', 'in a heated diff', 'leaving through the gift shop', 'looking for a semicolon']);

function poster(l) {
  const w = 62, bar = '━'.repeat(w);
  const wrap = (t, n) => { const out = ['']; for (const word of t.split(' ')) (out[out.length - 1] + ' ' + word).trim().length > n ? out.push(word) : out[out.length - 1] = (out[out.length - 1] + ' ' + word).trim(); return out; };
  const row = s => c(33, '┃') + ' ' + s + ' '.repeat(Math.max(0, w - 1 - s.replace(/\x1b\[[0-9;]*m/g, '').length)) + c(33, '┃');
  console.log(c(33, `\n┏${bar}┓`));
  console.log(row(c(1, ' '.repeat(Math.floor((w - 12) / 2)) + 'L O S T  :(')));
  console.log(row(''));
  for (const t of wrap(`“${l.text}”`, w - 4)) console.log(row(c(36, '  ' + t)));
  console.log(row(''));
  console.log(row(`Last seen: ${l.file}`));
  console.log(row(`on ${l.d}, ${lastSeen()}.`));
  for (const t of wrap(`Went missing in “${l.s}” (${l.h}).`, w - 2)) console.log(row(c(2, t)));
  console.log(row(`Answers to: ${answersTo(l.text)}.`));
  console.log(row(c(1, `REWARD: ${reward()}`)));
  console.log(c(33, `┗${bar}┛`));
}

if (args[0] === 'board') {
  const by = {};
  for (const l of lost) by[l.file] = (by[l.file] || 0) + 1;
  console.log(c(1, `\n  📋 THE LOST & FOUND NOTICEBOARD: ${lost.length} lines missing, presumed refactored\n`));
  for (const [f, n] of Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`  ${String(n).padStart(5)}  ${f}`);
  console.log(c(2, '\n  None have been found. None have been looked for. The search party is on its lunch break.\n'));
} else {
  const n = Math.max(1, Math.min(10, Number(args[0]) || 1));
  for (let i = 0; i < n; i++) poster(pick(lost));
  console.log(c(2, '\n  If found, please return to the git history. Do not feed to the gremlin.\n'));
}

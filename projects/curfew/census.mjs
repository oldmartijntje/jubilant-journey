#!/usr/bin/env node
// The annual (daily) moth census. Moths migrate towards whichever projects glowed brightest today,
// i.e. got the most commits. Each commit to a project attracts one moth. They are not picky.
//   node projects/curfew/census.mjs [--since="1 week ago"] [--no-color]
import { execFileSync } from 'node:child_process';

const color = !process.argv.includes('--no-color') && process.stdout.isTTY !== false;
const c = (n, s) => (color ? `\x1b[${n}m${s}\x1b[0m` : s);
const sinceArg = (process.argv.find(a => a.startsWith('--since=')) || '').slice(8) || 'midnight';

let out = '';
try { out = execFileSync('git', ['log', `--since=${sinceArg}`, '--format=@@%H', '--name-only'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); }
catch { console.error('🦋 The census-takers cannot find a git repo. They flutter off.'); process.exit(1); }

const glow = {};
for (const commit of out.split('@@').filter(Boolean)) {
  const places = new Set(commit.split('\n').slice(1).filter(Boolean).map(f =>
    f.startsWith('projects/') ? f.split('/')[1] : f.startsWith('notes/') ? 'notes' : f.startsWith('.') ? 'the attic' : 'the museum halls'));
  for (const p of places) glow[p] = (glow[p] || 0) + 1;
}

const ranked = Object.entries(glow).sort((a, b) => b[1] - a[1]);
const total = ranked.reduce((a, [, n]) => a + n, 0);
const species = ['🦋', '🦋', '🦋', '🪰', '🦋', '🐛'];
const swarm = n => Array.from({ length: Math.min(n, 30) }, (_, i) => species[(i * 7 + n) % species.length]).join('') + (n > 30 ? c(2, ` +${n - 30}`) : '');

console.log(c(1, `\n  🏮 THE MOTH CENSUS  ·  since ${sinceArg}\n`));
if (!total) {
  console.log(c(2, '  No commits, no glow. The moths have gone to the neighbours\' porch. It is less silly there.\n'));
  process.exit(0);
}
const w = Math.max(...ranked.map(([p]) => p.length));
for (const [place, n] of ranked) console.log(`  ${place.padEnd(w)}  ${String(n).padStart(3)}  ${swarm(n)}`);

const [top] = ranked[0], least = ranked[ranked.length - 1][0];
console.log(`\n  ${c(33, `Total population: ${total} moths.`)} The brightest porch is ${c(1, top)}.`);
const remarks = [
  `The moths of ${least} report feeling "a bit overlooked, honestly".`,
  `A splinter group has formed around ${top}. They are drafting a constitution.`,
  `Census-takers note an unusual number of moths hovering near the gremlin. Concern is high. Bloop is "just looking".`,
  `One moth was counted twice. It was very proud of itself.`,
  `The moths of ${top} have petitioned for a second lightbulb. Petition pending.`,
];
console.log(c(2, `  ${remarks[total % remarks.length]}\n`));

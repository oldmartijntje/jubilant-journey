// node projects/too-many-doors/roll.mjs [--seed N] [--rolls N]
// The terminal version, for the Basement: the first corridor of the museum's doors (read from index.html,
// newest first, as the front page shows them), and an evening of d20 rolls against them, using the very
// same rules as the userscript. Plain ASCII. The seed is today's date unless you give one.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const D = createRequire(import.meta.url)('./too-many-doors.user.js');
const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > 0 ? Number(process.argv[i + 1]) : dflt; };
const today = new Date();
const seed = arg('--seed', today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate());
const rolls = arg('--rolls', 14);
const WIDTH = 6;  // doors in a row of the corridor

const page = fs.readFileSync(path.join(here, '../../index.html'), 'utf8');
const all = [...page.matchAll(/<article class="exhibit"(?: data-tags="([^"]*)")?>[\s\S]*?<h2>([^<]+)<\/h2>[\s\S]*?<div class="meta">([\s\S]*?)<\/div>/g)]
  .map(m => ({ name: m[2], tags: (m[1] || '').split(/\s+/).filter(Boolean), gallery: D.galleryNumber(m[3]) }))
  .reverse();
let doors = all.slice(0, WIDTH * 3).map((d, i) => Object.assign(d, { id: i, top: Math.floor(i / WIDTH) * 100, height: 100, open: false }));

function corridor() {
  const lines = [];
  for (let r = 0; r < doors.length; r += WIDTH) {
    const row = doors.slice(r, r + WIDTH);
    lines.push(row.map(() => ' _______ ').join(''));
    lines.push(row.map(d => (d.open ? ' |     | ' : ' |#####| ')).join(''));
    lines.push(row.map(d => (d.open ? ' | ... | ' : ' |####o| ')).join(''));
    lines.push(row.map(d => ' |DC' + String(D.dcFor(d)).padStart(2) + ' | ').join(''));
    lines.push(row.map(d => ' ' + d.name.slice(0, 7).padEnd(8)).join(''));
  }
  return lines.join('\n');
}

const rng = D.seeded(seed);
console.log(`TOO MANY DOORS. ${all.length} in the museum; here are the first ${doors.length}. (seed ${seed})\n`);
console.log(corridor());
console.log('');
for (let i = 1; i <= rolls && D.shut(doors); i++) {
  const target = D.nearest(doors, 0);
  const turn = D.play(doors, D.rollD20(rng), target.id, 0);
  doors = D.apply(doors, turn);
  console.log(String(i).padStart(2) + '. ' + D.say(turn, doors[turn.target].name));
}
console.log('\n' + corridor() + '\n\n' + D.tally(doors) + ' (And ' + (all.length - doors.length) + ' more down the hall.)');

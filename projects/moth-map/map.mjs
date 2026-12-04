#!/usr/bin/env node
// The Moth Migration Map: an ASCII weather map of the repo. Read-only; writes nothing, anywhere.
//   node projects/moth-map/map.mjs [--still] [--since="midnight"] [--no-color]
// Animates (and colours) only on a TTY, or when FORCE_COLOR is set. Piped = final map only.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const args = process.argv.slice(2);
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const forced = !!process.env.FORCE_COLOR && process.env.FORCE_COLOR !== '0';
const live = (process.stdout.isTTY || forced) && !args.includes('--no-color') && !process.env.NO_COLOR;
const animate = live && !args.includes('--still');
const since = (args.find(a => a.startsWith('--since=')) || '').slice(8) || 'midnight';
const c = (n, s) => (live ? `\x1b[${n}m${s}\x1b[0m` : s);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- the census (same rules as curfew/census.mjs: one commit = one moth per place touched) ----
function region(f) {
  return f.startsWith('projects/') ? f.split('/')[1] : f.startsWith('notes/') ? 'notes' : f.startsWith('.') ? 'the attic' : 'museum halls';
}
function census(args) {
  let out = '';
  try { out = execFileSync('git', ['-C', root, 'log', ...args, '--format=@@%H', '--name-only'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch { return null; }
  const glow = {};
  for (const commit of out.split('@@').filter(Boolean)) {
    for (const p of new Set(commit.split('\n').slice(1).filter(Boolean).map(region))) glow[p] = (glow[p] || 0) + 1;
  }
  return glow;
}
const today = census([`--since=${since}`]);
if (!today) { console.log('The weather station cannot find a git repo. The moths are lost, and so am I.'); process.exit(0); }
const week = census(['--since=8 days ago', '--until=midnight']) || {}; // the previous week = our "normal"

let places = [];
try { places = readdirSync(join(root, 'projects'), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch {}
places = [...new Set([...places, 'notes', 'museum halls', 'the attic', ...Object.keys(today)])].sort();
const pop = Object.fromEntries(places.map(p => [p, today[p] || 0]));
const trend = Object.fromEntries(places.map(p => [p, pop[p] - (week[p] || 0) / 7]));
const total = Object.values(pop).reduce((a, b) => a + b, 0);

// ---- weather-map symbols for density ----
const tier = n => (n === 0 ? 0 : n <= 2 ? 1 : n <= 5 ? 2 : n <= 10 ? 3 : 4);
const SYM = ['', '.', ',', '*', '@'];             // drizzle, rain, snow, hurricane
const SYMC = [0, 36, 34, 37, 31];
const NAMES = ['clear', 'drizzle', 'showers', 'snow flurries', 'MOTHCANE'];

// ---- the map ----
const COLS = 4, CW = 18, CH = 5, INNER = CW - 2;
const rows = Math.ceil(places.length / COLS);
let seed = 0x6d07;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
// Each place gets fixed moth slots (stable across frames) so the animation fills them in.
const slots = {};
for (const p of places) {
  const all = Array.from({ length: INNER * 3 }, (_, i) => i).sort(() => rnd() - 0.5);
  slots[p] = all.slice(0, Math.min(pop[p], INNER * 3));
}
const arrow = p => (trend[p] > 0.75 ? c(32, '^') : trend[p] < -0.75 ? c(33, 'v') : c(2, '-'));

function cell(p, shown) {
  const t = tier(pop[p]);
  const label = (' ' + p.slice(0, INNER - 5) + ' ').padEnd(INNER - 3, '-');
  const lines = [`+${c(1, label)}${arrow(p)}${String(pop[p]).padStart(2)}-+`.replace(/-\+$/, '+')];
  const vis = new Set(slots[p].slice(0, Math.ceil(slots[p].length * shown)));
  for (let r = 0; r < 3; r++) {
    let s = '';
    for (let k = 0; k < INNER; k++) s += vis.has(r * INNER + k) ? c(SYMC[t], SYM[t]) : ' ';
    lines.push(`|${s}|`);
  }
  lines.push(`+${'-'.repeat(INNER)}+`);
  return lines;
}
const strip = s => s.replace(/\x1b\[[0-9;]*m/g, '');
function drawMap(shown) {
  const out = [];
  for (let r = 0; r < rows; r++) {
    const cs = Array.from({ length: COLS }, (_, i) => places[r * COLS + i]).map(p => (p ? cell(p, shown) : Array(CH).fill(' '.repeat(CW))));
    for (let l = 0; l < CH; l++) out.push('  ' + cs.map(x => x[l]).join(' '));
  }
  return out;
}
const legend = () => '  ' + [1, 2, 3, 4].map(t => `${c(SYMC[t], SYM[t])} ${NAMES[t]}`).join('   ') + `    ${c(32, '^')} gaining  ${c(33, 'v')} fading`;

// ---- the broadcast ----
const ranked = [...places].sort((a, b) => pop[b] - pop[a] || a.localeCompare(b));
const gain = [...places].sort((a, b) => trend[b] - trend[a])[0];
const lose = [...places].sort((a, b) => trend[a] - trend[b])[0];
const top = ranked[0];
const hurricanes = places.filter(p => tier(pop[p]) === 4);
const calm = places.filter(p => pop[p] === 0).length;
function broadcast() {
  const L = [];
  L.push(`Good evening, and welcome to MOTH WEATHER. I'm your presenter, Captain Flutterby, and yes, I am attracted to the studio lights.`);
  if (!total) {
    L.push(`Since ${since}: nothing. A high-pressure ridge of absolutely no commits sits over the whole repo. The moths have gone to the neighbours' porch.`);
    L.push(`Outlook: dim. Goodnight, and keep a lamp lit.`);
    return L;
  }
  if (lose !== gain && trend[lose] < -0.75 && trend[gain] > 0.75)
    L.push(`A cold front of moths is moving in from ${lose}/ and heading straight for ${gain}/. Residents of ${gain} should expect heavy flapping.`);
  else if (trend[gain] > 0.75) L.push(`A warm front of moths is building over ${gain}/. Nobody asked them to. They simply love it there.`);
  else L.push(`A stable moth pattern across the repo today. The front is cancelled. I am as disappointed as you are.`);
  L.push(hurricanes.length
    ? `MOTHCANE WARNING for ${hurricanes.join(' and ')}. ${pop[top]} moths in ${top}! Secure your lamps and your lampshades.`
    : `No MOTHCANES today. The busiest region, ${top}, has just ${pop[top]} moth${pop[top] === 1 ? '' : 's'}: ${NAMES[tier(pop[top])]} at worst.`);
  L.push(`Further out, ${calm} of ${places.length} regions are clear and dry, and the moths there are filing complaints about being forecast at.`);
  const q = [`Tomorrow: scattered flapping, with a ${Math.min(99, 20 + total)}% chance of lamps.`, `Tomorrow: cloudy with a chance of commits.`, `Tomorrow: ${gain} stays bright. ${lose} should consider a lightbulb.`];
  L.push(q[total % q.length] + ` Goodnight!`);
  return L;
}
const wrap = (s, w = 74) => { const o = []; let l = ''; for (const wd of s.split(' ')) { if ((l + ' ' + wd).length > w) { o.push(l); l = wd; } else l = l ? l + ' ' + wd : wd; } return o.concat(l); };
const titleLine = c(1, `  MOTH MIGRATION MAP  ·  since ${since}  ·  ${total} moths`);
const speech = () => ['', ...broadcast().flatMap(s => wrap(s).map((l, i) => (i ? '      ' : '  (o) ') + l)), ''];
const presenter = f => (f % 2 ? '  \\(o)/ ' : '  /(o)\\ ');

// ---- show time ----
if (!animate) {
  console.log('\n' + titleLine + '\n');
  console.log(drawMap(1).join('\n'));
  console.log('\n' + legend() + '\n' + speech().join('\n'));
} else {
  const FRAMES = 14;
  const height = rows * CH + 4;
  console.log();
  for (let f = 0; f <= FRAMES; f++) {
    const lines = [titleLine, '', ...drawMap(f / FRAMES), '', legend() + '  ' + presenter(f) + c(2, 'migrating' + '.'.repeat(f % 4))];
    if (f) process.stdout.write(`\x1b[${height}A`);
    process.stdout.write(lines.map(l => l + '\x1b[K').join('\n') + '\n');
    await sleep(110);
  }
  for (const l of speech()) { console.log(l); await sleep(l ? 250 : 0); }
}

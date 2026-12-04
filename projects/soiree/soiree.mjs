#!/usr/bin/env node
// The Poetry Soirée: haiku from commit-haiku, each paired with a commit from the sommelier.
//   node projects/soiree/soiree.mjs [--courses 3] [--style zen|dramatic|corporate] [--seed N] [--slow]
// Colour only on a TTY (or FORCE_COLOR); NO_COLOR is honoured.

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const opt = (name, def) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : def; };
if (argv.includes('--help') || argv.includes('-h')) {
  console.log('usage: soiree.mjs [--courses 1-5] [--style zen|dramatic|corporate] [--seed N] [--slow]');
  process.exit(0);
}
const STYLES = ['zen', 'dramatic', 'corporate'];
const courses = Math.max(1, Math.min(5, Number(opt('courses', 3)) || 3));
const style = STYLES.includes(opt('style', '')) ? opt('style') : null; // null = rotate
const seed = Number(opt('seed', Date.now() % 100000)) || 1;
const slow = argv.includes('--slow');

const useColor = process.env.FORCE_COLOR ? process.env.FORCE_COLOR !== '0' : (process.stdout.isTTY && !process.env.NO_COLOR);
const c = n => s => (useColor ? `\x1b[${n}m${s}\x1b[0m` : s);
const [bold, dim, red, green, yellow, cyan] = [1, 2, 31, 32, 33, 36].map(c);
const wine = c('38;5;125'), gold = c('38;5;179');
const sleep = ms => (slow ? new Promise(r => setTimeout(r, ms)) : null);
const say = async (s = '', ms = 250) => { console.log(s); await sleep(ms); };

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', cwd: root, stdio: ['ignore', 'pipe', 'ignore'] });

function haiku(sty, sd) {
  try {
    const out = run('python3', ['projects/commit-haiku/haiku.py', '--style', sty, '--seed', String(sd)]);
    const rows = out.split('\n').filter(l => l.startsWith('   | ')).map(l => l.replace(/^   \| /, '').replace(/ \|$/, '').trim());
    if (rows.length >= 3) return { lines: rows.slice(0, 3), sig: rows[3] || '' };
  } catch {}
  return { lines: ['the porch light flickers', 'a moth recites to no one', 'the poem is lost'], sig: '— A Moth, improvising' };
}

function bottle(sha) {
  try {
    const out = run('node', ['projects/sommelier/sommelier.mjs', sha, '--no-color']).split('\n');
    const f = k => (out.find(l => l.trim().startsWith(k)) || '').replace(k, '').trim();
    const score = (out.join('\n').match(/(\d+)\/100/) || [])[1] || '?';
    return { grape: f('Grape'), region: f('Region'), nose: f('Nose'), finish: f('Finish'), pairs: f('Pairs with'), score };
  } catch { return null; }
}

function recentCommits(n) {
  try {
    return run('git', ['log', `-n${n}`, '--format=%h\x1f%s']).split('\n').filter(Boolean).map(l => l.split('\x1f'));
  } catch { return []; }
}

const box = (lines, w = 58) => {
  const top = gold('  ╔' + '═'.repeat(w) + '╗'), bot = gold('  ╚' + '═'.repeat(w) + '╝');
  const mid = lines.map(l => { const pad = w - l.length, L = Math.floor(pad / 2); return gold('  ║') + ' '.repeat(L) + l + ' '.repeat(pad - L) + gold('║'); });
  return [top, ...mid, bot].join('\n');
};

const REACTIONS = [
  ['Baron Gerald', 'HONK.', 'honks precisely at the quietest line, then looks pleased'],
  ['Bloop', 'is that a poem or a diff', 'eats the garnish and tries to applaud with both hands'],
  ['Dusty', 'sniffles', 'declares it "very dusty, in the good way"'],
  ['Flutter', 'ooooh', 'flutters twice and forgets what was said'],
  ['Wick', 'nods slowly', 'writes "5-7-5" in a notebook and underlines it'],
  ['Sir Bartholomew Wigglesworth III', 'lowers his wings', 'wipes a tear and insists it is merely pollen'],
];

const ymd = new Date().toISOString().slice(0, 10);
const cmts = recentCommits(courses);
const wick = 'Wick';

await say();
await say(box(['', gold('✦  THE POETRY SOIRÉE  ✦'), '', 'An evening of haiku, each paired with a commit', 'chosen to be drunk alongside it', '', `Hosted by ${wick}, porch light permitting`, `Dress: wings.  Date: ${ymd}`, 'RSVP: flutter', '']), 600);
await say(dim('\n  Guests arrive: Bloop (already too loud), Baron Gerald (goose),\n  Dusty, Flutter, and Sir Bartholomew Wigglesworth III (early, tragic).\n'), 400);
await say(`  ${bold(wick)} taps a glass. ${dim('"Friends. Moths. Goose. Gremlin. Tonight we taste the repository."')}`, 600);
await say(`  ${yellow('Toast:')} To every commit that tried; may your history stay linear and your tea stay warm. ${yellow('🥂')}\n`, 500);

for (let i = 0; i < courses; i++) {
  const sty = style || STYLES[i % STYLES.length];
  const h = haiku(sty, seed + i);
  await say(wine(bold(`  ── Course ${i + 1} of ${courses}: a ${sty} haiku ──`)), 400);
  await say();
  for (const l of h.lines) await say('        ' + bold(l), 700);
  if (h.sig) await say('                       ' + dim(h.sig), 300);
  await say();
  const cm = cmts[i];
  const b = cm && bottle(cm[0]);
  if (cm && b) {
    await say(`  ${wine('🍷')} ${cyan('To drink with it:')} ${bold(`"${cm[1]}"`)} ${dim(`(${cm[0]})`)}`);
    await say(`     ${dim(`${b.grape}, from ${b.region}`)}`);
    await say(`     ${dim('Nose:')} ${b.nose}`);
    await say(`     ${dim('Finish:')} ${b.finish}`);
    await say(`     ${wine(bold(b.score + '/100'))}  ${dim('pairs with ' + b.pairs)}`, 300);
  } else {
    await say(`  ${wine('🍷')} ${cyan('To drink with it:')} water, the cellar being unavailable.`);
  }
  await say();
  const [who, line, act] = REACTIONS[(i * 2 + seed) % REACTIONS.length];
  const [who2, line2, act2] = REACTIONS[(i * 2 + seed + 1) % REACTIONS.length];
  await say(`  ${green(who)}: "${line}" ${dim('(' + act + ')')}`, 400);
  await say(`  ${green(who2)}: "${line2}" ${dim('(' + act2 + ')')}`, 400);
  if (i === Math.floor(courses / 2)) {
    await say(`  ${red('Bloop')} ${dim('(unruly)')}: knocks over a glass. Baron Gerald honks in the silence that follows. Nobody mentions it.`, 500);
  }
  await say();
}

await say(gold('  ' + '✦ '.repeat(14)), 400);
await say(`  ${bold('Closing')}: ${wick} dims the porch light by one notch.`);
await say(`  Sir Bartholomew Wigglesworth III rises, bows to the lamp, and says:`);
await say(`  ${dim('"A poem, like a moth, is brief, and drawn to something brighter than itself."')}`);
await say(`  Baron Gerald honks once, in agreement. Bloop is asleep in the garnish.`);
await say(dim('\n  — the soirée is concluded; please take a commit for the road —\n'));

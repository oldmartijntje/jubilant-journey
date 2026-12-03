#!/usr/bin/env node
// The commit-message sommelier. Swirls, sniffs, and rates your commit messages like fine wine.
//   node projects/sommelier/sommelier.mjs              taste the latest commit
//   node projects/sommelier/sommelier.mjs <sha>        taste a particular vintage
//   node projects/sommelier/sommelier.mjs flight [n]   a tasting flight of the last n (default 5)
//   node projects/sommelier/sommelier.mjs cellar       the finest and most regrettable bottles in the cellar
//   add --no-color for a plain glass

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';

const args = process.argv.slice(2).filter(a => a !== '--no-color');
const color = !process.argv.includes('--no-color') && process.stdout.isTTY !== false;
const c = (n, s) => (color ? `\x1b[${n}m${s}\x1b[0m` : s);
const [bold, dim, red, green, yellow, magenta, cyan] = [1, 2, 31, 32, 33, 35, 36].map(n => s => c(n, s));
const wine = s => c('38;5;125', s);

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

function commits(range = [], n) {
  const SEP = '\x1e', F = '\x1f', END = '\x1d';
  const out = git('log', ...(n ? [`-n${n}`] : []), `--format=${SEP}%H${F}%an${F}%aI${F}%s${F}%b${END}`, '--name-only', ...range);
  return out.split(SEP).filter(chunk => chunk.trim()).map(chunk => {
    const [meta, fileList = ''] = chunk.split(END);
    const [sha, author, date, subject, body = ''] = meta.split(F);
    const files = fileList.split('\n').map(f => f.trim()).filter(Boolean);
    return { sha, author, date: new Date(date), subject, body: body.trim(), files };
  });
}

// deterministic choice from a commit, so a bottle always tastes the same
const pickFor = (sha, salt, list) => list[crypto.createHash('md5').update(sha + salt).digest().readUInt32LE(0) % list.length];

function taste(cm) {
  const s = cm.subject, lower = s.toLowerCase(), body = cm.body.replace(/Co-Authored-By:.*$/gim, '').trim();
  const hour = cm.date.getHours();
  const notes = [], faults = [];
  let score = 82;

  const scope = (s.match(/^([\w-]+):\s/) || [])[1];
  const verb = (s.match(/^(?:[\w-]+:\s*)?(\w+)/) || [, 'Mystery'])[1];
  const cap = w => w[0].toUpperCase() + w.slice(1).toLowerCase();
  const grape = {
    add: 'Addition Blanc', fix: 'Fixeaux Noir', remove: 'Deletion Rosé', delete: 'Deletion Rosé', update: 'Updatier',
    refactor: 'Refactorno', wip: 'Vin de WIP', merge: 'Merlot de Merge', revert: 'Revertanillo', trim: 'Trimbernet',
    first: 'Premier Cru', make: 'Makeaux', move: 'Mouvèdre', rename: 'Renommé', bump: 'Bumpolais',
  }[verb.toLowerCase()] || (scope ? `Château ${cap(scope)}` : `Cuvée ${cap(verb)}`);

  const region = (() => {
    const tops = {};
    for (const f of cm.files) { const t = f.includes('/') ? f.split('/').slice(0, f.startsWith('projects/') ? 2 : 1).join('/') : 'the Root Valley'; tops[t] = (tops[t] || 0) + 1; }
    const top = Object.entries(tops).sort((a, b) => b[1] - a[1])[0];
    if (!top) return 'an unknown hillside';
    const name = top[0].replace(/^projects\//, '');
    return name === 'the Root Valley' ? name : `the ${name[0].toUpperCase()}${name.slice(1)} Estate`;
  })();

  // bouquet
  if (/^\w[\w-]*: /.test(s)) { notes.push('a crisp, well-labelled scope'); score += 4; }
  if (s.length > 72) { notes.push('a long, rambling nose'); score -= 6; }
  else if (s.length < 12) { notes.push('so thin it is barely there'); score -= 10; }
  else notes.push(pickFor(cm.sha, 'nose', ['ripe cherry and fresh semicolons', 'cut grass and lint', 'warm toast and a faint git stash', 'blackcurrant and optimism', 'old oak and older TODOs', 'moth wings and porch light']));
  if (/[!]/.test(s)) { notes.push('an exclamation of youthful enthusiasm'); score += 1; }
  if (/\p{Extended_Pictographic}/u.test(s)) { notes.push('an emoji, which some critics call vulgar and we call fun'); score += 2; }
  if (/\b(oops|typo|whoops|again|actually|really)\b/.test(lower)) { notes.push('a distinct note of regret'); score -= 5; }
  if (/\bwip\b|todo|temp|hack/.test(lower)) { faults.push('corked: a WIP was bottled before it was ready'); score -= 12; }
  if (/^(fix|update|changes|stuff|misc|asdf)\.?$/i.test(s.trim())) { faults.push('no label at all; possibly bathtub wine'); score -= 25; }
  if (/\b(first|human|record|finally)\b/.test(lower)) { notes.push('a celebratory sparkle'); score += 3; }
  if (/\b(silly|gremlin|bloop|moth|duck|kale|quack)\b/.test(lower)) { notes.push('unmistakable gremlin terroir'); score += 2; }

  // body: the palate
  if (body.length > 160) { notes.push('a full, explanatory body'); score += 6; }
  else if (body.length > 0) { notes.push('a light but present body'); score += 3; }
  else notes.push('no body to speak of');

  if (/Co-Authored-By: Claude/i.test(cm.body)) notes.push('blended with a little help from a friend');
  if (cm.files.length > 15) { notes.push(`${cm.files.length} files in one bottle: robust, perhaps too robust`); score -= 3; }

  // finish, by the hour it was bottled
  const finish = hour >= 23 || hour < 5 ? 'a long, late-night finish of caffeine and resolve'
    : hour >= 19 ? 'an evening finish, with hints of curfew'
    : hour < 9 ? 'a bright morning finish' : 'a sensible daytime finish';

  // the sommelier's mood on the day, plus how close the subject is to the sweet spot of ~50 characters
  score += (crypto.createHash('md5').update(cm.sha).digest()[0] % 15) - 7;
  score -= Math.round(Math.abs(s.length - 50) / 8);
  score = Math.max(41, Math.min(100, score));
  const pairing = pickFor(cm.sha, 'pair', [
    'a plate of semicolons', 'a revert, just in case', 'cold pizza at 2am', 'a rubber duck', 'the gift shop (sold out)',
    'a strongly worded code review', 'a single kale leaf, ironically', 'a quiet evening and green CI', 'Bloop, who will drink it',
  ]);
  return { grape, region, notes, faults, finish, score, pairing };
}

const stars = sc => '🍇'.repeat(Math.max(1, Math.round((sc - 40) / 12)));
const verdict = sc => sc >= 95 ? 'Exceptional. Lay it down for decades.' : sc >= 88 ? 'A lovely bottle.'
  : sc >= 78 ? 'Perfectly drinkable.' : sc >= 65 ? 'Cooking wine.' : 'Pour it on the roses.';

function card(cm, { short = false } = {}) {
  const t = taste(cm);
  const vintage = cm.date.toISOString().slice(0, 10);
  if (short) {
    return `  ${wine(bold(String(t.score).padStart(3)))} ${stars(t.score).padEnd(12)} ${dim(cm.sha.slice(0, 7))} ${cm.subject.slice(0, 60)}${cm.subject.length > 60 ? '…' : ''}\n` +
      `      ${dim(`${t.grape}, ${t.region}: ${t.faults[0] || t.notes.find(n => !/scope|body/.test(n)) || t.notes[0]}.`)}`;
  }
  return [
    '',
    `  ${wine('🍷')}  ${bold(`"${cm.subject}"`)}`,
    `      ${dim(`${cm.sha.slice(0, 7)} · vintage ${vintage} · bottled by ${cm.author}`)}`,
    '',
    `  ${cyan('Grape')}     ${t.grape}`,
    `  ${cyan('Region')}    ${t.region}`,
    `  ${cyan('Nose')}      ${t.notes.slice(0, 2).join(', ')}`,
    `  ${cyan('Palate')}    ${t.notes.slice(2).join(', ') || 'politely neutral'}`,
    `  ${cyan('Finish')}    ${t.finish}`,
    ...t.faults.map(f => `  ${red('Fault')}     ${f}`),
    `  ${cyan('Pairs with')} ${t.pairing}`,
    '',
    `  ${wine(bold(`${t.score}/100`))}  ${stars(t.score)}  ${yellow(verdict(t.score))}`,
    '',
  ].join('\n');
}

try {
  const [cmd, arg] = args;
  if (cmd === 'flight') {
    const n = Math.max(1, Math.min(30, Number(arg) || 5));
    console.log(bold(`\n  🍷 A tasting flight of the last ${n} vintages\n`));
    for (const cm of commits([], n)) console.log(card(cm, { short: true }));
    console.log(dim('\n  The sommelier rinses the glass with a commit you have not written yet.\n'));
  } else if (cmd === 'cellar') {
    const all = commits().map(cm => ({ cm, t: taste(cm) })).sort((a, b) => b.t.score - a.t.score || a.cm.date - b.cm.date);
    console.log(bold(`\n  🗝️  The cellar holds ${all.length} bottles.\n`));
    console.log(green('  The finest:'));
    for (const { cm } of all.slice(0, 3)) console.log(card(cm, { short: true }));
    console.log(red('\n  The most regrettable:'));
    for (const { cm } of all.slice(-3).reverse()) console.log(card(cm, { short: true }));
    const avg = Math.round(all.reduce((a, b) => a + b.t.score, 0) / all.length);
    console.log(`\n  ${dim('House average:')} ${wine(bold(avg))}. ${dim(verdict(avg))}\n`);
  } else if (cmd === 'help' || cmd === '--help') {
    console.log('usage: sommelier.mjs [<sha> | flight [n] | cellar] [--no-color]');
  } else {
    const [cm] = commits(cmd ? [cmd] : [], 1);
    if (!cm) throw new Error('empty cellar');
    console.log(card(cm));
  }
} catch (e) {
  console.error(e.message.startsWith('Command failed') ? '  🍷 No such vintage in this cellar. The sommelier sniffs the empty glass anyway.' : `  🍷 The sommelier peers into an empty glass. (${e.message.split('\n')[0]})`);
  process.exit(1);
}

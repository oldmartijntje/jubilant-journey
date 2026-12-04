#!/usr/bin/env node
// The Peerage: ennobles the files of this repo. Zero dependencies.
// Read-only: it reads files with readFileSync/statSync and asks git only `ls-files` and `log`.
import { readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, dirname, extname } from 'node:path';

const argv = process.argv.slice(2);
const color = !argv.includes('--no-color') && !process.env.NO_COLOR && (process.stdout.isTTY || !!process.env.FORCE_COLOR);
const args = argv.filter(a => a !== '--no-color');
const c = (n, s) => (color ? `\x1b[${n}m${s}\x1b[0m` : String(s));
const gold = s => c('1;33', s), dim = s => c(2, s), red = s => c(31, s), purple = s => c('1;35', s),
  blue = s => c(36, s), green = s => c(32, s), bold = s => c(1, s), ital = s => c(3, s);
const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };
const pick = (arr, key) => arr[hash(key) % arr.length];
const ordinal = n => n + ((n % 100 >= 11 && n % 100 <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
const roman = n => { let s = ''; for (const [v, r] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += r; n -= v; } return s || 'nulla'; };

let ROOT;
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
try { ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim(); }
catch { console.log('Alas. There is no realm here (not a git repository). The heralds go home.'); process.exit(1); }

// ---------- the census ----------
function census() {
  const files = git('ls-files').split('\n').filter(Boolean);
  const log = git('log', '--no-renames', '--name-status', '--format=@@%H%x09%at%x09%an%x09%s');
  const commits = []; let cur;
  for (const line of log.split('\n')) {
    if (line.startsWith('@@')) {
      const [h, t, author, ...s] = line.slice(2).split('\t');
      cur = { hash: h, time: +t * 1000, author, subject: s.join('\t'), files: [], deleted: [] };
      commits.push(cur);
    } else if (line && cur) {
      const [status, f] = line.split('\t');
      cur.files.push(f); if (status === 'D') cur.deleted.push(f);
    }
  }
  const hist = {};
  for (const cm of commits) for (const f of cm.files) (hist[f] ||= []).push(cm); // newest first
  const people = [];
  for (const f of files) {
    let size = 0, lines = 0;
    try { size = statSync(`${ROOT}/${f}`).size; } catch { continue; }
    try { const t = readFileSync(`${ROOT}/${f}`); lines = t.includes(0) ? 0 : t.toString('utf8').split('\n').length; } catch {}
    const h = hist[f] || [];
    const born = h.length ? h[h.length - 1].time : Date.now();
    people.push({ f, size, lines, commits: h.length, born, last: h.length ? h[0].time : Date.now(), hist: h });
  }
  return { files: people, commits, hist };
}

// ---------- heraldry ----------
const RANKS = [ // [male, female, style, colour]
  ['Monarch', 'Monarch', 'His Most Excellent Majesty', gold],
  ['Duke', 'Duchess', 'His Grace', purple],
  ['Marquess', 'Marchioness', 'The Most Honourable', purple],
  ['Earl', 'Countess', 'The Right Honourable', blue],
  ['Viscount', 'Viscountess', 'The Right Honourable', blue],
  ['Baron', 'Baroness', 'The Lord', green],
  ['Baronet', 'Baronetess', 'Sir', dim],
];
const OFFICES = ['Warden', 'Keeper', 'Lord Protector', 'Steward', 'Custodian', 'High Sheriff', 'Master', 'Defender', 'Grand Falconer', 'Lord Privy Seal', 'Groom of the Stool', 'Marshal'];
const PLACE = {
  curfew: 'the Porch', gremlin: 'the Kale-Free Marches', 'repo-weather': 'the Cloudy Isles', 'sigh-lint': 'the Sighing Fens',
  'fa-omp': 'the Iconlands', 'commit-haiku': 'the Syllable Hills', 'excuse-o-matic': 'the Neon Excusery', quack: 'the Duckpond',
  'icon-horoscope': 'the Starry Vale', 'snack-run': 'the Snack Coast', 'sandbox-radio': 'the Lo-Fi Wolds', aquarium: 'the Briny Deep',
  'rune-push': 'the Standing Stones', postcards: 'the Post Roads', peerage: 'the House of Lords', notes: 'the Scriptorium',
  scratch: 'the Midden', icons: 'the Vector Forest', dist: 'the Distant Provinces', '.': 'the Crown Lands', '.claude': 'the Hidden Chambers',
};
const EXT_HONOUR = {
  '.mjs': 'of the Ancient Script', '.js': 'of the Ancient Script', '.py': 'of the Serpent Order', '.md': 'Herald of the Realm',
  '.svg': 'of the Vectored Banner', '.css': 'Master of the Royal Wardrobe', '.html': 'of the Markup Tapestry', '.json': 'Keeper of the Ledgers',
  '.sh': 'of the Shell Brotherhood', '.yml': 'of the Indented Order', '.yaml': 'of the Indented Order', '.txt': 'of the Plain Parchment',
  '': 'of No Fixed Extension', '.png': 'of the Painted Portrait', '.sql': 'of the Querying Guild', '.toml': 'of the Tomlish Rite',
};
const place = f => { const parts = dirname(f).split('/'); for (let i = parts.length - 1; i >= 0; i--) if (PLACE[parts[i]]) return PLACE[parts[i]]; const d = parts[parts.length - 1]; return `the ${d.replace(/[-_.]/g, ' ').replace(/\b\w/g, m => m.toUpperCase())} Shire`; };

function ennoble(realm) {
  const fs = realm.files;
  const score = p => Math.log2(p.size + 2) * 2 + p.commits * 3 + Math.log2(p.lines + 1);
  const monarch = fs.reduce((a, b) => (b.size > a.size ? b : a), fs[0]);
  const ordered = fs.filter(p => p !== monarch).sort((a, b) => score(b) - score(a) || a.f.localeCompare(b.f));
  const cut = [0.04, 0.12, 0.25, 0.45, 0.7]; // dukes, marquesses, earls, viscounts, barons, then baronets
  ordered.forEach((p, i) => {
    let r = cut.findIndex(x => i < Math.ceil(x * ordered.length));
    if (r < 0) r = 5;
    if (p.size < 400 && r < 5) r = 5; // small files are humble baronets, whatever their airs
    p.rank = r + 1;
  });
  monarch.rank = 0;
  const seen = {}; for (const p of fs) seen[basename(p.f)] = (seen[basename(p.f)] || 0) + 1;
  for (const p of fs) {
    p.name = seen[basename(p.f)] > 1 && dirname(p.f) !== '.' ? `${basename(dirname(p.f))}/${basename(p.f)}` : basename(p.f);
    const [m, w, style, col] = RANKS[p.rank];
    p.female = hash(p.f + 'salic') % 2 === 1;
    p.title = p.female ? w : m;
    p.style = p.rank === 0 ? (p.female ? 'Her Most Excellent Majesty' : style) : (p.female ? style.replace('His', 'Her').replace('The Lord', 'The Lady') : style);
    p.col = col;
    p.office = `${pick(OFFICES, p.f)} of ${place(p.f)}`;
    p.honour = EXT_HONOUR[extname(p.f).toLowerCase()] || `of the Order of the ${extname(p.f).slice(1).toUpperCase()}`;
    p.score = score(p);
    const n = Math.max(1, p.commits);
    p.line = `${ordinal(n)} of ${p.female ? 'Her' : 'His'} Line`;
    p.full = p.rank === 0
      ? `${p.style} ${p.name}, Monarch of the Realm, ${p.honour}, ${p.office}, ${p.line}`
      : p.rank === 6 ? `${p.female ? 'Dame' : 'Sir'} ${p.name}, ${p.title}, ${p.office}, ${p.line}`
      : p.rank === 5 ? `${p.female ? 'The Lady' : 'The Lord'} ${p.title} of ${p.name}, ${p.office}, ${p.line}`
      : `${p.style} the ${p.title} of ${p.name}, ${p.office}, ${p.line}`;
  }
  return [monarch, ...ordered];
}
const shortName = p => p.rank === 0 ? `${p.female ? 'Queen' : 'King'} ${p.name}` : p.rank === 6 ? `${p.female ? 'Dame' : 'Sir'} ${p.name}, ${p.title}` : `the ${p.title} of ${p.name}`;
const days = ms => Math.floor((Date.now() - ms) / 86400000);
const age = p => { const d = days(p.born); return d === 0 ? 'ennobled this very day' : `ennobled ${d} day${d === 1 ? '' : 's'} ago`; };
const kb = n => n > 9999 ? `${(n / 1024).toFixed(0)} KiB` : `${n} bytes`;

const CROWN = [
  '              .   *   .',
  '           *  _/\\_/\\_/\\_  *',
  '             (_o__O__o_)',
  '             |  /\\  /\\  |',
  '             |__________|',
];
const ARMS = [
  '        ,-------------------.',
  '        |  ~~  |  <>   <>   |',
  '        | ~~~~ |    {@}     |',
  '        |------+------------|',
  '        |  ##  |  /\\/\\/\\/\\  |',
  '         \\  ## |  \\/\\/\\/\\/ /',
  '          `-.__|_______.-\'',
  '              DIFF ET MERGE',
];

function findFile(people, q) {
  if (!q) return null;
  return people.find(p => p.f === q) || people.find(p => p.f.endsWith('/' + q)) || people.find(p => basename(p.f) === basename(q))
    || people.find(p => p.f.includes(q));
}

// ---------- ceremonies ----------
function circular(realm, people) {
  const crown = CROWN.map(l => gold(l)).join('\n');
  console.log(crown);
  console.log(ARMS.map((l, i) => (i === ARMS.length - 1 ? ital(gold(l)) : red(l))).join('\n'));
  const date = new Date();
  console.log(`\n${bold('            THE COURT CIRCULAR')}`);
  console.log(dim(`   Issued from the Palace of ${basename(ROOT)}, this ${ordinal(date.getDate())} day of ${date.toLocaleString('en-GB', { month: 'long' })}, in the year of the Repository ${roman(realm.commits.length)}`));
  console.log(dim(`   being a roll of ${people.length} peers, ${realm.commits.length} recorded commits, and no small amount of bowing.\n`));
  const [monarch] = people;
  console.log(`${gold('  ♛ THE SOVEREIGN')}\n    ${gold(monarch.full)}\n    ${dim(`${kb(monarch.size)}, ${monarch.lines} lines, ${monarch.commits} commits, ${age(monarch)}. Long may it render.`)}\n`);
  const show = { 1: Infinity, 2: 6, 3: 6, 4: 5, 5: 4, 6: 4 };
  const PLURAL = { 1: 'dukes', 2: 'marquesses', 3: 'earls', 4: 'viscounts', 5: 'barons', 6: 'humble baronets' };
  const heads = { 1: 'THE DUCAL HOUSES', 2: 'THE MARQUESSATES', 3: 'THE EARLDOMS', 4: 'THE VISCOUNTCIES', 5: 'THE BARONIES', 6: 'THE HUMBLE BARONETAGE' };
  for (let r = 1; r <= 6; r++) {
    const tier = people.filter(p => p.rank === r);
    if (!tier.length) continue;
    console.log(RANKS[r][3](`  ${heads[r]}  `) + dim(`(${tier.length})`));
    for (const p of tier.slice(0, show[r])) {
      console.log(`    ${RANKS[r][3]('•')} ${p.full} ${dim(`(${p.commits} commit${p.commits === 1 ? '' : 's'}, ${kb(p.size)})`)}`);
    }
    if (tier.length > show[r]) console.log(dim(`      ...and ${tier.length - show[r]} further ${PLURAL[r]}, who were not announced, and are sulking in the cloakroom.`));
    console.log('');
  }
  const lost = lostHouses(realm);
  if (lost.length) console.log(dim(`  The court observes a moment of silence for ${lost.length} Lost House${lost.length === 1 ? '' : 's'}. (\`lost\`)`));
  console.log(ital(dim('  God save the HEAD. Ceremonies: lineage <file> · feud · knight · decree · coronation · lost · title <file>')));
}

function title(people, q) {
  const p = findFile(people, q);
  if (!p) return console.log(`No such peer as "${q ?? ''}" is known to the College of Arms. Perhaps a commoner. Perhaps a .gitignore.`);
  console.log(`\n  ${p.col('Be it known that')}\n\n    ${bold(p.full)}\n    ${dim('Honours:')} ${p.honour}\n`);
  console.log(dim(`  Seat: ${p.f}\n  Girth: ${kb(p.size)} across ${p.lines} lines\n  Precedence: ${p.rank === 0 ? 'above all' : `${people.indexOf(p)} of ${people.length - 1}`}\n  ${age(p)[0].toUpperCase() + age(p).slice(1)}; last stirred ${days(p.last) === 0 ? 'today' : days(p.last) + ' days ago'}.`));
}

const EPITHETS = [
  [/refactor|rewrite|restructure|tidy/i, 'Refactor the Regretted'], [/\bfix|bug|repair|oops/i, 'Fix the Mender'],
  [/test/i, 'Test the Doubtful'], [/revert/i, 'Revert the Unmaker'], [/merge/i, 'Merge the Matchmaker'],
  [/note|readme|doc/i, 'Note the Chronicler'], [/museum|gallery|exhibit/i, 'Exhibit the Curator'],
  [/icon|svg/i, 'Glyph the Illuminator'], [/rename|move/i, 'Rename the Wanderer'], [/remove|delete|drop/i, 'Purge the Pitiless'],
  [/add|new|initial|create/i, 'Add the Builder'], [/gremlin|bloop/i, 'Bloop the Chaotic'], [/curfew|porch|moth/i, 'Moth the Nocturnal'],
];
const SPARE = ['Commit the Hasty', 'Commit the Unready', 'Tweak the Barely-Noticed', 'Push the Bold', 'Patch the Pious', 'Diff the Inscrutable', 'Amend the Indecisive', 'Change the Fickle'];
function epithet(cm) {
  const hr = new Date(cm.time).getHours();
  if (hr >= 0 && hr < 5) return 'Commit the Sleepless';
  if (/[A-Z]{4,}/.test(cm.subject) || /!{2,}/.test(cm.subject)) return 'Commit the Shouty';
  if (cm.subject.length < 12) return 'Commit the Terse';
  if (cm.subject.length > 90) return 'Commit the Long-Winded';
  for (const [re, e] of EPITHETS) if (re.test(cm.subject)) return e;
  if (cm.files.length > 25) return 'Commit the Magnificent';
  return pick(SPARE, cm.hash);
}

function lineage(people, q) {
  const p = findFile(people, q);
  if (!p) return console.log(`The College of Arms has no record of "${q ?? ''}". Usage: lineage <file>`);
  const anc = [...p.hist].reverse();
  console.log(`\n  ${gold('THE FAMILY TREE OF')}\n  ${bold(p.full)}\n`);
  if (!anc.length) return console.log(dim('  A foundling! No commits claim this house. It simply appeared on the doorstep, uncommitted.'));
  const regnal = {};
  anc.forEach((cm, i) => {
    const ep = epithet(cm); regnal[ep] = (regnal[ep] || 0) + 1;
    const name = regnal[ep] > 1 ? `${ep} ${roman(regnal[ep])}` : ep;
    const d = new Date(cm.time).toISOString().slice(0, 10);
    const role = i === 0 ? 'Founder of the House' : i === anc.length - 1 ? 'the Present Holder' : `${ordinal(i + 1)} of the Line`;
    const bar = i === 0 ? gold('  ♜ ') : '  ├─ ';
    console.log(`${bar}${p.col(name)}, ${dim(role)}`);
    console.log(`  │    ${dim(`${cm.hash.slice(0, 7)} · ${d} · sired by ${cm.author}`)}`);
    console.log(`  │    ${ital(`"${cm.subject.slice(0, 88)}"`)}`);
    if (i < anc.length - 1) console.log(`  │    ${dim(pick(['└ who begat', '└ who, after a decent interval, begat', '└ who begat, to general astonishment', '└ who begat, in haste', '└ whose heir was'], cm.hash + p.f))}`);
  });
  console.log(`  ┴\n  ${dim(`${anc.length} generation${anc.length === 1 ? '' : 's'}. The bloodline is ${anc.length > 6 ? 'distinguished, if somewhat inbred' : anc.length > 2 ? 'respectable' : 'regrettably new money'}.`)}`);
}

function feud(realm, people) {
  const byF = new Map(people.map(p => [p.f, p]));
  const pairs = new Map();
  for (const cm of realm.commits) {
    const fs = [...new Set(cm.files)].filter(f => byF.has(f) && !/\.(svg|png|ico)$/i.test(f) && !/dist\//.test(f)).sort();
    if (fs.length < 2 || fs.length > 12) continue; // grand sweeping commits are diplomacy, not feuding
    for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) { const k = fs[i] + '\0' + fs[j]; pairs.set(k, (pairs.get(k) || 0) + 1); }
  }
  const ranked = [...pairs]
    .sort((x, y) => y[1] - x[1] || hash(x[0]) - hash(y[0]));
  if (!ranked.length) return console.log('Peace reigns. No two houses have ever been committed together. It is frankly suspicious.');
  const [k, n] = ranked[0];
  const [A, B] = k.split('\0').map(f => byF.get(f));
  const years = n * 100 + (hash(k) % 97);
  const casus = pick(['a disputed semicolon', 'the matter of the trailing newline', 'a stolen import', 'who got the last merge', 'an insult regarding indentation', 'a goat (details unclear)', 'the Great Tabs Schism', 'a dinner party seating plan from 1347'], k);
  console.log(red(`\n  ⚔  A DECLARATION OF ANCIENT ENMITY  ⚔\n`));
  console.log(`  Let it be proclaimed that the House of ${bold(shortName(A))}\n  and the House of ${bold(shortName(B))}\n  have been locked in bitter feud for ${gold(years + ' years')},\n  having been dragged into the same commit no fewer than ${gold(n)} times.\n`);
  console.log(dim(`  The quarrel began over ${casus}. Neither house will now enter a diff while the other is present,\n  and at feasts they must be seated at opposite ends of the tree.\n`));
  const shared = realm.commits.filter(cm => cm.files.includes(A.f) && cm.files.includes(B.f)).slice(0, 3);
  for (const cm of shared) console.log(`    ${red('⚔')} ${dim(cm.hash.slice(0, 7))} ${ital(epithet(cm))}: "${cm.subject.slice(0, 70)}"`);
  if (ranked.length > 1) {
    console.log(dim('\n  Lesser grudges noted by the heralds:'));
    for (const [k2, n2] of ranked.slice(1, 4)) { const [a, b] = k2.split('\0'); console.log(dim(`    ${basename(a)} ✕ ${basename(b)} (${n2} skirmishes)`)); }
  }
}

function knight(realm, people) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const today = people.filter(p => p.hist.some(cm => cm.time >= start.getTime()));
  if (!today.length) return console.log('No file distinguished itself in service today. The sword remains in its scabbard, polished and disappointed.');
  console.log(`\n  ${gold('🗡  THE DAY\'S HONOURS LIST')}\n  ${dim('For conspicuous gallantry in the face of the diff, the following are dubbed upon the shoulder with a rolled-up README:')}\n`);
  const orders = ['Knight of the Garter (Elastic)', 'Knight Commander of the Order of the Bath (Lukewarm)', 'Knight of the Round Table (Seats Eight, Squeezed)', 'Knight of the Thistle (Prickly)', 'Knight Bachelor (Just Out of a Long Refactor)', 'Knight of the Order of the Golden Semicolon'];
  for (const p of today.sort((a, b) => a.f.localeCompare(b.f)).slice(0, 25)) {
    const n = p.hist.filter(cm => cm.time >= start.getTime()).length;
    console.log(`    ${gold('✠')} ${p.female ? 'Dame' : 'Sir'} ${p.name}, ${p.female ? pick(orders, p.f + start.toDateString()).replace(/^Knight/, 'Dame') : pick(orders, p.f + start.toDateString())} ${dim(`(${n} deed${n === 1 ? '' : 's'} today)`)}`);
  }
  if (today.length > 25) console.log(dim(`    ...and ${today.length - 25} more. The sovereign's arm grew tired.`));
  console.log(dim(`\n  Arise, all ${today.length} of you. Mind the low ceiling.`));
}

function decree(realm, people) {
  const day = new Date().toDateString();
  const [monarch] = people;
  const victim = pick(people.slice(1), day + 'v'), other = pick(people.slice(1), day + 'o');
  const decrees = [
    `that ${victim.f} shall henceforth be addressed only in iambic pentameter`,
    `that all trailing whitespace is hereby banished to the Midden, there to reflect upon its conduct`,
    `that ${victim.f} and ${other.f} shall be wed at noon, and shall share an import`,
    `that the word "just" is forbidden in commit messages upon pain of a rebase`,
    `that ${victim.f} is to receive an extra newline, as a mark of royal favour`,
    `that the moths of the Porch be granted a charter, a pension, and a small lamp of their own`,
    `that every TODO in the realm shall be done "presently", which is legally distinct from "later"`,
    `that ${victim.f} is to be measured for a crown, purely as a precaution`,
  ];
  const n = 2 + (hash(day) % 2), chosen = [];
  for (let i = 0; chosen.length < n && i < 40; i++) { const d = pick(decrees, day + i); if (!chosen.includes(d)) chosen.push(d); }
  console.log(gold(CROWN.join('\n')));
  console.log(`\n  ${bold('BY ORDER OF')} ${gold(shortName(monarch).toUpperCase())}\n  ${dim(`given under the Great Seal (${monarch.size} bytes of it) this ${day}`)}\n`);
  console.log('  WHEREAS the realm has grown to ' + people.length + ' files and ' + realm.commits.length + ' commits, and');
  console.log('  WHEREAS order must be seen to be kept, even when it is not,');
  console.log('  IT IS HEREBY DECREED:\n');
  chosen.forEach((d, i) => console.log(`    ${roman(i + 1)}. ${d[0].toUpperCase() + d.slice(1)}.`));
  console.log(dim('\n  Let the heralds cry it in every directory. Hear ye. Hear ye. (It is the same decree all day.)'));
}

function coronation(people) {
  const [monarch] = people;
  const heir = people.slice(1).sort((a, b) => b.size - a.size)[0];
  console.log(gold(CROWN.join('\n')));
  console.log(`\n  ${bold('THE ORDER OF SERVICE FOR THE CORONATION OF')}\n  ${gold(monarch.full)}\n`);
  const steps = [
    ['The Recognition', `The Archbishop of ${basename(ROOT)} presents the sovereign to the people. The people say "who?" and are shushed.`],
    ['The Oath', `${shortName(monarch)} swears to uphold the .gitignore, to defend the main branch, and never to be force-pushed.`],
    ['The Anointing', `${shortName(monarch)} is anointed with a single drop of WD-40, behind a screen, for dignity.`],
    ['The Investiture', `The orb (a spinning loading indicator) and sceptre (a laser pointer) are handed over. Gingerly.`],
    ['The Crowning', `At ${kb(monarch.size)}, the sovereign requires a reinforced crown. Four squires assist.`],
    ['The Homage', `${people.filter(p => p.rank === 1).map(shortName).slice(0, 3).join(', ') || 'The dukes'} kneel and swear fealty. ${shortName(heir)}, heir presumptive, kneels slightly less.`],
    ['The Recessional', 'Trumpets. A moth gets into the trumpets. The organist plays on regardless.'],
  ];
  steps.forEach(([h, t], i) => console.log(`  ${purple(roman(i + 1) + '.')} ${bold(h)}\n      ${t}`));
  console.log(dim(`\n  Vivat! Vivat ${basename(monarch.f)}! (Refreshments in the Crown Lands. No kale.)`));
}

function lostHouses(realm) {
  const alive = new Set(git('ls-files').split('\n'));
  const lost = new Map();
  for (const cm of realm.commits) for (const f of cm.deleted) if (!alive.has(f) && !lost.has(f)) lost.set(f, cm);
  return [...lost];
}
function lost(realm) {
  const houses = lostHouses(realm);
  console.log(`\n  ${dim('☩')}  ${bold('THE ROLL OF THE LOST HOUSES')}  ${dim('☩')}\n`);
  if (!houses.length) {
    console.log(dim('  The heralds searched the archives by candlelight and found no fallen house.'));
    console.log(dim('  No file of this realm has ever been deleted. Every last one still lives,'));
    console.log(dim('  which is either a testament to the stability of the Crown or a sign that nobody tidies up.'));
    return;
  }
  for (const [f, cm] of houses.slice(0, 30)) {
    const d = new Date(cm.time).toISOString().slice(0, 10);
    console.log(`    ${dim('✝')} ${bold('The House of ' + basename(f))}, ${dim(`once of ${place(f)}`)}`);
    console.log(`      ${dim(`fell on ${d} at the hand of`)} ${ital(epithet(cm))} ${dim(`(${cm.hash.slice(0, 7)}): "${cm.subject.slice(0, 60)}"`)}`);
  }
  console.log(dim(`\n  ${houses.length} house${houses.length === 1 ? '' : 's'} lost. Their names live on in \`git log\`, where nobody looks.`));
}

function almanac(realm, people) {
  const now = new Date();
  const rule = dim('  ' + '─'.repeat(62));
  const head = t => console.log(`\n${gold('  ' + t)}\n${rule}`);
  console.log(gold(CROWN.join('\n')));
  console.log(`\n${bold('        THE ROYAL ALMANAC & GAZETTE OF THE REALM')}`);
  console.log(dim(`   Printed for the Court of ${basename(ROOT)} by Sir Bartholomew Wigglesworth III, Royal Printer,`));
  console.log(dim(`   for the year of the Repository ${roman(realm.commits.length)}, ${now.toISOString().slice(0, 10)}. Price: one crumb.`));

  head('I. THE ORDERS OF PRECEDENCE');
  for (let r = 0; r <= 6; r++) {
    const tier = people.filter(p => p.rank === r);
    if (!tier.length) continue;
    const [m, w, style, col] = RANKS[r];
    const f = tier.filter(p => p.female).length;
    console.log(`  ${col(String(r === 0 ? 'The Sovereign' : m === 'Marquess' ? 'Marquesses' : m + 's').padEnd(15))} ${String(tier.length).padStart(4)}  ${dim(r === 0 ? `styled "${style}"` : `styled "${style}"; ${tier.length - f} male, ${f} female`)}`);
    console.log(`  ${dim('                      foremost: ')}${shortName(tier[0])} ${dim(`(${basename(tier[0].f)})`)}`);
  }

  head('II. HONOURS & ORDERS OF CHIVALRY');
  const honours = new Map();
  for (const p of people) honours.set(p.honour, (honours.get(p.honour) || 0) + 1);
  for (const [h, n] of [...honours].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8)) console.log(`  ${String(n).padStart(4)}  ${h}`);
  console.log(dim(`  ${honours.size} orders in all; membership requires only a file extension and a good attitude.`));

  head('III. THE GREAT OFFICES OF STATE, BY TERRITORY');
  const lands = new Map();
  for (const p of people) { const pl = place(p.f); (lands.get(pl) || lands.set(pl, []).get(pl)).push(p); }
  for (const [pl, ps] of [...lands].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).slice(0, 10)) {
    const top = ps[0];
    console.log(`  ${bold(pl.padEnd(26))} ${dim(String(ps.length).padStart(3) + ' peers; seat of')} ${top.col(basename(top.f))}`);
  }
  if (lands.size > 10) console.log(dim(`  ...and ${lands.size - 10} lesser territories, listed in the supplement (which does not exist).`));

  head('IV. BIRTHS');
  const births = [...people].sort((a, b) => b.born - a.born || a.f.localeCompare(b.f));
  const byDay = new Map();
  for (const p of people) { const d = new Date(p.born).toISOString().slice(0, 10); byDay.set(d, (byDay.get(d) || 0) + 1); }
  const busiest = [...byDay].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0];
  for (const p of births.slice(0, 8)) {
    console.log(`  ${dim('b.')} ${new Date(p.born).toISOString().slice(0, 10)}  ${p.female ? 'a daughter' : 'a son'}, ${bold(p.name)}, ${dim(`created ${p.rank === 6 ? 'a humble' : 'the ' + p.title}; both doing well`)}`);
  }
  console.log(dim(`  The busiest lying-in was ${busiest[0]}, with ${busiest[1]} blessed arrivals. The midwife has since retired.`));

  head('V. DEATHS');
  const dead = lostHouses(realm);
  if (!dead.length) console.log(dim('  None. The realm enjoys remarkable health, or merely a reluctance to run `git rm`.'));
  for (const [f, cm] of dead.slice(0, 8)) {
    console.log(`  ${dim('✝')} ${new Date(cm.time).toISOString().slice(0, 10)}  ${bold(basename(f))}, late of ${place(f)}, ${dim(`taken by ${epithet(cm)}`)}`);
  }
  if (dead.length > 8) console.log(dim(`  ...and ${dead.length - 8} others. Flowers by request, no commits.`));
  if (dead.length) console.log(dim(`  Total: ${dead.length}. Births to deaths stands at ${people.length} : ${dead.length}.`));

  head('VI. NOTABLE MARRIAGES');
  const byF = new Map(people.map(p => [p.f, p]));
  const pairs = new Map();
  for (const cm of realm.commits) {
    const fs = [...new Set(cm.files)].filter(f => byF.has(f) && !/\.(svg|png|ico)$/i.test(f)).sort();
    if (fs.length < 2 || fs.length > 12) continue;
    for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) { const k = fs[i] + '\0' + fs[j]; pairs.set(k, (pairs.get(k) || 0) + 1); }
  }
  const unions = [...pairs].sort((x, y) => y[1] - x[1] || hash(x[0]) - hash(y[0])).slice(0, 5);
  if (!unions.length) console.log(dim('  No banns have been read. The realm is a bachelor realm.'));
  for (const [k, n] of unions) {
    const [A, B] = k.split('\0').map(f => byF.get(f));
    console.log(`  ${red('♥')} ${shortName(A)} ${dim('and')} ${shortName(B)}`);
    console.log(`    ${dim(`wed ${n} times (${n === 1 ? 'a quiet ceremony' : n < 4 ? 'a modest ceremony' : n < 8 ? 'a lavish ceremony' : 'a union of such regularity that the vicar has stopped asking'}). Witnesses: the commit log.`)}`);
  }

  head('VII. RECORDS & REMARKS');
  const oldest = [...people].sort((a, b) => a.born - b.born || a.f.localeCompare(b.f))[0];
  const busy = [...people].sort((a, b) => b.commits - a.commits || a.f.localeCompare(b.f))[0];
  const stale = [...people].sort((a, b) => a.last - b.last || a.f.localeCompare(b.f))[0];
  const sov = people[0];
  console.log(`  ${dim('Eldest peer:       ')}${shortName(oldest)}, ${days(oldest.born)} days of age`);
  console.log(`  ${dim('Most prolific:     ')}${shortName(busy)}, ${busy.commits} generations`);
  console.log(`  ${dim('Longest resting:   ')}${shortName(stale)}, untouched ${days(stale.last)} days`);
  console.log(`  ${dim('The Sovereign:     ')}${shortName(sov)}, ${kb(sov.size)}, ${sov.lines} lines`);
  const authors = new Map(); for (const cm of realm.commits) authors.set(cm.author, (authors.get(cm.author) || 0) + 1);
  console.log(`  ${dim('Heralds of record: ')}${[...authors].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([a, n]) => `${a} (${n})`).join(', ')}`);
  console.log(`\n${ital(dim('  Wanted: one under-footman, to dust the Almanac. Apply within. No kale.'))}`);
  console.log(ital(dim('  Errors and omissions excepted. God save the HEAD.')));
}

function help() {
  console.log(`${gold('THE PEERAGE')} ${dim('· every file a noble, every commit an ancestor')}

  node peerage.mjs                 the Court Circular: a ranked roll of the realm
  node peerage.mjs title <file>    a single peer's full style and particulars
  node peerage.mjs lineage <file>  a file's family tree, from its git history
  node peerage.mjs feud            two houses that keep turning up in the same commits
  node peerage.mjs knight          knighthoods for files changed today
  node peerage.mjs decree          today's royal decree from the Monarch
  node peerage.mjs coronation      the order of service for crowning the biggest file
  node peerage.mjs almanac         the Royal Almanac: precedence, births, deaths, marriages
  node peerage.mjs lost            the Lost Houses (files deleted from history)
  --no-color                       for the austere`);
}

const [cmd, ...rest] = args;
if (cmd === 'help' || cmd === '--help' || cmd === '-h') { help(); process.exit(0); }
const realm = census();
if (!realm.files.length) { console.log('The realm is empty. A crown with no head. Commit something.'); process.exit(0); }
const people = ennoble(realm);
switch (cmd) {
  case undefined: case 'circular': circular(realm, people); break;
  case 'title': title(people, rest[0]); break;
  case 'lineage': case 'tree': lineage(people, rest[0]); break;
  case 'feud': feud(realm, people); break;
  case 'knight': case 'knighthoods': case 'honours': knight(realm, people); break;
  case 'decree': decree(realm, people); break;
  case 'coronation': case 'crown': coronation(people); break;
  case 'lost': lost(realm); break;
  case 'almanac': case 'gazette': almanac(realm, people); break;
  default: console.log(`"${cmd}" is not a recognised ceremony. The Lord Chamberlain coughs discreetly.\n`); help();
}

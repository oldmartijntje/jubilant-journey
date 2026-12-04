#!/usr/bin/env node
// The Lord Chamberlain: inspects the manners of every file presented at Court. Zero dependencies.
// Read-only: it reads files with readFileSync and asks git only `rev-parse` and `ls-files`.
import { readFileSync, statSync } from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { extname, relative, resolve } from 'node:path';

const argv = process.argv.slice(2);
const color = !argv.includes('--no-color') && !process.env.NO_COLOR && (process.stdout.isTTY || !!process.env.FORCE_COLOR);
const args = argv.filter(a => a !== '--no-color');
const c = (n, s) => (color ? `\x1b[${n}m${s}\x1b[0m` : String(s));
const gold = s => c('1;33', s), dim = s => c(2, s), red = s => c(31, s), purple = s => c('1;35', s),
  blue = s => c(36, s), green = s => c(32, s), bold = s => c(1, s), ital = s => c(3, s);
const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };
const pick = (arr, key) => arr[hash(key) % arr.length];
const ordinal = n => n + ((n % 100 >= 11 && n % 100 <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const SELF = 'projects/chamberlain/chamberlain.mjs';

let ROOT;
try { ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
catch { console.log('The Lord Chamberlain finds no Court here (not a git repository). He retires to his carriage.'); process.exit(1); }

// ---------- the Book of Manners ----------
const JS = new Set(['.mjs', '.js', '.cjs', '.ts']);
const CODE = new Set([...JS, '.py', '.sh', '.css', '.html']);
const GUESTS = new Set([...CODE, '.md', '.yml', '.yaml', '.txt', '.json']);
const RSVP = new RegExp('\\b(TO' + 'DO|FIX' + 'ME|XX' + 'X)\\b');
const SORCERY = new RegExp('\\bev' + 'al\\(|new Func' + 'tion\\(');
const LOOSE = new RegExp('[^=!<>]' + '='.repeat(2) + '[^=]');
const commentish = (ext, line) => /^\s*(\/\/|#|\*|\/\*|<!--)/.test(line) || (JS.has(ext) && /\s\/\/\s/.test(line));

// Each rule: id, breach name, weight (demerits), where it applies, a test, rebukes, and the remedy.
const RULES = [
  { id: 'waistcoat', name: 'An unbuttoned waistcoat', what: 'trailing whitespace', w: 1, test: l => /[ \t]+$/.test(l),
    rebuke: ['A loose thread dangles at the end of this line.', 'The gentleman\'s waistcoat is unbuttoned at the hem.', 'Invisible lint has been observed upon the sleeve.'],
    remedy: 'A valet has been dispatched with a needle and thread.' },
  { id: 'monologue', name: 'Monologuing at dinner', what: 'lines over 140 characters', w: 1, test: (l, ext) => ext !== '.md' && ext !== '.json' && l.length > 140,
    rebuke: ['This line spoke for {n} characters without drawing breath.', 'Three courses were served and cleared while this line was still talking ({n} characters).', 'The candles burned down during this sentence ({n} characters).'],
    remedy: 'Kindly pause for the soup.' },
  { id: 'shouting', name: 'Shouting across the banqueting hall', what: 'console.log / print', w: 2,
    test: (l, ext, cli) => cli ? false : (JS.has(ext) || ext === '.html') ? /console\.(log|warn|error)\(/.test(l) && !commentish(ext, l) : ext === '.py' && /^\s*print\(/.test(l),
    rebuke: ['A guest has bellowed directly at the terminal.', 'Somebody has hollered to the servants\' quarters.', 'Raised voices were heard near the fish course.'],
    remedy: 'One writes a note and has it carried on a silver tray. (Command-line tools, being heralds by trade, are excused.)' },
  // (The Chamberlain spells the following words in pieces, so as not to give offence to himself.)
  { id: 'rsvp', name: 'An unanswered RSVP', what: 'TO' + 'DO / FIX' + 'ME / XX' + 'X', w: 3, test: l => RSVP.test(l),
    rebuke: ['An invitation has sat upon the mantelpiece unanswered.', 'A promise was made to "get to it later". The Court remembers.', 'Regrets were neither sent nor intended.'],
    remedy: 'Reply by return of post, or have the courage to decline.' },
  { id: 'familiarity', name: 'Undue familiarity', what: '\u003d= instead of ===', w: 2, test: (l, ext) => JS.has(ext) && LOOSE.test(l.replace(/(['"`]).*?\1/g, '""')),
    rebuke: ['Two values were compared by their first names.', 'A loose "\u003d=" was used where "===" was expected. One does not hug a duchess.', 'A guest compared types with a wink and a nudge.'],
    remedy: 'Address all values by their full title: "===".' },
  { id: 'archaic', name: 'Archaic forms of address', what: 'var', w: 2, test: (l, ext) => JS.has(ext) && /(^|[;{(\s])var\s+\w/.test(l) && !commentish(ext, l),
    rebuke: ['"var" was uttered. Nobody has said "var" since the old King.', 'A guest addressed the room as "thee" and "thou" ("var").', 'Such hoisting has not been seen at Court since the Restoration.'],
    remedy: '"let" or "const", if you please.' },
  { id: 'bowing', name: 'Bowing too low', what: 'indentation deeper than 24 columns', w: 1,
    test: (l, ext) => ext !== '.md' && ext !== '.html' && ext !== '.json' && /^( {25,}|\t{7,})\S/.test(l),
    rebuke: ['This line is bowing so low it has become stuck.', 'Seven bows deep. A footman is fetching a winch.', 'One admires humility, but this line is now underneath the carpet.'],
    remedy: 'Extract a function and stand up straight.' },
  { id: 'rank', name: 'Pulling rank', what: '!important', w: 2, test: (l, ext) => (ext === '.css' || ext === '.html') && /!important/.test(l),
    rebuke: ['A style has announced that it is "!important". Nobody who is important says so.', 'A declaration has elbowed past the queue.'],
    remedy: 'Specificity is earned, not declared.' },
  { id: 'sorcery', name: 'Consorting with sorcerers', what: 'ev' + 'al( / new Func' + 'tion(', w: 5, test: (l, ext) => JS.has(ext) && SORCERY.test(l) && !commentish(ext, l),
    rebuke: ['A guest was seen conjuring code from a string. The bishop has fainted.'], remedy: 'The witchfinder has been notified.' },
  { id: 'coarse', name: 'Coarse language', what: 'hack / ugly / stupid / wtf in comments', w: 2,
    test: (l, ext) => commentish(ext, l) && /\b(hacky?|ugly|stupid|wtf|damn|crap|gross)\b/i.test(l),
    rebuke: ['Language unbecoming of a palace was overheard in a comment.', 'A comment has used a word the Dowager Countess had to look up.'],
    remedy: 'One may think it. One does not write it down.' },
];
const FILE_RULES = [
  { id: 'farewell', name: 'Leaving without bidding farewell', what: 'no newline at end of file', w: 2, test: t => t.length > 0 && !t.endsWith('\n'),
    rebuke: ['The file left the room without saying goodnight.'], remedy: 'A single newline at the end is all the hostess asks.' },
  { id: 'foreign', name: 'Foreign customs', what: 'CRLF line endings', w: 2, test: t => t.includes('\r\n'),
    rebuke: ['The file kisses on both cheeks (\\r\\n). How continental.'], remedy: 'When at Court, end lines as the Court does.' },
  { id: 'early', name: 'Arriving before being announced', what: 'leading blank line', w: 1, test: t => /^\s*\n/.test(t) && t.trim().length > 0,
    rebuke: ['The file entered before the herald had finished clearing his throat.'], remedy: 'Wait for your name.' },
  { id: 'overstay', name: 'Overstaying one\'s welcome', what: 'over 600 lines', w: 3, test: (t, ext, lines) => ext !== '.json' && lines.length > 600,
    rebuke: ['The file is still here. The staff have begun stacking chairs around it ({n} lines).'], remedy: 'Split into rooms. Palaces have wings for a reason.' },
  { id: 'unannounced', name: 'An unintroduced guest', what: 'markdown without a heading', w: 2, test: (t, ext) => ext === '.md' && t.trim().length > 0 && !/^#{1,6}\s/m.test(t),
    rebuke: ['Nobody knows who this document is. It has no heading.'], remedy: 'A "# Title" at the door, please.' },
  { id: 'silence', name: 'An awkward silence', what: 'three or more blank lines in a row', w: 1, test: t => /\n[ \t]*\n[ \t]*\n[ \t]*\n/.test(t),
    rebuke: ['There was a long, awkward silence. Somebody coughed.'], remedy: 'Two blank lines at most; fill the pause with small talk.' },
  { id: 'gloves', name: 'Mismatched gloves', what: 'tabs and spaces both used for indentation', w: 2,
    test: (t, ext, lines) => ext !== '.md' && lines.some(l => /^\t/.test(l)) && lines.some(l => /^ {2,}\S/.test(l)),
    rebuke: ['One glove is a tab and the other a space. The photographer has refused to continue.'], remedy: 'Choose a pair and keep it.' },
];
const ALL = [...RULES, ...FILE_RULES];

// ---------- the inspection ----------
function inspect(f) {
  const ext = extname(f).toLowerCase();
  let text;
  try {
    if (statSync(`${ROOT}/${f}`).size > 400_000) return null;
    const buf = readFileSync(`${ROOT}/${f}`);
    if (buf.includes(0)) return null;
    text = buf.toString('utf8');
  } catch { return null; }
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (lines.at(-1) === '') lines.pop();
  const breaches = [], cli = text.startsWith('#!');
  for (const r of FILE_RULES) if (r.test(text, ext, lines)) breaches.push({ rule: r, line: 0, n: lines.length });
  lines.forEach((l, i) => { for (const r of RULES) if (r.test(l, ext, cli)) breaches.push({ rule: r, line: i + 1, text: l, n: l.length }); });
  const demerits = breaches.reduce((s, b) => s + b.rule.w, 0);
  const rate = demerits / Math.max(lines.length, 40) * 100;
  return { f, ext, lines, breaches, demerits, rate, verdict: verdictFor(demerits, rate) };
}

const VERDICTS = [
  { max: 0, title: 'Received with the highest honours', mark: '♕', col: gold, note: 'The Order of the Spotless Garter is conferred.' },
  { max: 1.5, title: 'Presented, and found charming', mark: '❦', col: green, note: 'The Queen Mother asked who that delightful file was.' },
  { max: 5, title: 'Admitted, with a raised eyebrow', mark: '❧', col: blue, note: 'Permitted to stay, provided it stands near the curtains.' },
  { max: 12, title: 'Seated below the salt', mark: '☙', col: purple, note: 'Placed at the far end of the table, beside the draught.' },
  { max: Infinity, title: 'Banished to the scullery', mark: '☠', col: red, note: 'It may return when it has learned which fork to use.' },
];
function verdictFor(demerits, rate) { return demerits === 0 ? VERDICTS[0] : VERDICTS.slice(1).find(v => rate <= v.max); }

function guests() {
  const out = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\n').filter(Boolean);
  return out.filter(f => GUESTS.has(extname(f).toLowerCase()) && !/(^|\/)(dist|node_modules|vendor)\//.test(f) && !/\.min\./.test(f) && !/package-lock\.json$/.test(f));
}

// ---------- ceremony ----------
const W = 66;
const rule = (ch = '─') => dim(ch.repeat(W));
const centre = s => { const vis = s.replace(/\x1b\[[0-9;]*m/g, ''); return ' '.repeat(Math.max(0, Math.floor((W - [...vis].length) / 2))) + s; };
const courtDate = () => { const d = new Date(); return `${ordinal(d.getDate())} ${d.toLocaleString('en-GB', { month: 'long' })}, in the year ${d.getFullYear()}`; };
const wrap = (s, ind = '    ', width = W) => { const out = []; let line = ''; for (const w of s.split(' ')) { if ((line + ' ' + w).trim().length > width - ind.length) { out.push(ind + line.trim()); line = ''; } line += ' ' + w; } if (line.trim()) out.push(ind + line.trim()); return out.join('\n'); };
const fill = (s, b) => s.replace('{n}', b.n);
const snippet = t => { const s = t.replace(/\t/g, '  ').trim(); return s.length > 52 ? s.slice(0, 51) + '…' : s; };
const showWs = t => t.replace(/[ \t]+$/, m => (color ? '\x1b[41m' + m.replace(/\t/g, '    ') + '\x1b[0m' : m.replace(/ /g, '·').replace(/\t/g, '→')));

function banner(sub) {
  console.log();
  console.log(centre(gold('❦  THE OFFICE OF THE LORD CHAMBERLAIN  ❦')));
  console.log(centre(ital(dim(sub))));
  console.log(centre(dim(`The Sandbox Palace, ${courtDate()}`)));
  console.log(rule('═'));
}

function presentation(target) {
  const abs = resolve(process.cwd(), target);
  const f = relative(ROOT, abs);
  if (f.startsWith('..')) { console.log(red('That guest is not on the list. (The file lies outside the Palace grounds.)')); process.exit(1); }
  const r = inspect(f);
  if (!r) { console.log(red(`The footmen could not find "${target}", or it is not the sort of thing one presents at Court.`)); process.exit(1); }
  banner('A Presentation at Court');
  console.log();
  console.log(`  ${dim('Announcing:')} ${bold(f)}`);
  console.log(`  ${dim('Attired in')} ${plural(r.lines.length, 'line')}${r.ext ? dim(` of ${r.ext} cloth`) : ''}`);
  if (f === SELF) console.log('\n' + wrap(ital('The Lord Chamberlain does not, as a rule, inspect himself. He has made an exception, purely to demonstrate that it is unnecessary.'), '  '));
  console.log();
  if (!r.breaches.length) console.log(wrap(green('Not a thread out of place. The Chamberlain lowers his lorgnette and, for the first time this season, smiles.'), '  '));
  const byRule = new Map();
  for (const b of r.breaches) (byRule.get(b.rule) || byRule.set(b.rule, []).get(b.rule)).push(b);
  const MAX = args.includes('--all') ? Infinity : 3;
  for (const [ru, list] of [...byRule].sort((a, b) => b[1].length * b[0].w - a[1].length * a[0].w)) {
    console.log(`  ${red('✗')} ${bold(ru.name)} ${dim(`(${ru.what}) ×${list.length}, ${plural(list.length * ru.w, 'demerit')}`)}`);
    for (const b of list.slice(0, MAX)) {
      const quip = fill(pick(ru.rebuke, f + b.line + ru.id), b);
      if (b.line) {
        console.log(`      ${dim('line ' + String(b.line).padStart(4))}  ${ital(quip)}`);
        console.log(`                 ${dim('“')}${ru.id === 'waistcoat' ? showWs(snippet(b.text) + b.text.match(/[ \t]+$/)[0]) : snippet(b.text)}${dim('”')}`);
      } else console.log(`      ${ital(quip)}`);
    }
    if (list.length > MAX) console.log(`      ${dim(`…and ${plural(list.length - MAX, 'further incident')}, which the Chamberlain is too well-bred to mention. (--all)`)}`);
    console.log(`      ${green('↳')} ${dim(ru.remedy)}`);
    console.log();
  }
  console.log(rule());
  const v = r.verdict;
  console.log(`  ${dim('Verdict:')} ${v.col(v.mark + '  ' + v.title.toUpperCase())}`);
  console.log(`  ${dim(`${plural(r.demerits, 'demerit')}, or ${r.rate.toFixed(1)} per hundred lines.`)}`);
  console.log(`  ${ital(v.note)}`);
  if (f === SELF && r.breaches.length) console.log('\n' + wrap(ital(r.verdict === VERDICTS[4] ? 'The Lord Chamberlain has banished himself to the scullery. He goes quietly, and with excellent posture.' : r.verdict === VERDICTS[1] ? 'The Chamberlain has been informed of a loose thread on his own person. He will be retiring early this evening.' : 'The Chamberlain has been informed of several loose threads on his own person. He is writing a stern letter to his tailor.'), '  '));
  console.log();
}

function levee() {
  const fs = guests().map(inspect).filter(Boolean);
  if (!fs.length) { console.log('The ballroom is empty. Not one guest has arrived. The string quartet plays on regardless.'); return; }
  banner('The Levee: a Report on the Manners of the Court');
  const tally = new Map();
  for (const r of fs) for (const b of r.breaches) tally.set(b.rule, (tally.get(b.rule) || 0) + 1);
  const totalBreaches = [...tally.values()].reduce((a, b) => a + b, 0);
  console.log();
  console.log(wrap(`The Lord Chamberlain has the honour to report that ${plural(fs.length, 'file')} ${fs.length === 1 ? 'was' : 'were'} presented at Court this day, and that ${plural(totalBreaches, 'breach', 'breaches')} of etiquette ${totalBreaches === 1 ? 'was' : 'were'} recorded in the ledger.`, '  '));
  console.log();

  const byVerdict = VERDICTS.map(v => ({ v, list: fs.filter(r => r.verdict === v) }));
  for (const { v, list } of byVerdict) {
    const bar = '█'.repeat(Math.max(list.length ? 1 : 0, Math.round(list.length / fs.length * 30)));
    console.log(`  ${v.col(v.mark)} ${v.title.padEnd(36)} ${v.col(bar)} ${dim(list.length)}`);
  }
  console.log();

  const honoured = fs.filter(r => r.demerits === 0).sort((a, b) => b.lines.length - a.lines.length);
  if (honoured.length) {
    console.log(`  ${gold('Received with the highest honours')} ${dim('(largest spotless guests)')}`);
    for (const r of honoured.slice(0, 4)) console.log(`    ${gold('♕')} ${r.f} ${dim(`(${plural(r.lines.length, 'line')}, not a thread loose)`)}`);
    console.log();
  }
  const worst = fs.filter(r => r.demerits > 0).sort((a, b) => b.rate - a.rate || b.demerits - a.demerits);
  const banished = worst.filter(r => r.verdict === VERDICTS[4]);
  console.log(`  ${red(banished.length ? 'Banished to the scullery' : 'Most nearly banished')}`);
  for (const r of (banished.length ? banished : worst).slice(0, 4)) {
    const top = [...r.breaches.reduce((m, b) => m.set(b.rule, (m.get(b.rule) || 0) + 1), new Map())].sort((a, b) => b[1] * b[0].w - a[1] * a[0].w)[0];
    console.log(`    ${red('☠')} ${r.f} ${dim(`(${r.rate.toFixed(1)} demerits per hundred lines; chiefly ${top[0].name.toLowerCase()})`)}`);
  }
  console.log();

  console.log(`  ${bold('The Ledger of Faux Pas')}`);
  const sorted = [...tally].sort((a, b) => b[1] - a[1]);
  const widest = Math.max(...sorted.map(([, n]) => n), 1);
  for (const [ru, n] of sorted) console.log(`    ${ru.name.padEnd(38)} ${purple('▓'.repeat(Math.max(1, Math.round(n / widest * 18))))} ${dim(n)}`);
  const never = ALL.filter(r => !tally.has(r));
  if (never.length) console.log(dim(wrap(`Never once observed: ${never.map(r => r.name.toLowerCase()).join('; ')}.`, '    ')));
  console.log();

  const self = fs.find(r => r.f === SELF);
  const [chief] = sorted;
  const closing = [
    chief && `The prevailing vice of the season is ${chief[0].name.toLowerCase()} (${chief[0].what}). Pamphlets will be distributed.`,
    self && (self.demerits ? `The Lord Chamberlain notes, with some embarrassment, that he himself was ${self.verdict.title.toLowerCase()}.` : 'The Lord Chamberlain notes, entirely without vanity, that he himself was received with the highest honours.'),
    'God save the Repository.',
  ].filter(Boolean);
  console.log(rule());
  console.log(wrap(ital(closing.join(' ')), '  '));
  console.log();
}

function book() {
  banner('The Book of Manners');
  console.log();
  for (const r of ALL) console.log(`  ${bold(r.name.padEnd(38))} ${dim(r.what.padEnd(40))} ${purple('•'.repeat(r.w))}`);
  console.log();
  console.log(wrap(dim('Each dot is one demerit. Files are judged by demerits per hundred lines (minimum forty, so a short note is not banished for a single sneeze). Line rules are counted every time; file rules once.'), '  '));
  console.log();
}

function seating() {
  const fs = guests().map(inspect).filter(Boolean).sort((a, b) => a.rate - b.rate || b.lines.length - a.lines.length);
  banner('The Seating Plan for the State Banquet');
  console.log();
  const head = fs.slice(0, 1), salt = Math.ceil(fs.length / 2);
  for (const [i, r] of fs.entries()) {
    if (i === salt) console.log(`  ${dim('· · · · · · · · ·  the salt cellar  · · · · · · · · ·')}`);
    const seat = head.includes(r) ? gold('at the right hand of the Monarch') : i === fs.length - 1 ? red('in the kitchen, near the bins') : dim(`${ordinal(i + 1)} chair`);
    console.log(`  ${r.verdict.col(r.verdict.mark)} ${r.f.padEnd(46).slice(0, 46)} ${seat}`);
  }
  console.log();
}

// ---------- the Banquet: the Chamberlain reviews the Seating Plan ----------
// Loads the very same engine.js the game runs (read-only, in a vm sandbox) and seats the first solution found.
const FAULTS = {
  gerald: 'The Baron is correctly placed, and yet he is a Baron, which is a choice.',
  bloop: 'Bloop is correctly placed. One notes it has not stopped being Bloop on that account.',
  dusty: 'Dusty is correctly placed, and flutters at the candle with a diffidence the Chamberlain finds almost tolerable.',
  flutter: 'Flutter is correctly placed, and has been looking at the flame throughout the soup. One does not comment. One comments.',
  bart: 'Sir Bartholomew is correctly placed, and weeps quietly into the napkin. A napkin is not a handkerchief.',
  wick: 'Wick is correctly placed, and is on fire. The tablecloth has been informed.',
  duck: 'The Duck is correctly placed, and yet it is a duck, and made of rubber, and squeaked at the grace.',
  chamb: 'The Chamberlain is correctly placed. He is, regrettably, obliged to review himself, and finds his posture beyond reproach but his motives suspect.',
  somm: 'The Sommelier is correctly placed, and has been sniffing the cutlery with an air of private disappointment.',
  kettle: 'The Kettle is correctly placed, and has been working itself up to a whistle since the entrees.',
  trifle: 'The Trifle is correctly placed, and wobbles with the quiet dread of one who has read the menu.',
  pie: 'Mrs. Pork Pie is correctly placed, and yet is a pie, and several guests are looking at her as one looks at a pie.',
};
const KEPT = ['Every rule touching this guest is kept.', 'No rule has been broken, which the Chamberlain finds suspicious.', 'The etiquette is observed to the letter, and the letter is dull.'];
const TAG_SEAT = { head: 'the head of the table', foot: 'the foot of the table', door: 'beside the gift shop door', candle: 'nearest the candelabra', below: 'below the salt' };

function loadSeating() {
  const ctx = {};
  try { vm.runInNewContext(readFileSync(`${ROOT}/projects/seating-plan/engine.js`, 'utf8'), ctx); }
  catch { return null; }
  return ctx.SP || null;
}

function solveLevel(SP, L) {
  const t = SP.buildTable(L), n = t.seats.length, assign = Array(n).fill(null), used = new Set(), spare = n - L.guests.length;
  let found = null;
  const go = (seat, empties) => {
    if (found || SP.evaluate(L, t, assign).includes('bad')) return;
    if (seat === n) { if (SP.isSolved(L, t, assign)) found = assign.slice(); return; }
    for (const g of L.guests) if (!used.has(g)) { used.add(g); assign[seat] = g; go(seat + 1, empties); assign[seat] = null; used.delete(g); if (found) return; }
    if (empties < spare) go(seat + 1, empties + 1);
  };
  go(0, 0);
  return { table: t, seating: found };
}

function banquetLevel(SP, L) {
  const { table, seating } = solveLevel(SP, L);
  banner(`The Banquet, Table ${L.id}: ${L.title}`);
  console.log();
  if (!seating) {
    console.log(wrap(red('No seating exists. The Chamberlain declares the table itself to be in breach, and sits down on the floor.'), '  '));
    console.log();
    return { L, ok: false, faults: 0 };
  }
  const states = SP.evaluate(L, table, seating);
  const G = SP.GUESTS;
  console.log(wrap(ital(`${L.blurb} The Chamberlain adjusts his lorgnette and reviews ${plural(L.guests.length, 'guest')}, in order of chair.`), '  '));
  console.log();
  let faults = 0;
  seating.forEach((gid, i) => {
    const seat = table.seats[i];
    if (!gid) {
      console.log(`  ${dim(String(i + 1).padStart(2))}  ${dim('an empty chair')}`);
      console.log(wrap(dim('Seated with great ceremony by nobody. It is the best-behaved guest present, and the Chamberlain says so for the record.'), '      '));
      return;
    }
    const where = seat.tags.map(t => TAG_SEAT[t]).filter(Boolean);
    const nb = seat.adj.map(a => seating[a]).filter(Boolean).map(a => G[a].short);
    console.log(`  ${dim(String(i + 1).padStart(2))}  ${bold(G[gid].name)} ${where.length ? dim('(' + where.join(', ') + ')') : ''}`.trimEnd());
    if (nb.length) console.log(`      ${dim('flanked by ' + nb.join(' and '))}`);
    const mine = L.rules.map((r, k) => ({ r, k })).filter(({ r }) => SP.involved(r).includes(gid));
    for (const { r, k } of mine) console.log(`      ${states[k] === 'ok' ? green('✓') : red('✗')} ${dim(SP.describe(r))}`);
    if (!mine.length) console.log(`      ${dim('No rule concerns this guest. The Chamberlain finds this unnatural.')}`);
    console.log(wrap(ital(`${pick(KEPT, gid + L.id)} ${FAULTS[gid]}`), '      '));
    faults++;
    console.log();
  });
  return { L, ok: true, faults, seating, rules: L.rules.length };
}

function scullery(rows) {
  const cnt = rows.reduce((s, r) => s + r.faults, 0);
  console.log(rule());
  console.log(`  ${dim('Verdict:')} ${red('☠  THE ENTIRE BANQUET IS BANISHED TO THE SCULLERY')}`);
  console.log(`  ${dim(`${plural(rows.length, 'table')}, ${plural(cnt, 'guest')}, every rule kept, and ${plural(cnt, 'fault')} nonetheless found.`)}`);
  console.log();
  console.log(wrap(ital('The seating is perfect. The Chamberlain is unable to forgive it. By order, every guest, and one goose (uninvited, correctly placed, and yet a goose), will proceed to the scullery in order of precedence, there to dine on the bins. The Lord Chamberlain accompanies them, as he must, having seated them. He goes quietly, and with excellent posture.'), '  '));
  console.log();
}

function banquet(which) {
  const SP = loadSeating();
  if (!SP) { console.log(red('The Seating Plan could not be found. The banquet has been cancelled; the soup is cold.')); process.exit(1); }
  const num = which === undefined ? 8 : which === 'all' ? 'all' : Number(which);
  if (num !== 'all' && !SP.LEVELS.some(l => l.id === num)) {
    console.log(red(`There is no table "${which}". The Court seats tables 1 to ${SP.LEVELS.length}, or "all".`));
    process.exit(1);
  }
  if (num !== 'all') { scullery([banquetLevel(SP, SP.LEVELS.find(l => l.id === num))]); return; }
  banner('The Banquet: all eight tables, reviewed');
  console.log();
  const rows = SP.LEVELS.map(L => {
    const { table, seating } = solveLevel(SP, L);
    const kept = seating ? SP.evaluate(L, table, seating).filter(s => s === 'ok').length : 0;
    const quip = seating ? pick(['seated flawlessly; found wanting', 'perfect, and therefore suspect', 'every rule kept, none enjoyed', 'impeccable, and the Chamberlain resents it'], 'tbl' + L.id) : 'impossible; sat on the floor';
    console.log(`  ${seating ? green('✓') : red('✗')} ${dim('Table ' + L.id)}  ${bold(L.title.padEnd(28))} ${dim(`${String(L.guests.length).padStart(2)} guests, ${kept}/${L.rules.length} rules`)}`);
    console.log(`      ${ital(dim(quip))}`);
    return { L, faults: L.guests.length };
  });
  console.log();
  scullery(rows);
}

function help() {
  banner('Instructions for Guests');
  console.log(`
  ${bold('node chamberlain.mjs')}               the Levee: the whole Court, judged
  ${bold('node chamberlain.mjs')} ${blue('<file>')}        present one file at Court ${dim('(--all for every incident)')}
  ${bold('node chamberlain.mjs seating')}       the seating plan for the State Banquet
  ${bold('node chamberlain.mjs banquet')} ${blue('[1-8|all]')}  review the Seating Plan, and banish the banquet
  ${bold('node chamberlain.mjs manners')}       the Book of Manners: every rule and its weight
  ${dim('--no-color')}                         for guests in mourning
`);
}

const [cmd, cmdArg] = args.filter(a => !a.startsWith('--'));
if (cmd === 'help' || args.includes('--help') || cmd === '-h') help();
else if (cmd === undefined || cmd === 'levee') levee();
else if (cmd === 'seating') seating();
else if (cmd === 'banquet') banquet(cmdArg);
else if (cmd === 'manners' || cmd === 'rules') book();
else presentation(cmd);

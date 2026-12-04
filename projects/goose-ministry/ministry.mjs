#!/usr/bin/env node
// The Ministry of Goose Affairs: a strict code of conduct for Baron Gerald. Zero dependencies.
import { createHash } from 'node:crypto';

const argv = process.argv.slice(2);
const color = !argv.includes('--no-color') && !process.env.NO_COLOR && (process.stdout.isTTY || !!process.env.FORCE_COLOR);
const args = argv.filter(a => a !== '--no-color');
const c = (n, s) => (color ? `\x1b[${n}m${s}\x1b[0m` : String(s));
const gold = s => c('1;33', s), dim = s => c(2, s), red = s => c('1;31', s), bold = s => c(1, s), ital = s => c(3, s), green = s => c(32, s);
const hash = s => createHash('sha1').update(String(s)).digest().readUInt32BE(0);
const pick = (arr, key) => arr[hash(key) % arr.length];
const roman = n => { let s = ''; for (const [v, r] of [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += r; n -= v; } return s; };
const today = new Date().toISOString().slice(0, 10);
const rand = (key) => hash(key);

const CODE = [
  ['Honking', 'Gerald shall not honk between the hours of dusk and dawn, nor between dawn and dusk, nor at any time he feels strongly.'],
  ['Kazoos', 'The kazoo is an instrument, not a weapon. Gerald shall not play it at a pitch known to curdle milk.'],
  ['Snacks', 'No snack shall be taken that was not offered, and the Ministry notes that "offered" excludes "left unattended".'],
  ['Litigation', 'Gerald shall not sue any more of the realm. The Ministry will, however, accept being sued, on principle.'],
  ['Ankles', 'The biting of ankles is a privilege of the Crown, not of the Baronage. Calves are likewise reserved.'],
  ['Dignity', 'A Baron shall at all times conduct himself with dignity, particularly when being chased by a toddler.'],
  ['Ponds', 'Gerald shall remain below the high-water mark of the Duckpond, or file Form G-7 (Intent to Waddle).'],
  ['Peerage', 'Gerald shall not describe himself as "the real Duke". He is a Baron. The Ministry has checked.'],
  ['Bread', 'Bread donated by the public is held in trust. Gerald is the trustee. Gerald is not the beneficiary. (Gerald is the beneficiary.)'],
  ['Hissing', 'Hissing is permitted only in self-defence, in jest, or at a well-known cat named Mr Pickles.'],
  ['Feathers', 'Moulted feathers are Crown property and shall be surrendered to the Royal Quill Office within seven days.'],
  ['Moths', 'Gerald shall be civil to the moths of the Porch, who are cousins of the court and have excellent posture.'],
];

const INCIDENTS = [
  ['Honking', 'honked at the Lord Chamberlain during a minute of silence', 4],
  ['Snacks', 'removed one (1) sandwich from the Snack Coast without a requisition', 5],
  ['Kazoos', 'performed an unlicensed kazoo solo of "God Save the HEAD" in a minor key', 3],
  ['Litigation', 'served a writ upon a vending machine', 6],
  ['Ankles', 'bit the ankle of a visiting Duke (index.html), who is not the sort of Duke who forgets', 8],
  ['Dignity', 'was discovered inside a decorative urn, wearing the urn', 2],
  ['Ponds', 'crossed the high-water mark in pursuit of a crouton and refused to file Form G-7', 3],
  ['Peerage', 'introduced himself at a garden party as "Gerald, Duke of Everything"', 5],
  ['Bread', 'was seen to hoard thirty-one slices of bread under a hydrangea', 4],
  ['Hissing', 'hissed at the Royal Printer, a moth, who merely wished to ask about the weather', 7],
  ['Feathers', 'sold his own moulted feathers as "authentic Crown regalia" to a tourist', 9],
  ['Moths', 'attempted to eat the Porch light, and then the moth beside it, and then his apology', 10],
];
const MITIGATIONS = ['The goose expressed no remorse, but did so quietly.', 'A character reference was supplied by a kazoo.', 'The accused claims it was "a misunderstanding of the lawn".', 'The accused blamed the Duck. The Duck was not present.', 'It was a Tuesday. This is not a defence, but the Ministry noted it.', 'The accused wept, or sneezed. The clerk could not tell.'];
const SENTENCES = ['a stern look from the Minister, held for eleven seconds', 'three hours of community service, polishing the Great Seal (1 byte)', 'the confiscation of the kazoo, until Thursday', 'a strongly worded memorandum, filed in triplicate', 'seating at the far end of the pond, facing the wall', 'a fine of forty crumbs', 'a formal reading of the Code, aloud, to a wall', 'banishment from the Snack Coast for one fortnight'];

const sev = n => (n >= 8 ? red('GRAVE') : n >= 5 ? gold('SERIOUS') : green('MINOR'));
const verdict = n => (n >= 8 ? 'GUILTY, with feeling' : n >= 5 ? 'GUILTY' : n >= 3 ? 'GUILTY, but in a small voice' : 'Guilty, though the Minister was smiling');

function header(t) {
  console.log(gold('  ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~'));
  console.log(bold(`  THE MINISTRY OF GOOSE AFFAIRS`));
  console.log(dim(`  ${t}`));
  console.log(gold('  ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~\n'));
}

function code() {
  header('The Code of Goose Conduct, as amended (frequently)');
  CODE.forEach(([h, t], i) => console.log(`  ${gold('Article ' + roman(i + 1) + '.')} ${bold(h)}\n      ${t}\n`));
  console.log(dim('  Signed, for the Crown: the Minister of Goose Affairs (a goose-shaped hat on a stand). Gerald initialled each page with a wing, and then bit the pen.'));
}

function parseIncident(rest) {
  if (!rest.length) { const [art, what, s] = INCIDENTS[rand(today + Date.now()) % INCIDENTS.length]; return { art, what, s, random: true }; }
  const text = rest.join(' ');
  const hit = CODE.find(([h]) => text.toLowerCase().includes(h.toLowerCase()));
  const s = 1 + (hash(text) % 10);
  return { art: hit ? hit[0] : 'Dignity', what: text, s };
}

function incident(rest) {
  const inc = parseIncident(rest);
  const artN = CODE.findIndex(([h]) => h === inc.art) + 1;
  const no = String(1000 + (hash(inc.what) % 9000));
  header(`Incident Report No. ${no}`);
  console.log(`  ${dim('Date:')}      ${today}`);
  console.log(`  ${dim('Subject:')}   Baron Gerald of the Kazoo Orchestra, Goose`);
  console.log(`  ${dim('Alleged:')}   Gerald ${inc.random ? '' : 'reportedly: '}${bold(inc.what)}`);
  console.log(`  ${dim('Breach:')}    Article ${roman(artN)} (${inc.art})`);
  console.log(`  ${dim('Severity:')}  ${sev(inc.s)} (${inc.s}/10)\n`);
  console.log(`  ${dim('Mitigation:')} ${pick(MITIGATIONS, inc.what)}`);
  console.log(`  ${gold('VERDICT:')}    ${bold(verdict(inc.s))}`);
  console.log(`  ${gold('SENTENCE:')}   ${pick(SENTENCES, inc.what + 's')}\n`);
  console.log(dim('  Gerald has been informed. Gerald has honked in reply. The honk has been entered into the record as "a statement".'));
}

function record() {
  header('Baron Gerald: Daily Conduct Record');
  const n = 7; let total = 0;
  const base = new Date(); const rows = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(base.getTime() - i * 86400000).toISOString().slice(0, 10);
    const k = n - i; // day 1 .. n: it gets worse
    const count = Math.min(12, k + (hash(d) % 3));
    total += count; rows.push([d, count, k]);
  }
  for (const [d, count, k] of rows) {
    const grade = count <= 2 ? 'B+' : count <= 4 ? 'C' : count <= 6 ? 'D' : count <= 9 ? 'F' : 'F-minus-minus';
    const remark = pick(['"Showed promise."', '"Honked at the carpet."', '"Has discovered the sandwich cart."', '"Refused to explain the urn."', '"Biting trend noted."', '"Appears to be organising something."', '"Lit a small, symbolic fire."'], d);
    console.log(`  ${dim(d)}  ${red('!'.repeat(count)).padEnd(color ? 28 : 14)} ${String(count).padStart(2)} incidents  ${bold(grade.padEnd(14))} ${ital(dim(remark))}`);
  }
  console.log(dim(`\n  ${total} incidents this week; the trend is "upward, with intent".`));
  console.log(dim('  Forecast for tomorrow: more. The Ministry has begun ordering larger forms.'));
}

function tribunal(rest) {
  const inc = parseIncident(rest);
  const key = inc.what;
  header('The Tribunal of Goose Affairs: The Crown v. Baron Gerald');
  const lines = [
    ['The Clerk', `The Crown alleges that Gerald ${inc.what}. How does the accused plead?`],
    ['Gerald', pick(['HONK.', 'HONK. (Louder.)', 'Honk? Honk honk honk.', '...honk.'], key + 'p')],
    ['The Clerk', 'The accused pleads "honk". The Ministry enters this as "not guilty by reason of goose".'],
    ['Prosecution (a stern heron)', `Article ${roman(CODE.findIndex(([h]) => h === inc.art) + 1)} could not be clearer. Exhibit A is the evidence. Exhibit B is the goose, who is also the evidence.`],
    ['Defence (a nervous duck)', pick(['My client was provoked by a lawn.', 'My client has a lovely singing voice, in the sense that it carries.', 'My client was elsewhere, and also there.', 'My client would like it noted that he is a Baron.'], key + 'd')],
    ['The Bench', 'Order. ORDER. Gerald, stop pecking the gavel.'],
    ['Witness (a moth)', 'I saw it all. I shall be dignified about it, for the record. (Gerald stared at the moth, and the moth withdrew.)'],
  ];
  for (const [who, t] of lines) console.log(`  ${bold(who + ':')} ${t}`);
  console.log(`\n  ${gold('The Bench rules:')} ${bold(verdict(inc.s))}.`);
  console.log(`  ${gold('Sentence:')} ${pick(SENTENCES, key + 'x')}.`);
  console.log(dim('  The accused has appealed. The appeal is a honk. The honk has been upheld, and then overruled.'));
}

function petition(rest) {
  const n = Math.max(1, Math.min(8, parseInt(rest[0], 10) || (1 + (hash(today) % 3))));
  header(`Petitions of Baron Gerald to the Crown (${n} on file, ${n === 1 ? 'increasingly' : 'increasingly'} unhinged)`);
  const P = [
    'Gerald respectfully requests that the Code be shortened to the single word HONK.',
    'Gerald would like his title upgraded to Baron Gerald, Lord of the Pond, Warden of the Bread.',
    'Gerald petitions that all sandwiches be classified as "pond-adjacent", and thus his.',
    'Gerald requests a seat in the House of Lords. He will sit on the cushion. He will not elaborate.',
    'Gerald formally disputes the existence of the Ministry. He has met it. It is a hat.',
    'Gerald demands to speak to the Monarch, fa-omp.css, whom he believes to be 239 KiB of unfairness.',
    'Gerald declares independence for the Republic of Under-the-Hydrangea, population: Gerald, plus bread.',
    'Gerald petitions for the abolition of Mondays, of kale, of the Code, and of the concept of "ankle".',
  ];
  for (let i = 0; i < n; i++) {
    const caps = i >= 4;
    const body = P[i] + (i >= 2 ? ' ' + pick(['He has begun to write in capitals.', 'He has stopped signing and is now just pressing his beak to the page.', 'This petition was delivered by a pigeon he has no authority over.', 'A second petition is attached, identical but damp.'], today + i) : '');
    console.log(`  ${gold('Petition ' + roman(i + 1) + '.')} ${caps ? body.toUpperCase() : body}`);
    console.log(`    ${dim(pick(['Ministry response: Denied.', 'Ministry response: Denied, kindly.', 'Ministry response: Denied, and a cracker enclosed.', 'Ministry response: Denied, in triplicate.', 'Ministry response: The Minister has fainted. Denied.'], today + 'r' + i))}\n`);
  }
  console.log(dim('  Gerald has signed with a flourish. The flourish has damaged the desk.'));
}

function help() {
  console.log(`${gold('THE MINISTRY OF GOOSE AFFAIRS')} ${dim('· a strict code of conduct for Baron Gerald')}

  node ministry.mjs code                 the Code of Goose Conduct, read out in full
  node ministry.mjs incident [text...]   file an incident report (random without text) with a verdict
  node ministry.mjs record               Gerald's daily conduct record (it gets worse)
  node ministry.mjs tribunal [text...]   a short, undignified tribunal
  node ministry.mjs petition [n]         Gerald's petitions to the Crown (n = 1..8, ever less sane)
  --no-color                             for the austere`);
}

const [cmd, ...rest] = args;
switch (cmd) {
  case undefined: case 'help': case '--help': case '-h': help(); break;
  case 'code': case 'read': code(); break;
  case 'incident': case 'report': incident(rest); break;
  case 'record': case 'conduct': record(); break;
  case 'tribunal': case 'trial': tribunal(rest); break;
  case 'petition': case 'petitions': petition(rest); break;
  default: console.log(`"${cmd}" is not a recognised department. The Minister (a hat) remains silent.\n`); help();
}

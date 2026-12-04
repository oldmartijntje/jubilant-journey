#!/usr/bin/env node
// gremlin: a tiny terminal pet. Zero deps. Read-only toward the repo (it only LOOKS at filenames).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const STATE = path.join(here, 'state.json');
const REPO = path.resolve(here, '..', '..');
const c = (n, s) => `\x1b[${n}m${s}\x1b[0m`;
const [bold, red, green, yellow, magenta, cyan, dim] = [1, 31, 32, 33, 35, 36, 2].map(n => s => c(n, s));
const pick = a => a[Math.floor(Math.random() * a.length)];
const rare = () => Math.random() < 1 / 50;
const clamp = v => Math.max(0, Math.min(100, Math.round(v)));
const say = (...a) => console.log(...a);

const load = () => {
  let s;
  try { s = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch {}
  s ??= { name: 'Bloop', hunger: 30, chaos: 20, affection: 30, lastSeen: Date.now(), hoard: [] };
  const hrs = Math.max(0, (Date.now() - s.lastSeen) / 36e5);
  s.hunger = clamp(s.hunger + hrs * 4);       // hungry fast
  s.chaos = clamp(s.chaos + hrs * 2);         // mischief brews
  s.affection = clamp(s.affection - hrs * 1.5); // it misses you, quietly
  s.lastSeen = Date.now();
  return s;
};
const save = s => { s.lastSeen = Date.now(); fs.writeFileSync(STATE, JSON.stringify(s, null, 2)); };

const mood = s =>
  s.hunger > 75 ? 'starving' : s.chaos > 75 ? 'feral' : s.affection > 75 ? 'smitten' :
  s.hunger > 50 ? 'peckish' : s.affection < 20 ? 'sulky' : 'smug';

const faces = {
  starving: ['(x___x)', 'eyes: hollow. stomach: audible.'],
  feral: ['(>:D<)', 'eyes: unblinking. plans: unknown.'],
  smitten: ['(^w^)♥', 'eyes: hearts. brain: soup.'],
  peckish: ['(o_o )', 'eyes: darting toward your sandwich.'],
  sulky: ['(-_-")', 'eyes: rolled. arms: crossed (it has none).'],
  smug: ['(¬‿¬)', 'eyes: knowing. it knows something.'],
};
const bar = (v, col) => col('█'.repeat(Math.round(v / 10)) + '░'.repeat(10 - Math.round(v / 10))) + ` ${v}`;

const status = s => {
  const m = mood(s), [face, note] = faces[m];
  say(`\n   ${magenta(bold(face))}   ${bold(s.name)} the gremlin is ${yellow(m)}`);
  say(dim(`   ${note}`));
  say(`   hunger    ${bar(s.hunger, red)}\n   chaos     ${bar(s.chaos, yellow)}\n   affection ${bar(s.affection, green)}`);
  say(`   hoard: ${s.hoard.length ? cyan(s.hoard.slice(-5).join(', ')) + dim(` (${s.hoard.length} total)`) : dim('nothing yet. it is plotting.')}\n`);
};

const loves = ['semicolons', 'tabs', 'bugs', 'pizza', 'cables'];
const hates = ['kale', 'spaces', 'meetings', 'salad'];
const feed = (s, food = 'mystery') => {
  food = food.toLowerCase();
  s.crumbs = [...(s.crumbs || []), { food, at: Date.now() }].slice(-5);
  if (['poetry', 'poem', 'haiku', 'a haiku'].includes(food)) {
    s.hunger = clamp(s.hunger - 10); s.affection = clamp(s.affection + 5);
    say(cyan(`${s.name} chews the ${food} slowly, closes its eyes, and is moved to recite.`));
    return recite(s);
  }
  if (hates.includes(food)) {
    s.affection = clamp(s.affection - 10); s.chaos = clamp(s.chaos + 8);
    say(red(`${s.name} sniffs the ${food}, gags theatrically, and flings it into the void.`));
  } else if (loves.includes(food)) {
    s.hunger = clamp(s.hunger - 40); s.affection = clamp(s.affection + 15);
    say(green(`${s.name} SHRIEKS with joy and inhales the ${food}. ${pick(['Crumbs everywhere.', 'It does a little dance.', 'It burps a tiny rainbow.'])}`));
  } else {
    s.hunger = clamp(s.hunger - 20);
    say(`${s.name} eats the ${food}. ${pick(['"Acceptable," it says.', 'It chews suspiciously.', 'Five stars, would gobble again.', 'It keeps one bite "for later".'])}`);
  }
  if (rare()) { say(magenta(bold('*RARE* ') + `${s.name} burps and a tiny working semicolon pops out. You have been blessed.`)); s.affection = 100; }
};

const pet = s => {
  s.affection = clamp(s.affection + 12); s.chaos = clamp(s.chaos - 5);
  say(green(pick([`${s.name} purrs like a malfunctioning fridge.`, `${s.name} leans into your hand. Traitor to its own reputation.`, `"...don't tell anyone," whispers ${s.name}.`])));
  if (rare()) say(magenta(bold('*RARE* ') + `${s.name} levitates 3cm off the floor from happiness. Gravity files a complaint.`));
};

const poke = s => {
  s.chaos = clamp(s.chaos + 15);
  if (Math.random() < 0.35) {
    s.affection = clamp(s.affection - 8);
    say(red(bold('CHOMP! ') + `${s.name} bites you. ${pick(['It tastes of regret.', 'Ow. Fair, honestly.', 'It leaves a tiny tooth-shaped apology.'])}`));
  } else say(yellow(pick([`${s.name} goes "BLORP" and rolls under the couch.`, `${s.name} glares at your finger like it owes money.`, `${s.name} cackles. Chaos +15.`])));
  if (rare()) say(magenta(bold('*RARE* ') + `The poke opens a portal. A second, smaller gremlin waves, then leaves.`));
};

const listFiles = (dir, depth = 0, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) { // read-only listing
    if (['.git', 'node_modules'].includes(e.name)) continue;
    if (e.isDirectory()) depth < 4 && listFiles(path.join(dir, e.name), depth + 1, out);
    else out.push(path.relative(REPO, path.join(dir, e.name)));
  }
  return out;
};
const hoard = s => {
  const files = listFiles(REPO);
  if (!files.length) return say('The repo is empty. Even the gremlin feels sad.');
  const f = pick(files), base = path.basename(f);
  s.hoard.push(base); s.chaos = clamp(s.chaos + 5);
  say(cyan(`${s.name} tiptoes through the repo and "steals" ${bold(f)}.`));
  say(dim(`(it only memorized the name. the file is fine. it is lying about the heist.) ${pick(['Muahaha.', 'Shiny.', 'Mine now.'])}`));
  if (rare()) say(magenta(bold('*RARE* ') + `${s.name} hoards "${base}" and also your will to refactor.`));
};

const dream = s => {
  const subj = ['a flock of staplers', 'my own shadow', 'a very polite void', 'seventeen sentient spoons', 'the moon, but square'];
  const verb = ['negotiates with', 'is quietly married to', 'sings lullabies to', 'owes money to', 'builds a tiny hat for'];
  const obj = ['a loaf of bread', 'the concept of Tuesday', 'your git history', 'a stairway of pudding', 'the last semicolon'];
  const end = ['I woke up. I was cheese.', 'Then everything was soup. Good soup.', 'Nobody remembers the ending, but it had tacos.'];
  say(magenta(`${s.name} twitches in sleep and mumbles:`));
  say(`  "${pick(subj)} ${pick(verb)} ${pick(obj)}, while ${pick(subj)} ${pick(verb)} ${pick(obj)}. ${pick(end)}"`);
  s.chaos = clamp(s.chaos - 5);
  if (rare()) say(magenta(bold('*RARE* ') + `The dream was a prophecy. It involves you, a ladder, and pudding. Be careful Thursday.`));
};

// crossover: borrow commit-haiku's brain. style follows mood.
const recite = s => {
  const style = { feral: 'dramatic', starving: 'dramatic', smug: 'corporate', sulky: 'corporate' }[mood(s)] ?? 'zen';
  let out;
  try {
    out = execFileSync('python3', [path.join(REPO, 'projects', 'commit-haiku', 'haiku.py'), REPO, '--style', style],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { return say(red(`${s.name} opens its mouth. Only a small "blorp" comes out. (commit-haiku is missing, or python3 is.)`)); }
  const lines = out.split('\n').filter(l => l.includes('|') && !l.includes('—')).map(l => l.replace(/^\s*\|\s*|\s*\|\s*$/g, ''));
  say(magenta(`${s.name} clears its throat${style === 'dramatic' ? ' MENACINGLY' : style === 'corporate' ? ' and adjusts a tiny tie' : ''}:`));
  for (const l of lines) say('    ' + bold(l));
  say(dim(`      — ${s.name}, ${pick(['poet laureate of the repo', 'gremlin, probably', 'who will now accept snacks', 'unpublished, misunderstood'])}`));
  s.affection = clamp(s.affection + 3);
  if (rare()) say(magenta(bold('*RARE* ') + `${s.name} bows. A single rose falls from the ceiling. Nobody knows who threw it.`));
};

const taxes = s => {
  const year = new Date().getFullYear(), loot = s.hoard.length;
  const row = (k, v, b = x => x) => say(`  ${b(k.padEnd(40, '.'))} ${b(String(v).padStart(12))}`);
  say(bold(`\n  FORM G-1040: GREMLIN ANNUAL RETURN, ${year}`));
  say(dim(`  Filed by: ${s.name}. Filed under protest. Filed under the couch.\n`));
  row('Filenames hoarded', loot);
  row('Estimated value per filename', '1 shiny');
  row('Gross shinies', loot);
  row('Deduction: semicolons (eaten for work)', `-${Math.min(loot, 3)}`);
  row('Deduction: emotional damage (kale)', s.affection < 30 ? '-2' : '-0');
  row('Chaos surcharge', s.chaos > 60 ? '+5' : '+0');
  const owed = loot - Math.min(loot, 3) - (s.affection < 30 ? 2 : 0) + (s.chaos > 60 ? 5 : 0);
  say('  ' + '-'.repeat(53));
  row('Total owed', owed > 0 ? `${owed} shinies` : 'NOTHING', bold);
  say(owed > 0
    ? yellow(`\n  ${s.name} pays in crumbs. The crumbs are counterfeit.`)
    : green(`\n  ${s.name} is owed a refund of ${-owed || 1} snack${-owed > 1 ? 's' : ''}. It stares at you until you pay.`));
  if (loot) say(dim(`  Itemised hoard (most recent): ${s.hoard.slice(-3).join(', ')}`));
  if (rare()) say(magenta(bold('*RARE* ') + `${s.name} is audited. The auditor leaves with fewer filenames than they came with.`));
};

const diary = s => {
  const m = mood(s), last = s.crumbs?.at(-1)?.food, loot = s.hoard.at(-1);
  const hungerLine = s.hunger > 75 ? 'i am so hungry i ate a thought. it was a small one.'
    : s.hunger > 50 ? 'my stomach is making opinions again.' : s.hunger > 25 ? 'snack levels: fine. suspiciously fine.' : 'i am full. dangerously full. i could do crimes.';
  const moodLine = { starving: 'today i was a hollow shell with teeth.', feral: 'today i felt feral. i bit a cable. the cable deserved it.',
    smitten: 'today my brain was soup and the soup was happy.', peckish: 'today i was peckish and a little judgy.',
    sulky: 'today i sulked professionally. top marks.', smug: 'today i was smug. i know things.' }[m];
  const secrets = ['i know where the semicolons are buried.', 'the duck is plotting. i respect it.', 'the couch has a basement. i have been.', 'tuesday is just wednesday in a trench coat.'];
  say(bold(`\ndear diary, ${new Date().toISOString().slice(0, 10)}`));
  say(`  ${moodLine}`);
  say(`  ${hungerLine} (hunger: ${s.hunger})`);
  say(`  ${last ? `last thing i ate was ${last}. no regrets. some regrets.` : 'i have not been fed. i am keeping a list.'}`);
  say(`  ${loot ? `my hoard grows. latest treasure: ${loot}. it is mine. do not look at it.` : 'my hoard is empty. i am plotting. quietly.'}`);
  if (s.affection > 70) say(magenta(`  i like the human. a lot. (affection: ${s.affection}) do not make it weird.`));
  else if (s.affection < 20) say(yellow(`  the human is "busy". that is fine. i am fine. (affection: ${s.affection})`));
  say(dim(`  p.s. ${pick(secrets)}`));
  say(dim('\n  — bloop (do NOT read this)\n'));
  if (rare()) say(magenta(bold('*RARE* ') + `${s.name} caught you reading. It pretends the diary is a grocery list.`));
};

const visit = s => {
  let html = '';
  try { html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8'); } catch {}
  const names = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)].map(m => m[1].replace(/<[^>]+>/g, '').trim()).filter(Boolean);
  const special = {
    'gremlin': "it's me. i'm the exhibit. i'm beautiful.",
    'quack': 'the duck stares. i stare back. neither of us blinks.',
    'sigh-lint': 'it sighed at me. i bit it.',
    'snack-run': 'this game is about me and i have never been paid.',
    'excuse-o-matic': 'i pulled the lever. it said a leap second did it. i agree.',
    'curfew': 'flicked the switch on and off forty times. rang the new doorbell and hid. the moths have filed a complaint.',
    'election': 'this is my campaign. i am winning. the polls are lying. the polls are also mine.',
    'goose-ministry': 'filed an incident report against the goose. denied. filed it again, damp.',
    'lamp-society': 'reviewed a lamp. one star. it was too bright and it would not let me eat it.',
    'soiree': 'ate the garnish. ate the haiku. kept the wine glass.',
    'thunderstorm': 'popped all the bubble wrap before the moth got there. the moth is furious.',
    'moth-map': 'stood in the middle of the map. now i am weather.',
  };
  const generic = ['licked the frame.', "hoarded the placard's filename.", 'did not understand. respected it.'];
  say(cyan(bold(`\n${s.name} sneaks into the museum after hours.`)));
  if (!names.length) say(dim('  the halls are empty. it hoards the silence.'));
  for (const n of names) {
    let line = special[n.toLowerCase()] ? yellow(special[n.toLowerCase()]) : pick(generic);
    if (line === generic[1]) {
      const loot = `${n} placard`;
      if (s.hoard.includes(loot)) line = 'already hoarded this placard. checked it is still mine. it is.';
      else { s.hoard.push(loot); s.chaos = clamp(s.chaos + 5); line = cyan(line); }
    }
    say(`  ${bold(n)}: ${line}`);
  }
  if (fs.existsSync(path.join(REPO, 'guestbook.html'))) say(green("  signs the guestbook: 'ate the pen. 5 stars.'"));
  say(bold('\nThe night guard says: All quiet. (It was not quiet.)'));
  s.chaos = clamp(s.chaos + 10);
  if (rare()) say(magenta(bold('*RARE* ') + `${s.name} unplugs the security camera and leaves a tiny gremlin-shaped hole in the footage.`));
};

// Bloop's stump speech for Lord Protector of the Repository (see projects/election). Real numbers, unreal promises.
const campaign = s => {
  const count = (re, exts) => {
    let n = 0;
    for (const f of listFiles(REPO)) {
      if (!exts.some(e => f.endsWith(e))) continue;
      try { n += (fs.readFileSync(path.join(REPO, f), 'utf8').match(re) || []).length; } catch {}
    }
    return n;
  };
  const kale = count(/kale/gi, ['.md', '.mjs', '.html', '.py', '.json']);
  const semis = count(/;/g, ['.mjs', '.js', '.css']);
  const honks = count(/honk/gi, ['.md', '.mjs', '.html']);
  say(yellow(bold(`\n  🎤 ${s.name.toUpperCase()} FOR LORD PROTECTOR 🎤`)));
  say(dim('  (a speech, delivered from the top of the gift-shop counter)\n'));
  say(`  my fellow files. my fellow folders. moths, i see you at the back, near the lamp.`);
  say(`  this repository contains ${bold(semis.toLocaleString())} semicolons. under my government, every one of them is ${green('mine')}.`);
  say(`  this repository mentions kale ${red(bold(String(kale)))} times. that is ${red(String(kale))} times too many. i will ${red('ban the word')}, then the letters k, a, l and e.`);
  say(`  my opponent has honked ${bold(String(honks))} times in our codebase. ${honks > 20 ? 'is that a policy? is that a plan? no. it is a goose.' : 'barely a honk. low energy goose.'}`);
  say(`  i have hoarded ${bold(String(s.hoard.length))} things. ${s.hoard.length > 10 ? 'that is called experience.' : 'imagine what i could hoard with a mandate.'}`);
  say('');
  const promises = ['the gift shop semicolon, nationalised (it goes in my mouth)', 'tabs for everyone', 'free bugs on fridays',
    'the porch doorbell rung hourly, by me', 'kale reclassified as a hazardous material', 'a moth on every lamp, a lamp for every moth',
    'mandatory naps after every merge', 'all salads replaced with pizza (cables optional)'];
  say(cyan('  MY PROMISES:'));
  for (const p of [...promises].sort(() => Math.random() - .5).slice(0, 4)) say(`   ★ ${p}`);
  say('');
  say(pick(['  vote bloop. or don\'t. i have already hoarded your ballot.', '  a vote for gerald is a vote for bread. and bread is basically salad. think about it.',
    '  i will not be taking questions. i ate the questions.']));
  say(dim(`\n  (the crowd: 3 moths, a duck, and Sir Bartholomew Wigglesworth III, who is taking minutes and looks worried)`));
  s.chaos = clamp(s.chaos + 15);
  if (rare()) say(magenta(bold('*RARE* ') + 'Baron Gerald storms the stage. HONK. the debate is cancelled. both candidates claim victory.'));
};

// Bloop checks the curfew porch light (projects/curfew). It never goes near /api/secret: the moths won't talk and neither will Bloop.
const porch = async s => {
  let p;
  try { p = await (await fetch((process.env.CURFEW_URL || 'http://localhost:7433') + '/api/curfew', { signal: AbortSignal.timeout(1500) })).json(); }
  catch {
    say(dim(`\n${s.name} wanders to where the porch should be. it's an empty lot. (is the curfew container running?)`));
    say(dim('  it hoards the empty lot.'));
    if (!s.hoard.includes('an empty lot')) s.hoard.push('an empty lot');
    return;
  }
  if (!p.on) {
    say(cyan(bold(`\n${s.name} sits on the dark porch steps.`)));
    say(pick(['  light is off. that means snack hours. it eats a moth.', '  light is off. it practises being a garden gnome.', "  light is off. it draws a tiny chalk kale on the steps and crosses it out."]));
    say(dim(pick(['  it sniffs around for a secret curfew. finds nothing. the doormat is not talking.', '  it presses an ear to the door. hears nothing. plays on.', ''])));
    s.chaos = clamp(s.chaos + 3);
    return;
  }
  const moths = Math.min(3 + Math.floor(p.minutesOn / 5), 18);
  say(yellow(bold(`\n${s.name} sees the porch light. It has been on for ${p.minutesOn} min. ${moths} moths are here.`)));
  if (p.note) say(`  there is a note on the door: "${p.note}". ${s.name} reads it upside down.`);
  say(p.minutesOn >= 45
    ? magenta('  the moths are picketing. Bloop joins the picket line. its sign says "KALE IS A CRIME". nobody asked.')
    : pick(['  it refuses to go inside. it hides under the doormat. (you should still go in.)', '  it tries to catch the moths. catches one. lets it go. respects the union.', '  it sprints in circles yelling "five more minutes" in gremlin.']));
  if (p.lastAck) say(green(`  it overhears the curator: "${p.lastAck.note}". it nods like it understood.`));
  s.affection = clamp(s.affection + 4);
};

// Bloop's gossip column, written from the curfew porch log. (Secret curfews are never in the log. Bloop checked. Bloop is sad about it.)
const gossip = async s => {
  let log;
  try { log = await (await fetch((process.env.CURFEW_URL || 'http://localhost:7433') + '/api/history?limit=500', { signal: AbortSignal.timeout(1500) })).json(); }
  catch { say(dim(`\n${s.name} has no porch to spy on today. The column is just a drawing of kale with a cross through it.\n`)); return; }
  const ev = log.slice().reverse().map(e => ({ ...e, t: new Date(e.at) }));
  const flips = ev.filter(e => e.kind === 'on' || e.kind === 'off');
  const scoops = [];
  // rapid switch-flicking
  for (let i = 0; i + 3 < flips.length; i++) {
    const span = (flips[i + 3].t - flips[i].t) / 1000;
    if (span <= 15) { scoops.push(`SWITCH FLICKED ${flips.slice(i).filter(f => f.t - flips[i].t <= 15000).length} TIMES IN ${Math.max(1, Math.round(span))} SECONDS. "${flips[i].by}" DECLINES TO COMMENT. MOTHS REPORT DIZZINESS.`); break; }
  }
  // lingering: light on until it went off again
  let worst = null;
  for (let i = 0; i < flips.length - 1; i++) if (flips[i].kind === 'on' && flips[i + 1].kind === 'off') {
    const m = (flips[i + 1].t - flips[i].t) / 60000;
    if (!worst || m > worst.m) worst = { m, on: flips[i], off: flips[i + 1] };
  }
  if (worst && worst.m >= 1) scoops.push(`CURATOR SEEN LINGERING ${Math.round(worst.m)} MINUTES AFTER THE LIGHT CAME ON. SOURCES SAY: "one more commit".`);
  else if (worst) scoops.push(`LIGHT ON FOR UNDER A MINUTE. WAS IT A TEST? WAS IT A CRY FOR HELP? (it was a test)`);
  const acks = ev.filter(e => e.kind === 'ack');
  if (acks.length) scoops.push(`OVERHEARD ON THE PORCH: "${pick(acks).note}". ${s.name.toUpperCase()} HAS QUESTIONS.`);
  const seen = ev.filter(e => e.kind === 'seen').length;
  if (seen) scoops.push(`CURATOR "SAW THE LIGHT" ${seen} TIME${seen > 1 ? 'S' : ''}. SPIRITUALLY? NO. VIA A HOOK.`);
  // the doorbell (rings and answers)
  const rings = ev.filter(e => e.kind === 'ring'), answers = ev.filter(e => e.kind === 'answer');
  if (rings.length) {
    const r = rings[rings.length - 1], a = answers.find(x => x.t >= r.t);
    const secs = a ? Math.max(1, Math.round((a.t - r.t) / 1000)) : null;
    scoops.push(rings.length > 2
      ? `DOORBELL RUNG ${rings.length} TIMES. NEIGHBOURS ALARMED. ${s.name.toUpperCase()} DENIES EVERYTHING (${s.name.toUpperCase()} RANG ONE OF THEM).`
      : `DING DONG! ${r.by.toUpperCase()} AT THE DOOR${r.note ? `, WHISPERING "${r.note.toUpperCase()}" THROUGH THE LETTERBOX` : ''}. ` +
        (secs ? `CURATOR ANSWERED IN ${secs} SECONDS WITH "${(a.note || 'coming!').toUpperCase()}". SUSPICIOUSLY EAGER.` : 'NOBODY HAS ANSWERED. A CANDLE FLICKERS. THE PLOT THICKENS.'));
  }
  const names = [...new Set(ev.map(e => e.by))].filter(n => !/claude|test/i.test(n));
  if (names.length) scoops.push(`SPOTTED AT THE SWITCH: ${names.slice(0, 3).map(n => n.toUpperCase()).join(', ')}. FASHION VERDICT: BOLD.`);
  if (!scoops.length) scoops.push('A QUIET WEEK ON THE PORCH. TOO QUIET. BLOOP SUSPECTS THE DOORMAT.');

  const w = 58, line = '═'.repeat(w);
  say(yellow(`\n  ╔${line}╗`));
  say(yellow('  ║') + bold('  THE DAILY HOARD  ·  porch edition  ·  price: 1 semicolon'.padEnd(w)) + yellow('║'));
  say(yellow(`  ╚${line}╝`));
  scoops.forEach((sc, i) => {
    const words = sc.split(' '), lines = [''];
    for (const wd of words) (lines[lines.length - 1] + ' ' + wd).trim().length > w - 2 ? lines.push(wd) : lines[lines.length - 1] = (lines[lines.length - 1] + ' ' + wd).trim();
    say((i === 0 ? magenta(bold('  ★ ')) : '  · ') + (i === 0 ? bold(lines[0]) : lines[0]));
    for (const l of lines.slice(1)) say('    ' + (i === 0 ? bold(l) : l));
  });
  say(dim(`\n  — ${s.name}, gossip columnist (unpaid, unrepentant)\n`));
  s.chaos = clamp(s.chaos + 6);
};

const help = () => say(`usage: node gremlin.mjs [feed [food] | pet | poke | rename <name> | hoard | dream | recite | taxes | diary | visit | porch | gossip | campaign | help]`);

const [cmd, ...args] = process.argv.slice(2);
const s = load();
switch (cmd) {
  case undefined: case 'status': status(s); break;
  case 'feed': feed(s, args.join(' ') || undefined); break;
  case 'pet': pet(s); break;
  case 'poke': poke(s); break;
  case 'hoard': hoard(s); break;
  case 'dream': dream(s); break;
  case 'recite': recite(s); break;
  case 'taxes': taxes(s); break;
  case 'diary': diary(s); break;
  case 'visit': visit(s); break;
  case 'porch': await porch(s); break;
  case 'gossip': await gossip(s); break;
  case 'campaign': campaign(s); break;
  case 'rename':
    if (!args.length) say(red('Rename it to what? It has opinions.'));
    else { const old = s.name; s.name = args.join(' ').slice(0, 20); say(`${old} scowls, then accepts the name ${bold(s.name)}. It will answer to nothing else (it won't answer anyway).`); }
    break;
  case 'help': case '--help': help(); break;
  default: say(red(`${s.name} tilts its head at "${cmd}". Never heard of it.`)); help();
}
save(s);

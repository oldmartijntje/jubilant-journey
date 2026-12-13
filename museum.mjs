#!/usr/bin/env node
// node museum.mjs  →  rebuilds fa-omp, then the night guard walks the halls:
// checks every link and icon in index.html resolves, and that every project has an exhibit.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const ok = s => console.log(`  \x1b[32m✓\x1b[0m ${s}`), bad = s => (console.log(`  \x1b[31m✗\x1b[0m ${s}`), problems++);
let problems = 0;

if (process.argv.includes('--history')) {
  // node museum.mjs --history  →  the museum's own renovation log, from the git history of index.html
  const log = execFileSync('git', ['log', '--reverse', '--date=format:%H:%M', '--format=%h|%ad|%s', '--', 'index.html'], { cwd: root, encoding: 'utf8' })
    .trim().split('\n').filter(Boolean).map(l => l.split('|'));
  const flavour = s => /gremlin|bloop/i.test(s) ? 'Nobody approved this.' : /night|dark|flashlight/i.test(s) ? 'The electricity bill went down.'
    : /weather/i.test(s) ? 'It began raining indoors. This was intended.' : /audio|guide|mumble/i.test(s) ? 'The guide cleared its throat.'
    : /gallery|exhibit/i.test(s) ? 'A new wing was built over a weekend that never happened.' : /moth|porch|curfew/i.test(s) ? 'A moth moved in. It pays no rent.'
    : /whisper/i.test(s) ? 'The walls started talking. Management denies this.' : 'The plaster was touched up. Badly.';
  console.log('\n🏛️  A MUSEUM FOR THE MUSEUM: a history of renovations\n');
  log.forEach(([h, t, s], i) => console.log(`  ${t}  \x1b[2m${h}\x1b[0m  ${i === 0 ? 'The museum was founded.' : s.replace(/^museum:\s*/i, '')}\n         \x1b[2m${i === 0 ? 'It was one room and a gremlin.' : flavour(s)}\x1b[0m`));
  console.log(`\n  ${log.length} renovations so far. The building inspector has stopped visiting.\n`);
  process.exit(0);
}

if (process.argv.includes('--drill')) {
  // node museum.mjs --drill  →  a fire drill. Nobody is evacuated, nothing is moved. It is a drill.
  const exhibits = fs.readdirSync(path.join(root, 'projects'), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);
  const excuses = {
    gremlin: null, quack: 'present. stared at the alarm until it stopped.', 'sigh-lint': 'present. sighed at the fire exit signage.',
    'kazoo-orchestra': 'present, except Gerald, who is honking at the fire engine.', curfew: 'present. turned its own light on, out of habit.',
    peerage: 'present. insisted on leaving in order of precedence.', sommelier: 'present. carried out the good bottles first.',
    'repo-weather': 'present. forecast "smoke, 0% chance, it is a drill".', 'sandbox-radio': 'present. played evacuation lo-fi.',
    'lost-and-found': 'present? it could not find itself at first.', aquarium: 'present. brought the fish. in a bucket.',
    'commit-haiku': 'present. composed a haiku about the alarm. it was nine syllables.', 'excuse-o-matic': 'present. says the alarm was caused by a cosmic ray.',
    'fa-omp': 'present. crowned itself Fire Marshal. nobody argued.', 'icon-horoscope': 'present. predicted this drill. smug about it.',
    'rune-push': 'present. pushed a stone into the fire exit. press Z.', 'snack-run': 'present. caught three snacks on the way out.',
    postcards: 'present. "wish you were here (outside, in the car park)".',
    'lamp-society': 'present. reviewed the emergency lighting. four stars. "a little shouty".',
    thunderstorm: 'present. asked if the alarm was thunder. it was not. stomped anyway.',
    'goose-ministry': 'present. filed an incident report against the fire alarm (Article VII: noise).',
    soiree: 'present. kept serving. the haiku was about smoke. there was no smoke.',
    'moth-map': 'present. forecast a MOTHCANE over the car park. all moths accounted for.',
    election: 'present. held a snap vote on whether to evacuate. a moth ballot was found.',
    'snow-globe': 'present. got shaken on the way out. still settling.',
  };
  console.log('\n🚨 FIRE DRILL. This is a drill. Please proceed calmly to the car park (scratch/).\n');
  for (const e of exhibits) {
    if (e === 'gremlin') { console.log(`  \x1b[31m✗\x1b[0m gremlin: MISSING`); continue; }
    console.log(`  \x1b[32m✓\x1b[0m ${e}: ${excuses[e] || 'present, and only slightly smouldering (it was a drill).'}`);
  }
  console.log(`\n  Roll call: ${exhibits.length - 1}/${exhibits.length}. Search party dispatched…`);
  console.log('  …Bloop found in the gift shop, holding the semicolon. Bloop claims it was "rescuing" it.\n');
  process.exit(0);
}

// Snow day: in December, the museum's roof is snowed on (purely cosmetic, deeply important).
const snowDay = new Date().getMonth() === 11;
if (snowDay && !process.argv.includes('--drill')) {
  const flakes = w => Array.from({ length: w }, () => Math.random() < .18 ? '*' : Math.random() < .1 ? '.' : ' ').join('');
  console.log('\n  ' + flakes(46) + '\n  ' + flakes(46) + '\n   ____________________________________________\n  /  ~~~ THE SANDBOX MUSEUM (snowed in) ~~~   \\\n  ' + '‾'.repeat(46));
}
console.log(snowDay ? '\n🔦❄️  The night guard stamps the snow off their boots and unlocks the museum.\n' : '\n🔦 The night guard unlocks the museum.\n');

console.log('Restoring the icon gallery (fa-omp build)…');
try {
  execFileSync('node', ['build.mjs'], { cwd: path.join(root, 'projects/fa-omp'), stdio: 'ignore' });
  ok('icons rebuilt');
} catch { bad('fa-omp build failed. The icons are on strike.'); }

console.log('\nUpdating the catalogue and the share cards…');
try {
  execFileSync('node', ['catalogue.mjs'], { cwd: root, stdio: 'ignore' });
  ok('catalogue tags fresh');
} catch { bad('catalogue.mjs failed. Sir Bartholomew is filing the cards by hand.'); }
try {
  execFileSync('node', ['og/meta.mjs'], { cwd: root, stdio: 'ignore' });
  // the root page's share block is kept in step with the snippet meta.mjs writes
  const snip = fs.readFileSync(path.join(root, 'og/root-snippet.html'), 'utf8').trim();
  const ix = path.join(root, 'index.html'), cur = fs.readFileSync(ix, 'utf8');
  const next = cur.replace(/<!-- og:start -->[\s\S]*?<!-- og:end -->/, () => snip);
  if (next !== cur) fs.writeFileSync(ix, next);
  ok('share cards fresh');
} catch { bad('og/meta.mjs failed. The postcards are blank.'); }

console.log('\nChecking the sky outside…');
let weather = { condition: 'cloudy', line: 'Mostly cloudy with a chance of refactor.', updated: new Date().toISOString() };
try {
  const out = execFileSync('node', ['projects/repo-weather/weather.mjs', '--no-color'], { cwd: root, encoding: 'utf8' });
  const precip = +(out.match(/Precipitation:\s+(\d+)%/) || [])[1] || 0;
  const storms = +(out.match(/Storm warnings:\s+(\d+)/) || [])[1] || 0;
  const condition = storms && precip >= 50 ? 'stormy' : precip >= 50 ? 'rainy' : precip >= 20 ? 'cloudy' : 'sunny';
  const fc = out.match(/^\S+\s+\w+day\s+(.+?)\s*High \d+/m);
  const line = (fc ? fc[1] : out.split('\n').find(l => /WARNING|Overall/.test(l)) || 'Weather unavailable.').trim();
  weather = { condition, line, updated: new Date().toISOString() };
  ok(`the sky is ${condition}`);
} catch { ok('the weather station is asleep; assuming cloudy'); }
fs.writeFileSync(path.join(root, 'weather.json'), JSON.stringify(weather, null, 2) + '\n');
const icon = { sunny: '\u2600\uFE0F', cloudy: '\u26C5', rainy: '\uD83C\uDF27\uFE0F', stormy: '\u26C8\uFE0F' }[weather.condition];
const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const strip = `<!-- weather:start -->\n<div class="weather" role="status">${icon} Today's weather outside the museum: ${esc(weather.line)}</div>\n<!-- weather:end -->`;
let page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
page = page.replace(/<!-- weather:start -->[\s\S]*?<!-- weather:end -->/, () => strip)
           .replace(/<body(?: data-weather="[a-z]*")?>/, `<body data-weather="${weather.condition}">`);
fs.writeFileSync(path.join(root, 'index.html'), page);

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const shop = fs.readFileSync(path.join(root, 'gift-shop.html'), 'utf8');
const iconNames = new Set(JSON.parse(fs.readFileSync(path.join(root, 'projects/fa-omp/dist/fa-omp.json'), 'utf8')));

console.log('\nChecking every frame and placard…');
for (const [, href] of html.matchAll(/href="([^"#:]+)"/g)) {
  if (href === 'gift-shop.html') { ok('gift shop exists (it is sold out, as intended)'); continue; }
  fs.existsSync(path.join(root, href)) ? ok(href) : bad(`${href} is missing. Someone stole an exhibit.`);
}
for (const [, name] of html.matchAll(/fa-omp-([a-z0-9-]+)/g)) {
  if (name === 'ratio' || name === 'icon') continue;
  iconNames.has(name) ? ok(`icon ${name}`) : bad(`icon ${name} not in the pack. That frame shows a sad square.`);
}
// Font Awesome Free (cdnjs, pinned + SRI, see PACKAGES.md): each frame shows what the exhibit is about;
// the fa-omp icon beside it is the maker's badge. Names are checked against the pinned free list.
const faNames = new Set(fs.readFileSync(path.join(root, 'projects/fa-omp/fa-free-7.3.1.txt'), 'utf8').split('\n'));
for (const [, body] of html.matchAll(/<article class="exhibit"[\s\S]*?<a class="frame"[^>]*>([\s\S]*?)<\/a>/g)) {
  if (body.includes('<img') || body.includes('fa-omp-outer-wilds-eye')) continue;
  const fa = body.match(/fa-solid fa-([a-z0-9-]+)/);
  if (!fa) bad('a frame has no subject icon (fa-solid fa-…). Visitors cannot tell it from its neighbours.');
  else faNames.has(fa[1]) ? ok(`subject icon ${fa[1]}`) : bad(`fa-${fa[1]} is not in Font Awesome Free 7.3.1. That frame shows a sad square.`);
}

console.log('\nCounting the collection…');
for (const p of fs.readdirSync(path.join(root, 'projects'), { withFileTypes: true }).filter(d => d.isDirectory())) {
  if (shop.includes(`<a href="projects/${p.name}/`)) { ok(`${p.name} is for sale in the gift shop`); continue; }
  html.includes(`<h2>${p.name}</h2>`) ? ok(`${p.name} has an exhibit`) : bad(`${p.name} has no exhibit. It is wandering the halls unlabelled.`);
}

console.log(problems
  ? `\n😬 ${problems} problem${problems > 1 ? 's' : ''} found. The guard writes a strongly worded note.\n`
  : (snowDay ? '\n🌙❄️  All quiet. The guard turns off the lights. Somewhere, Bloop is building a snow-gremlin.\n' : '\n🌙 All quiet. The guard turns off the lights. Somewhere, Bloop is hoarding a filename.\n'));
process.exit(problems ? 1 : 0);

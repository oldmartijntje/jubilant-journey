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

console.log('\n🔦 The night guard unlocks the museum.\n');

console.log('Restoring the icon gallery (fa-omp build)…');
try {
  execFileSync('node', ['build.mjs'], { cwd: path.join(root, 'projects/fa-omp'), stdio: 'ignore' });
  ok('icons rebuilt');
} catch { bad('fa-omp build failed. The icons are on strike.'); }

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

console.log('\nCounting the collection…');
for (const p of fs.readdirSync(path.join(root, 'projects'), { withFileTypes: true }).filter(d => d.isDirectory())) {
  if (shop.includes(`<a href="projects/${p.name}/`)) { ok(`${p.name} is for sale in the gift shop`); continue; }
  html.includes(`<h2>${p.name}</h2>`) ? ok(`${p.name} has an exhibit`) : bad(`${p.name} has no exhibit. It is wandering the halls unlabelled.`);
}

console.log(problems
  ? `\n😬 ${problems} problem${problems > 1 ? 's' : ''} found. The guard writes a strongly worded note.\n`
  : '\n🌙 All quiet. The guard turns off the lights. Somewhere, Bloop is hoarding a filename.\n');
process.exit(problems ? 1 : 0);

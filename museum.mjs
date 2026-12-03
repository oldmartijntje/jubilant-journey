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

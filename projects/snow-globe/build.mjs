// Bakes `git ls-files` into index.html (between the FILES markers).
// Run from anywhere:  node projects/snow-globe/build.mjs
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const files = execSync('git ls-files :/ --full-name', { cwd: here, encoding: 'utf8' })
  .split('\n').map(s => s.trim()).filter(Boolean)
  .filter(f => !f.startsWith('projects/snow-globe/'));
const page = join(here, 'index.html');
const html = readFileSync(page, 'utf8');
const out = html.replace(/\/\*FILES_START\*\/[\s\S]*?\/\*FILES_END\*\//,
  () => '/*FILES_START*/' + JSON.stringify(files) + '/*FILES_END*/');
if (out === html && !html.includes(JSON.stringify(files))) throw new Error('markers not found');
writeFileSync(page, out);
console.log(`baked ${files.length} filenames`);

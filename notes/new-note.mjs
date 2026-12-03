#!/usr/bin/env node
// node notes/new-note.mjs "some title"  →  notes/2026-12-03-some-title.md (never overwrites)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const title = process.argv.slice(2).join(' ').trim();
if (!title) { console.log('usage: node notes/new-note.mjs "title"   (a note needs a name, like a gremlin)'); process.exit(1); }

const d = new Date(), pad = n => String(n).padStart(2, '0');
const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled';
let file = path.join(here, `${date}-${slug}.md`);
for (let i = 2; fs.existsSync(file); i++) file = path.join(here, `${date}-${slug}-${i}.md`);

const moods = [':3', 'cautiously optimistic', 'caffeinated (metaphorically)', 'good soup', 'quack?'];
fs.writeFileSync(file, `# ${date}: ${title}\n\n## What happened\n- \n\n## What I learned\n- \n\n## Mood\n${moods[Math.floor(Math.random() * moods.length)]}\n`);
console.log(`new note: ${path.relative(process.cwd(), file)}`);

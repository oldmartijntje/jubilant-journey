#!/usr/bin/env node
// The Archivist's quill: seals the historic decrees (under Node's own CompressionStream) and writes them into
// archive.js between the HISTORIC markers. Run it only if the history changes, which it should not.
//   node projects/royal-archive/tools/seal-historic.mjs
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'archive.js');
const src = fs.readFileSync(FILE, 'utf8');
const A = new Function(`${src}; return ArchiveLib();`)();

const decrees = [
  {title: 'The Soup Ban', note: 'sealed after the Incident in the Great Hall', date: '1724-03-14', colour: '#7a1f2b',
    petitioner: 'Sir Bartholomew Wigglesworth III',
    decree: 'THE SOUP BAN\n\nBy order of the Court, soup is banned from the Great Hall, effective immediately and in perpetuity, following the Incident.\n\nBroth is soup. Consommé is soup. A sufficiently wet stew is soup. Gerald, this means you.\n\nThe Court regrets nothing, and the tapestries are still drying.'},
  {title: 'The Semicolon Tax', note: 'levied by the Exchequer, still disputed', date: '1789-11-02', colour: '#2b4a7a',
    petitioner: 'The Lord High Exchequer',
    decree: 'THE SEMICOLON TAX\n\nA tax of one crumb is levied upon every semicolon written in the realm; payable quarterly; in crumbs.\n\nScripts in JavaScript may plead Automatic Semicolon Insertion; the Exchequer will consider each plea; slowly.\n\nPythonistas are exempt, and insufferable about it.'},
  {title: 'The Lamp Accord', note: 'signed by all three moths of the Court', date: '1851-06-21', colour: '#c9a24a',
    petitioner: 'Dusty, Flutter and Sir Bartholomew',
    decree: 'THE LAMP ACCORD\n\nI. Moths shall circle the lamp in turns, clockwise, no more than seven at a time.\nII. No moth shall bonk the bulb on purpose.\nIII. When the porch light comes on, it is time to start wrapping up and go home.\nIV. The lamp belongs to everyone, and the warm spot belongs to Dusty.'},
];

const out = [];
for (const d of decrees) {
  const s = await A.seal(d, 'gzip');
  out.push({title: d.title, note: d.note, expect: 'ok', fragment: s.fragment});
}
// A treaty Bloop got to before the Archive did.
{
  const s = await A.seal({title: 'x', petitioner: 'The Cheese Parliament', colour: '#e8b92f', date: '1902-08-08',
    decree: 'THE TREATY OF CHEESE\n\nThe cheese shall be shared equally among all members of the Court, and no member shall take the rind without asking.'}, 'gzip');
  const n = await A.nibble(s.bytes, 'gzip');
  out.push({title: 'The Treaty of Cheese', note: 'nibbled in storage; the seal is broken', expect: 'crc', fragment: A.refragment(n.bytes, 'gzip')});
}
// Bloop's Endless Decree: a megabyte of SOUP, rolled into a scroll the size of a postage stamp. A "zip bomb".
{
  const bomb = new TextEncoder().encode('{"v":1,"p":"Bloop","c":"#5aa02c","d":"' + 'SOUP '.repeat(200000) + '"}');
  const bytes = await A.compress(bomb, 'gzip');
  out.push({title: 'The Endless Decree of Bloop', note: `${bomb.length.toLocaleString('en')} bytes rolled into ${bytes.length.toLocaleString('en')}`, expect: 'palace', fragment: A.refragment(bytes, 'gzip')});
}

const block = '  // HISTORIC:start\n  const HISTORIC = [\n' +
  out.map(h => `    ${JSON.stringify(h)},`).join('\n') + '\n  ];\n  // HISTORIC:end\n';
const next = src.replace(/  \/\/ HISTORIC:start\n[\s\S]*?  \/\/ HISTORIC:end\n/, block);
fs.writeFileSync(FILE, next);
console.log(`The Archivist sealed ${out.length} historic decrees into archive.js:`);
for (const h of out) console.log(`  ${h.title.padEnd(30)} ${String(h.fragment.length).padStart(5)} characters  (${h.expect})`);

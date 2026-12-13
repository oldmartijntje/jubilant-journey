// beats.mjs: the syllable judge for The Long Queue for the Short Slide.
// Two judges, both must agree that each word has one beat:
//   1. the museum's own counter, syl() from projects/commit-haiku/haiku.py (Gallery: Commit Haiku),
//      asked through python3 (null if there is no python3, and the tests then skip);
//   2. a short list of traps kept by hand: words the counter is apt to call one beat that many
//      mouths say as two (fire, hour, our...), and the two numbers the queue must never say.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const haikuDir = path.resolve(here, '../commit-haiku');

export const TRAPS = new Set(['fire', 'hour', 'hours', 'our', 'flour', 'flower', 'tire', 'tired', 'real', 'really',
  'being', 'poem', 'quiet', 'lion', 'idea', 'every', 'seven', 'eleven', 'people', 'little', 'ladder', 'water',
  'queuing', 'queueing', 'slider', 'only', 'any', 'many', 'into', 'onto', 'again', 'away', 'about', 'wasm', 'dusty']);

/** The words in a bit of text (letters only; numerals are returned too, so they can be refused). */
export function wordsOf(text) { return text.match(/[A-Za-z]+|\d+/g) || []; }

/** { word: beats } from the haiku counter, or null when python3 can't be asked. */
export function countBeats(words) {
  const uniq = [...new Set(words.map(w => w.toLowerCase()))].filter(w => /^[a-z]+$/.test(w));
  const code = 'import sys, json\nsys.path.insert(0, sys.argv[1])\nimport haiku\n' +
    'print(json.dumps({w: haiku.syl(w) for w in json.load(sys.stdin)}))';
  try {
    return JSON.parse(execFileSync('python3', ['-c', code, haikuDir], { input: JSON.stringify(uniq), encoding: 'utf8' }));
  } catch { return null; }
}

/** Every word that has more than one beat, or is a trap, or is a numeral: [] means all is well. */
export function longWords(words) {
  const beats = countBeats(words);
  if (!beats) return null;
  const bad = new Set();
  for (const w of words) {
    const lw = w.toLowerCase();
    if (/\d/.test(w)) bad.add(w + ' (a numeral)');
    else if (TRAPS.has(lw)) bad.add(w + ' (a trap)');
    else if (beats[lw] !== 1) bad.add(`${w} (${beats[lw]} beats)`);
  }
  return [...bad];
}

/** The words a visitor meets in an HTML page: text (not script or style) and the labels that get read out. */
export function pageText(html) {
  const attrs = [...html.matchAll(/\s(?:aria-label|title|alt|placeholder|value)="([^"]*)"/g)].map(m => m[1]);
  const body = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;|&#\d+;/g, ' ');
  return [body, ...attrs].join(' ');
}

/** The strings in slide.js between the words:start and words:end marks. */
export function scriptWords(js) {
  const block = js.split('// words:start')[1]?.split('// words:end')[0] ?? '';
  return [...block.matchAll(/'([^']*)'/g)].map(m => m[1]);
}

/** The strings in the .wat's data segment, with the stand-in bytes (@ % #) taken out. */
export function dataStrings(wat) {
  const data = (wat.split('(data')[1] ?? '').split('(func')[0];
  return [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(m => m[1].replace(/\\00/g, '').replace(/[@%#]/g, ' '));
}

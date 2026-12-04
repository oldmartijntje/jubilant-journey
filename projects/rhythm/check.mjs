// Honk Hero chart inspector: node check.mjs
// Reads the song JSON out of index.html and checks every chart is well-formed, sorted and inside its song.
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const songs = JSON.parse(html.match(/<script id="songs" type="application\/json">([\s\S]*?)<\/script>/)[1]);
let bad = 0;
const fail = (s, msg) => { bad++; console.log(`  HONK? ${s.title}: ${msg}`); };
for (const s of songs) {
  const spb = 60 / s.bpm, length = (s.chart.length + 1) * 4 * spb, notes = [];
  s.chart.forEach((m, mi) => {
    if (![4, 8, 16].includes(m.length)) fail(s, `measure ${mi + 1} has ${m.length} slots`);
    if (/[^0-3AB.]/.test(m)) fail(s, `measure ${mi + 1} has odd characters "${m}"`);
    [...m].forEach((ch, i) => {
      const lanes = ch === 'A' ? [0, 3] : ch === 'B' ? [1, 2] : /[0-3]/.test(ch) ? [+ch] : [];
      for (const lane of lanes) notes.push({ t: (mi * 4 + i * 4 / m.length) * spb, lane });
    });
  });
  if (s.chart.slice(0, 2).some(m => /[^.]/.test(m))) fail(s, 'notes during the count-in');
  for (let i = 1; i < notes.length; i++) if (notes[i].t < notes[i - 1].t) fail(s, `note ${i} out of order`);
  const first = notes[0]?.t ?? -1, last = notes.at(-1)?.t ?? Infinity;
  if (!notes.length) fail(s, 'no notes at all');
  if (first < 0 || last >= length) fail(s, `notes outside 0..${length.toFixed(2)}s`);
  const beatsOk = notes.every(n => Math.abs((n.t / spb) * 4 - Math.round((n.t / spb) * 4)) < 1e-9);
  if (!beatsOk) fail(s, 'a note is off the 16th-note grid');
  console.log(`${s.title} (${s.level}, ${s.bpm} BPM): ${notes.length} notes, ${first.toFixed(2)}s .. ${last.toFixed(2)}s of ${length.toFixed(2)}s`);
}
console.log(bad ? `${bad} problem(s). Bloop is concerned.` : 'All charts sorted, gridded and in bounds. GOOSE GOD.');
process.exit(bad ? 1 : 0);

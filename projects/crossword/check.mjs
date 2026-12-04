// The Sir Bartholomew Wigglesworth III Grid Inspection Ordinance.
// Usage: node check.mjs   (exits non-zero if the grid is improper)
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const m = html.match(/<script id="puzzle" type="application\/json">([\s\S]*?)<\/script>/);
if (!m) { console.error('No puzzle found. Most irregular.'); process.exit(1); }
const P = JSON.parse(m[1]);
const G = P.grid, N = G.length;
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.error('FAIL: ' + msg); } };
ok(G.every(r => r.length === N && /^[A-Z#]+$/.test(r)), 'grid must be square, A-Z and #');
for (let r = 0; r < N; r++) for (let c = 0; c < N; c++)
  ok((G[r][c] === '#') === (G[N-1-r][N-1-c] === '#'), `black squares not symmetric at ${r},${c}`);
// numbering + runs
const L = (r, c) => r >= 0 && c >= 0 && r < N && c < N && G[r][c] !== '#';
const entries = { across: {}, down: {} };
let n = 0;
for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
  if (!L(r, c)) continue;
  const a = !L(r, c-1) && L(r, c+1), d = !L(r-1, c) && L(r+1, c);
  if (!a && !d) continue;
  n++;
  if (a) { let w = ''; for (let k = c; L(r, k); k++) w += G[r][k]; entries.across[n] = w; }
  if (d) { let w = ''; for (let k = r; L(k, c); k++) w += G[k][c]; entries.down[n] = w; }
}
// every letter must belong to some entry
for (let r = 0; r < N; r++) for (let c = 0; c < N; c++)
  if (L(r, c)) ok(L(r, c-1) || L(r, c+1) || L(r-1, c) || L(r+1, c), `orphan letter at ${r},${c}`);
// connectivity
const cells = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (L(r, c)) cells.push([r, c]);
const seen = new Set([cells[0].join()]); const st = [cells[0]];
while (st.length) { const [r, c] = st.pop(); for (const [x, y] of [[1,0],[-1,0],[0,1],[0,-1]]) { const k = [r+x, c+y]; if (L(...k) && !seen.has(k.join())) { seen.add(k.join()); st.push(k); } } }
ok(seen.size === cells.length, 'grid is not connected');
for (const dir of ['across', 'down']) {
  for (const [num, word] of Object.entries(entries[dir])) {
    const cl = P.clues[dir][num];
    ok(cl, `${num} ${dir} (${word}) has no clue`);
    if (!cl) continue;
    ok(cl.answer === word, `${num} ${dir}: grid says ${word}, answer says ${cl.answer}`);
    const en = (cl.clue.match(/\(([\d,\-]+)\)\s*$/) || [])[1];
    ok(en && en.split(/[,\-]/).reduce((s, x) => s + +x, 0) === word.length, `${num} ${dir}: enumeration wrong in "${cl.clue}"`);
  }
  for (const num of Object.keys(P.clues[dir])) ok(entries[dir][num], `${num} ${dir} clue has no entry in the grid`);
}
const total = Object.keys(entries.across).length + Object.keys(entries.down).length;
if (process.argv.includes('--list')) console.log(JSON.stringify(entries, null, 1));
if (fails) { console.error(`${fails} failure(s). Sir Bartholomew Wigglesworth III is appalled.`); process.exit(1); }
console.log(`OK: ${N}x${N}, ${total} entries, symmetric, connected, every clue accounted for. Sir Bartholomew Wigglesworth III approves.`);

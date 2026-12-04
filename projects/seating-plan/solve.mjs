// Brute-force checker: node solve.mjs   (exit code 1 if any level has no solution)
// Loads engine.js (the very same source the game runs) and searches every seating.
import fs from 'node:fs';
import vm from 'node:vm';
const ctx = {};
vm.runInNewContext(fs.readFileSync(new URL('./engine.js', import.meta.url), 'utf8'), ctx);
const { LEVELS, buildTable, evaluate, isSolved } = ctx.SP;
let failed = false;
for (const L of LEVELS) {
  const t = buildTable(L), n = t.seats.length, assign = Array(n).fill(null);
  const used = new Set(); let count = 0, first = null;
  const spare = n - L.guests.length;
  const go = (seat, empties) => {
    if (evaluate(L, t, assign).includes('bad')) return;   // prune: 'bad' is never undone
    if (seat === n) { if (isSolved(L, t, assign)) { count++; first ??= assign.slice(); } return; }
    for (const g of L.guests) if (!used.has(g)) { used.add(g); assign[seat] = g; go(seat + 1, empties); assign[seat] = null; used.delete(g); }
    if (empties < spare) go(seat + 1, empties + 1);
  };
  const t0 = Date.now(); go(0, 0);
  console.log(`Level ${L.id} "${L.title}": ${count} solution${count === 1 ? '' : 's'} (${n} seats, ${L.guests.length} guests, ${Date.now() - t0}ms)`);
  if (first) console.log('   e.g. ' + first.map((g, i) => `${i}:${g ?? '-'}`).join(' '));
  else failed = true;
}
console.log(failed ? 'SOME LEVELS ARE UNSOLVABLE' : 'All levels solvable.');
process.exit(failed ? 1 : 0);

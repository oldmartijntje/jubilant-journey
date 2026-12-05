// The almanac against the real porch. Runs projects/curfew/server.mjs in memory with a fake clock,
// plants the five window boxes, waters them on the same schedule, and compares the stage every hour
// (plus the minute before and the minute of each predicted bloom) with what the F# almanac predicted.
//   node tests/crosscheck.mjs        (from projects/almanac-fs; builds the almanac first)
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../curfew/server.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const proj = path.resolve(here, '..');
execFileSync('dotnet', ['build', proj, '-v', 'q', '-nologo'], { stdio: 'ignore' });
const dll = path.join(proj, 'bin', 'Debug', 'net10.0', 'almanac.dll');

const T0 = '2026-12-05T21:00:00Z', DAYS = 10, H = 36e5;
const seeds = ['moonflower', 'lamp-lily', 'pondweed', 'snowdrop', 'semicolon-fern'];
let failures = 0, checks = 0;

for (const every of [12, 24, 36, 60, 96]) {
  const almanac = JSON.parse(execFileSync('dotnet', [dll, '--planted', T0.slice(0, 16), '--water-every', `${every}h`,
    '--utc', '--offline', '--json', '--days', String(DAYS)], { encoding: 'utf8' }));

  let clock = new Date(T0);
  const app = createApp({ dbFile: ':memory:', now: () => clock, tz: 'UTC' });
  seeds.forEach((s, i) => app.plant(i + 1, s, 'the almanac'));

  // what to do, and when: water on schedule, look at the garden every hour and around each predicted bloom
  const start = +clock, events = [];
  for (let k = 1; k * every <= DAYS * 24; k++) events.push({ t: start + k * every * H, water: true });
  for (let hr = 0; hr <= DAYS * 24; hr++) events.push({ t: start + hr * H, hour: hr });
  almanac.forEach((p, i) => { if (p.bloom) { const b = Date.parse(p.bloom); events.push({ t: b - 6e4, edge: i, bloomed: false }, { t: b, edge: i, bloomed: true }); }
                               if (p.opensAt) { const o = Date.parse(p.opensAt); events.push({ t: o - 6e4, open: i, is: false }, { t: o, open: i, is: true }); } });
  events.sort((a, b) => a.t - b.t || (b.water ? 1 : 0) - (a.water ? 1 : 0));

  let mismatches = [];
  for (const e of events) {
    clock = new Date(e.t);
    if (e.water) { seeds.forEach((_, i) => app.water(i + 1, 'the almanac')); continue; }
    const pots = app.garden().pots;
    if (e.hour !== undefined) pots.forEach((p, i) => { checks++; if (p.stage !== almanac[i].hourly[e.hour]) mismatches.push(`${seeds[i]} at +${e.hour}h: porch ${p.stage}, almanac ${almanac[i].hourly[e.hour]}`); });
    if (e.edge !== undefined) { checks++; const b = pots[e.edge].stage === 4; if (b !== e.bloomed) mismatches.push(`${seeds[e.edge]} bloom edge at ${clock.toISOString()}: porch says bloom=${b}`); }
    if (e.open !== undefined) { checks++; if (pots[e.open].open !== e.is) mismatches.push(`${seeds[e.open]} open edge at ${clock.toISOString()}: porch says open=${pots[e.open].open}`); }
  }
  await app.stop();
  failures += mismatches.length;
  const blooms = almanac.map(p => `${p.seed} ${p.bloom ? `+${(Date.parse(p.bloom) - start) / H}h` : 'never'}`).join(', ');
  console.log(`${mismatches.length ? 'FAIL' : 'ok  '}  every ${every}h: ${blooms}`);
  mismatches.slice(0, 5).forEach(m => console.log('        ' + m));
}
console.log(`\n${checks} comparisons, ${failures} disagreements${failures ? '.' : '. The almanac and the porch agree. 🌸'}`);
process.exit(failures ? 1 : 0);

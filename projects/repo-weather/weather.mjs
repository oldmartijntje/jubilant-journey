#!/usr/bin/env node
// repo-weather: a TV weather forecast for your git repo. Zero deps, read-only git.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const color = !args.includes('--no-color') && !process.env.NO_COLOR;
const dir = resolve(args.find(a => !a.startsWith('--')) || '.');
const c = (n, s) => (color ? `\x1b[${n}m${s}\x1b[0m` : s);
const [bold, red, green, yellow, blue, mag, cyan, gray] = [1, 31, 32, 33, 34, 35, 36, 90].map(n => s => c(n, s));
const git = (...a) => { try { return execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } };

const head = git('rev-parse', 'HEAD');
if (!head) { console.log(red('Our satellite sees no git repository here. Total blackout, folks.')); process.exit(1); }
const top = (git('rev-parse', '--show-toplevel') || dir).trim();
const name = dir.split('/').pop();

// Parse log: commits with time, subject, numstat. (No author fields requested.)
const raw = git('log', '-n', '500', '--no-merges', '--numstat', '--format=@@%at|%s') || '';
const commits = raw.split('@@').filter(Boolean).map(b => {
  const [first, ...rest] = b.split('\n');
  const i = first.indexOf('|');
  let add = 0, del = 0, files = 0;
  for (const l of rest) { const m = l.match(/^(\d+|-)\t(\d+|-)\t/); if (m) { files++; add += +m[1] || 0; del += +m[2] || 0; } }
  return { t: +first.slice(0, i) * 1000, msg: first.slice(i + 1), add, del, files };
});
const n = commits.length;
const now = Date.now();
const days = new Set(commits.map(x => new Date(x.t).toDateString())).size || 1;
const hours = new Set(commits.map(x => Math.floor(x.t / 36e5))).size || 1;
const pressure = Math.round(1000 + (n / days) * 4 + (n / hours) * 6); // hPa, because science
const add = commits.reduce((s, x) => s + x.add, 0), del = commits.reduce((s, x) => s + x.del, 0);
const temp = Math.round(15 + 20 * Math.tanh((add - del) / Math.max(1, add + del) * 2 + (add > 0 ? 0.3 : 0)));
const wind = Math.round((commits.reduce((s, x) => s + x.files, 0) / Math.max(1, n)) * 5);
const stormy = commits.filter(x => /\b(fix|fixes|fixed|bug|oops|hotfix|typo|revert|broken)\b/i.test(x.msg)).length;
const lastAge = n ? (now - commits[0].t) / 36e5 : 9999; // hours
const drought = lastAge > 24 * 7 ? 'severe' : lastAge > 24 ? 'moderate' : lastAge > 6 ? 'mild' : 'none';

// Precipitation: TODO/FIXME/HACK in tracked text files
let marks = 0, scanned = 0;
for (const f of (git('ls-files', '-z', '--full-name', ':/') || '').split('\0').filter(Boolean)) {
  if (/\.(svg|png|jpe?g|gif|ico|woff2?|ttf|pdf|zip|json|css|lock)$/i.test(f) || /(^|\/)dist\//.test(f)) continue;
  try { const s = readFileSync(resolve(top, f), 'utf8'); if (s.includes('\0')) continue; scanned++; marks += (s.match(/\b(TODO|FIXME|HACK)\b/g) || []).length; } catch {}
}
const rain = Math.min(95, marks * 7 + 5);

// Seeded RNG from HEAD hash
let seed = parseInt(head.slice(0, 8), 16) >>> 0;
const rnd = () => ((seed = (seed + 0x6d2b79f5) >>> 0), (t => ((t = Math.imul(t ^ (t >>> 15), t | 1)), (t ^= t + Math.imul(t ^ (t >>> 7), t | 61)), ((t ^ (t >>> 14)) >>> 0) / 4294967296))(seed));
const pick = a => a[Math.floor(rnd() * a.length)];

// Condition -> art
const art = {
  thunder: [yellow('      .--.     '), gray('   .-(    ).   '), gray('  (___.__)__)  '), yellow('    /_  /_     '), yellow('     /  /      ')],
  rain: [gray('      .--.     '), gray('   .-(    ).   '), gray('  (___.__)__)  '), blue('   \' \' \' \' \'   '), blue('  \' \' \' \' \'    ')],
  cloud: [gray('      .--.     '), gray('   .-(    ).   '), gray('  (___.__)__)  '), '               '],
  sun: [yellow('    \\  |  /    '), yellow('  -- (   ) --  '), yellow('    /  |  \\    '), '               '],
  dry: [yellow('    \\  |  /    '), yellow('  -- (   ) --  '), yellow('    /  |  \\    '), red('  ~ cracked ~  ')],
};
const cond = stormy >= 2 && rain > 40 ? 'thunder' : stormy >= 1 && n > 1 && rain > 20 ? 'thunder' : rain > 35 ? 'rain' : drought === 'severe' || drought === 'moderate' ? 'dry' : stormy > 0 || wind > 30 ? 'cloud' : 'sun';
const heat = temp >= 30 ? 'scorching' : temp >= 20 ? 'balmy' : temp >= 10 ? 'crisp' : 'bone-chilling';
const trend = add > del ? 'warming (net growth)' : add < del ? 'cooling (net deletions)' : 'perfectly flat';

const L = [];
const say = s => L.push(s);
say(bold(cyan(`=== REPO-WEATHER LIVE ===  ${name} @ ${head.slice(0, 7)}`)));
say('');
say(pick(['Good evening, and welcome to the only forecast that runs on git log!', 'Breaking news, viewers! The repository atmosphere is doing things!', 'Hello hello! Grab your umbrella and your rubber duck, it is repo-weather time!']));
say('');
const A = art[cond];
const stats = [
  `Pressure:      ${pressure} hPa ${pressure > 1015 ? green('(high, busy skies)') : gray('(low, sleepy front)')}`,
  `Temperature:   ${temp}°C ${heat} - ${trend}`,
  `Wind:          ${wind} km/h  (${(n ? commits.reduce((s, x) => s + x.files, 0) / n : 0).toFixed(1)} files per commit)`,
  `Precipitation: ${rain}%  (${marks} TODO/FIXME/HACK in ${scanned} files)`,
  `Storm warnings:${stormy ? red(` ${stormy} fix-flavoured commit${stormy > 1 ? 's' : ''}`) : green(' none, suspiciously')}`,
  `Drought:       ${drought} (last commit ${lastAge < 1 ? 'minutes' : lastAge < 48 ? Math.round(lastAge) + 'h' : Math.round(lastAge / 24) + 'd'} ago)`,
];
A.forEach((a, i) => say(`${a}   ${stats[i] ?? ''}`));
stats.slice(A.length).forEach(s => say(' '.repeat(15) + '   ' + s));
say('');
const lines = {
  thunder: ['THUNDERSTORM WARNING! Lightning has struck the bug tracker and nobody is safe!', 'Folks, those fix commits are rolling in like a cold front. Stay away from main!'],
  rain: [`${rain}% chance of rain: the TODOs are gathering. Bring a ticket.`, 'Showers of FIXMEs sweeping in from the west.'],
  dry: ['A DROUGHT grips the land. Not one commit has fallen in ages. Cacti are worried.', 'The repo is parched. Please, somebody, commit something. Anything.'],
  cloud: ['Mostly cloudy with a chance of refactor.', 'A light breeze of file changes, but nothing to cancel the picnic.'],
  sun: ['Clear skies! Not a TODO in sight, which frankly makes me nervous.', 'Gorgeous! Sunshine across the entire working tree!'],
};
say(bold(pick(lines[cond])));
if (n <= 5) say(yellow(`Only ${n} commit${n === 1 ? '' : 's'} of data, so this is basically a weather balloon. Forecast confidence: vibes.`));
say(`Overall: ${n} commits, +${add}/-${del} lines. ${add > del ? 'The repo is expanding like a warm front.' : 'Things are being swept away, tidy!'}`);
say('');
say(bold(mag('--- THE 5-DAY OUTLOOK ---')));
const dnames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const start = new Date(now).getDay();
const what = ['Scattered refactors', 'Light merge conflicts', 'Heavy dependency updates', 'Patchy documentation', 'A passing cloud of scope creep', 'Isolated flaky tests', 'Gusty force-pushes', 'Fog rolling in over the build', 'Brief sunny spells of green CI', 'A localized outbreak of console.log', 'Drizzle of linter warnings'];
const extra = ['someone renaming utils.js', 'a TODO becoming a FIXME', 'a sudden rewrite in Rust', 'the word "final" appearing in a filename', 'a commit message that just says "stuff"', 'tabs vs spaces breaking out', 'somebody discovering the README exists', 'a hotfix on a Friday'];
const icons = ['☀', '⛅', '☁', '🌧', '⚡'];
for (let i = 1; i <= 5; i++) {
  const d = dnames[(start + i) % 7];
  const hi = Math.round(temp + (rnd() - 0.5) * 12), pct = Math.floor(rnd() * 10) * 10 + 5;
  say(`${icons[Math.floor(rnd() * icons.length)]}  ${bold(d.padEnd(10))} ${pick(what)}, with a ${pct}% chance of ${pick(extra)}. High ${hi}°C.`);
}
say('');
say(cyan(pick(['That is all from the Repo Weather Centre. Remember: always commit before the storm. Goodnight!', 'Stay dry, stay merged, and may your diffs be small. Back after these commits!', 'This has been your repo-weather. Whatever happens, do not force-push. Goodnight!'])));
const danceArg = args.find(a => a === '--dance' || a.startsWith('--dance='));
if (danceArg) {
  const secs = Math.min(120, Math.max(3, +(danceArg.split('=')[1]) || 12));
  const { dance } = await import('./dance.mjs');
  await dance({ name, hash: head.trim(), cond, pressure, temp, wind, rain, marks, stormy, drought, add, del,
    fpc: (n ? commits.reduce((s, x) => s + x.files, 0) / n : 0).toFixed(1),
    ageText: lastAge < 1 ? 'mere minutes' : lastAge < 48 ? Math.round(lastAge) + ' hours' : Math.round(lastAge / 24) + ' days' }, secs, color);
} else console.log(L.join('\n'));

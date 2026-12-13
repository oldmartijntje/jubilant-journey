// The floorboard choir, examined on every day of the week (thanks to FLOORBOARDS_DAY and --day).
//   node --test projects/floorboard-choir/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as choir from '../index.mjs';
import { main } from '../cli.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgDir = path.join(here, '..');
const cli = path.join(pkgDir, 'cli.mjs');
const OPEN = ['wednesday', 'sunday'];
const CLOSED = ['monday', 'tuesday', 'thursday', 'friday', 'saturday'];
const noEnv = {};

test('it sings on Wednesdays and Sundays only', () => {
  for (const d of OPEN) assert.ok(choir.isOpen(d), d);
  for (const d of CLOSED) assert.ok(!choir.isOpen(d), d);
});

test('every closed day says when to come back', () => {
  const expected = { monday: ['wednesday', 2], tuesday: ['wednesday', 1], thursday: ['sunday', 3], friday: ['sunday', 2], saturday: ['sunday', 1] };
  for (const [d, [next, k]] of Object.entries(expected)) {
    assert.deepEqual(choir.nextOpening(d), { day: next, inDays: k }, d);
    const msg = choir.comeBackMessage(d);
    assert.match(msg, new RegExp(`come back on ${next[0].toUpperCase()}${next.slice(1)}`));
    assert.match(msg, k === 1 ? /tomorrow/ : new RegExp(`in ${k} days`));
  }
  assert.deepEqual(choir.nextOpening('wednesday'), { day: 'sunday', inDays: 4 });
  assert.deepEqual(choir.nextOpening('sunday'), { day: 'wednesday', inDays: 3 });
});

test('the day comes from --day, then FLOORBOARDS_DAY, then the calendar', () => {
  const wed = new Date(2026, 11, 16), mon = new Date(2026, 11, 14);   // Wed 16 Dec 2026, Mon 14 Dec 2026
  assert.equal(choir.today({ env: noEnv, date: wed }), 'wednesday');
  assert.equal(choir.today({ env: noEnv, date: mon }), 'monday');
  assert.equal(choir.today({ env: { FLOORBOARDS_DAY: 'Sun' }, date: mon }), 'sunday');
  assert.equal(choir.today({ day: 'THURSDAY', env: { FLOORBOARDS_DAY: 'sunday' }, date: wed }), 'thursday');
  assert.throws(() => choir.parseDay('blursday'), RangeError);
  assert.throws(() => choir.parseDay('s'), RangeError);   // too short to tell Saturday from Sunday
});

test('on a closed day the choir declines, and says why', () => {
  for (const d of CLOSED) {
    for (const call of [() => choir.concert({ day: d }), () => choir.sing('goose-step', { day: d }), () => choir.walk(['radiator'], { day: d })]) {
      assert.throws(call, e => e instanceof choir.ClosedToday && e.day === d && e.next.day === choir.nextOpening(d).day);
    }
  }
});

test('the law of floorboards: walk quietly and they creak louder', () => {
  const day = 'wednesday';
  assert.deepEqual(choir.walk(['radiator', 'attic'], { day }), [{ board: 'radiator', creak: 'crrrk' }, { board: 'attic', creak: null }]);
  assert.deepEqual(choir.walk(['radiator'], { day, quietly: true }), [{ board: 'radiator', creak: 'CRRRK' }]);
  assert.equal(choir.walk(['by-the-armchair'], { day })[0].creak, null);
  assert.equal(choir.walk(['by-the-armchair'], { day, quietly: true })[0].creak, 'IK');
});

test('the concert: Bloop, the canon, the Baron, the Mayor and the encore', () => {
  const text = choir.concert({ day: 'sunday' }).join('\n');
  assert.match(text, /Sunday evening concert/);
  assert.match(text, /Bloop eats the semicolons off the page \(4 of them\)/);
  assert.match(text, /voice 3: ·  +·  +eeek/);
  assert.match(text, /EEEK \+ CRRRK \+ KREEAK \+ GRRROOOAN \+ HONK/);
  assert.match(text, /\(rest\)  \(rest\)  \(rest\)/);
  assert.match(text, /\.\.\.ik\./);
  assert.match(text, /rest until Wednesday/);
  assert.ok(!text.includes('\x1b'));
  for (const piece of Object.keys(choir.PROGRAMME)) assert.ok(choir.sing(piece, { day: 'wed' }).length > 2, piece);
  assert.throws(() => choir.sing('the-hallelujah-chorus', { day: 'wed' }), RangeError);
});

test('the command, in-process', () => {
  const closed = main([], { FLOORBOARDS_DAY: 'friday' });
  assert.equal(closed.code, 0);
  assert.match(closed.out.join('\n'), /Today is Friday.*come back on Sunday \(in 2 days\)/);
  assert.equal(main(['--day', 'tue', 'sing', 'goose-step'], noEnv).code, 0);
  assert.match(main(['--day=wed', 'sing', 'goose-step'], { FLOORBOARDS_DAY: 'monday' }).out.join('\n'), /HONK/);
  assert.match(main(['walk', 'third-step', '--quietly'], { FLOORBOARDS_DAY: 'sunday' }).out.join('\n'), /third-step\s+EEEK/);
  assert.match(main(['when', '--day', 'sat'], noEnv).out.join('\n'), /Wednesdays and Sundays[\s\S]*tomorrow/);
  assert.equal(main(['--day', 'blursday'], noEnv).code, 2);
  assert.equal(main(['--loudly'], noEnv).code, 2);
  assert.equal(main(['dance'], { FLOORBOARDS_DAY: 'wed' }).code, 2);
  assert.match(main(['--help'], noEnv).out[0], /FLOORBOARDS_DAY/);
});

test('the command, as a real process with FLOORBOARDS_DAY', () => {
  const run = (day, ...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', env: { ...process.env, FLOORBOARDS_DAY: day } });
  const wed = run('wednesday');
  assert.equal(wed.status, 0, wed.stderr);
  assert.match(wed.stdout, /Wednesday evening concert/);
  const mon = run('monday');
  assert.equal(mon.status, 0);
  assert.match(mon.stdout, /come back on Wednesday \(in 2 days\)/);
  assert.doesNotMatch(mon.stdout, /HONK/);
});

test('package.json is a real package with no dependencies', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'floorboard-choir');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.private, true);   // never published
  for (const k of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies', 'bundleDependencies']) assert.equal(pkg[k], undefined, k);
  for (const k of ['preinstall', 'install', 'postinstall', 'prepare']) assert.equal(pkg.scripts?.[k], undefined, k);
  assert.ok(fs.existsSync(path.join(pkgDir, pkg.exports['.'])));
  const bin = path.join(pkgDir, pkg.bin['floorboard-choir']);
  assert.match(fs.readFileSync(bin, 'utf8'), /^#!\/usr\/bin\/env node\n/);
  assert.ok(fs.statSync(bin).mode & 0o111, 'the bin is executable');
});

test('the package exports what the README says', async () => {
  const mod = await import('../index.mjs');
  for (const name of ['concert', 'sing', 'walk', 'today', 'isOpen', 'nextOpening', 'comeBackMessage', 'parseDay', 'ClosedToday', 'BOARDS', 'PROGRAMME']) {
    assert.ok(name in mod, name);
  }
});

const npm = spawnSync('npm', ['--version'], { encoding: 'utf8' });
test('npm pack --dry-run lists exactly the four files', { skip: npm.status !== 0 && 'npm is not here' }, () => {
  const cache = fs.mkdtempSync(path.join(here, '.npm-cache-'));
  try {
    const res = spawnSync('npm', ['pack', '--dry-run', '--json', '--offline'], {
      cwd: pkgDir, encoding: 'utf8',
      env: { ...process.env, npm_config_cache: cache, npm_config_logs_max: '0', npm_config_update_notifier: 'false', npm_config_audit: 'false', npm_config_fund: 'false' },
    });
    assert.equal(res.status, 0, res.stderr);
    const json = JSON.parse(res.stdout);
    const info = Array.isArray(json) ? json[0] : Object.values(json)[0];
    assert.deepEqual(info.files.map(f => f.path).sort(), ['README.md', 'cli.mjs', 'index.mjs', 'package.json']);
    assert.deepEqual(info.bundled, []);
  } finally {
    fs.rmSync(cache, { recursive: true, force: true });
  }
});

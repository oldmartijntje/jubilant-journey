// Run: node projects/observatory/sky.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { julianDate, gmstDeg, lstDeg, altAz, sun, moon, planets, project, STAR, STARS } from './sky.mjs';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('  ok  ' + name); };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: got ${a.toFixed(3)}, wanted ${b} ± ${tol}`);
const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const AMS = { lat: 52.37, lon: 4.90 };
const at = (iso, s, where = AMS) => { const jd = julianDate(new Date(iso)); return altAz(s.ra, s.dec, where.lat, lstDeg(jd, where.lon)); };

t('Julian Date of J2000.0 is 2451545.0', () => near(julianDate(new Date('2000-01-01T12:00:00Z')), 2451545.0, 1e-9, 'JD'));
t('GMST at J2000.0 is 280.46 deg', () => near(gmstDeg(2451545.0), 280.46062, 1e-4, 'GMST'));
t('GMST on 1987-04-10 0h UT is 13h10m46.37s (Meeus ex. 12.a)', () =>
  near(gmstDeg(julianDate(new Date('1987-04-10T00:00:00Z'))) / 15, 13 + 10 / 60 + 46.3668 / 3600, 1e-5, 'GMST h'));
t('LST adds east longitude', () => {
  const jd = 2451545.0; near(lstDeg(jd, 4.9), 280.46062 + 4.9, 1e-4, 'LST');
});
t('Polaris altitude is about the latitude, all night, anywhere north', () => {
  for (const lat of [10, 35.7, 52.37, 64.15]) for (let h = 0; h < 24; h += 3) {
    const a = at(`2026-12-05T${String(h).padStart(2, '0')}:00:00Z`, STAR.Polaris, { lat, lon: 4.9 });
    near(a.alt, lat, 1.2, `Polaris at lat ${lat}`);
  }
});
t('Amsterdam, 2026-12-05 21:00 CET: Orion rising in the east-southeast', () => {
  const b = at('2026-12-05T20:00:00Z', STAR.Betelgeuse), r = at('2026-12-05T20:00:00Z', STAR.Rigel);
  assert.ok(b.alt > 5 && b.alt < 35, `Betelgeuse alt ${b.alt}`);
  assert.ok(b.az > 85 && b.az < 125, `Betelgeuse az ${b.az}`);
  assert.ok(r.az > 100 && r.az < 135, `Rigel az ${r.az}`);
});
t('... Cassiopeia high, between north-west and overhead', () => {
  const s = at('2026-12-05T20:00:00Z', STAR.Schedar);
  assert.ok(s.alt > 65, `Schedar alt ${s.alt}`);
  assert.ok(angDiff(s.az, 315) < 80 || s.alt > 80, `Schedar az ${s.az}`);
});
t('... and the Big Dipper low in the north', () => {
  const d = at('2026-12-05T20:00:00Z', STAR.Dubhe), k = at('2026-12-05T20:00:00Z', STAR.Alkaid);
  assert.ok(d.alt > 5 && d.alt < 35, `Dubhe alt ${d.alt}`);
  assert.ok(angDiff(d.az, 0) < 40 && angDiff(k.az, 0) < 40, `Dipper az ${d.az}, ${k.az}`);
  assert.ok(k.alt < 20, `Alkaid alt ${k.alt}`);
});
t('Sirius never rises at the North Pole; Sydney sees the Southern Cross', () => {
  assert.ok(at('2026-12-05T20:00:00Z', STAR.Sirius, { lat: 90, lon: 0 }).alt < 0);
  const best = Math.max(...Array.from({ length: 24 }, (_, h) => at(`2026-06-01T${String(h).padStart(2, '0')}:00:00Z`, STAR.Acrux, { lat: -33.87, lon: 151.21 }).alt));
  near(best, 90 - 63.1 + 33.87 - 90 + 90, 2, 'Acrux culmination at Sydney'); // 90 - |dec - lat|
});
t('Sun at the March 2000 equinox sits at RA 0, Dec 0', () => {
  const s = sun(julianDate(new Date('2000-03-20T07:35:00Z')));
  assert.ok(angDiff(s.ra, 0) < 0.3, `RA ${s.ra}`); near(s.dec, 0, 0.2, 'Dec');
});
t('Sun on the June 2026 solstice is at Dec +23.44', () => near(sun(julianDate(new Date('2026-06-21T08:24:00Z'))).dec, 23.44, 0.05, 'Dec'));
t('Moon: full on 2000-01-21 (eclipse night), new on 2000-01-06', () => {
  assert.ok(moon(julianDate(new Date('2000-01-21T04:40:00Z'))).fraction > 0.99);
  assert.ok(moon(julianDate(new Date('2000-01-06T18:14:00Z'))).fraction < 0.01);
});
t('Moon: full on 2026-12-24, new on 2026-12-09, waxing in between', () => {
  assert.ok(moon(julianDate(new Date('2026-12-24T01:28:00Z'))).fraction > 0.98);
  assert.ok(moon(julianDate(new Date('2026-12-09T00:52:00Z'))).fraction < 0.02);
  assert.ok(moon(julianDate(new Date('2026-12-16T12:00:00Z'))).waxing);
});
t('Moon in the 2000-01-21 eclipse is opposite the Sun', () => {
  const jd = julianDate(new Date('2000-01-21T04:44:00Z')), m = moon(jd), s = sun(jd);
  assert.ok(angDiff(m.lam, s.lam + 180) < 0.7, `elongation off by ${angDiff(m.lam, s.lam + 180)}`);
});
const planet = (iso, name) => planets(julianDate(new Date(iso))).find((p) => p.name === name);
t('Jupiter at its 2023-11-03 opposition: RA ~2h33m, Dec ~+14', () => {
  const p = planet('2023-11-03T05:00:00Z', 'Jupiter'); near(p.ra / 15, 2.55, 0.15, 'RA h'); near(p.dec, 14.0, 1.5, 'Dec');
});
t('Saturn at its 2023-08-27 opposition: RA ~22h20m, Dec ~-12.5', () => {
  const p = planet('2023-08-27T08:00:00Z', 'Saturn'); near(p.ra / 15, 22.33, 0.15, 'RA h'); near(p.dec, -12.5, 1.5, 'Dec');
});
t('Mars at its 2020-10-13 opposition: RA ~1h22m, Dec ~+5.4, mag ~ -2.6', () => {
  const p = planet('2020-10-13T23:00:00Z', 'Mars'); near(p.ra / 15, 1.37, 0.15, 'RA h'); near(p.dec, 5.4, 1.5, 'Dec'); near(p.mag, -2.6, 0.6, 'mag');
});
t('Venus near greatest brilliancy is about magnitude -4.5', () => near(planet('2020-04-28T00:00:00Z', 'Venus').mag, -4.6, 0.9, 'mag'));
t('projection: zenith at the centre, horizon on the rim, north up, east left', () => {
  near(project(90, 0, 100).r, 0, 1e-9, 'zenith');
  const n0 = project(0, 0, 100), e = project(0, 90, 100);
  near(n0.y, -100, 1e-9, 'N y'); near(e.x, -100, 1e-9, 'E x');
});
t('star table is sane', () => {
  assert.ok(STARS.length >= 250, `only ${STARS.length} stars`);
  for (const s of STARS) { assert.ok(s[1] >= 0 && s[1] < 24 && Math.abs(s[2]) <= 90 && s[3] < 5, s[0]); }
});
t('index.html inline copy matches sky.mjs', () => {
  const grab = (s) => s.slice(s.indexOf('// SKY-BEGIN'), s.indexOf('// SKY-END')).trim();
  const here = new URL('.', import.meta.url);
  const a = grab(readFileSync(new URL('sky.mjs', here), 'utf8'));
  const b = grab(readFileSync(new URL('index.html', here), 'utf8'));
  assert.ok(a.length > 1000);
  assert.equal(b, a);
});
console.log(`\n${n} tests passed. The sky is where we left it.`);

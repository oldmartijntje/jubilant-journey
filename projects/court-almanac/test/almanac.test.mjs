#!/usr/bin/env node
// The Herald's Examination: the Almanac's formatting as plain functions under Node (full ICU). No browser.
//   node projects/court-almanac/test/almanac.test.mjs
import {createRequire} from 'node:module';
const A = createRequire(import.meta.url)('../almanac.js');

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  PROCLAIMED' : '  MUMBLED   '} ${name}${detail ? `  (${detail})` : ''}`);
};
const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}`);
const NBSP = /[  ]/g, plain = s => s.replace(NBSP, ' ');

console.log('\nThe Herald\'s Examination\n\nI. Lists');
eq('American English takes the Oxford comma', A.heraldList('en-US', A.MOTHS), 'Dusty, Flutter, and Sir Bartholomew');
eq('British English does not', A.heraldList('en-GB', A.MOTHS), 'Dusty, Flutter and Sir Bartholomew');
eq('Dutch joins with en', A.heraldList('nl', A.MOTHS), 'Dusty, Flutter en Sir Bartholomew');
eq('tea or biscuits (a disjunction)', A.proclaim('en-GB', '2026-12-05').refreshments, 'tea or biscuits');
eq('Tee oder Kekse, for the German court', A.proclaim('de-DE', '2026-12-05').refreshments, 'Tee oder Kekse');
eq('unknown tongues are offered English tea', A.proclaim('tlh', '2026-12-05').refreshments.includes('tea'), true);

console.log('\nII. Plurals');
eq('1 semicolon', A.countSemicolons('en', 1).text, '1 semicolon');
eq('2 semicolons', A.countSemicolons('en', 2).text, '2 semicolons');
eq('Polish: 1 średnik, 2 średniki, 5 średników, 1,5 średnika',
  [1, 2, 5, 1.5].map(n => A.countSemicolons('pl', n).text), ['1 średnik', '2 średniki', '5 średników', '1,5 średnika']);
eq('Arabic says two in the dual', A.countSemicolons('ar', 2).category, 'two');
eq('the 3rd bonk, the 1st, the 2nd, the 11th, the 22nd',
  [3, 1, 2, 11, 22].map(n => A.ordinal('en', n).text), ['3rd', '1st', '2nd', '11th', '22nd']);
eq('Swedish ordinals: 1:a, 2:a, 3:e', [1, 2, 3].map(n => A.ordinal('sv', n).text), ['1:a', '2:a', '3:e']);
eq('French: 1er, 3e', [1, 3].map(n => A.ordinal('fr', n).text), ['1er', '3e']);
check('a tongue without suffixes still gets its category', A.ordinal('cy', 3).category === 'few' && !A.ordinal('cy', 3).phrasebook);
eq('English has two cardinal forms', A.pluralCategories('en').length, 2);
for (const l of ['ar', 'cy']) eq(`${l} has all six cardinal forms`, A.pluralCategories(l).length, 6);
eq('Polish has four', A.pluralCategories('pl').sort(), ['few', 'many', 'one', 'other']);
eq('Welsh has six ordinal forms too', A.pluralCategories('cy', 'ordinal').length, 6);
const t = A.pluralTable(['en', 'ar', 'pl', 'cy'], [0, 1, 2, 3, 5, 11, 22, 100]);
eq('the cardinal table: 0', t[0].categories, ['other', 'zero', 'many', 'zero']);
eq('the cardinal table: 2', t[2].categories, ['other', 'two', 'few', 'two']);
eq('the cardinal table: 3', t[3].categories, ['other', 'few', 'few', 'few']);
eq('the cardinal table: 11', t[5].categories, ['other', 'many', 'many', 'other']);
eq('the cardinal table: 22', t[6].categories, ['other', 'many', 'few', 'other']);
check('every sample number has a category in every showcase tongue',
  A.pluralTable().every(r => r.categories.length === A.PLURAL_SHOWCASE.length && r.categories.every(Boolean)));

console.log('\nIII. Relative time and durations');
eq('the lamp was bonked 3 days ago', A.relative('en', -3, 'day'), '3 days ago');
eq('il y a 3 jours', plain(A.relative('fr', -3, 'day')), 'il y a 3 jours');
eq('founded the day before yesterday, in French', A.relative('fr', -2, 'day', 'auto'), 'avant-hier');
check('the banquet lasted 2 hours, 15 minutes (DurationFormat)', (() => {
  const d = A.duration('en'); return d.text === '2 hours, 15 minutes' && d.via === 'Intl.DurationFormat'; })(), A.duration('en').text);

console.log('\nIV. Numbers');
eq('moths fly in kilometres per hour, British spelling', A.mothSpeed('en-GB', 12.5), '12.5 kilometres per hour');
eq('or Kilometer pro Stunde', A.mothSpeed('de', 12.5), '12,5 Kilometer pro Stunde');
eq('49K semicolons', A.compactCount('en', 49152), '49K');
eq('49 thousand, long-hand', A.compactCount('en', 49152, 'long'), '49 thousand');
eq('4.9万 in Japanese', A.compactCount('ja', 49152), '4.9万');
check('the treasury holds no currency at all, code XXX', /unknown currency/i.test(A.noCurrency('en', 0)), A.noCurrency('en', 0));

console.log('\nV. Calendars');
const cal = Object.fromEntries(A.foundingAll('en').map(c => [c.calendar, c]));
check('every calendar is honoured by Node\'s ICU', Object.values(cal).every(c => c.honoured));
check('Gregorian: Thursday, 3 December 2026', /Thursday, December 3, 2026/.test(cal.gregory.text), cal.gregory.text);
check('Hebrew: 23 Kislev 5787', /23 Kislev 5787/.test(cal.hebrew.text), cal.hebrew.text);
check('Islamic: Jumada II 23, 1448 AH', /Jumada II 23, 1448/.test(cal['islamic-umalqura'].text), cal['islamic-umalqura'].text);
check('Japanese: Reiwa 8', /8 Reiwa/.test(cal.japanese.text), cal.japanese.text);
check('Buddhist: 2569 BE', /2569 BE/.test(cal.buddhist.text), cal.buddhist.text);
check('in Japanese, the Japanese calendar says 令和8年', /令和8年12月3日/.test(A.foundingIn('ja-JP', 'japanese').text));

console.log('\nVI. Temporal, and the dignified fallback');
check('Node carries Temporal', A.hasTemporal());
const withT = A.birthdayCountdown('2026-12-05');
eq('from 5 December 2026, the first birthday is 363 days away', [withT.days, withT.number, withT.iso, withT.via], [363, 1, '2027-12-03', 'Temporal']);
eq('or 11 months and 28 days', [withT.months, withT.restDays], [11, 28]);
eq('the museum is two days old', withT.ageDays, 2);
eq('Temporal: the founding is 23 Kislev 5787, a leap year of 385 days',
  (({year, monthCode, day, inLeapYear, daysInYear}) => [year, monthCode, day, inLeapYear, daysInYear])(A.temporalFounding('hebrew')), [5787, 'M03', 23, true, 385]);
eq('Temporal: Reiwa 8 in the Japanese calendar', [A.temporalFounding('japanese').era, A.temporalFounding('japanese').eraYear], ['reiwa', 8]);
eq('on the birthday itself, the Herald counts to the next one', A.nextBirthday('2027-12-03'), {iso: '2028-12-03', number: 2, isToday: true});
eq('the founding day is not a birthday', A.nextBirthday('2026-12-03').isToday, false);

// Confiscate Temporal and DurationFormat, and compare the fallbacks with the real thing over many days.
const dates = [];
for (let ms = Date.UTC(2026, 11, 3); ms <= Date.UTC(2029, 0, 1); ms += 86400000 * 3) dates.push(new Date(ms).toISOString().slice(0, 10));
dates.push('2027-01-31', '2027-03-31', '2027-12-02', '2027-12-03', '2027-12-04', '2028-02-29', '2028-10-31');
const real = dates.map(d => A.birthdayCountdown(d));
const realDuration = ['en', 'fr', 'pl', 'ar', 'ja'].map(l => A.duration(l).text);
const savedT = globalThis.Temporal, savedDF = Intl.DurationFormat;
delete globalThis.Temporal; delete Intl.DurationFormat;
try {
  check('Temporal is confiscated', !A.hasTemporal() && A.temporalFounding('hebrew') === null);
  const fake = dates.map(d => A.birthdayCountdown(d));
  const bad = dates.filter((d, i) => ['iso', 'days', 'months', 'restDays', 'ageDays', 'number'].some(k => real[i][k] !== fake[i][k]));
  check(`the fallback agrees with Temporal on all ${dates.length} dates`, bad.length === 0, bad.slice(0, 3).join(', '));
  check('and admits it is a fallback', fake.every(f => f.via.includes('fallback')));
  check('todayISO still works without Temporal', /^\d{4}-\d\d-\d\d$/.test(A.todayISO()));
  const fb = A.duration('en');
  eq('without DurationFormat the banquet still lasted 2 hours, 15 minutes', fb.text, '2 hours, 15 minutes');
  check('and says so', fb.via.includes('fallback'));
  const fbAll = ['en', 'fr', 'pl', 'ar', 'ja'].map(l => A.duration(l).text);
  console.log(`     DurationFormat: ${realDuration.join(' | ')}\n     fallback:       ${fbAll.join(' | ')}`);
  check('the fallback matches DurationFormat word for word in five tongues', JSON.stringify(fbAll) === JSON.stringify(realDuration));
  const audit = Object.fromEntries(A.audit());
  check('the audit notices both absences', audit.Temporal === false && audit['Intl.DurationFormat'] === false);
  check('proclaim still proclaims', A.proclaim('fr-FR', '2026-12-05').birthday.days === 363);
} finally {
  globalThis.Temporal = savedT; Intl.DurationFormat = savedDF;
}

console.log('\nVII. The peerage roll');
const sv = A.peerageRoll('sv'), de = A.peerageRoll('de');
eq('Sweden files Å, Ä, Ö after Z, in that order', sv.slice(-5), ['Åkesson', 'Ångström', 'Ärlig', 'Öberg', 'Östlund']);
check('Germany files Ä with A and Ö with O', de.indexOf('Ärlig') < de.indexOf('Ekdahl') && de.indexOf('Öberg') < de.indexOf('Olofsson'), de.join(', '));
eq('Wigglesworth and Zetterlund stand before the Swedish vowels', sv.indexOf('Wigglesworth') < sv.indexOf('Zetterlund') && sv.indexOf('Zetterlund') < sv.indexOf('Åkesson'), true);
check('nobody is lost or doubled', sv.length === A.PEERAGE.length && new Set(sv).size === sv.length);

console.log('\nVIII. Locales');
eq('canonicalLocale tidies a tag', A.canonicalLocale('EN-gb'), 'en-GB');
eq('and refuses nonsense without throwing', [A.canonicalLocale('not a tag!'), A.canonicalLocale(''), A.canonicalLocale(null)], [null, null, null]);
eq('Arabic and Hebrew are right to left', [A.direction('ar-EG'), A.direction('he'), A.direction('fr')], ['rtl', 'rtl', 'ltr']);
eq('Welsh calls itself Cymraeg', A.localeNames('cy').self, 'Cymraeg');
eq('and the English call it Welsh', A.localeNames('cy', 'en').there, 'Welsh');
const dz = A.localeDossier('ar-EG');
eq('the dossier maximises ar-EG', [dz.maximized, dz.scriptName], ['ar-Arab-EG', 'Arabic']);
check('every locale on the picker proclaims without error', A.LOCALES.every(l => { try { return !!A.proclaim(l, '2026-12-05').roll.length; } catch { return false; } }));
check('the audit finds everything present in Node', A.audit().every(r => r[1]), A.audit().filter(r => !r[1]).map(r => r[0]).join(', '));

console.log(`\n${pass} proclaimed, ${fail} mumbled. ${fail ? 'The Herald requires a glass of water.' : 'Every tongue correct. God save the lamp.'}`);
process.exit(fail ? 1 : 0);

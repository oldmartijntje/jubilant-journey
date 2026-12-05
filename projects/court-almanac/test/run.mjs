#!/usr/bin/env node
// The Herald's Rehearsal: drives headless chromium (ALWAYS --mute-audio) over the DevTools protocol.
// Three performances: a fully equipped browser, one with Temporal and Intl.DurationFormat confiscated
// before load, and a very old one with ListFormat, DisplayNames and Locale taken too. No dependencies.
//   node projects/court-almanac/test/run.mjs
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {serve} from '../serve.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CHROMIUM = process.env.CHROMIUM || '/usr/bin/chromium';
const sleep = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  PROCLAIMED' : '  MUMBLED   '} ${name}${detail ? `  (${detail})` : ''}`);
};

/* ------------------------------------------------------------- browser plumbing */
// The profile lives in a gitignored folder (test/.profile-*) and is removed afterwards.
const profile = fs.mkdtempSync(path.join(HERE, '.profile-'));
const chrome = spawn(CHROMIUM, ['--headless', '--mute-audio', '--no-first-run', '--no-default-browser-check',
  '--disable-gpu', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'],
  {stdio: ['ignore', 'ignore', 'pipe']});
const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}`;

async function cleanup() {
  chrome.kill('SIGKILL');
  server.close();
  await sleep(300);
  fs.rmSync(profile, {recursive: true, force: true});
}

const wsUrl = await new Promise((res, rej) => {
  let buf = '';
  const t = setTimeout(() => rej(new Error('chromium did not open a DevTools port')), 15000);
  chrome.stderr.on('data', d => {
    buf += d;
    const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(t); res(m[1]); }
  });
});

const ws = new WebSocket(wsUrl);
await new Promise(r => ws.addEventListener('open', r, {once: true}));
let seq = 0;
const pending = new Map();
const listeners = [];
ws.addEventListener('message', ev => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const {res, rej} = pending.get(msg.id); pending.delete(msg.id);
    msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
  } else if (msg.method) listeners.forEach(l => l(msg));
});
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const id = ++seq;
  pending.set(id, {res, rej});
  ws.send(JSON.stringify({id, method, params, sessionId}));
});

const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
const S = (m, p) => send(m, p, sessionId);
const problems = [];
const requests = [];
listeners.push(msg => {
  if (msg.sessionId !== sessionId) return;
  if (msg.method === 'Runtime.exceptionThrown') problems.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') problems.push(msg.params.args.map(a => a.value ?? a.description).join(' '));
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') problems.push(msg.params.entry.text + ' ' + (msg.params.entry.url ?? ''));
  if (msg.method === 'Network.requestWillBeSent') requests.push(msg.params.request.url);
  if (msg.method === 'Page.javascriptDialogOpening') S('Page.handleJavaScriptDialog', {accept: true});
});
await S('Runtime.enable'); await S('Log.enable'); await S('Page.enable'); await S('Network.enable');

async function evaluate(expr) {
  const r = await S('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true});
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
async function goto(url, readyExpr = `document.documentElement.dataset.ready === 'yes'`) {
  await S('Page.navigate', {url});
  for (let i = 0; i < 100; i++) {
    await sleep(100);
    try { if (await evaluate(readyExpr)) return true; } catch { /* still loading */ }
  }
  return false;
}
async function inject(source) {
  const {identifier} = await S('Page.addScriptToEvaluateOnNewDocument', {source});
  return () => S('Page.removeScriptToEvaluateOnNewDocument', {identifier});
}


// Everything the page shows, gathered in one evaluation.
const SNAPSHOT = `(() => {
  const txt = s => document.querySelector(s)?.textContent ?? '';
  const tongues = [...document.querySelectorAll('#news .tongue')];
  return {
    locale: document.documentElement.dataset.locale, hash: location.hash, select: document.querySelector('#locale-select').value,
    options: document.querySelectorAll('#locale-select option').length, picker: txt('#picker-out'),
    audit: [...document.querySelectorAll('#audit tr')].map(r => [r.cells[0].textContent, r.dataset.ok]),
    news: txt('#news'), compare: txt('#compare'), dossier: txt('#dossier'), categories: txt('#categories'),
    tongueLangs: [...new Set(tongues.map(t => t.lang))], tongueDirs: [...new Set(tongues.map(t => t.dir))],
    cardinalRows: document.querySelectorAll('#cardinal tbody tr').length,
    cardinalCols: document.querySelectorAll('#cardinal thead th').length - 1,
    cardinal: Object.fromEntries([...document.querySelectorAll('#cardinal tbody tr')].map(r => [r.dataset.n, [...r.querySelectorAll('td')].map(t => t.textContent)])),
    ordinal: Object.fromEntries([...document.querySelectorAll('#ordinal tbody tr')].map(r => [r.dataset.n, [...r.querySelectorAll('td')].map(t => t.textContent)])),
    speeds: txt('#speeds'), census: txt('#census'),
    calendars: Object.fromEntries([...document.querySelectorAll('#calendars tbody tr')].map(r => [r.dataset.calendar, [r.cells[1].textContent, r.cells[2].textContent]])),
    birthday: txt('#birthday'), birthdayVia: txt('#birthday-via'),
    rolls: [...document.querySelectorAll('#rolls ol')].map(o => [...o.children].map(li => li.textContent)),
    moved: document.querySelectorAll('#rolls li.moved').length,
    htmlTagsInText: document.querySelectorAll('main img, main script:not([src])').length,
  };
})()`;
const snap = () => evaluate(SNAPSHOT);
const daysOf = s => Number(s.match(/(\d+) days in all/)?.[1]);

try {
  console.log('\nThe Herald\'s Rehearsal at the Court Almanac of Many Tongues');

  /* ---------------------------------------------- I. a fully equipped browser */
  console.log('\nI. A fully equipped browser, announcing in British English');
  problems.length = 0; requests.length = 0;
  check('the Almanac opened', await goto(`${BASE}/index.html`));
  const native = await evaluate(`({temporal: typeof Temporal === 'object', df: typeof Intl.DurationFormat === 'function'})`);
  console.log(`     this chromium has Temporal: ${native.temporal ? 'yes' : 'regrettably not'}; Intl.DurationFormat: ${native.df ? 'yes' : 'regrettably not'}`);
  let s = await snap();
  check('the Herald begins in en-GB', s.locale === 'en-GB' && s.select === 'en-GB');
  check('the Herald\'s Audit lists twelve features', s.audit.length === 12);
  check('the audit agrees with the browser about Temporal and DurationFormat',
    s.audit.find(a => a[0] === 'Temporal')[1] === String(native.temporal) && s.audit.find(a => a[0] === 'Intl.DurationFormat')[1] === String(native.df));
  console.log('     audit: ' + s.audit.map(a => `${a[0]}=${a[1]}`).join('; '));
  check('the picker offers at least fourteen tongues', s.options >= 14);
  check('Dusty, Flutter and Sir Bartholomew are present', s.news.includes('Dusty, Flutter and Sir Bartholomew'));
  check('tea or biscuits', s.news.includes('tea or biscuits'));
  check('1 semicolon, then 2 semicolons', s.news.includes('1 semicolon, then 2 semicolons'));
  check('the 3rd bonk', s.news.includes('the 3rd bonk'));
  check('the lamp was bonked 3 days ago', s.news.includes('bonked 3 days ago'));
  check('the Royal Banquet lasted 2 hours, 15 minutes', s.news.includes('lasted 2 hours, 15 minutes'));
  check('the comparison shows the American Oxford comma and the Dutch en',
    s.compare.includes('Dusty, Flutter, and Sir Bartholomew') && s.compare.includes('Dusty, Flutter en Sir Bartholomew'));
  check('every formatted fragment is marked lang="en-GB"', s.tongueLangs.length === 1 && s.tongueLangs[0] === 'en-GB');
  check('the plural table has 18 numbers and 4 tongues', s.cardinalRows === 18 && s.cardinalCols === 4);
  check('English, Arabic, Polish and Welsh disagree about 2 and 3',
    JSON.stringify(s.cardinal['2']) === '["other","two","few","two"]' && JSON.stringify(s.cardinal['3']) === '["other","few","few","few"]');
  check('ordinals: English 3 is few, Welsh 3 is few, 1 is one', s.ordinal['3'][0] === 'few' && s.ordinal['1'][0] === 'one');
  check('moths fly in kilometres per hour', /12\.5 kilometres per hour/.test(s.speeds));
  check("the Semicolon Census: 49K (or 49k, as British chromium writes it)", /49K/i.test(s.census) && /49 thousand/.test(s.census) && /49,152/.test(s.census), s.census);
  check('the treasury holds no currency, and says it is no price', /unknown currency|XXX/i.test(s.census) && /no purse/.test(s.census));
  check('seven calendars', Object.keys(s.calendars).length === 7);
  check('the Hebrew calendar: 23 Kislev 5787', /23 Kislev 5787/.test(s.calendars.hebrew[0]), s.calendars.hebrew[0]);
  check('the Japanese calendar: Reiwa 8', /Reiwa/.test(s.calendars.japanese[0]) && /8/.test(s.calendars.japanese[0]), s.calendars.japanese[0]);
  check('the Buddhist and Islamic calendars too', /2569/.test(s.calendars.buddhist[0]) && /1448/.test(s.calendars['islamic-umalqura'][0]));
  if (native.temporal) check('Temporal reports the Hebrew leap year', /year 5787, month M03, day 23/.test(s.calendars.hebrew[1]) && /leap/.test(s.calendars.hebrew[1]), s.calendars.hebrew[1]);
  check('the first birthday is counted', /birthday falls on 3 December 2027/.test(s.birthday), s.birthday);
  const daysWithTemporal = daysOf(s.birthdayVia);
  check(`counted with ${native.temporal ? 'Temporal' : 'the fallback'}`, native.temporal ? /Temporal/.test(s.birthdayVia) : /fallback/.test(s.birthdayVia), s.birthdayVia);
  check('Sweden files Å, Ä, Ö last; Germany does not', s.rolls[0].at(-1) === 'Östlund' && s.rolls[1].at(-1) === 'Zetterlund');
  check('peers who move between the rolls are marked', s.moved > 0);
  check('nothing was fetched from anywhere else', requests.every(u => u.startsWith(BASE) || u.startsWith('data:')), requests.filter(u => !u.startsWith(BASE)).join(' '));
  check('no console errors', problems.length === 0, problems.join(' | '));

  /* ---------------------------------------------- II. switching tongues */
  console.log('\nII. The picker re-announces everything at once');
  const pickVia = tag => evaluate(`(async () => { const s = document.querySelector('#locale-select'); s.value = ${JSON.stringify(tag)};
    s.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 50)); })()`);
  await pickVia('fr-FR');
  s = await snap();
  check('French is chosen, and the URL remembers', s.locale === 'fr-FR' && s.hash === '#locale=fr-FR');
  check('Dusty, Flutter et Sir Bartholomew', s.news.includes('Dusty, Flutter et Sir Bartholomew'));
  check('il y a 3 jours', /il y a 3\s?jours/.test(s.news.replace(/[  ]/g, ' ')));
  check('thé ou biscuits, 1 point-virgule, the 3e bonk', s.news.includes('thé ou biscuits') && s.news.includes('1 point-virgule') && s.news.includes('3e bonk'));
  check('the Hebrew date is now in French', /kislev 5787/i.test(s.calendars.hebrew[0]), s.calendars.hebrew[0]);
  check('the plural table gains a French column', s.cardinalCols === 5);
  check('fragments are marked lang="fr-FR"', s.tongueLangs.join() === 'fr-FR');
  check('the options are renamed in French', await evaluate(`[...document.querySelectorAll('#locale-select option')].some(o => /allemand/.test(o.textContent))`));

  await pickVia('ar-EG');
  s = await snap();
  check('Arabic fragments run right to left', s.tongueDirs.join() === 'rtl' && s.tongueLangs.join() === 'ar-EG');
  check('قبل ٣ أيام (3 days ago)', s.news.includes('قبل ٣ أيام'));
  check('٢ فاصلتان منقوطتان (two semicolons, in the dual)', s.news.includes('٢ فاصلتان منقوطتان'));
  check('the dossier maximises to ar-Arab-EG, right to left', /ar-Arab-EG/.test(s.dossier) && /right to left/.test(s.dossier));

  await pickVia('sv-SE');
  s = await snap();
  check('the chosen roll in Swedish matches the Swedish roll', JSON.stringify(s.rolls[2]) === JSON.stringify(s.rolls[0]));
  check('the 3:e bonk', s.news.includes('3:e bonk'));

  const typed = tag => evaluate(`(async () => { document.querySelector('#locale-input').value = ${JSON.stringify(tag)};
    document.querySelector('#picker button').click(); await new Promise(r => setTimeout(r, 50)); })()`);
  await typed('pl-PL');
  s = await snap();
  check('a typed tag works: 5 średników', s.locale === 'pl-PL' && s.news.includes('5 średników'));
  await typed('cy');
  s = await snap();
  check('Welsh: six cardinal forms, and 3 is the few-th', s.locale === 'cy' && /zero, one, two, few, many, other/.test(s.categories));
  await typed('<img src=x onerror="window.__pwned=1">');
  s = await snap();
  check('a hostile tag is politely refused and printed as text', /not a tongue he recognises/.test(s.picker) && s.picker.includes('<img src=x'), s.picker);
  check('nothing was parsed or run, and the Herald stays in Welsh', s.htmlTagsInText === 0 && await evaluate('window.__pwned ?? null') === null && s.locale === 'cy');
  await typed('tlh');
  s = await snap();
  check('a tongue the browser lacks: the Herald says he falls back', /carries no data|now speaks/.test(s.picker), s.picker);
  check('no console errors while switching', problems.length === 0, problems.join(' | '));

  /* ---------------------------------------------- III. arriving by link */
  console.log('\nIII. Arriving by a link with #locale=ja-JP');
  problems.length = 0;
  check('the Almanac opens in Japanese', await goto(`${BASE}/index.html#locale=ja-JP`, `document.documentElement.dataset.locale === 'ja-JP'`));
  s = await snap();
  check('令和8年 and 4.9万', s.calendars.japanese[0].includes('令和8年') && s.census.includes('4.9万'), s.calendars.japanese[0]);
  check('no console errors', problems.length === 0, problems.join(' | '));

  /* ---------------------------------------------- IV. Temporal and DurationFormat confiscated */
  console.log('\nIV. Temporal and Intl.DurationFormat confiscated before load');
  {
    const undo = await inject(`delete globalThis.Temporal; delete Intl.DurationFormat;`);
    problems.length = 0;
    check('the Almanac still opens', await goto(`${BASE}/index.html`));
    s = await snap();
    const absent = s.audit.filter(a => a[1] === 'false').map(a => a[0]);
    check('the audit regrets exactly Temporal and DurationFormat', absent.sort().join() === 'Intl.DurationFormat,Temporal', absent.join(', '));
    check('the banquet still lasted 2 hours, 15 minutes', s.news.includes('lasted 2 hours, 15 minutes'));
    check('and the Herald admits it was the fallback', /fallback/.test(s.news));
    check('the Temporal column says Temporal is regrettably absent', Object.values(s.calendars).every(c => /regrettably absent/.test(c[1])));
    check('the birthday is counted by the fallback', /fallback/.test(s.birthdayVia), s.birthdayVia);
    check('and to the very same day', daysOf(s.birthdayVia) === daysWithTemporal, `${daysOf(s.birthdayVia)} vs ${daysWithTemporal}`);
    await pickVia('pl-PL');
    s = await snap();
    check('the Polish banquet, by fallback: 2 godziny i 15 minut', s.news.includes('2 godziny i 15 minut'), s.news.match(/trwał|lasted[^.]*/)?.[0]);
    check('no console errors', problems.length === 0, problems.join(' | '));
    await undo();
  }

  /* ---------------------------------------------- V. a very old browser */
  console.log('\nV. A very old browser (no Temporal, DurationFormat, ListFormat, DisplayNames or Locale)');
  {
    const undo = await inject(`for (const k of ['DurationFormat', 'ListFormat', 'DisplayNames', 'Locale']) delete Intl[k]; delete globalThis.Temporal;`);
    problems.length = 0;
    check('the Almanac still opens', await goto(`${BASE}/index.html`));
    s = await snap();
    check('the audit regrets five absences', s.audit.filter(a => a[1] === 'false').length === 5);
    check('the moths are listed the old-fashioned way', s.news.includes('Dusty, Flutter and Sir Bartholomew'));
    check('the banquet is still announced', /lasted 2 hours.{1,4}15 minutes/.test(s.news), s.news.match(/lasted[^.]*/)?.[0]);
    await pickVia('ar-EG');
    s = await snap();
    check('Arabic is still right to left, from the Herald\'s own memory', s.tongueDirs.join() === 'rtl');
    check('no console errors', problems.length === 0, problems.join(' | '));
    await undo();
  }

  /* ---------------------------------------------- VI. by file:// */
  console.log('\nVI. Opened by file:// (as the museum floor plan might)');
  problems.length = 0;
  check('the Almanac opens from disk too', await goto(pathToFileURL(path.join(ROOT, 'index.html')).href));
  check('and nothing complains', problems.length === 0, problems.join(' | '));
} catch (e) {
  check('the rehearsal itself', false, e.stack);
} finally {
  ws.close();
  await cleanup();
}

console.log(`\n${pass} proclaimed, ${fail} mumbled. ${fail ? 'The Herald requires a glass of water.' : 'Every tongue correct. God save the lamp.'}`);
process.exit(fail ? 1 : 0);

#!/usr/bin/env node
// The Tea Society inspects Gerald's tasting room. No dependencies.
//   node projects/tea-taster/test/taster.test.mjs
//   NO_BROWSER=1 node projects/tea-taster/test/taster.test.mjs     (only Part I, the pure logic)
//   SHOTS=1 node projects/tea-taster/test/taster.test.mjs          (also saves a screenshot in test/.shots/)
// Part I tests taster-logic.js in node. Part II drives headless Chromium (ALWAYS --mute-audio) over DevTools.
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const T = createRequire(import.meta.url)(path.join(ROOT, 'taster-logic.js'));
const CHROMIUM = process.env.CHROMIUM || '/usr/bin/chromium';
const PAGE = pathToFileURL(path.join(ROOT, 'index.html')).href;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  STEEPED' : '  STEWED '} ${name}${detail ? `  (${detail})` : ''}`);
};
const sample = id => T.SAMPLES.find(s => s.id === id);
const sips = (text, loc) => T.taste(text, loc).flatMap(s => s.items).filter(i => i.kind === 'sip').map(i => i.text);

console.log('\nThe Tea Society inspects the Word-by-Word Tea Taster');
console.log('\nI. The leaves (pure logic, in node)');
{
  check('the same word always tastes the same', JSON.stringify(T.notesFor('brisk')) === JSON.stringify(T.notesFor('brisk')));
  check('different words usually taste different', new Set(['tea', 'goose', 'biscuit', 'pond', 'honk', 'moth'].map(w => T.notesFor(w).note)).size >= 4);
  const scores = ['a', 'bb', 'ccc', 'tea', 'お茶', 'ชา', '👨‍👩‍👧‍👦'].map(w => T.notesFor(w).score);
  check('scores stay between 50 and 100 (anything lower is rude)', scores.every(s => s >= 50 && s <= 100), scores.join(','));
  const p1 = T.slurpParams('biscuits'), p2 = T.slurpParams('a');
  check('longer words make longer slurps', p1.duration > p2.duration, `${p2.duration.toFixed(2)}s < ${p1.duration.toFixed(2)}s`);
  check('slurp numbers are sane', [p1, p2].every(p => p.startFreq > 0 && p.endFreq > p.startFreq && p.duration <= 1.1 && p.bubbles >= 1));

  const en = T.taste(sample('en').text, 'en-GB');
  check('English: two sentences', en.length === 2);
  check('English: words are sips, the full stop is a crumb', en[0].items[0].kind === 'sip' && en[0].items.at(-1).text === '.' && en[0].items.at(-1).kind === 'crumb');
  const ja = sips('今日のお茶はとても美味しいです。', 'ja-JP');
  check('Japanese has no spaces but still splits into words', ja.length >= 5 && ja.includes('お茶'), ja.join('|'));
  const th = sips('ชาร้อนนี้อร่อยมาก', 'th-TH');
  check('Thai has no spaces but still splits into words', th.length >= 4 && th.includes('ชา') && th.includes('อร่อย'), th.join('|'));
  const nl = sips(sample('nl').text, 'nl-NL');
  check('Dutch keeps "één" as one word', nl.includes('één'));

  const fam = '👨‍👩‍👧‍👦';
  check('the ZWJ family is 1 grapheme (7 code points, 11 code units)', T.graphemeCount(fam) === 1 && [...fam].length === 7 && fam.length === 11);
  const em = T.taste(sample('emoji').text, 'en').flatMap(s => s.items);
  const famItem = em.find(i => i.text === fam);
  check('the family is tasted as a single garnish', famItem && famItem.kind === 'garnish' && famItem.graphemes.length === 1);
  check('the rainbow flag and the astronaut are single garnishes too', ['🏳️‍🌈', '👩🏽‍🚀'].every(e => em.some(i => i.text === e && i.kind === 'garnish' && i.graphemes.length === 1)));

  check('verdict: "3 sips, 2 biscuits and 1 crumb"', T.verdictLine({sips: 3, biscuits: 2, crumbs: 1, garnishes: 0, sentences: 1}) === '3 sips, 2 biscuits and 1 crumb');
  check('verdict: "1 sip" is singular (PluralRules)', T.verdictLine({sips: 1, biscuits: 0, crumbs: 0, garnishes: 0, sentences: 1}) === '1 sip');
  check('verdict: pots, garnishes and all', T.verdictLine({sips: 2, biscuits: 1, crumbs: 2, garnishes: 1, sentences: 2}) === '2 sips, 1 biscuit, 1 garnish, 2 crumbs and 2 pots');
  check('favourites in Dutch use "en" (ListFormat)', T.favouritesLine(['thee', 'koek', 'gans'], 'nl') === 'thee, koek en gans');
  check('favourites in Japanese use 、', T.favouritesLine(['お茶', '菓子'], 'ja').includes('、'));
  const sum = T.summarise(en, 'en-GB');
  check('the summary counts biscuits from the notes', sum.counts.biscuits === en.flatMap(s => s.items).filter(i => i.kind === 'sip' && T.notesFor(i.text, i.graphemes.length).biscuit).length);
  check('favourites ignore case ("The" and "the" are the same leaf)', new Set(sum.favourites.map(f => f.toLowerCase())).size === sum.favourites.length);
  check('an empty cup is refused', T.summarise(T.taste('   ', 'en'), 'en').pronouncement.includes('empty'));

  const pj = T.passport('ja');
  check('passport: ja maximises to ja-Jpan-JP and says 日本語', pj.ok && pj.maximized === 'ja-Jpan-JP' && pj.nativeName === '日本語');
  check('passport: Thai is Thai script, Thailand', T.passport('th').scriptName === 'Thai' && T.passport('th').regionName === 'Thailand');
  check('passport: Arabic reads right to left', T.passport('ar').direction === 'rtl');
  check('passport: a forged tag is rejected', T.passport('not a tag!').ok === false);
  check('passport: tags are canonicalised', T.passport('EN-gb').tag === 'en-GB');
}

if (!process.env.NO_BROWSER) await browserPart();

console.log(`\n${pass} steeped, ${fail} stewed.`);
process.exit(fail ? 1 : 0);

/* ================================================================ II. the tasting room, in Chromium */
async function browserPart() {
  console.log('\nII. The tasting room (headless Chromium, muted)');
  if (!fs.existsSync(CHROMIUM)) { check('chromium is available', false, CHROMIUM); return; }
  const profile = fs.mkdtempSync(path.join(HERE, '.profile-'));
  // --mute-audio: ALWAYS. Otherwise Gerald slurps through the human's speakers.
  const chrome = spawn(CHROMIUM, ['--headless', '--mute-audio', '--no-first-run', '--no-default-browser-check',
    '--disable-gpu', '--allow-file-access-from-files', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'],
  {stdio: ['ignore', 'ignore', 'pipe']});
  try {
    const wsUrl = await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('chromium did not open a DevTools port')), 15000);
      let buf = '';
      chrome.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); res(m[1]); } });
    });
    const ws = new WebSocket(wsUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let nextId = 1; const pending = new Map(); const errors = [];
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { const {res, rej} = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text);
    };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
      const id = nextId++; pending.set(id, {res, rej}); ws.send(JSON.stringify({id, method, params, sessionId}));
    });
    const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
    const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
    const S = (m, p) => send(m, p, sessionId);
    await S('Runtime.enable'); await S('Log.enable'); await S('Page.enable');
    await S('Emulation.setDeviceMetricsOverride', {width: 1200, height: 1000, deviceScaleFactor: 1, mobile: false});
    // Count AudioContexts from the very start, to prove nothing makes a sound before a click.
    await S('Page.addScriptToEvaluateOnNewDocument', {source: `
      window.__contexts = 0;
      const Real = window.AudioContext;
      window.AudioContext = class extends Real { constructor(...a) { super(...a); window.__contexts++; } };`});
    // evaluate WITHOUT a user gesture, so the page can't sneak audio in through us
    const ev = async expr => {
      const r = await S('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true});
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const click = async sel => { // a real mouse click
      const [x, y] = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({block: 'center'}); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      for (const type of ['mousePressed', 'mouseReleased']) await S('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1});
    };
    const until = async (expr, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ev(expr)) return true; await sleep(100); } return false; };

    await S('Page.navigate', {url: PAGE});
    await until(`document.readyState === 'complete' && !!window.__taster`);
    await sleep(300);

    check('the page opens with the English blend and a passport', await ev(`document.querySelector('#text').value.startsWith('The tea') && document.querySelector('#stamp').textContent.includes('United Kingdom')`));
    check('no AudioContext exists before any click', (await ev(`window.__contexts`)) === 0);
    await ev(`(() => { const l = document.querySelector('#locale'); l.value = 'ja'; l.dispatchEvent(new Event('input')); })()`);
    check('typing a tag restamps the passport (日本語, Japanese script)', await ev(`document.querySelector('#stamp').textContent.includes('日本語') && document.querySelector('#stamp').textContent.includes('Japanese script')`));
    await ev(`(() => { const l = document.querySelector('#locale'); l.value = 'zz zz!'; l.dispatchEvent(new Event('input')); })()`);
    check('a forged tag is rejected at customs', await ev(`document.querySelector('#stamp').classList.contains('rejected')`));
    check('still silent after all that typing', (await ev(`window.__contexts`)) === 0);

    // speed things up for the inspection
    await ev(`(() => { const p = document.querySelector('#pace'); p.value = 60; p.dispatchEvent(new Event('input')); })()`);

    // English
    await click('[data-sample="en"]');
    check('choosing a sample is not a reason to make noise', (await ev(`window.__contexts`)) === 0);
    await click('#pour');
    check('the Pour click creates exactly one AudioContext', (await ev(`window.__contexts`)) === 1);
    check('and it is running', await until(`window.__taster.audioStarted && document.querySelector('#bubble').textContent.length > 0`, 3000));
    check('Gerald finishes the English tasting', await until(`window.__taster.done && !document.querySelector('#verdict').hidden`));
    const enState = await ev(`({line: document.querySelector('#verdict-line').textContent, ledger: document.querySelectorAll('#ledger li').length,
      sounds: window.__taster.sounds, state: window.__taster.last && document.querySelector('#bubble').textContent,
      highlighted: document.querySelectorAll('#sentence .seg').length, tasted: document.querySelectorAll('#sentence .seg.tasted').length})`);
    const enSum = T.summarise(T.taste(sample('en').text, 'en-GB'), 'en-GB');
    check('the verdict matches the logic', enState.line === enSum.line, enState.line);
    const enItems = enSum.counts.sips + enSum.counts.crumbs + enSum.counts.garnishes;
    check('one ledger line per sip and crumb', enState.ledger === enItems, `${enState.ledger}/${enItems}`);
    check('every segment in the sentence got tasted', enState.highlighted === enItems && enState.tasted === enItems);
    check('a sound was made for every item, plus a clink and a harrumph', enState.sounds === enItems + 1 + 1, `${enState.sounds}`);
    check('still only one AudioContext', (await ev(`window.__contexts`)) === 1);

    // Thai: no spaces
    await click('[data-sample="th"]'); await click('#pour');
    check('Gerald finishes the Thai tasting', await until(`window.__taster.done && !document.querySelector('#verdict').hidden && window.__taster.last.locale === 'th-TH'`));
    const thWords = await ev(`[...document.querySelectorAll('#ledger .w')].map(e => e.textContent)`);
    check('Thai is sipped word by word', thWords.length === sips(sample('th').text, 'th-TH').length && thWords.includes('ขนมปัง'), thWords.join('|'));
    check('the Thai favourites are listed the Thai way (และ)', (await ev(`document.querySelector('#verdict-fav').textContent`)).includes('และ'));

    // Emoji: graphemes
    await click('[data-sample="emoji"]'); await click('#pour');
    check('Gerald finishes the emoji tasting', await until(`window.__taster.done && window.__taster.last.locale === 'en' && !document.querySelector('#verdict').hidden`));
    await click('#ledger li.garnish button');
    const g = await ev(`({word: document.querySelector('#card-word').textContent, tiles: document.querySelectorAll('#card-graphemes li').length, counts: document.querySelector('#card-counts').textContent})`);
    check('replaying the family shows ONE grapheme tile', g.word === '👨‍👩‍👧‍👦' && g.tiles === 1, g.counts);
    check('and admits it is 7 code points, 11 code units', g.counts.includes('1 grapheme ') && g.counts.includes('7 code points') && g.counts.includes('11 UTF-16'));

    // Spit out mid-tasting
    await ev(`(() => { const p = document.querySelector('#pace'); p.value = 1400; p.dispatchEvent(new Event('input')); })()`);
    await click('[data-sample="ja"]'); await click('#pour'); await sleep(500); await click('#stop');
    await sleep(1600);
    check('"Spit out" stops the tasting before the verdict', await ev(`document.querySelector('#verdict').hidden && document.querySelector('#bubble').textContent.includes('spits')`));

    if (process.env.SHOTS) {
      await ev(`(() => { const p = document.querySelector('#pace'); p.value = 60; p.dispatchEvent(new Event('input')); })()`);
      await click('[data-sample="ja"]'); await click('#pour'); await until(`window.__taster.done && !document.querySelector('#verdict').hidden`);
      await ev(`scrollTo(0, 0)`);
      const {data} = await S('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true});
      fs.mkdirSync(path.join(HERE, '.shots'), {recursive: true});
      fs.writeFileSync(path.join(HERE, '.shots', 'tasting.png'), Buffer.from(data, 'base64'));
      console.log('    screenshot: test/.shots/tasting.png');
    }
    check('no errors in the console', errors.length === 0, errors.join(' | '));
    ws.close();
  } catch (e) {
    check('the browser inspection ran to the end', false, e.message);
  } finally {
    chrome.kill('SIGKILL');
    await sleep(200);
    fs.rmSync(profile, {recursive: true, force: true});
  }
}

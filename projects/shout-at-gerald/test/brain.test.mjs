// Gerald's brain under Node: no browser, no mic, no speakers.
// node projects/shout-at-gerald/test/brain.test.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const G = require('../gerald-brain.js');

let n = 0, failed = 0;
async function t(name, fn) {
  n++;
  try { await fn(); console.log('  honk  ' + name); }
  catch (e) { failed++; console.log('  HISS  ' + name + '\n        ' + e.message.split('\n').join('\n        ')); }
}

console.log('Gerald\'s brain (Node ' + process.version + ')');

await t('eight words, eight honks', () => {
  const v = G.judge('Gerald, I have brought you some lovely bread', 'en');
  assert.equal(v.stats.words, 8);
  assert.equal(v.pattern.length, 8);
  assert.match(v.count, /^You said 8 words, so Gerald honks 8 times\.$/);
});
await t('one word is singular', () => assert.equal(G.judge('honk').count, 'You said 1 word, so Gerald honks 1 time.'));
await t('honk is understood, in any case and length', () => {
  for (const w of ['honk', 'HONK', 'Honk', 'hoooonk', 'honks', 'toet', 'ホンク']) assert.ok(G.isHonk(w), w);
  for (const w of ['hello', 'honky-tonk', 'monk', 'h']) assert.ok(!G.isHonk(w), w);
});
await t('pure honking is fluent goose', () => {
  const v = G.judge('HONK honk Hooonk!');
  assert.equal(v.mood, 'ecstatic');
  assert.equal(v.stats.honks, 3);
  assert.equal(v.translation, 'HONK HONK HONK');
});
await t('punctuation is not a word', () => assert.equal(G.judge('honk!!! ... ?? honk.').stats.words, 2));
await t('Japanese is segmented without spaces', () => {
  const w = G.segmentWords('ガチョウが鳴いた', 'ja');
  assert.ok(w.length >= 3, JSON.stringify(w));
  assert.equal(w.join(''), 'ガチョウが鳴いた');
});
await t('Thai is segmented without spaces', () => {
  const w = G.segmentWords('สวัสดีครับห่าน', 'th');
  assert.ok(w.length >= 2, JSON.stringify(w));
});
await t('emoji count as one grapheme each, family included', () => {
  assert.equal(G.graphemes('👩‍👩‍👧').length, 1);
  assert.equal(G.graphemes('🍞🪿').length, 2);
  assert.equal(G.graphemes('🇳🇱').length, 1);
  assert.equal(G.judge('👩‍👩‍👧 🍞').stats.words, 2);
});
await t('goose translation is the length of the word (Gallery C rules)', () => {
  assert.equal(G.gooseWord('a'), 'h');
  assert.equal(G.gooseWord('hi'), 'hm');
  assert.equal(G.gooseWord('the'), 'hnk');
  assert.equal(G.gooseWord('Hello'), 'Hoonk');
  assert.equal(G.gooseWord('SHOUTING'), 'HOOOOONK');
  assert.equal(G.gooseWord('鳴'), 'h');
});
await t('kale makes him furious, even next to honks', () => assert.equal(G.judge('honk honk kale').mood, 'furious'));
await t('bread makes him peckish', () => assert.equal(G.judge('I have bread').mood, 'peckish'));
await t('the swan is not spoken of', () => {
  const v = G.judge('look 🦢');
  assert.equal(v.mood, 'offended');
  assert.ok(v.notes.includes('Gerald does not speak of the swan.'));
});
await t('silence bores him', () => {
  const v = G.judge('   ');
  assert.equal(v.mood, 'bored');
  assert.equal(v.stats.words, 0);
});
await t('honk pattern: one per word, quiet numbers, honks are higher', () => {
  const p = G.judge('honk hello').pattern;
  assert.equal(p.length, 2);
  assert.ok(p[0].freq > p[1].freq);
  assert.ok(p.every(h => h.dur > 0 && h.dur <= 0.28));
  assert.ok(p[1].at > p[0].at);
});
await t('no Segmenter: falls back to spaces and still counts', () => {
  const v = G.judge('honk, honk and honk', 'en', { noSegmenter: true });
  assert.equal(v.stats.words, 4);
});
await t('passport: nl is maximized to Latin, Netherlands, and refused', () => {
  const p = G.passport('nl');
  assert.equal(p.ok, true);
  assert.equal(p.maximized, 'nl-Latn-NL');
  assert.equal(p.language.name, 'Dutch');
  assert.equal(p.script.name, 'Latin');
  assert.equal(p.region.name, 'Netherlands');
  assert.equal(p.stamp, 'REFUSED');
  assert.ok(p.reason.length > 5);
});
await t('passport: an explicit calendar is read from the tag', () => {
  const p = G.passport('ja-JP-u-ca-japanese');
  assert.equal(p.script.code, 'Jpan');
  assert.equal(p.calendar.code, 'japanese');
  assert.match(p.calendar.name, /Japanese/);
});
await t('passport: a default calendar is looked up (ar-EG has several)', () => {
  const p = G.passport('ar-EG');
  assert.equal(p.script.code, 'Arab');
  assert.ok(p.calendar.all.length >= 1);
});
await t('passport: refusals are deterministic', () => assert.equal(G.passport('cy').reason, G.passport('cy').reason));
await t('passport: nonsense gets the form eaten', () => {
  const p = G.passport('not a locale!!');
  assert.equal(p.ok, false);
  assert.equal(p.stamp, 'FORM EATEN');
});
await t('detect: an empty browser is unimpressive in every way', () => {
  const f = G.detect({});
  for (const k of Object.keys(f)) { assert.equal(f[k].ok, false, k); assert.match(f[k].note, /Gerald is unimpressed/); }
});
await t('detect: webkitSpeechRecognition counts', () => {
  assert.equal(G.detect({ webkitSpeechRecognition: function () {} }).speech.ok, true);
});
const v = G.judge('honk at the pond');
await t('share: uses navigator.share when there', async () => {
  let got; const how = await G.shareVerdict({ share: async d => { got = d; } }, v);
  assert.equal(how, 'shared'); assert.match(got.text, /Gerald's verdict/);
});
await t('share: user cancelling is not an error', async () => {
  const how = await G.shareVerdict({ share: async () => { const e = new Error('no'); e.name = 'AbortError'; throw e; } }, v);
  assert.equal(how, 'cancelled');
});
await t('share: no Web Share falls back to the clipboard', async () => {
  let copied; const how = await G.shareVerdict({ clipboard: { writeText: async s => { copied = s; } } }, v);
  assert.equal(how, 'copied'); assert.match(copied, /Goose: /);
});
await t('share: share fails for real, clipboard catches it', async () => {
  const how = await G.shareVerdict({ share: async () => { throw new Error('NotAllowedError'); }, clipboard: { writeText: async () => {} } }, v);
  assert.equal(how, 'copied');
});
await t('share: nothing at all means copy by hand', async () => assert.equal(await G.shareVerdict({}, v), 'manual'));
await t('speech errors have friendly notes', () => {
  assert.match(G.speechErrorNote('network'), /Type at him instead/);
  assert.match(G.speechErrorNote('not-allowed'), /refused/);
  assert.match(G.speechErrorNote('weird'), /unimpressed/);
});

console.log((failed ? 'HISS: ' + failed + ' of ' : 'HONK: all ') + n + ' checks' + (failed ? ' failed' : ' passed'));
process.exit(failed ? 1 : 0);

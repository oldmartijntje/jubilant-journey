// The Colour Organ's brain under Node: no browser, no speakers, no lamps.
// node projects/colour-organ/test/organ.test.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const O = require('../organ.js');

let n = 0, failed = 0;
async function t(name, fn) {
  n++;
  try { await fn(); console.log('  bonk  ' + name); }
  catch (e) { failed++; console.log('  FIZZ  ' + name + '\n        ' + e.message.split('\n').join('\n        ')); }
}

console.log('The Colour Organ, brain only (Node ' + process.version + ')');

await t('hex colours are normalised (#, case, three digits) and nonsense is refused', () => {
  assert.equal(O.normaliseHex('#FF8800'), 'ff8800');
  assert.equal(O.normaliseHex('f80'), 'ff8800');
  for (const bad of ['', 'kale', '#12345', '#1234567', null, 42]) assert.equal(O.normaliseHex(bad), null, String(bad));
});
await t('rgbToHsl knows its primaries and its greys', () => {
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  let c = O.rgbToHsl(O.hexToRgb('ff0000')); assert.ok(near(c.h, 0) && near(c.s, 1) && near(c.l, 0.5));
  c = O.rgbToHsl(O.hexToRgb('00ff00')); assert.ok(near(c.h, 120));
  c = O.rgbToHsl(O.hexToRgb('0000ff')); assert.ok(near(c.h, 240));
  c = O.rgbToHsl(O.hexToRgb('808080')); assert.equal(c.s, 0);
});
await t('every hue lands on the major pentatonic scale (no wrong notes, ever)', () => {
  for (let h = 0; h < 360; h += 3) {
    const hex = hslHex(h, 1, 0.5);
    const note = O.colourToNote(hex);
    assert.ok(O.SCALE.includes(((note.midi - 60) % 12 + 12) % 12), hex + ' -> ' + note.name);
  }
});
await t('hue goes up in pitch around the wheel, red is middle C', () => {
  assert.equal(O.colourToNote('ff0000').name, 'C4');
  let last = -Infinity;
  for (let h = 0; h < 360; h += 36) { const m = O.colourToNote(hslHex(h + 1, 1, 0.5)).midi; assert.ok(m > last, 'hue ' + h); last = m; }
});
await t('lightness picks the octave: dark is low, pale is high', () => {
  const dark = O.colourToNote(hslHex(200, 0.8, 0.2)), mid = O.colourToNote(hslHex(200, 0.8, 0.5)), pale = O.colourToNote(hslHex(200, 0.8, 0.8));
  assert.equal(mid.midi - dark.midi, 12); assert.equal(pale.midi - mid.midi, 12);
});
await t('saturation picks the timbre (grey whistles, vivid kazoos) and brightness', () => {
  assert.equal(O.colourToNote('808080').type, 'sine');
  assert.equal(O.colourToNote(hslHex(30, 0.3, 0.5)).type, 'triangle');
  assert.equal(O.colourToNote(hslHex(30, 0.6, 0.5)).type, 'square');
  const kazoo = O.colourToNote('ff8800');
  assert.equal(kazoo.type, 'sawtooth'); assert.match(kazoo.timbre, /kazoo/);
  assert.ok(kazoo.cutoff > O.colourToNote('808080').cutoff);
});
await t('black is a rest (Gerald is thinking)', () => {
  const r = O.colourToNote('000000');
  assert.equal(r.rest, true); assert.equal(r.freq, 0); assert.match(r.timbre, /Gerald/);
});
await t('midiToFreq and noteName agree with the tuning fork', () => {
  assert.equal(O.midiToFreq(69), 440); assert.equal(O.noteName(69), 'A4'); assert.equal(O.noteName(60), 'C4'); assert.equal(O.noteName(61), 'C#4');
});
await t('presets: silly names, valid colours, unique notes (one rest)', () => {
  assert.ok(O.PRESETS.length >= 8 && O.PRESETS.length <= 9);
  const names = O.PRESETS.map(p => O.colourToNote(p.hex).name);
  assert.equal(new Set(names).size, names.length, names.join(' '));
  assert.ok(O.PRESETS.some(p => /Gerald/.test(p.name)) && O.PRESETS.some(p => /Swan/.test(p.name)));
});

for (const engine of ['URLPattern', 'regex']) {
  const parse = O.makeRouteParser(engine === 'URLPattern' ? globalThis.URLPattern : null);
  await t(engine + ': parses #/note/ff8800 (and the /2 repeat counter) from any page URL', () => {
    assert.equal(parse.engine, engine);
    assert.deepEqual(parse('http://localhost:8000/projects/colour-organ/index.html#/note/FF8800'), { hex: 'ff8800', n: 1 });
    assert.deepEqual(parse('file:///x/index.html#/note/00ff00/3'), { hex: '00ff00', n: 3 });
  });
  await t(engine + ': refuses routes that are not notes', () => {
    for (const u of ['http://x/', 'http://x/#/note/ff88', 'http://x/#/note/gggggg', 'http://x/#/nope/ff8800', 'http://x/#/note/ff8800/x', 'not a url'])
      assert.equal(parse(u), null, u);
  });
}
await t('URLPattern really is the one in use when Node has it', () => {
  if (typeof URLPattern !== 'function') return console.log('        (no URLPattern in this Node; skipped)');
  assert.equal(O.makeRouteParser(URLPattern).engine, 'URLPattern');
});
await t('noteRoute and nextRoute: the same colour twice gets a counter, so it is a new history entry', () => {
  const parse = O.makeRouteParser(null);
  assert.equal(O.noteRoute('#FF8800'), '#/note/ff8800');
  assert.equal(O.nextRoute('http://x/', 'ff8800', parse), '#/note/ff8800');
  assert.equal(O.nextRoute('http://x/#/note/ff8800', 'FF8800', parse), '#/note/ff8800/2');
  assert.equal(O.nextRoute('http://x/#/note/ff8800/2', 'ff8800', parse), '#/note/ff8800/3');
  assert.equal(O.nextRoute('http://x/#/note/ff8800/2', '00ff00', parse), '#/note/00ff00');
});
await t('songFromUrls skips the songless start page and keeps entry indexes', () => {
  const parse = O.makeRouteParser(null);
  const song = O.songFromUrls(['http://x/', 'http://x/#/note/ff0000', 'http://x/#/note/ff0000/2', 'http://x/#/note/0000ff'], parse);
  assert.deepEqual(song.map(s => [s.hex, s.index]), [['ff0000', 1], ['ff0000', 2], ['0000ff', 3]]);
});
await t('reverseSong reverses without bonking the original', () => {
  const s = [{ hex: 'a' }, { hex: 'b' }, { hex: 'c' }];
  assert.deepEqual(O.reverseSong(s).map(x => x.hex), ['c', 'b', 'a']);
  assert.deepEqual(s.map(x => x.hex), ['a', 'b', 'c']);
});
await t('traversalDirection: Back is backwards', () => {
  assert.equal(O.traversalDirection(5, 4), 'backwards');
  assert.equal(O.traversalDirection(2, 3), 'forwards');
  assert.equal(O.traversalDirection(3, 3), 'standing still');
});
await t('songs survive the trip to the concert hall (and junk is dropped, and it is capped)', () => {
  assert.equal(O.encodeSong(['#FF8800', 'kale', '00ff00']), 'ff8800-00ff00');
  assert.deepEqual(O.decodeSong('ff8800-00FF00-zzz,123'), ['ff8800', '00ff00', '112233']);
  assert.equal(O.hallUrl(['ff8800']), 'hall.html?song=ff8800');
  assert.equal(O.decodeSong(Array(100).fill('ff8800').join('-')).length, O.MAX_SHARED);
  assert.deepEqual(O.decodeSong(null), []);
});
await t('volume is clamped to something gentle', () => {
  assert.equal(O.clampVolume(9), O.MASTER_MAX); assert.equal(O.clampVolume(-1), 0); assert.equal(O.clampVolume('nope'), O.MASTER_DEFAULT);
  assert.ok(O.MASTER_MAX <= 0.25 && O.MASTER_DEFAULT <= 0.1);
});
await t('the synth recipe, on a pretend AudioContext: oscillator, filter, envelope, gentle master', () => {
  const ctx = fakeAudioContext();
  const synth = O.createSynth(ctx);
  assert.equal(synth.master.gain.value, O.MASTER_DEFAULT);
  const v = synth.play(O.colourToNote('ff8800'));
  assert.equal(v.osc.type, 'sawtooth'); assert.ok(v.osc2, 'a kazoo gets a second reed');
  assert.equal(v.filter.type, 'lowpass');
  assert.ok(Math.max(...v.env.gain.events.map(e => e[1])) <= 0.6);
  assert.equal(synth.play(O.colourToNote('000000')), null, 'a rest makes no oscillator');
  assert.equal(synth.setVolume(1), O.MASTER_MAX);
  synth.setMuted(true); assert.equal(synth.muted, true); assert.equal(synth.master.gain.events.at(-1)[1], 0);
});

console.log('\n' + (n - failed) + '/' + n + ' passed' + (failed ? ', ' + failed + ' fizzled' : '. Every lamp bonked in tune.'));
process.exit(failed ? 1 : 0);

function hslHex(h, s, l) {
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return [f(0), f(8), f(4)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function fakeAudioContext() {
  const param = v => ({ value: v, events: [], setValueAtTime(x, t) { this.events.push(['set', x, t]); }, exponentialRampToValueAtTime(x, t) { this.events.push(['exp', x, t]); }, setTargetAtTime(x, t) { this.events.push(['target', x, t]); } });
  const node = extra => Object.assign({ connect() {}, start() {}, stop() {} }, extra);
  return {
    currentTime: 0, destination: node(),
    createGain: () => node({ gain: param(1) }),
    createBiquadFilter: () => node({ type: 'lowpass', frequency: param(350) }),
    createOscillator: () => node({ type: 'sine', frequency: param(440), detune: param(0) }),
  };
}

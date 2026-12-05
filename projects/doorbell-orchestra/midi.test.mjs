// node --test projects/doorbell-orchestra/midi.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import midi from './midi.js';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const bytes = readFileSync(here('../honk-symphony/recordings/honk-symphony-no-1.mid'));
const song = midi.parseMidi(bytes);
const perf = midi.perform(song);

test('header: format 1, eight tracks, 480 ticks per quarter', () => {
  assert.equal(song.format, 1);
  assert.equal(song.ntrks, 8);
  assert.equal(song.tracks.length, 8);
  assert.equal(song.division, 480);
});

test('every track ends with End of Track, and only once', () => {
  for (const t of song.tracks) {
    assert.equal(t.events.at(-1).kind, 'end');
    assert.equal(t.events.filter(e => e.kind === 'end').length, 1);
  }
});

test('track names include Gerald and Bloop', () => {
  assert.match(song.tracks[1].name, /Gerald/);
  assert.match(song.tracks[7].name, /Bloop/);
});

test('tempo events: present, in the conductor track, sane, ordered, and the finale speeds up', () => {
  const tempos = song.tracks[0].events.filter(e => e.kind === 'tempo');
  assert.ok(tempos.length >= 4, `only ${tempos.length} tempo events`);
  for (let i = 1; i < song.tracks.length; i++) assert.equal(song.tracks[i].events.filter(e => e.kind === 'tempo').length, 0);
  for (const t of tempos) { const bpm = 60e6 / t.usPerQuarter; assert.ok(bpm >= 40 && bpm <= 240, `bpm ${bpm}`); }
  for (let i = 1; i < perf.tempos.length; i++) {
    assert.ok(perf.tempos[i].tick > perf.tempos[i - 1].tick);
    assert.ok(perf.tempos[i].seconds > perf.tempos[i - 1].seconds);
  }
  const last4 = perf.tempos.slice(-4).map(t => t.usPerQuarter);
  for (let i = 1; i < last4.length; i++) assert.ok(last4[i] < last4[i - 1], 'accelerando');
  assert.ok(Math.abs(60e6 / perf.tempos[0].usPerQuarter - 132) < 5, 'movement I is roughly 130 bpm');
});

test('the four movement markers, in order', () => {
  assert.deepEqual(perf.markers.map(m => m.text.split('.')[0]), ['I', 'II', 'III', 'IV']);
  assert.match(perf.markers[0].text, /Allegro con Honk/);
  assert.match(perf.markers[1].text, /Startled Moth/);
  assert.match(perf.markers[2].text, /Bloop/);
  assert.match(perf.markers[3].text, /Lamp Is Bonked/);
  assert.equal(perf.markers[0].time, 0);
  for (let i = 1; i < 4; i++) assert.ok(perf.markers[i].time > perf.markers[i - 1].time);
});

test('time signatures: the scherzo is in 3/4', () => {
  const sigs = song.tracks[0].events.filter(e => e.kind === 'timesig').map(e => `${e.num}/${e.den}`);
  assert.deepEqual(sigs, ['4/4', '4/4', '3/4', '4/4']);
});

test('note pairs: every note-on has its note-off, nobody is orphaned', () => {
  const ons = song.tracks.flatMap(t => t.events.filter(e => e.kind === 'on')).length;
  const offs = song.tracks.flatMap(t => t.events.filter(e => e.kind === 'off')).length;
  assert.equal(ons, offs);
  assert.equal(perf.notes.length, ons);
  assert.equal(perf.orphans, 0);
  assert.equal(perf.unclosed, 0);
  for (const n of perf.notes) {
    assert.ok(n.endTick > n.startTick, 'positive length');
    assert.ok(n.end > n.start);
  }
});

test('program changes: oboe, bassoon, strings, glockenspiel, timpani, pizzicato; Bloop on channel 10', () => {
  const progs = song.tracks.flatMap(t => t.events.filter(e => e.kind === 'program').map(e => e.program));
  assert.deepEqual(progs, [68, 70, 48, 9, 47, 45]);
  const byTrack = t => perf.notes.find(n => n.track === t);
  assert.equal(byTrack(1).program, 68);
  assert.equal(byTrack(7).channel, 9);
});

test('duration and bars are sensible (the recording is 1:40)', () => {
  assert.ok(perf.duration > 90 && perf.duration < 110, `duration ${perf.duration}`);
  assert.ok(perf.notes.at(-1).end <= perf.duration + 1e-9);
  assert.ok(perf.bars > 40 && perf.bars < 70, `bars ${perf.bars}`);
  assert.equal(perf.barAt(perf.markers[1].tick), 13); // movement I is 13 bars of 4/4
});

test('running status, note-on velocity 0 and sysex are understood (a hand-made file)', () => {
  const vlq = n => { const out = [n & 0x7f]; while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80); return out; };
  const trk = [
    0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20,            // 120 bpm
    0, 0xf0, 2, 0x7e, 0xf7,                        // a sysex, cancels running status
    0, 0xc0, 10,                                   // program change
    0, 0x90, 60, 100,                              // note on
    ...vlq(480), 64, 90,                           // running status: another note on
    ...vlq(200), 60, 0,                            // running status, velocity 0 = note off
    ...vlq(280), 0x80, 64, 0,                      // explicit note off
    0, 0xff, 0x2f, 0,
  ];
  const file = Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 1, 0xe0,
    0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, trk.length, ...trk]);
  const p = midi.perform(midi.parseMidi(file));
  assert.equal(p.notes.length, 2);
  assert.deepEqual(p.notes.map(n => [n.key, n.startTick, n.endTick, n.program]), [[60, 0, 680, 10], [64, 480, 960, 10]]);
  assert.equal(p.duration, 1);
  assert.equal(vlq(480).length, 2);
});

test('rubbish is refused politely', () => {
  assert.throws(() => midi.parseMidi(new TextEncoder().encode('HONK HONK HONK')), /not a MIDI file/);
  assert.throws(() => midi.parseMidi(bytes.subarray(0, 100)), /ends early|past the end/);
});

// node --test projects/ringtones/rtttl.test.cjs   (the browser parser; silent)
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const R = require("./rtttl.js");

test("defaults, explicit and from the spec", () => {
  const t = R.parse("T:d=8,o=5,b=125:c");
  assert.deepStrictEqual([t.duration, t.octave, t.bpm], [8, 5, 125]);
  const s = R.parse("T::c");
  assert.deepStrictEqual([s.duration, s.octave, s.bpm], [4, 6, 63]);
});

test("dotted notes, sharps, pauses", () => {
  const [a, b, c, p] = R.parse("T:d=4,o=5,b=60:4c.,8c#6.,16e.7,2p").notes;
  assert.strictEqual(a.ms, 1500);
  assert.strictEqual(b.pitch, "c#");
  assert.strictEqual(b.octave, 6);
  assert.strictEqual(c.octave, 7);
  assert.strictEqual(p.freq, 0);
  assert.strictEqual(p.ms, 2000);
});

test("a5 is 880 Hz, h is b", () => {
  const [a, h, b] = R.parse("T::a5,h,b").notes;
  assert.ok(Math.abs(a.freq - 880) < 1e-9);
  assert.strictEqual(h.freq, b.freq);
});

test("durations against bpm", () => {
  assert.strictEqual(R.parse("T:d=4,b=120:c").notes[0].ms, 500);
  assert.strictEqual(R.parse("T:d=16,b=150:c").notes[0].ms, 100);
  assert.strictEqual(R.parse("T:d=1,b=120:c").totalMs, 2000);
});

test("malformed input is rejected helpfully", () => {
  const bad = {
    "T::c3": /octave 3/, "T:o=8:c": /octave 8/, "T::z": /unknown note "z"/,
    "T::p#": /pause/, "T::e#": /did you mean f/, "T::4.c": /dot goes after/,
    "T::c,,d": /empty note/, "T:d=3:c": /duration 3/, "T:b=10:c": /out of range/,
    "nope": /three parts/, "Waytoolongname::c": /10/,
  };
  for (const [text, re] of Object.entries(bad)) assert.throws(() => R.parse(text), re, text);
});

test("every shipped ringtone parses", () => {
  const dir = path.join(__dirname, "tones");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".rtttl"));
  assert.ok(files.length >= 8);
  for (const f of files) R.parse(fs.readFileSync(path.join(dir, f), "utf8"));
});

test("schedule() lays notes end to end on a fake audio context", () => {
  const made = [];
  const ctx = {
    createOscillator() {
      const o = { frequency: { setValueAtTime(f, t) { o.f = f; } }, connect() {},
        start(t) { o.start = t; }, stop(t) { o.stop = t; } };
      made.push(o);
      return o;
    },
  };
  const tone = R.parse("T:d=4,b=120:c,p,d");
  const h = R.schedule(ctx, tone, {}, 1);
  assert.strictEqual(made.length, 2);
  assert.strictEqual(made[1].start, 2);
  assert.strictEqual(h.end, 2.5);
});

// RTTTL parser for the browser (and node --test). Same rules as rtttl.py:
// name:defaults:notes, d in 1 2 4 8 16 32, octaves 4-7, b 25-900, a5 = 880 Hz.
// Plain script: in a page it sets window.RTTTL, under node it's module.exports.
(function (root) {
  "use strict";

  const DURATIONS = [1, 2, 4, 8, 16, 32];
  const SEMI = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11, h: 11 };
  const NOTE_RE = /^(\d*)([a-hp])(#?)(\.?)(\d*)(\.?)$/;

  class RTTTLError extends Error {}

  function noteMs(duration, bpm, dotted) {
    const ms = 240000 / (bpm * duration);
    return dotted ? ms * 1.5 : ms;
  }

  function checkDuration(d, where) {
    if (!DURATIONS.includes(d))
      throw new RTTTLError(`${where}: duration ${d} is not allowed; use one of ${DURATIONS.join(", ")}`);
  }
  function checkOctave(o, where) {
    if (o < 4 || o > 7)
      throw new RTTTLError(`${where}: octave ${o} is out of range; Nokia phones only know octaves 4 to 7`);
  }
  function int(text, what, where) {
    if (!/^\d+$/.test(text)) throw new RTTTLError(`${where}: ${what} must be a whole number, got "${text}"`);
    return parseInt(text, 10);
  }

  function parseDefaults(text) {
    const v = { d: 4, o: 6, b: 63 };
    const seen = new Set();
    for (const raw of text.split(",")) {
      const item = raw.trim().toLowerCase();
      if (!item) continue;
      if (!item.includes("="))
        throw new RTTTLError(`defaults: "${raw.trim()}" should look like key=value (for example d=4, o=5 or b=125)`);
      const [key, value] = item.split("=").map((s) => s.trim());
      if (!(key in v)) throw new RTTTLError(`defaults: unknown key "${key}"; only d, o and b exist`);
      if (seen.has(key)) throw new RTTTLError(`defaults: ${key}= is given twice`);
      seen.add(key);
      v[key] = int(value, key + "=", "defaults");
    }
    checkDuration(v.d, "defaults d=");
    checkOctave(v.o, "defaults o=");
    if (v.b < 25 || v.b > 900) throw new RTTTLError(`defaults b=: ${v.b} bpm is out of range (25 to 900)`);
    return v;
  }

  function parseNote(token, index, def) {
    const where = `note ${index} ("${token.trim()}")`;
    const t = token.trim().toLowerCase();
    if (!t) throw new RTTTLError(`note ${index}: empty note (two commas in a row, or a trailing comma?)`);
    const m = NOTE_RE.exec(t);
    if (!m) {
      const early = /^(\d*)\.([a-hp]#?\d*)$/.exec(t);
      if (early) throw new RTTTLError(`${where}: the dot goes after the note, not before it: write ${early[1]}${early[2]}.`);
      const letter = /[a-z]/.exec(t);
      if (letter && !"abcdefghp".includes(letter[0]))
        throw new RTTTLError(`${where}: unknown note "${letter[0]}"; notes are c d e f g a b (or h), and p is a pause`);
      throw new RTTTLError(`${where}: can't read this; a note looks like [duration]note[#][.][octave], for example 8c#6 or 4g.`);
    }
    const [, durS, letter, sharp, dot1, octS, dot2] = m;
    if (dot1 && dot2) throw new RTTTLError(`${where}: one dot is plenty`);
    const duration = durS ? int(durS, "duration", where) : def.d;
    checkDuration(duration, where);
    const dotted = Boolean(dot1 || dot2);
    const ms = noteMs(duration, def.b, dotted);
    const text = token.trim();
    if (letter === "p") {
      if (sharp) throw new RTTTLError(`${where}: a pause can't be sharp, it's silence`);
      if (octS) checkOctave(int(octS, "octave", where), where);
      return { pitch: null, octave: null, duration, dotted, ms, freq: 0, text };
    }
    if (sharp && "ebh".includes(letter))
      throw new RTTTLError(`${where}: there is no ${letter}# on a Nokia; did you mean ${letter === "e" ? "f" : "c (an octave up)"}?`);
    const octave = octS ? int(octS, "octave", where) : def.o;
    checkOctave(octave, where);
    const midi = 12 * (octave + 1) + SEMI[letter] + (sharp ? 1 : 0);
    const pitch = (letter === "h" ? "b" : letter) + sharp;
    return { pitch, octave, duration, dotted, ms, freq: 440 * Math.pow(2, (midi - 69) / 12), text };
  }

  function parse(text) {
    const line = text.split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith("#")).join("");
    if (!line) throw new RTTTLError("empty ringtone: there's no RTTTL text in here");
    const parts = line.split(":");
    if (parts.length !== 3)
      throw new RTTTLError(`an RTTTL ringtone has three parts separated by colons (name:defaults:notes), this one has ${parts.length}`);
    const name = parts[0].trim();
    if (!name) throw new RTTTLError("the ringtone needs a name before the first colon");
    if (name.length > 10) throw new RTTTLError(`name "${name}" is ${name.length} characters; old phones only keep 10`);
    const def = parseDefaults(parts[1]);
    if (!parts[2].trim()) throw new RTTTLError("there are no notes after the second colon");
    const notes = parts[2].split(",").map((tok, i) => parseNote(tok, i + 1, def));
    const totalMs = notes.reduce((s, n) => s + n.ms, 0);
    return { name, duration: def.d, octave: def.o, bpm: def.b, notes, totalMs, source: line };
  }

  // Schedule a tone on a Web Audio context: square wave, tiny gap between
  // notes, like the buzzer in a 2005 phone. Returns the stop time in seconds.
  function schedule(ctx, tone, destination, startAt) {
    let t = startAt;
    const oscs = [];
    for (const n of tone.notes) {
      const len = n.ms / 1000;
      if (n.freq) {
        const gap = Math.min(0.012, len / 4);
        const osc = ctx.createOscillator();
        osc.type = "square";
        osc.frequency.setValueAtTime(n.freq, t);
        osc.connect(destination);
        osc.start(t);
        osc.stop(t + len - gap);
        oscs.push(osc);
      }
      t += len;
    }
    return { end: t, stop: () => oscs.forEach((o) => { try { o.stop(); } catch (_) {} }) };
  }

  const api = { parse, parseNote, parseDefaults, noteMs, schedule, RTTTLError, DURATIONS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RTTTL = api;
})(typeof window !== "undefined" ? window : globalThis);

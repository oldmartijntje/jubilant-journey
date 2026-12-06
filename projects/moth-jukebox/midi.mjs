// The Moth Jukebox's needle: a small Standard MIDI File reader for browsers (and Node, for the tests).
// The reference is Flutter's own reader in ../midi-forge/midiforge.py (parse() and MidiFile.notes()):
// same event names, same note pairing, same sort order, so the tests can compare the two line by line.
// Anything it cannot read becomes a NeedleSkip with a sentence a person can understand.

export class NeedleSkip extends Error {
  constructor(message) { super(message); this.name = 'NeedleSkip'; }
}

const META_TEXT = 0x01, META_NAME = 0x03, META_MARKER = 0x06, META_END = 0x2F, META_TEMPO = 0x51;
const DATA_LEN = { 0x80: 2, 0x90: 2, 0xA0: 2, 0xB0: 2, 0xC0: 1, 0xD0: 1, 0xE0: 2 };
export const CHANNEL_NAMES = { 0x80: 'note off', 0x90: 'note on', 0xA0: 'aftertouch', 0xB0: 'control change',
  0xC0: 'program change', 0xD0: 'channel pressure', 0xE0: 'pitch bend' };
export const DRUMS = 9; // channel 10, counted from zero

/** Read a variable-length quantity: 7 bits per byte, high bit means "more to come". At most 4 bytes. */
export function readVlq(data, pos) {
  let value = 0;
  for (let i = 0; i < 4; i++) {
    if (pos >= data.length) throw new NeedleSkip(`the record ends in the middle of a number (byte ${pos})`);
    const b = data[pos++];
    value = value * 128 + (b & 0x7F);
    if (!(b & 0x80)) return [value, pos];
  }
  throw new NeedleSkip(`a number at byte ${pos - 4} goes on for more than 4 bytes, which MIDI never does`);
}

const u32 = (d, p) => ((d[p] << 24) >>> 0) + (d[p + 1] << 16) + (d[p + 2] << 8) + d[p + 3];
const u16 = (d, p) => (d[p] << 8) + d[p + 1];
const ascii = (d, p, n) => String.fromCharCode(...d.subarray(p, p + n));
const text = bytes => { try { return new TextDecoder('utf-8', { fatal: false }).decode(bytes); } catch { return String.fromCharCode(...bytes); } };

/** Read SMF bytes (Uint8Array or ArrayBuffer). Returns { format, ppq, tracks: [[event]] }. */
export function parseMidi(input) {
  const data = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (data.length === 0) throw new NeedleSkip('the record is empty: there is no groove at all');
  if (data.length < 14 || ascii(data, 0, 4) !== 'MThd') {
    throw new NeedleSkip("this isn't a MIDI file: a MIDI file starts with the letters MThd, and this one doesn't");
  }
  const hlen = u32(data, 4);
  if (hlen < 6) throw new NeedleSkip(`the header says it is ${hlen} bytes long, but it should be at least 6`);
  const format = u16(data, 8), ntracks = u16(data, 10), division = u16(data, 12);
  if (division & 0x8000) throw new NeedleSkip('this record keeps time in SMPTE frames; the jukebox only speaks ticks-per-beat');
  if (division === 0) throw new NeedleSkip('this record has 0 ticks per beat, so time would never move');
  if (format > 2) throw new NeedleSkip(`format ${format} is not a kind of MIDI file anyone has heard of (0, 1 and 2 exist)`);
  if (ntracks === 0) throw new NeedleSkip('the header promises no tracks at all');
  let pos = 8 + hlen;
  const tracks = [];
  for (let ti = 0; ti < ntracks; ti++) {
    // skip unknown chunks politely (the spec says readers must)
    while (pos + 8 <= data.length && ascii(data, pos, 4) !== 'MTrk' && /^[\x20-\x7e]{4}$/.test(ascii(data, pos, 4))) pos += 8 + u32(data, pos + 4);
    if (pos + 8 > data.length) throw new NeedleSkip(`the header promised ${ntracks} track${ntracks === 1 ? '' : 's'}, but the record ends after ${ti}`);
    if (ascii(data, pos, 4) !== 'MTrk') throw new NeedleSkip(`track ${ti + 1} should start with MTrk at byte ${pos}, and it doesn't`);
    const tlen = u32(data, pos + 4);
    const end = pos + 8 + tlen;
    if (end > data.length) throw new NeedleSkip(`track ${ti + 1} claims ${tlen} bytes but the record ends first (it may be cut short)`);
    pos += 8;
    let tick = 0, status = null;
    const events = [];
    const need = (p, n, what) => { if (p + n > end) throw new NeedleSkip(`track ${ti + 1} ends in the middle of ${what} (byte ${p})`); };
    while (pos < end) {
      let delta;
      [delta, pos] = readVlq(data, pos);
      tick += delta;
      need(pos, 1, 'an event');
      const b = data[pos];
      let ev;
      if (b === 0xFF) {
        need(pos, 2, 'a meta event');
        const kind = data[pos + 1];
        const [length, p2] = readVlq(data, pos + 2);
        need(p2, length, 'a meta event');
        ev = { tick, type: 'meta', meta: kind, data: data.slice(p2, p2 + length) };
        pos = p2 + length;
        status = null; // meta and sysex cancel running status (as midiforge.py does)
        if (kind === META_END) { events.push(ev); break; }
      } else if (b === 0xF0 || b === 0xF7) {
        const [length, p2] = readVlq(data, pos + 1);
        need(p2, length, 'a sysex message');
        ev = { tick, type: 'sysex', data: data.slice(p2, p2 + length) };
        pos = p2 + length;
        status = null;
      } else {
        const running = !(b & 0x80);
        if (running) {
          if (status === null) throw new NeedleSkip(`byte ${pos} is a data byte with no status to run on (running status with nothing running)`);
        } else {
          if (b >= 0xF0) throw new NeedleSkip(`byte ${pos} is a system message (0x${b.toString(16)}) that has no business inside a file`);
          status = b; pos += 1;
        }
        const hi = status & 0xF0, ch = status & 0x0F, n = DATA_LEN[hi];
        need(pos, n, 'a note');
        const d = [...data.subarray(pos, pos + n)];
        if (d.some(x => x & 0x80)) throw new NeedleSkip(`byte ${pos} should be a data byte (under 128), but it is ${Math.max(...d)}`);
        pos += n;
        ev = { tick, type: CHANNEL_NAMES[hi], channel: ch, data: d, running };
      }
      events.push(ev);
    }
    if (pos !== end) throw new NeedleSkip(`track ${ti + 1}'s events stop at byte ${pos}, but the track should end at byte ${end}`);
    if (!events.length || events[events.length - 1].meta !== META_END) throw new NeedleSkip(`track ${ti + 1} has no end-of-track marker`);
    tracks.push(events);
  }
  return { format, ppq: division, tracks };
}

/** Pair note-ons and offs, exactly like MidiFile.notes(): [{ track, ch, pitch, start, dur, vel }] in ticks. */
export function pairNotes(mf) {
  const out = [];
  mf.tracks.forEach((events, ti) => {
    const open = new Map();
    for (const ev of events) {
      if (ev.type !== 'note on' && ev.type !== 'note off') continue;
      const key = ev.channel * 128 + ev.data[0];
      if (ev.type === 'note on' && ev.data[1] > 0) {
        if (!open.has(key)) open.set(key, []);
        open.get(key).push([ev.tick, ev.data[1]]);
      } else if (open.get(key)?.length) {
        const [start, vel] = open.get(key).shift();
        out.push({ track: ti, ch: ev.channel, pitch: ev.data[0], start, dur: ev.tick - start, vel });
      }
    }
  });
  return out.sort((a, b) => a.start - b.start || a.track - b.track || a.ch - b.ch || a.pitch - b.pitch);
}

/** Every tempo change, in file order: [{ tick, us }] (microseconds per quarter note). */
export function tempos(mf) {
  const out = [];
  for (const tr of mf.tracks) for (const ev of tr) if (ev.type === 'meta' && ev.meta === META_TEMPO && ev.data.length >= 3) {
    out.push({ tick: ev.tick, us: (ev.data[0] << 16) + (ev.data[1] << 8) + ev.data[2] });
  }
  return out;
}

/** A function from ticks to seconds that honours every tempo change (120 BPM until told otherwise). */
export function tempoMap(mf) {
  const changes = tempos(mf).filter(t => t.us > 0).sort((a, b) => a.tick - b.tick);
  const seg = [{ tick: 0, us: 500000, sec: 0 }];
  for (const c of changes) {
    const last = seg[seg.length - 1];
    const sec = last.sec + (c.tick - last.tick) * last.us / 1e6 / mf.ppq;
    if (c.tick === last.tick) { last.us = c.us; } else seg.push({ tick: c.tick, us: c.us, sec });
  }
  return tick => {
    let s = seg[0];
    for (let i = 1; i < seg.length && seg[i].tick <= tick; i++) s = seg[i];
    return s.sec + (tick - s.tick) * s.us / 1e6 / mf.ppq;
  };
}

// ---------- General MIDI, and which moth sings what ----------
export const GM_FAMILIES = ['Piano', 'Chromatic percussion', 'Organ', 'Guitar', 'Bass', 'Strings', 'Ensemble', 'Brass',
  'Reed', 'Pipe', 'Synth lead', 'Synth pad', 'Synth effects', 'Ethnic', 'Percussive', 'Sound effects'];
export const GM_NAMES = { 0: 'Acoustic Grand Piano', 8: 'Celesta', 9: 'Glockenspiel', 10: 'Music Box', 14: 'Tubular Bells',
  32: 'Acoustic Bass', 48: 'String Ensemble 1', 56: 'Trumpet', 58: 'Tuba', 70: 'Bassoon', 72: 'Piccolo', 115: 'Woodblock' };
export const VOICES = ['a moonlit hum', 'a kazoo of tremendous confidence', 'an indignant bee', 'a polite recorder'];
export const instrumentName = (prog, ch) => ch === DRUMS ? 'Drums' : GM_NAMES[prog] || `${GM_FAMILIES[prog >> 3]} (program ${prog + 1})`;

/** The moth voice (0 sine, 1 square, 2 saw, 3 triangle) for a General MIDI program, or 'bonk' for the drums. */
export function mothVoiceFor(prog, ch) {
  if (ch === DRUMS) return 'bonk';
  const fam = prog >> 3;
  if (prog === 58) return 2;                       // the tuba is brass, but it is a bee at heart
  if (fam === 1 || fam === 11) return 0;          // bells, music boxes, pads: a moonlit hum
  if (fam === 7 || fam === 10 || fam === 2) return 1; // brass, synth leads, organs: a kazoo of tremendous confidence
  if (fam === 4 || fam === 8 || fam === 3) return 2;  // basses, reeds, guitars: an indignant bee
  return 3;                                        // piano, strings, pipes, everything else: a polite recorder
}

/**
 * Turn a parsed file into something a jukebox can play, in seconds at the written tempo:
 * notes (with channel volume folded into amp), pitch bends (honouring RPN 0 bend range), program changes,
 * markers, track names, and a list of the channels that actually play.
 */
export function buildSong(mf, title = 'Untitled record') {
  const sec = tempoMap(mf);
  const pairs = pairNotes(mf);
  // channel state through time: volume (CC7), bend range (RPN 0 via CC101/100/6), programs
  const ctl = [];
  mf.tracks.forEach((tr, ti) => tr.forEach(ev => { if (ev.channel !== undefined || ev.type === 'meta') ctl.push({ ...ev, track: ti }); }));
  ctl.sort((a, b) => a.tick - b.tick);
  const vol = Array(16).fill(100), range = Array(16).fill(2), rpn = Array.from({ length: 16 }, () => [127, 127]);
  const program = Array(16).fill(null);
  const volAt = Array.from({ length: 16 }, () => [[0, 100]]);
  const bends = [], markers = [], texts = [], names = {};
  for (const ev of ctl) {
    const t = sec(ev.tick), ch = ev.channel;
    if (ev.type === 'meta') {
      const s = text(ev.data);
      if (ev.meta === META_NAME && !(ev.track in names)) names[ev.track] = s;
      else if (ev.meta === META_MARKER) markers.push({ t, text: s });
      else if (ev.meta === META_TEXT) texts.push(s);
    } else if (ev.type === 'control change') {
      const [cc, v] = ev.data;
      if (cc === 7) { vol[ch] = v; volAt[ch].push([t, v]); }
      else if (cc === 101) rpn[ch][0] = v;
      else if (cc === 100) rpn[ch][1] = v;
      else if (cc === 6 && rpn[ch][0] === 0 && rpn[ch][1] === 0) range[ch] = v;
    } else if (ev.type === 'program change') {
      if (program[ch] === null || ev.tick === 0) program[ch] = ev.data[0];
    } else if (ev.type === 'pitch bend') {
      const v = ev.data[0] + (ev.data[1] << 7);
      bends.push({ t, ch, semis: (v - 8192) / 8192 * range[ch] });
    }
  }
  const volumeAt = (ch, t) => { let v = 100; for (const [at, x] of volAt[ch]) { if (at <= t + 1e-9) v = x; else break; } return v; };
  const notes = pairs.map(n => {
    const t = sec(n.start);
    return { t, dur: Math.max(0.02, sec(n.start + n.dur) - t), ch: n.ch, pitch: n.pitch, vel: n.vel, track: n.track,
      amp: n.vel / 127 * volumeAt(n.ch, t) / 100 };
  });
  const used = [...new Set(notes.map(n => n.ch))].sort((a, b) => a - b);
  const channels = used.map(ch => {
    const prog = program[ch] ?? 0;
    const trackIdx = notes.find(n => n.ch === ch).track;
    return { ch, prog, instrument: instrumentName(prog, ch), voice: mothVoiceFor(prog, ch), track: names[trackIdx] || null,
      notes: notes.filter(n => n.ch === ch).length };
  });
  const pitches = notes.filter(n => n.ch !== DRUMS).map(n => n.pitch);
  const duration = Math.max(0, ...notes.map(n => n.t + n.dur));
  const tlist = tempos(mf);
  return { title: names[0] || title, format: mf.format, ppq: mf.ppq, tracks: mf.tracks.length, notes, bends, markers, texts,
    channels, duration, bpm: 60e6 / (tlist[0]?.us || 500000), tempos: tlist,
    low: pitches.length ? Math.min(...pitches) : 48, high: pitches.length ? Math.max(...pitches) : 84 };
}

export const freqOf = pitch => 440 * 2 ** ((pitch - 69) / 12);
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const pitchName = n => `${NOTE_NAMES[n % 12]}${Math.floor(n / 12) - 1}`;

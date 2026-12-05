/* A small Standard MIDI File reader for the Doorbell Orchestra.
 *
 * Reads MThd / MTrk chunks, variable-length delta times, running status, meta
 * events (tempo, time signature, markers, track names), sysex, note on/off and
 * program changes. Then it builds a "performance": a tempo map, notes paired up
 * on/off with times in seconds, markers with times, and a bar counter.
 *
 * It's a classic script (no modules) so the page still works when opened from
 * file://. In the browser it sets window.HonkMidi; in Node it's module.exports.
 */
(function (root) {
  'use strict';

  function parseMidi(input) {
    const b = input instanceof Uint8Array ? input : new Uint8Array(input.buffer ? input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength) : input);
    let p = 0;
    const need = n => { if (p + n > b.length) throw new Error(`MIDI file ends early (wanted ${n} bytes at ${p})`); };
    const u8 = () => { need(1); return b[p++]; };
    const u16 = () => { need(2); const v = (b[p] << 8) | b[p + 1]; p += 2; return v; };
    const u32 = () => { need(4); const v = ((b[p] << 24) >>> 0) + (b[p + 1] << 16) + (b[p + 2] << 8) + b[p + 3]; p += 4; return v; };
    const id = () => { need(4); const s = String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]); p += 4; return s; };
    const vlq = () => { // 7 bits per byte, high bit = "more to come", at most 4 bytes
      let v = 0;
      for (let i = 0; i < 4; i++) { const c = u8(); v = (v << 7) | (c & 0x7f); if (!(c & 0x80)) return v; }
      throw new Error('variable-length number longer than 4 bytes');
    };
    const text = (start, len) => { let s = ''; for (let i = 0; i < len; i++) s += String.fromCharCode(b[start + i]); return s.replace(/\0+$/, ''); };

    if (id() !== 'MThd') throw new Error('not a MIDI file (no MThd)');
    const hlen = u32(); const hstart = p;
    const format = u16(), ntrks = u16(), division = u16();
    if (division & 0x8000) throw new Error('SMPTE time division is too fancy for a doorbell');
    p = hstart + hlen;

    const tracks = [];
    while (p + 8 <= b.length && tracks.length < ntrks) {
      const cid = id(), len = u32(), end = p + len;
      if (end > b.length) throw new Error(`chunk ${cid} runs past the end of the file`);
      if (cid !== 'MTrk') { p = end; continue; } // unknown chunks are skipped, as the spec says
      const events = []; let tick = 0, status = 0, name = '';
      while (p < end) {
        tick += vlq();
        let s = b[p];
        if (s & 0x80) { p++; if (s < 0xf0) status = s; else if (s < 0xf8) status = 0; } // sysex/meta cancel running status
        else if (!status) throw new Error(`data byte with no running status at ${p}`);
        else s = status; // running status: reuse the last channel status
        if (s === 0xff) {
          const type = u8(), l = vlq(), at = p; need(l); p += l;
          const ev = { tick, kind: 'meta', type };
          if (type === 0x51) { ev.kind = 'tempo'; ev.usPerQuarter = (b[at] << 16) | (b[at + 1] << 8) | b[at + 2]; }
          else if (type === 0x58) { ev.kind = 'timesig'; ev.num = b[at]; ev.den = 1 << b[at + 1]; }
          else if (type === 0x2f) ev.kind = 'end';
          else if (type >= 0x01 && type <= 0x0f) { ev.text = text(at, l); if (type === 0x06) ev.kind = 'marker'; if (type === 0x03 && !name) name = ev.text; }
          events.push(ev);
        } else if (s === 0xf0 || s === 0xf7) {
          const l = vlq(); need(l); p += l; events.push({ tick, kind: 'sysex' });
        } else {
          const hi = s & 0xf0, channel = s & 0x0f, d1 = u8();
          const d2 = hi === 0xc0 || hi === 0xd0 ? 0 : u8();
          if (hi === 0x90 && d2 > 0) events.push({ tick, kind: 'on', channel, key: d1, velocity: d2 });
          else if (hi === 0x80 || hi === 0x90) events.push({ tick, kind: 'off', channel, key: d1 });
          else if (hi === 0xc0) events.push({ tick, kind: 'program', channel, program: d1 });
          else events.push({ tick, kind: 'other', status: hi, channel });
        }
      }
      p = end; tracks.push({ name, events });
    }
    return { format, ntrks, division, tracks };
  }

  function perform(midi) {
    const all = [];
    midi.tracks.forEach((t, track) => t.events.forEach(e => all.push(Object.assign({ track }, e))));
    all.sort((a, z) => a.tick - z.tick);

    // tempo map: [{tick, usPerQuarter, seconds}]; 120 bpm until told otherwise
    const tempos = [{ tick: 0, usPerQuarter: 500000, seconds: 0 }];
    for (const e of all) if (e.kind === 'tempo') {
      const last = tempos[tempos.length - 1];
      const seconds = last.seconds + (e.tick - last.tick) * last.usPerQuarter / 1e6 / midi.division;
      if (e.tick === last.tick) last.usPerQuarter = e.usPerQuarter; else tempos.push({ tick: e.tick, usPerQuarter: e.usPerQuarter, seconds });
    }
    const seconds = tick => {
      let i = tempos.length - 1; while (i > 0 && tempos[i].tick > tick) i--;
      const t = tempos[i]; return t.seconds + (tick - t.tick) * t.usPerQuarter / 1e6 / midi.division;
    };

    // time signatures -> bars: [{tick, num, den, bar (0-based index of the bar that starts here)}]
    const sigs = [{ tick: 0, num: 4, den: 4, bar: 0 }];
    for (const e of all) if (e.kind === 'timesig') {
      const last = sigs[sigs.length - 1], barLen = midi.division * 4 * last.num / last.den;
      const bar = last.bar + Math.ceil((e.tick - last.tick) / barLen);
      if (e.tick === last.tick) Object.assign(last, { num: e.num, den: e.den }); else sigs.push({ tick: e.tick, num: e.num, den: e.den, bar });
    }
    const barAt = tick => {
      let i = sigs.length - 1; while (i > 0 && sigs[i].tick > tick) i--;
      const s = sigs[i]; return s.bar + Math.floor((tick - s.tick) / (midi.division * 4 * s.num / s.den));
    };

    const markers = all.filter(e => e.kind === 'marker').map(e => ({ tick: e.tick, time: seconds(e.tick), text: e.text }));

    // pair note-ons with note-offs (first in, first out per track/channel/key); remember the program
    const notes = [], open = new Map(), program = new Map(); let orphans = 0;
    for (const e of all) {
      if (e.kind === 'program') program.set(e.channel, e.program);
      else if (e.kind === 'on') {
        const k = `${e.track}/${e.channel}/${e.key}`;
        if (!open.has(k)) open.set(k, []);
        open.get(k).push({ track: e.track, channel: e.channel, key: e.key, velocity: e.velocity, program: program.has(e.channel) ? program.get(e.channel) : 0, startTick: e.tick });
      } else if (e.kind === 'off') {
        const q = open.get(`${e.track}/${e.channel}/${e.key}`);
        if (!q || !q.length) { orphans++; continue; }
        const n = q.shift(); n.endTick = e.tick; notes.push(n);
      }
    }
    let unclosed = 0; for (const q of open.values()) unclosed += q.length;
    for (const n of notes) { n.start = seconds(n.startTick); n.end = seconds(n.endTick); n.bar = barAt(n.startTick); }
    notes.sort((a, z) => a.start - z.start || a.track - z.track || a.key - z.key);

    const lastTick = Math.max(0, ...all.map(e => e.tick));
    return { division: midi.division, tempos, sigs, markers, notes, orphans, unclosed, seconds, barAt, lastTick, duration: seconds(lastTick), bars: barAt(Math.max(0, lastTick - 1)) + 1 };
  }

  const api = { parseMidi, perform };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HonkMidi = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

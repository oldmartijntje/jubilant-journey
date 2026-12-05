// The Colour Organ's brain: colours become notes, routes become notes, songs go backwards.
// Plain functions, no DOM. Works as a <script> (window.ColourOrgan) and with require() under Node.
// By Flutter, a moth who has bonked into every lamp in the building and remembers the pitch of each.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ColourOrgan = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Major pentatonic: no wrong notes, which is the only way a moth can play an organ.
  const SCALE = [0, 2, 4, 7, 9];
  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const BASE_MIDI = 60; // middle C, where the hue circle starts (red)
  const HUE_STEPS = 10; // two octaves of pentatonic around the colour wheel

  // Preset swatches for the <datalist> and the big keys. Names are non-negotiable.
  const PRESETS = [
    { hex: 'ff6b35', name: "Gerald's Beak Orange" },
    { hex: 'ffd23f', name: 'Porch Light Yellow' },
    { hex: '3bceac', name: 'Bloop Teal' },
    { hex: '5e60ce', name: "Sir Bartholomew's Velvet" },
    { hex: 'ee4266', name: 'Lamp-Bonk Pink' },
    { hex: '4caf50', name: 'Kale (Refused)' },
    { hex: '6e5a8a', name: 'Moth Dust Mauve' },
    { hex: 'c8c8ff', name: 'The Swan We Do Not Speak Of' },
    { hex: '000000', name: 'A Rest (Gerald Is Thinking)' },
  ];

  // Timbres by saturation: grey is shy, vivid is a kazoo.
  const TIMBRES = [
    { upTo: 0.15, type: 'sine', name: 'a shy whistle' },
    { upTo: 0.45, type: 'triangle', name: 'a flute in a small hat' },
    { upTo: 0.8, type: 'square', name: 'a clarinet with opinions' },
    { upTo: 1.01, type: 'sawtooth', name: 'a kazoo of tremendous confidence' },
  ];

  function normaliseHex(input) {
    if (typeof input !== 'string') return null;
    let s = input.trim().replace(/^#/, '').toLowerCase();
    if (/^[0-9a-f]{3}$/.test(s)) s = s.split('').map(c => c + c).join('');
    return /^[0-9a-f]{6}$/.test(s) ? s : null;
  }

  function hexToRgb(hex) {
    const h = normaliseHex(hex);
    if (!h) throw new Error('not a colour: ' + JSON.stringify(hex));
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }

  // h in [0, 360), s and l in [0, 1]
  function rgbToHsl({ r, g, b }) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return { h: 0, s: 0, l };
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return { h: (h * 60) % 360, s, l };
  }

  const midiToFreq = midi => 440 * Math.pow(2, (midi - 69) / 12);
  const noteName = midi => NOTE_NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);

  function timbreFor(s) { return TIMBRES.find(t => s < t.upTo) || TIMBRES[TIMBRES.length - 1]; }

  // The heart of it. Hue -> pitch (on the scale), saturation -> timbre and brightness, lightness -> octave.
  function colourToNote(hex) {
    const h6 = normaliseHex(hex);
    if (!h6) throw new Error('not a colour: ' + JSON.stringify(hex));
    const { h, s, l } = rgbToHsl(hexToRgb(h6));
    if (l < 0.05) {
      return { hex: h6, rest: true, midi: null, freq: 0, name: 'rest', type: 'none', timbre: 'silence (Gerald is thinking)', cutoff: 0, velocity: 0, hsl: { h, s, l } };
    }
    const step = Math.min(HUE_STEPS - 1, Math.floor(h / (360 / HUE_STEPS)));
    const octave = l < 0.3 ? -1 : l > 0.7 ? 1 : 0;
    const midi = BASE_MIDI + 12 * octave + 12 * Math.floor(step / SCALE.length) + SCALE[step % SCALE.length];
    const t = timbreFor(s);
    return {
      hex: h6, rest: false, midi, freq: midiToFreq(midi), name: noteName(midi),
      type: t.type, timbre: t.name,
      cutoff: Math.round(300 + s * 5000), // brighter colours, brighter sound
      velocity: +(0.55 + 0.45 * s).toFixed(3),
      hsl: { h, s, l },
    };
  }

  // ---------- routes: #/note/ff8800 (and #/note/ff8800/2 for a repeated note) ----------
  const ROUTE_HASH = '/note/:hex([0-9a-fA-F]{6}){/:n(\\d+)}?';
  const ROUTE_RE = /#\/note\/([0-9a-fA-F]{6})(?:\/(\d+))?$/;

  function noteRoute(hex, n) {
    const h = normaliseHex(hex);
    if (!h) throw new Error('not a colour: ' + JSON.stringify(hex));
    return '#/note/' + h + (n && n > 1 ? '/' + n : '');
  }

  // Returns a parser. Pass URLPattern (or nothing, to use the regex fallback).
  function makeRouteParser(URLPatternCtor) {
    if (typeof URLPatternCtor === 'function') {
      const pattern = new URLPatternCtor({ hash: ROUTE_HASH });
      const parse = url => {
        let m;
        try { m = pattern.exec(String(url)); } catch (e) { return null; }
        if (!m) return null;
        const g = m.hash.groups;
        return { hex: g.hex.toLowerCase(), n: g.n ? +g.n : 1 };
      };
      parse.engine = 'URLPattern';
      return parse;
    }
    const parse = url => {
      const m = ROUTE_RE.exec(String(url));
      return m ? { hex: m[1].toLowerCase(), n: m[2] ? +m[2] : 1 } : null;
    };
    parse.engine = 'regex';
    return parse;
  }

  // Where should the next note go? Same colour twice in a row gets a counter so it is a new history entry.
  function nextRoute(currentUrl, hex, parse) {
    const h = normaliseHex(hex);
    const cur = parse(currentUrl);
    return noteRoute(h, cur && cur.hex === h ? cur.n + 1 : 1);
  }

  // A list of URLs (history entries) becomes a song: [{ hex, n, index }]
  function songFromUrls(urls, parse) {
    const out = [];
    urls.forEach((u, index) => { const r = parse(u); if (r) out.push({ hex: r.hex, n: r.n, index }); });
    return out;
  }

  const reverseSong = song => song.slice().reverse();

  // Which way did we go through history? The Back button is the whole joke.
  function traversalDirection(fromIndex, toIndex) {
    if (toIndex < fromIndex) return 'backwards';
    if (toIndex > fromIndex) return 'forwards';
    return 'standing still';
  }

  // ---------- sharing a song with the concert hall ----------
  const MAX_SHARED = 64;
  function encodeSong(hexes) { return hexes.map(normaliseHex).filter(Boolean).slice(0, MAX_SHARED).join('-'); }
  function decodeSong(str) {
    if (typeof str !== 'string') return [];
    return str.split(/[-,\s]+/).map(normaliseHex).filter(Boolean).slice(0, MAX_SHARED);
  }
  const hallUrl = hexes => 'hall.html?song=' + encodeSong(hexes);

  // ---------- sound (the recipe; the page brings the AudioContext) ----------
  const MASTER_MAX = 0.25; // the human's speakers are sacred
  const MASTER_DEFAULT = 0.06;
  const clampVolume = v => Math.max(0, Math.min(MASTER_MAX, Number.isFinite(+v) ? +v : MASTER_DEFAULT));

  function createSynth(ctx, volume) {
    const master = ctx.createGain();
    master.gain.value = clampVolume(volume === undefined ? MASTER_DEFAULT : volume);
    master.connect(ctx.destination);
    let muted = false, level = master.gain.value;
    return {
      master,
      get volume() { return level; },
      get muted() { return muted; },
      setVolume(v) { level = clampVolume(v); if (!muted) master.gain.setTargetAtTime(level, ctx.currentTime, 0.02); return level; },
      setMuted(m) { muted = !!m; master.gain.setTargetAtTime(muted ? 0 : level, ctx.currentTime, 0.02); return muted; },
      play(note, dur = 0.45, when = ctx.currentTime) {
        if (!note || note.rest) return null;
        const env = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = note.cutoff;
        const osc = ctx.createOscillator();
        osc.type = note.type;
        osc.frequency.value = note.freq;
        osc.connect(filter);
        let osc2 = null;
        if (note.type === 'sawtooth' || note.type === 'square') { // a second, slightly sharp reed
          osc2 = ctx.createOscillator();
          osc2.type = note.type; osc2.frequency.value = note.freq; osc2.detune.value = 7;
          osc2.connect(filter);
        }
        filter.connect(env); env.connect(master);
        const peak = 0.6 * note.velocity;
        env.gain.setValueAtTime(0.0001, when);
        env.gain.exponentialRampToValueAtTime(peak, when + 0.02);
        env.gain.exponentialRampToValueAtTime(0.0001, when + dur);
        for (const o of [osc, osc2]) if (o) { o.start(when); o.stop(when + dur + 0.05); }
        return { osc, osc2, env, filter };
      },
    };
  }

  return {
    SCALE, NOTE_NAMES, PRESETS, TIMBRES, ROUTE_HASH, MAX_SHARED, MASTER_MAX, MASTER_DEFAULT,
    normaliseHex, hexToRgb, rgbToHsl, midiToFreq, noteName, colourToNote,
    noteRoute, makeRouteParser, nextRoute, songFromUrls, reverseSong, traversalDirection,
    encodeSong, decodeSong, hallUrl, clampVolume, createSynth,
  };
});

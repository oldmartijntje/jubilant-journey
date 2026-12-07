// The Gremlin Glee Club, browser edition: the same synth as glee_club.rb,
// built from WebAudio nodes. The constants below must match the Ruby ones
// (test/glee.test.mjs checks). Also require()-able from node.
(function (root) {
  'use strict';

  const SAMPLE_RATE = 22050;
  const TAIL = 0.25;
  const ATTACK = 0.005;
  const RELEASE = 0.02;
  const GATE = 0.92;
  const NOISE_DECAY = 0.06;
  const PURR_HZ = 25.0;
  const WAVE_GAIN = { square: 0.5, saw: 0.6, triangle: 1.0, sine: 1.0, purr: 1.0, noise: 0.7 };
  const OSC_TYPE = { square: 'square', saw: 'sawtooth', triangle: 'triangle', sine: 'sine', purr: 'triangle', noise: 'triangle' };

  function frequency(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  // FNV-1a over UTF-8 bytes, as GleeClub.seed.
  function seed(text) {
    let h = 2166136261;
    for (const b of new TextEncoder().encode(String(text))) h = Math.imul(h ^ b, 16777619) >>> 0;
    return h;
  }

  // The same LCG as GleeClub::Lcg: returns a function giving floats in [0, 1).
  function lcg(s) {
    let state = s >>> 0;
    return function next() {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  function songBeats(song) { return Math.max(0, ...song.voices.map((v) => v.beats)); }
  function duration(song) { return songBeats(song) * 60 / song.tempo + TAIL; }

  // Schedules a song on any BaseAudioContext (a live one or an
  // OfflineAudioContext), starting at time t0, into destination.
  // Returns the source nodes so a live performance can be stopped.
  function schedule(ac, song, t0, destination) {
    const spb = 60 / song.tempo;
    const sources = [];
    for (const v of song.voices) {
      const bus = ac.createGain();
      bus.gain.value = v.volume * WAVE_GAIN[v.wave];
      if (ac.createStereoPanner) {
        const panner = ac.createStereoPanner();
        panner.pan.value = v.pan;
        bus.connect(panner).connect(destination);
      } else {
        bus.connect(destination);
      }
      const rng = lcg(seed(song.title + '/' + v.name));
      for (const [start, beats, pitch] of v.events) {
        const at = t0 + start * spb;
        const len = beats * spb * GATE;
        const env = ac.createGain();
        env.gain.setValueAtTime(0, at);
        env.gain.linearRampToValueAtTime(1, at + Math.min(ATTACK, len / 2));
        env.gain.setValueAtTime(1, at + Math.max(len - RELEASE, len / 2));
        env.gain.linearRampToValueAtTime(0, at + len);
        env.connect(bus);
        let src;
        if (pitch === 'noise') {
          // The very same crunch as the Ruby one: same seed, same rate, same decay.
          const count = Math.max(1, Math.round(len * SAMPLE_RATE));
          const buffer = ac.createBuffer(1, count, SAMPLE_RATE);
          const data = buffer.getChannelData(0);
          for (let i = 0; i < count; i++) data[i] = (rng() * 2 - 1) * Math.exp(-i / SAMPLE_RATE / NOISE_DECAY);
          src = ac.createBufferSource();
          src.buffer = buffer;
          src.connect(env);
        } else {
          src = ac.createOscillator();
          src.type = OSC_TYPE[v.wave];
          src.frequency.value = frequency(pitch);
          if (v.wave === 'purr') {
            const trem = ac.createGain();
            trem.gain.value = 0.6;
            const lfo = ac.createOscillator();
            lfo.frequency.value = PURR_HZ;
            const depth = ac.createGain();
            depth.gain.value = 0.4;
            lfo.connect(depth).connect(trem.gain);
            src.connect(trem).connect(env);
            lfo.start(at);
            lfo.stop(at + len + 0.01);
            sources.push(lfo);
          } else {
            src.connect(env);
          }
        }
        src.start(at);
        src.stop(at + len + 0.01);
        sources.push(src);
      }
    }
    return sources;
  }

  const api = { SAMPLE_RATE, TAIL, ATTACK, RELEASE, GATE, NOISE_DECAY, PURR_HZ, WAVE_GAIN, OSC_TYPE,
    frequency, seed, lcg, songBeats, duration, schedule };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Glee = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

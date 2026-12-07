/* Gerald's Impression Booth: the pure bits (no DOM, no AudioContext).
 * Works as a <script> (window.BoothLogic) and as require() in node, for the tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BoothLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_SECONDS = 5;

  /* ------------------------------------------------------------ the residents */
  // rate = playbackRate (pitch AND speed, the honest tape-machine way).
  // tail = extra seconds to render after the voice ends (reverb, echoes).
  const VOICES = [
    {
      id: 'you', name: 'You', title: 'As recorded', rate: 1, tail: 0.05,
      blurb: 'The control sample. Exactly what the microphone heard, nothing added.',
    },
    {
      id: 'gerald', name: 'Gerald', title: 'Goose, honker', rate: 1.55, tail: 0.1,
      honk: {freq: 1150, q: 2.2, gain: 11}, highpass: 320, drive: 3,
      blurb: 'Pitched up a fifth and a bit, a nasal peak at 1150 Hz, and a little overdrive. HONK.',
    },
    {
      id: 'bloop', name: 'Bloop', title: 'Gremlin, crunchy', rate: 1.2, tail: 0.1,
      hold: 6, bits: 4, ring: 73, highpass: 180,
      blurb: 'Sample-and-hold to a fifth of the sample rate, squashed to 4 bits, ring-modulated at 73 Hz.',
    },
    {
      id: 'bartholomew', name: 'Sir Bartholomew', title: 'Moth, cathedral', rate: 0.72, tail: 3.4,
      reverb: {seconds: 3.2, decay: 2.6, wet: 0.6, dry: 0.55, seed: 1897}, lowshelf: {freq: 220, gain: 6}, lowpass: 3600,
      blurb: 'Slowed to 72%, warmed, and sent into a 3.2-second cathedral built from decaying noise.',
    },
    {
      id: 'chorus', name: 'The Moth Chorus', title: 'Five moths, one lamp', rate: 1.18, tail: 0.25,
      moths: [
        {cents: -31, delay: 0.000, pan: -0.8, gain: 0.55},
        {cents: -12, delay: 0.023, pan: -0.4, gain: 0.6},
        {cents: 0, delay: 0.041, pan: 0, gain: 0.65},
        {cents: 14, delay: 0.057, pan: 0.4, gain: 0.6},
        {cents: 702, delay: 0.071, pan: 0.8, gain: 0.35}, // Dusty, a fifth up, always early to the lamp and late to the beat
      ],
      flutter: {rate: 9, depth: 0.35},
      blurb: 'Five detuned copies, staggered by a few milliseconds and spread across the room, wings flapping at 9 Hz.',
    },
  ];
  const voice = id => VOICES.find(v => v.id === id);

  /** playbackRate for a moth in the chorus (cents relative to the voice's own rate). */
  const centsToRate = (base, cents) => base * Math.pow(2, cents / 1200);

  /** The slowest playback rate in the voice decides how long it lasts. */
  function slowestRate(v) {
    if (v.moths) return Math.min(...v.moths.map(m => centsToRate(v.rate, m.cents)));
    return v.rate;
  }
  /** Seconds of audio a voice produces from a clip of `duration` seconds. */
  function renderSeconds(duration, v) {
    const delay = v.moths ? Math.max(...v.moths.map(m => m.delay)) : 0;
    return duration / slowestRate(v) + delay + v.tail;
  }

  /* ------------------------------------------------------------ crunch and curves */
  /** Bloop's sample-and-hold: every `hold` samples repeat the first of the group. */
  function sampleAndHold(samples, hold) {
    const out = new Float32Array(samples.length);
    const h = Math.max(1, hold | 0);
    for (let i = 0; i < samples.length; i += h) {
      const s = samples[i];
      for (let j = i; j < i + h && j < samples.length; j++) out[j] = s;
    }
    return out;
  }
  /** Quantize a value in [-1, 1] to 2^bits levels (mid-tread, so silence stays silent). */
  function quantize(x, bits) {
    const steps = Math.pow(2, bits - 1);
    return Math.max(-1, Math.min(1, Math.round(x * steps) / steps));
  }
  /** A WaveShaper curve that does the quantizing (staircase). */
  function bitcrushCurve(bits, n = 4096) {
    const c = new Float32Array(n);
    for (let i = 0; i < n; i++) c[i] = quantize((i / (n - 1)) * 2 - 1, bits);
    return c;
  }
  /** A gentle tanh overdrive curve, normalised so ±1 still maps to ±1. */
  function driveCurve(amount, n = 2048) {
    const c = new Float32Array(n), k = Math.tanh(amount);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(amount * x) / k; }
    return c;
  }

  /* ------------------------------------------------------------ the cathedral */
  /** mulberry32: a tiny seeded PRNG, so the cathedral sounds the same every visit. */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /** A stereo impulse response: noise under an exponential-ish decay, with a few early reflections. */
  function impulse(sampleRate, seconds, decay, seed = 1, channels = 2) {
    const len = Math.max(1, Math.round(sampleRate * seconds));
    const out = [];
    for (let ch = 0; ch < channels; ch++) {
      const r = rng(seed + ch * 7919), d = new Float32Array(len);
      for (let i = 0; i < len; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / len, decay);
      // early reflections off the stone pillars
      for (const [t, g] of [[0.011, 0.7], [0.019, 0.5], [0.031, 0.42], [0.047, 0.3]]) {
        const k = Math.round((t + ch * 0.003) * sampleRate);
        if (k < len) d[k] += g * (ch ? -1 : 1);
      }
      out.push(d);
    }
    return out;
  }

  /* ------------------------------------------------------------ levels and pictures */
  function rms(samples) {
    let s = 0;
    for (let i = 0; i < samples.length; i++) s += samples[i] * samples[i];
    return samples.length ? Math.sqrt(s / samples.length) : 0;
  }
  const toDb = x => (x > 0 ? 20 * Math.log10(x) : -Infinity);
  /** 0..1 for the level meter: -60 dB is empty, 0 dB is full. */
  const meterFraction = samples => Math.max(0, Math.min(1, (toDb(rms(samples)) + 60) / 60));
  function peak(channels) {
    let p = 0;
    for (const ch of channels) for (let i = 0; i < ch.length; i++) { const a = Math.abs(ch[i]); if (a > p) p = a; }
    return p;
  }
  /** Gain that brings the loudest sample to `target` (quiet mics get a boost, but never more than 20x). */
  function normalizeGain(channels, target = 0.85) {
    const p = peak(channels);
    return p > 1e-4 ? Math.min(20, target / p) : 1;
  }
  /** Min/max pairs for drawing a waveform `n` columns wide. */
  function peaks(samples, n) {
    const out = [], per = samples.length / n;
    for (let c = 0; c < n; c++) {
      let lo = 0, hi = 0;
      const a = Math.floor(c * per), b = Math.max(a + 1, Math.floor((c + 1) * per));
      for (let i = a; i < b && i < samples.length; i++) { if (samples[i] < lo) lo = samples[i]; if (samples[i] > hi) hi = samples[i]; }
      out.push([lo, hi]);
    }
    return out;
  }
  /** "4.2" for the big countdown. Never negative, never more than MAX_SECONDS. */
  const countdown = msLeft => (Math.max(0, Math.min(MAX_SECONDS * 1000, msLeft)) / 1000).toFixed(1);

  /* ------------------------------------------------------------ recorder plumbing */
  const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/mpeg'];
  /** The first container the browser can record, or '' to let it choose. */
  function pickMime(isTypeSupported) {
    if (typeof isTypeSupported !== 'function') return '';
    return MIME_CANDIDATES.find(t => { try { return isTypeSupported(t); } catch { return false; } }) || '';
  }
  /** Why the curtain stayed shut, in plain words. */
  function micProblem(err) {
    const name = err && err.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') return {kind: 'denied', text: 'Permission denied. The curtain stays shut, and that is fine: the booth has a sample voice.'};
    if (name === 'NotFoundError' || name === 'OverconstrainedError') return {kind: 'nomic', text: 'No microphone found. Borrow the sample voice instead.'};
    if (name === 'NotReadableError' || name === 'AbortError') return {kind: 'busy', text: 'The microphone is busy elsewhere. Try again, or use the sample voice.'};
    return {kind: 'other', text: 'The microphone would not cooperate (' + (name || 'unknown') + '). The sample voice still works.'};
  }
  /** What the booth can do in this browser. */
  function capabilities(win) {
    const md = win && win.navigator && win.navigator.mediaDevices;
    return {
      mic: !!(md && typeof md.getUserMedia === 'function'),
      recorder: typeof (win && win.MediaRecorder) === 'function',
      audio: typeof (win && (win.AudioContext || win.webkitAudioContext)) === 'function',
      offline: typeof (win && win.OfflineAudioContext) === 'function',
    };
  }

  /* ------------------------------------------------------------ the sample "hello" */
  // A formant-synth "hello": a sawtooth "glottis" through three band-pass "vocal tract" filters,
  // with a puff of noise for the h. Times in seconds; formants F1/F2/F3 in Hz (adult vowel averages).
  const HELLO = {
    duration: 1.05,
    pitch: [[0, 150], [0.18, 172], [0.42, 190], [0.62, 160], [0.95, 118]],
    formants: [ // t, F1, F2, F3
      [0.00, 520, 1850, 2500], // h, shaped like the vowel after it
      [0.16, 530, 1840, 2480], // e
      [0.30, 420, 1500, 2600],
      [0.40, 360, 1100, 2700], // l
      [0.53, 570, 840, 2410],  // o
      [0.80, 450, 760, 2400],  // ʊ
      [1.00, 400, 700, 2400],
    ],
    voicing: [[0, 0], [0.10, 0], [0.17, 1], [0.36, 0.55], [0.46, 0.6], [0.56, 1], [0.84, 0.8], [0.98, 0]],
    breath: [[0, 0], [0.02, 0.5], [0.11, 0.45], [0.18, 0], [1.05, 0]],
    gains: [1, 0.55, 0.25], // F1 loudest
  };

  /* ------------------------------------------------------------ WAV */
  /** 16-bit PCM WAV from one Float32Array per channel. Returns a Uint8Array. */
  function encodeWav(channels, sampleRate) {
    const nCh = channels.length, frames = nCh ? channels[0].length : 0;
    const dataBytes = frames * nCh * 2;
    const buf = new ArrayBuffer(44 + dataBytes), v = new DataView(buf);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + dataBytes, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nCh, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * nCh * 2, true);
    v.setUint16(32, nCh * 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, dataBytes, true);
    let o = 44;
    for (let i = 0; i < frames; i++) {
      for (let c = 0; c < nCh; c++) {
        let s = channels[c][i];
        s = s !== s ? 0 : Math.max(-1, Math.min(1, s)); // NaN becomes silence
        v.setInt16(o, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7FFF), true);
        o += 2;
      }
    }
    return new Uint8Array(buf);
  }
  /** Read a WAV back (for the tests, and for the booth's own sanity check). */
  function parseWav(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const str = (o, n) => String.fromCharCode(...bytes.subarray(o, o + n));
    if (str(0, 4) !== 'RIFF' || str(8, 4) !== 'WAVE') throw new Error('not a WAV');
    const channels = v.getUint16(22, true), sampleRate = v.getUint32(24, true), bits = v.getUint16(34, true);
    const dataBytes = v.getUint32(40, true), frames = dataBytes / (channels * 2);
    const data = Array.from({length: channels}, () => new Float32Array(frames));
    for (let i = 0, o = 44; i < frames; i++) for (let c = 0; c < channels; c++, o += 2) {
      const s = v.getInt16(o, true); data[c][i] = s < 0 ? s / 0x8000 : s / 0x7FFF;
    }
    return {channels, sampleRate, bits, frames, riffSize: v.getUint32(4, true), byteRate: v.getUint32(28, true), data};
  }
  const wavName = (voiceId, date = new Date()) =>
    'impression-' + voiceId + '-' + date.toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.wav';

  return {
    MAX_SECONDS, VOICES, voice, centsToRate, slowestRate, renderSeconds,
    sampleAndHold, quantize, bitcrushCurve, driveCurve, rng, impulse,
    rms, toDb, meterFraction, peak, normalizeGain, peaks, countdown,
    MIME_CANDIDATES, pickMime, micProblem, capabilities, HELLO, encodeWav, parseWav, wavName,
  };
});

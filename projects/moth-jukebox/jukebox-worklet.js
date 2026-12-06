// The Moth Jukebox's AudioWorkletProcessor: a choir of moths.
// The Moth Synth's 612-byte wasm is one voice (one oscillator, one set of globals), so polyphony here means
// many separate instances of the very same module, each with its own memory, mixed together on the audio thread.
// Notes arrive from the main thread ahead of time with an `at` in AudioContext seconds, and start on the block
// that contains that moment (a block is 128 frames, under 3 ms).
const TONE_VOICES = 12, DRUM_VOICES = 3, MIX = 0.32;

class JukeboxProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.voices = []; this.drums = []; this.queue = []; this.bend = new Float32Array(16).fill(1);
    this.flutter = 0.15; this.blocks = 0; this.peak = 0; this.notesStarted = 0; this.bonks = 0; this.ok = false;
    try {
      const mod = new WebAssembly.Module(options.processorOptions.wasm);
      const make = seed => { const x = new WebAssembly.Instance(mod, {}).exports; x.seed(seed); return x; };
      for (let i = 0; i < TONE_VOICES; i++) this.voices.push({ x: make(0x6d6f7468 + i * 2), id: null, ch: -1, freq: 440, wave: 0, amp: 0, on: 0, off: -1 });
      for (let i = 0; i < DRUM_VOICES; i++) this.drums.push({ x: make(0x626f6e6b + i * 2), gain: 0, at: -1 });
      this.drumNext = 0;
      this.ok = true;
      this.port.postMessage({ type: 'ready', voices: TONE_VOICES, drums: DRUM_VOICES, exports: Object.keys(this.voices[0].x), sampleRate });
    } catch (e) {
      this.port.postMessage({ type: 'error', message: String(e && e.message || e) });
    }
    this.port.onmessage = ({ data: m }) => {
      if (!this.ok) return;
      if (m.type === 'events') { for (const e of m.list) this.queue.push(e); this.queue.sort((a, b) => a.at - b.at); }
      else if (m.type === 'now') this.apply(m.event);          // live notes from a MIDI keyboard: no waiting
      else if (m.type === 'panic') { this.queue.length = 0; for (const v of this.voices) this.release(v); this.bend.fill(1); }
      else if (m.type === 'chanOff') { this.queue = this.queue.filter(e => e.ch !== m.ch); for (const v of this.voices) if (v.ch === m.ch) this.release(v); }
      else if (m.type === 'flutter') this.flutter = +m.flutter;
    };
  }
  release(v) { if (v.amp > 0) { v.amp = 0; v.off = currentTime; } }
  apply(e) {
    if (e.k === 'on') {
      // a free moth, else the one that has been quiet longest, else the oldest singer
      let v = this.voices.find(v => v.id === null && currentTime - v.off > 0.05 && v.amp === 0);
      if (!v) v = this.voices.filter(v => v.amp === 0).sort((a, b) => a.off - b.off)[0];
      if (!v) v = this.voices.slice().sort((a, b) => a.on - b.on)[0];
      Object.assign(v, { id: e.id, ch: e.ch, freq: e.freq, wave: e.wave, amp: Math.min(1, e.amp), on: currentTime });
      this.notesStarted++;
    } else if (e.k === 'off') {
      for (const v of this.voices) if (v.id === e.id) { this.release(v); v.id = null; }
    } else if (e.k === 'bonk') {
      const d = this.drums[this.drumNext++ % this.drums.length];
      d.gain = Math.min(1, e.amp); d.at = currentTime; d.x.bonk(); this.bonks++;
    } else if (e.k === 'bend') {
      this.bend[e.ch] = 2 ** (e.semis / 12);
    }
  }
  process(inputs, outputs) {
    const out = outputs[0], n = out[0].length;
    if (!this.ok) return true;
    const horizon = currentTime + n / sampleRate;
    while (this.queue.length && this.queue[0].at < horizon) this.apply(this.queue.shift());
    const mix = new Float32Array(n);
    const inv = 1 / sampleRate;
    let active = 0;
    for (const v of this.voices) {
      if (v.amp === 0 && currentTime - v.off > 0.1) continue; // fully faded: let this moth rest
      active += v.amp > 0;
      v.x.render(0, n, v.freq * this.bend[v.ch], v.wave, v.amp, this.flutter, inv);
      const buf = new Float32Array(v.x.memory.buffer, 0, n);
      for (let i = 0; i < n; i++) mix[i] += buf[i] * MIX;
    }
    for (const d of this.drums) {
      if (currentTime - d.at > 0.4) continue;
      d.x.render(0, n, 100, 0, 0, 0, inv); // amp 0: only the lamp bonk is heard
      const buf = new Float32Array(d.x.memory.buffer, 0, n);
      for (let i = 0; i < n; i++) mix[i] += buf[i] * d.gain * 0.6;
    }
    for (let i = 0; i < n; i++) {
      const s = mix[i] > 1 ? 1 : mix[i] < -1 ? -1 : mix[i];
      mix[i] = s;
      const a = s < 0 ? -s : s; if (a > this.peak) this.peak = a;
    }
    for (const ch of out) ch.set(mix);
    if (++this.blocks % 16 === 0) {
      this.port.postMessage({ type: 'tick', blocks: this.blocks, peak: this.peak, active, started: this.notesStarted, bonks: this.bonks,
        chans: [...new Set(this.voices.filter(v => v.amp > 0).map(v => v.ch))] });
      this.peak = 0;
    }
    return true;
  }
}
registerProcessor('moth-jukebox', JukeboxProcessor);

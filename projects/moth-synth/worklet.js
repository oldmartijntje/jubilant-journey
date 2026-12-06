// The Moth Synth's AudioWorkletProcessor: it runs on the audio thread, instantiates the hand-assembled
// moth.wasm (sent over as bytes from the main thread) and asks it for every 128-frame block.
class MothProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.freq = 261.63; this.amp = 0; this.wave = 1; this.flutter = 0.3;
    this.blocks = 0; this.peak = 0; this.x = null;
    try {
      const bytes = options.processorOptions.wasm;
      // the module is tiny, so the synchronous constructors are fine here (and work in every worklet scope)
      this.x = new WebAssembly.Instance(new WebAssembly.Module(bytes), {}).exports;
      this.port.postMessage({ type: 'ready', exports: Object.keys(this.x), bytes: bytes.byteLength, sampleRate });
    } catch (e) {
      this.port.postMessage({ type: 'error', message: String(e && e.message || e) });
    }
    this.port.onmessage = ({ data: m }) => {
      if (!this.x) return;
      if (m.type === 'note') { this.freq = m.freq; this.amp = 1; }
      else if (m.type === 'off') this.amp = 0;
      else if (m.type === 'wave') this.wave = m.wave | 0;
      else if (m.type === 'flutter') this.flutter = +m.flutter;
      else if (m.type === 'bonk') this.x.bonk();
      else if (m.type === 'seed') this.x.seed(m.seed | 0);
    };
  }
  process(inputs, outputs) {
    if (!this.x) return true;
    const out = outputs[0], n = out[0].length;
    this.x.render(0, n, this.freq, this.wave, this.amp, this.flutter, 1 / sampleRate);
    const block = new Float32Array(this.x.memory.buffer, 0, n);
    for (const ch of out) ch.set(block);
    for (let i = 0; i < n; i++) { const a = Math.abs(block[i]); if (a > this.peak) this.peak = a; }
    if (++this.blocks % 32 === 0) {
      this.port.postMessage({ type: 'tick', blocks: this.blocks, peak: this.peak });
      this.peak = 0;
    }
    return true;
  }
}
registerProcessor('moth-synth', MothProcessor);

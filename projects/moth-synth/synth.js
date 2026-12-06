// The Moth Synth page: wakes the AudioWorklet on the first click, plays notes, and explains every byte.
import { assemble } from './assemble.mjs';

const $ = id => document.getElementById(id);
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const KEYS = ['a', 'w', 's', 'e', 'd', 'f', 't', 'g', 'y', 'h', 'u', 'j', 'k']; // C to C, like every tracker
const freqOf = (semi, octave) => 440 * 2 ** ((octave - 4) + (semi - 9) / 12);

const engine = {
  wasm: typeof WebAssembly === 'object' && typeof WebAssembly.Module === 'function',
  worklet: typeof AudioWorkletNode === 'function' && typeof (window.AudioContext || window.webkitAudioContext) === 'function',
};
const state = {
  wave: 1, flutter: 0.3, octave: 4, volume: 0.05, muted: false, semi: 0, held: null,
  awake: false, ready: false, ticks: 0, blocks: 0, peak: 0, bonks: 0, error: null,
};
let bytes = null, ctx = null, node = null, gain = null, preview = null;
window.__moth = { engine, state, notes: null, get bytes() { return bytes; }, get gain() { return gain ? gain.gain.value : null; } };

// ---------- the bytes ----------
const mod = assemble();
try {
  const r = await fetch('moth.wasm');
  if (!r.ok) throw new Error(r.status);
  bytes = new Uint8Array(await r.arrayBuffer());
  const same = bytes.length === mod.bytes.length && bytes.every((b, i) => b === mod.bytes[i]);
  $('honesty').textContent = same
    ? `moth.wasm is ${bytes.length} bytes, and it matches what assemble.mjs writes, byte for byte.`
    : `Odd: moth.wasm (${bytes.length} bytes) differs from what assemble.mjs writes (${mod.bytes.length}). Run node assemble.mjs again. Using the fresh bytes.`;
  if (!same) bytes = mod.bytes;
} catch {
  bytes = mod.bytes;
  $('honesty').textContent = `Could not fetch moth.wasm, so these ${bytes.length} bytes come straight from assemble.mjs, assembled just now in your browser.`;
}
$('byte-count').textContent = bytes.length;
window.__moth.notes = mod.notes;
drawBytes(mod);

// ---------- kind words for the missing engines ----------
const notice = $('notice');
if (!engine.wasm) {
  notice.hidden = false;
  notice.textContent = 'This browser has no WebAssembly, so the moth cannot sing. Its bytes are below anyway; they are very nice bytes.';
  $('wake').disabled = true;
  $('status').textContent = 'The moth is a moth-shaped silence here (no WebAssembly).';
} else {
  preview = new WebAssembly.Instance(new WebAssembly.Module(bytes), {}).exports;
  if (!engine.worklet) {
    notice.hidden = false;
    notice.textContent = 'This browser has no AudioWorklet, so the moth sings silently: the waveform below is still computed by the wasm, here on the main thread.';
    $('wake').disabled = true;
    $('status').textContent = 'Silent mode: play keys to see the waveform.';
  }
}

// ---------- waking up (only ever after a click or a key) ----------
async function wake() {
  if (state.awake || !engine.wasm || !engine.worklet) return state.awake;
  state.awake = true;
  $('status').textContent = 'The moth is waking up…';
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    await ctx.audioWorklet.addModule('worklet.js');
    node = new AudioWorkletNode(ctx, 'moth-synth', {
      numberOfInputs: 0, outputChannelCount: [2],
      processorOptions: { wasm: bytes.slice().buffer },
    });
    gain = new GainNode(ctx, { gain: 0 });
    node.connect(gain).connect(ctx.destination);
    setGain();
    node.port.onmessage = ({ data: m }) => {
      if (m.type === 'ready') { state.ready = true; state.exports = m.exports; $('status').textContent = `Awake. The wasm is singing on the audio thread at ${m.sampleRate} Hz. Keys: A W S E D F T G Y H U J K.`; }
      else if (m.type === 'tick') { state.ticks++; state.blocks = m.blocks; state.peak = m.peak; }
      else if (m.type === 'error') { state.error = m.message; $('status').textContent = 'The moth bonked into something: ' + m.message; }
    };
    send({ type: 'wave', wave: state.wave }); send({ type: 'flutter', flutter: state.flutter });
    if (state.held !== null) send({ type: 'note', freq: freqOf(state.held, state.octave) }); // the note that woke us
    if (ctx.state === 'suspended') await ctx.resume();
    $('wake').textContent = 'The moth is awake';
    $('wake').disabled = true;
  } catch (e) {
    state.error = String(e && e.message || e);
    $('status').textContent = 'The moth could not wake: ' + state.error;
  }
  return state.awake;
}
const send = m => { if (node) node.port.postMessage(m); };
function setGain() {
  if (!gain) return;
  gain.gain.setTargetAtTime(state.muted ? 0 : state.volume, ctx.currentTime, 0.02);
}

// ---------- playing ----------
function noteOn(semi) {
  void wake();
  state.semi = semi; state.held = semi;
  send({ type: 'note', freq: freqOf(semi, state.octave) });
  for (const k of document.querySelectorAll('.key')) k.classList.toggle('down', +k.dataset.semi === semi);
  showNote(); drawScope();
}
function noteOff(semi) {
  if (state.held !== semi) return;
  state.held = null;
  send({ type: 'off' });
  for (const k of document.querySelectorAll('.key')) k.classList.remove('down');
}
function bonk() {
  void wake();
  send({ type: 'bonk' });
  $('bonks').textContent = ++state.bonks;
  drawScope(true);
}
function showNote() {
  const octave = state.octave + Math.floor(state.semi / 12);
  $('note-name').textContent = NAMES[state.semi % 12] + octave;
  $('note-hz').textContent = freqOf(state.semi, state.octave).toFixed(1);
}

// keyboard on screen
const kb = $('keyboard');
KEYS.forEach((key, semi) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'key ' + ([1, 3, 6, 8, 10].includes(semi % 12) ? 'black' : 'white');
  b.dataset.semi = semi;
  b.setAttribute('aria-label', NAMES[semi % 12] + (semi >= 12 ? ' (high)' : '') + ', key ' + key.toUpperCase());
  b.innerHTML = `<kbd>${key.toUpperCase()}</kbd>`;
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); noteOn(semi); });
  b.addEventListener('pointerup', () => noteOff(semi));
  b.addEventListener('pointercancel', () => noteOff(semi));
  b.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); noteOn(semi); } });
  b.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') noteOff(semi); });
  kb.append(b);
});

// computer keys
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const k = e.key.toLowerCase();
  const semi = KEYS.indexOf(k);
  if (semi >= 0) { noteOn(semi); return; }
  if (k >= '1' && k <= '4') { setWave(+k - 1); return; }
  if (k === 'z' || k === 'x') { setOctave(state.octave + (k === 'z' ? -1 : 1)); return; }
  if (k === 'b') bonk();
  else if (k === 'm') toggleMute();
});
addEventListener('keyup', e => { const semi = KEYS.indexOf(e.key.toLowerCase()); if (semi >= 0) noteOff(semi); });
addEventListener('blur', () => { if (state.held !== null) noteOff(state.held); });

// knobs
function setWave(w) {
  state.wave = w;
  document.querySelector(`input[name=wave][value="${w}"]`).checked = true;
  send({ type: 'wave', wave: w }); drawScope();
}
function setOctave(o) {
  state.octave = Math.max(2, Math.min(6, o));
  $('octave').value = state.octave; $('octave-out').textContent = state.octave;
  if (state.held !== null) send({ type: 'note', freq: freqOf(state.held, state.octave) });
  showNote(); drawScope();
}
function toggleMute() {
  state.muted = !state.muted;
  $('mute').setAttribute('aria-pressed', state.muted);
  $('mute').firstChild.textContent = state.muted ? 'Unmute ' : 'Mute ';
  setGain();
}
for (const r of document.querySelectorAll('input[name=wave]')) r.addEventListener('change', () => setWave(+r.value));
$('flutter').addEventListener('input', e => {
  state.flutter = +e.target.value; $('flutter-out').textContent = Math.round(state.flutter * 100) + '%';
  send({ type: 'flutter', flutter: state.flutter }); drawScope();
});
$('octave').addEventListener('input', e => setOctave(+e.target.value));
$('volume').addEventListener('input', e => {
  state.volume = Math.min(0.25, +e.target.value); $('volume-out').textContent = Math.round(state.volume / 0.25 * 100) + '%';
  setGain();
});
$('mute').addEventListener('click', toggleMute);
$('bonk').addEventListener('click', bonk);
$('wake').addEventListener('click', wake);

// ---------- the silent scope: the same wasm, on the main thread ----------
function drawScope(withBonk) {
  const cv = $('scope'), g = cv.getContext('2d');
  const w = cv.width, h = cv.height;
  g.clearRect(0, 0, w, h);
  g.strokeStyle = 'rgba(217,180,90,.25)'; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  if (!preview) return;
  const rate = 44100, warm = 3072, n = 1024;
  preview.seed(0x6d6f7468);
  preview.render(0, warm, freqOf(state.semi, state.octave), state.wave, 1, state.flutter, 1 / rate); // let the level glide up
  if (withBonk) preview.bonk();
  preview.render(0, n, freqOf(state.semi, state.octave), state.wave, 1, state.flutter, 1 / rate);
  const buf = new Float32Array(preview.memory.buffer, 0, n);
  g.strokeStyle = '#ffd98a'; g.lineWidth = 2; g.beginPath();
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * w, y = h / 2 - buf[i] * h * 0.45; i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke();
  window.__moth.scope = { min: Math.min(...buf), max: Math.max(...buf) };
}
showNote(); drawScope();

// ---------- the annotated bytes ----------
function drawBytes({ notes }) {
  const hexBox = $('hex'), list = $('listing');
  const hx = b => b.toString(16).padStart(2, '0');
  const frag = document.createDocumentFragment(), lf = document.createDocumentFragment();
  let sec = null, ol = null;
  notes.forEach((n, ni) => {
    if (n.section !== sec) {
      sec = n.section;
      const h = document.createElement('h3'); h.textContent = sec === 'header' ? 'Header' : `Section: ${sec}`;
      ol = document.createElement('ol'); lf.append(h, ol);
    }
    const li = document.createElement('li');
    li.id = 'n' + ni; li.dataset.note = ni; li.className = 'k-' + n.kind;
    const off = document.createElement('code'); off.className = 'off'; off.textContent = n.at.toString(16).padStart(4, '0');
    const by = document.createElement('code'); by.className = 'by'; by.textContent = [...bytes.slice(n.at, n.at + n.len)].map(hx).join(' ');
    const tx = document.createElement('span'); tx.className = 'tx'; tx.style.paddingLeft = (n.depth || 0) * 1.1 + 'em'; tx.textContent = n.text;
    li.append(off, by, tx);
    if (n.why) { const why = document.createElement('span'); why.className = 'why'; why.textContent = n.why; li.prepend(why); }
    ol.append(li);
    for (let i = 0; i < n.len; i++) {
      const s = document.createElement('span');
      s.className = 'b k-' + n.kind; s.dataset.note = ni; s.dataset.i = n.at + i; s.textContent = hx(bytes[n.at + i]);
      s.title = `0x${(n.at + i).toString(16)}: ${n.text}`;
      frag.append(s);
    }
  });
  hexBox.append(frag); list.append(lf);
  const pick = ni => {
    for (const el of document.querySelectorAll('.lit')) el.classList.remove('lit');
    for (const el of document.querySelectorAll(`[data-note="${ni}"]`)) el.classList.add('lit');
    const n = notes[ni];
    $('pick').textContent = `0x${n.at.toString(16).padStart(4, '0')} (${n.section}): ${n.text}${n.why ? '. ' + n.why : ''}`;
  };
  hexBox.addEventListener('pointerover', e => { const ni = e.target.dataset && e.target.dataset.note; if (ni) pick(ni); });
  hexBox.addEventListener('click', e => {
    const ni = e.target.dataset && e.target.dataset.note; if (!ni) return;
    pick(ni); const row = $('n' + ni); list.scrollTop = row.offsetTop - list.offsetTop - list.clientHeight / 2;
  });
  list.addEventListener('pointerover', e => { const li = e.target.closest('li'); if (li) pick(li.dataset.note); });
}

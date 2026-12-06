// The Moth Jukebox: reads .mid records with midi.mjs and plays them through a choir of moth.wasm instances.
// Nothing makes a sound until a click (or a key). The master gain starts at 0.05.
import { parseMidi, buildSong, freqOf, pitchName, VOICES, DRUMS, NeedleSkip } from './midi.mjs';

const $ = id => document.getElementById(id);
const RECORDS = [
  { file: 'porch-light.mid', title: 'Porch Light', blurb: 'ding, dong, bedtime', hue: 42 },
  { file: 'bloops-lullaby.mid', title: "Bloop's Lullaby", blurb: '6/8, one last semicolon', hue: 265 },
  { file: 'lamp-bonk-waltz.mid', title: 'Lamp Bonk Waltz', blurb: '3/4, with injuries', hue: 340 },
  { file: 'bin-day-march.mid', title: 'Bin Day March', blurb: 'format 1, five tracks, one goose', hue: 160 },
];
const TRACKS = '../midi-forge/tracks/', WASM = '../moth-synth/moth.wasm';
const LOOKAHEAD = 0.15, VIEW = 8, NEEDLE = 0.22, MAX_BYTES = 2 * 1024 * 1024;
const CH_COLOURS = ['#ffd98a', '#ff7eb6', '#7ee0d2', '#b9a4ff', '#ffa86b', '#9be37a', '#7fb6ff', '#ff6b6b',
  '#e6e6a0', '#c8c8c8', '#f2a6ff', '#6be3ff', '#ffcf6b', '#a0ffa0', '#ffb3b3', '#d0b0ff'];

const engine = {
  wasm: typeof WebAssembly === 'object' && typeof WebAssembly.Module === 'function',
  worklet: typeof AudioWorkletNode === 'function' && typeof (window.AudioContext || window.webkitAudioContext) === 'function',
  webmidi: typeof navigator.requestMIDIAccess === 'function',
};
const state = {
  volume: 0.05, muted: false, rate: 1, awake: false, ready: false, error: null,
  playing: false, record: null, ticks: 0, blocks: 0, peak: 0, active: 0, started: 0, bonks: 0, chans: [],
  basePos: 0, baseCtx: 0, cursor: 0, bendCursor: 0, drawnPos: -1, draws: 0, sent: 0, skipped: null,
  midi: { asked: 0, inputs: [], outputs: [], live: 0, out: null, outSent: 0 }, liveVoice: 1,
};
let bytes = null, ctx = null, node = null, gain = null, song = null, timer = null, access = null, noteId = 0;
const muted = new Set();
window.__jukebox = { engine, state, get song() { return song; }, get gain() { return gain ? gain.gain.value : null; }, pos: () => pos() };

// ---------- the voice: borrowed, read-only, from the Moth Synth ----------
try {
  const r = await fetch(WASM);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  bytes = new Uint8Array(await r.arrayBuffer());
} catch (e) {
  state.error = 'could not fetch the moth (' + (e.message || e) + ')';
}
const notice = $('notice');
const kind = msg => { notice.hidden = false; notice.textContent = msg; };
if (!engine.wasm) kind('This browser has no WebAssembly, so the moths cannot sing. The records still play silently on the piano roll.');
else if (!engine.worklet) kind('This browser has no AudioWorklet, so the moths cannot sing here. The records still play silently on the piano roll.');
else if (!bytes) kind('The jukebox could not find its moth (../moth-synth/moth.wasm). The records still play silently on the piano roll.');
const canSing = () => engine.wasm && engine.worklet && !!bytes;

// ---------- waking up (only after a click or a key) ----------
let waking = null;
function wake() {
  if (!canSing()) return Promise.resolve(false);
  return waking || (waking = doWake());
}
async function doWake() {
  state.awake = true;
  status('The moths are waking up…');
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    await ctx.audioWorklet.addModule('jukebox-worklet.js');
    node = new AudioWorkletNode(ctx, 'moth-jukebox', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { wasm: bytes.slice().buffer } });
    gain = new GainNode(ctx, { gain: 0 });
    node.connect(gain).connect(ctx.destination);
    const ready = new Promise(ok => {
      node.port.onmessage = ({ data: m }) => {
        if (m.type === 'ready') { state.ready = true; state.voices = m.voices; state.exports = m.exports; status(`Awake: ${m.voices} moths and ${m.drums} lamps, singing on the audio thread at ${m.sampleRate} Hz.`); ok(); }
        else if (m.type === 'tick') Object.assign(state, { ticks: state.ticks + 1, blocks: m.blocks, peak: m.peak, active: m.active, started: m.started, bonks: m.bonks, chans: m.chans });
        else if (m.type === 'error') { state.error = m.message; status('A moth bonked into something: ' + m.message); ok(); }
      };
    });
    setGain();
    if (ctx.state === 'suspended') await ctx.resume();
    await ready;
  } catch (e) {
    state.error = String(e && e.message || e);
    status('The moths could not wake: ' + state.error);
  }
  return state.ready;
}
const post = m => { if (node) node.port.postMessage(m); };
function setGain() {
  if (!gain) return;
  gain.gain.setTargetAtTime(state.muted ? 0 : Math.min(0.25, state.volume), ctx.currentTime, 0.02);
}
const status = s => { $('status').textContent = s; };
const now = () => ctx ? ctx.currentTime : performance.now() / 1000;

// ---------- records ----------
const recBox = $('records');
for (const r of RECORDS) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'record'; b.dataset.file = r.file; b.style.setProperty('--hue', r.hue);
  b.innerHTML = `<span class="disc" aria-hidden="true"><span class="label"></span></span><span class="rt"></span><span class="rb"></span>`;
  b.querySelector('.rt').textContent = r.title; b.querySelector('.rb').textContent = r.blurb;
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => pick(r));
  recBox.append(b);
}

async function pick(r) {
  stop();
  void wake();
  try {
    const res = await fetch(TRACKS + r.file);
    if (!res.ok) throw new NeedleSkip(`the record ${r.file} is missing from the shelf (HTTP ${res.status})`);
    load(new Uint8Array(await res.arrayBuffer()), r.title, r.file);
    await play();
  } catch (e) { skip(e); }
}

function load(data, title, file) {
  const mf = parseMidi(data); // throws NeedleSkip on nonsense
  const s = buildSong(mf, title);
  if (!s.notes.length) throw new NeedleSkip('the record is a real MIDI file, but it has no notes on it: a very quiet record');
  song = s; song.title = title; state.record = file; state.skipped = null;
  state.basePos = 0; state.cursor = 0; state.bendCursor = 0;
  for (const b of recBox.children) b.setAttribute('aria-pressed', String(b.dataset.file === file));
  muted.clear();
  $('needle').textContent = '';
  $('now-title').textContent = title;
  const tempoTxt = s.tempos.length > 1 ? `${Math.round(s.bpm)} BPM to start (${s.tempos.length} tempo changes)` : `${Math.round(s.bpm)} BPM`;
  $('now-info').textContent = `Format ${s.format}, ${s.tracks} track${s.tracks === 1 ? '' : 's'}, ${s.ppq} ticks per beat, ${tempoTxt}, ${s.notes.length} notes, ${fmt(s.duration)}.`
    + (s.texts.length ? ' “' + s.texts[0] + '”' : '') + (s.format === 2 ? ' (Format 2 holds separate songs; the jukebox plays them all at once, bravely.)' : '');
  $('dur').textContent = fmt(s.duration);
  $('play').disabled = false; $('stop').disabled = false;
  drawChannels();
  draw();
}

function skip(e) {
  const msg = e instanceof NeedleSkip ? e.message : 'something odd happened (' + (e && e.message || e) + ')';
  state.skipped = msg;
  $('needle').textContent = 'The needle skipped: ' + msg + '. Try another record?';
}

// ---------- channels ----------
function drawChannels() {
  const box = $('channels'); box.textContent = '';
  for (const c of song.channels) {
    const row = document.createElement('div');
    row.className = 'chan'; row.dataset.ch = c.ch; row.style.setProperty('--c', CH_COLOURS[c.ch]);
    const label = document.createElement('span'); label.className = 'chan-name';
    const who = song.format === 1 && c.track ? (c.track.startsWith(c.instrument) ? c.track : `${c.instrument} (${c.track})`) : c.instrument;
    label.textContent = `Ch ${c.ch + 1}: ${who} · ${c.notes} notes`;
    const voice = document.createElement('select'); voice.setAttribute('aria-label', `Moth voice for channel ${c.ch + 1}`);
    if (c.voice === 'bonk') { voice.innerHTML = '<option>the lamp bonk</option>'; voice.disabled = true; }
    else {
      VOICES.forEach((v, i) => voice.add(new Option(v, i, false, i === c.voice)));
      voice.addEventListener('change', () => { c.voice = +voice.value; });
    }
    const mute = document.createElement('button'); mute.type = 'button'; mute.className = 'chan-mute';
    mute.setAttribute('aria-pressed', 'false'); mute.textContent = 'Mute';
    mute.setAttribute('aria-label', `Mute channel ${c.ch + 1}`);
    mute.addEventListener('click', () => toggleChannel(c.ch));
    row.append(label, voice, mute);
    box.append(row);
  }
}
function toggleChannel(ch) {
  const on = !muted.has(ch);
  on ? muted.add(ch) : muted.delete(ch);
  const btn = document.querySelector(`.chan[data-ch="${ch}"] .chan-mute`);
  btn.setAttribute('aria-pressed', String(on)); btn.textContent = on ? 'Unmute' : 'Mute';
  btn.closest('.chan').classList.toggle('off', on);
  if (on) { post({ type: 'chanOff', ch }); midiOutChannelOff(ch); }
}

// ---------- playing: a lookahead scheduler on the main thread, sample timing in the worklet ----------
function pos() {
  if (!song) return 0;
  return state.playing ? state.basePos + (now() - state.baseCtx) * state.rate : state.basePos;
}
function rebase(p) {
  state.basePos = p; state.baseCtx = now();
  state.cursor = song.notes.findIndex(n => n.t >= p); if (state.cursor < 0) state.cursor = song.notes.length;
  state.bendCursor = song.bends.findIndex(b => b.t >= p); if (state.bendCursor < 0) state.bendCursor = song.bends.length;
}
async function play() {
  if (!song) return;
  await wake();
  if (state.playing) return;
  if (state.basePos >= song.duration) state.basePos = 0;
  rebase(state.basePos);
  state.playing = true;
  midiOutPrograms();
  $('play').innerHTML = '&#10074;&#10074; Pause';
  status(canSing() && state.ready ? `Playing “${song.title}” on ${song.channels.length} channel${song.channels.length === 1 ? '' : 's'}.` : `Playing “${song.title}” silently (no moths here).`);
  clearInterval(timer);
  timer = setInterval(schedule, 25);
  schedule();
  requestAnimationFrame(frame);
}
function pause() {
  if (!state.playing) return;
  state.basePos = pos(); state.playing = false;
  clearInterval(timer); post({ type: 'panic' }); midiOutPanic();
  $('play').innerHTML = '&#9654; Play';
  status('Paused.');
  draw();
}
function stop() {
  if (!song) return;
  const was = state.playing;
  state.playing = false; clearInterval(timer); post({ type: 'panic' }); midiOutPanic();
  state.basePos = 0; rebase(0);
  $('play').innerHTML = '&#9654; Play';
  if (was) status('Stopped. The needle lifts.');
  draw();
}
function seek(p) {
  if (!song) return;
  p = Math.max(0, Math.min(song.duration, p));
  post({ type: 'panic' }); midiOutPanic();
  if (state.playing) { rebase(p); schedule(); } else { state.basePos = p; rebase(p); draw(); }
}
function schedule() {
  if (!state.playing || !song) return;
  const p = pos(), until = p + LOOKAHEAD * state.rate;
  const at = t => state.baseCtx + (t - state.basePos) / state.rate;
  const list = [];
  for (; state.cursor < song.notes.length && song.notes[state.cursor].t < until; state.cursor++) {
    const n = song.notes[state.cursor];
    if (muted.has(n.ch)) continue;
    const c = song.channels.find(c => c.ch === n.ch);
    const t0 = Math.max(at(n.t), now()), t1 = at(n.t + n.dur);
    if (c.voice === 'bonk') list.push({ k: 'bonk', at: t0, ch: n.ch, amp: n.amp });
    else {
      const id = ++noteId;
      list.push({ k: 'on', at: t0, id, ch: n.ch, freq: freqOf(n.pitch), wave: c.voice, amp: n.amp });
      list.push({ k: 'off', at: t1, id, ch: n.ch });
    }
    midiOutNote(n, t0, t1);
  }
  for (; state.bendCursor < song.bends.length && song.bends[state.bendCursor].t < until; state.bendCursor++) {
    const b = song.bends[state.bendCursor];
    list.push({ k: 'bend', at: Math.max(at(b.t), now()), ch: b.ch, semis: b.semis });
  }
  if (list.length) { post({ type: 'events', list }); state.sent += list.length; }
  if (p > song.duration + 0.4) {
    state.playing = false; clearInterval(timer); state.basePos = song.duration; midiOutPanic();
    $('play').innerHTML = '&#9654; Play';
    status(`“${song.title}” is over. The needle lifts. (Play to hear it again.)`);
    draw();
  }
}
function setRate(r) {
  const p = pos();
  state.rate = r;
  $('tempo-out').textContent = Math.round(r * 100) + '%';
  if (state.playing) { state.basePos = p; state.baseCtx = now(); }
  draw();
}

// ---------- the piano roll ----------
const roll = $('roll'), g = roll.getContext('2d');
function frame() { draw(); if (state.playing) requestAnimationFrame(frame); }
function draw() {
  const w = roll.width, h = roll.height;
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#100d0a'; g.fillRect(0, 0, w, h);
  if (!song) {
    g.fillStyle = '#a99c84'; g.font = 'italic 22px Georgia, serif'; g.textAlign = 'center';
    g.fillText('pick a record, or drop a .mid here', w / 2, h / 2); g.textAlign = 'start';
    return;
  }
  const p = pos(), t0 = p - VIEW * NEEDLE, pxs = w / VIEW;
  const hasDrums = song.channels.some(c => c.ch === DRUMS);
  const drumLane = hasDrums ? 26 : 0;
  const lo = song.low - 2, hi = song.high + 2, rows = hi - lo + 1, rh = (h - drumLane - 8) / rows;
  // octave lines
  g.strokeStyle = 'rgba(217,180,90,.10)'; g.lineWidth = 1;
  for (let k = lo; k <= hi; k++) if (k % 12 === 0) {
    const y = 4 + (hi - k) * rh; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    g.fillStyle = 'rgba(217,180,90,.45)'; g.font = '11px ui-monospace, monospace'; g.fillText(pitchName(k), 4, y - 2);
  }
  // markers
  g.font = 'italic 13px Georgia, serif';
  for (const m of song.markers) {
    const x = (m.t - t0) * pxs; if (x < -200 || x > w) continue;
    g.strokeStyle = 'rgba(255,126,182,.45)'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#ff7eb6'; g.fillText(m.text, x + 4, 14);
  }
  let visible = 0;
  for (const n of song.notes) {
    const x = (n.t - t0) * pxs, nw = Math.max(3, n.dur * pxs);
    if (x > w || x + nw < 0) continue;
    visible++;
    const on = n.t <= p && p < n.t + n.dur;
    const off = muted.has(n.ch);
    g.globalAlpha = off ? 0.18 : on ? 1 : 0.72;
    g.fillStyle = CH_COLOURS[n.ch];
    if (n.ch === DRUMS) { g.beginPath(); g.arc(x + 4, h - drumLane / 2 - 2, on ? 8 : 5, 0, Math.PI * 2); g.fill(); }
    else {
      const y = 4 + (hi - n.pitch) * rh;
      g.fillRect(x, y, nw, Math.max(2, rh - 1));
      if (on) { g.shadowColor = CH_COLOURS[n.ch]; g.shadowBlur = 12; g.fillRect(x, y, nw, Math.max(2, rh - 1)); g.shadowBlur = 0; }
    }
  }
  g.globalAlpha = 1;
  if (hasDrums) { g.fillStyle = 'rgba(217,180,90,.5)'; g.font = '11px ui-monospace, monospace'; g.fillText('lamp', 4, h - drumLane - 2); }
  // the needle
  const nx = VIEW * NEEDLE * pxs;
  g.strokeStyle = '#ffd98a'; g.lineWidth = 2; g.shadowColor = '#ffd98a'; g.shadowBlur = 10;
  g.beginPath(); g.moveTo(nx, 0); g.lineTo(nx, h); g.stroke(); g.shadowBlur = 0;
  $('pos').textContent = fmt(Math.min(p, song.duration));
  const mk = song.markers.filter(m => m.t <= p).pop();
  $('marker').textContent = mk ? mk.text : '';
  state.drawnPos = p; state.draws++; state.visible = visible;
}
roll.addEventListener('click', e => {
  if (!song) return;
  const r = roll.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * VIEW;
  seek(pos() + x - VIEW * NEEDLE);
});
const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

// ---------- buttons, knobs, keys ----------
$('play').addEventListener('click', () => state.playing ? pause() : play());
$('stop').addEventListener('click', stop);
function toggleMute() {
  state.muted = !state.muted;
  $('mute').setAttribute('aria-pressed', String(state.muted));
  $('mute').firstChild.textContent = state.muted ? 'Unmute ' : 'Mute ';
  setGain();
}
$('mute').addEventListener('click', toggleMute);
$('tempo').addEventListener('input', e => setRate(+e.target.value));
$('volume').addEventListener('input', e => {
  state.volume = Math.min(0.25, +e.target.value); $('volume-out').textContent = Math.round(state.volume / 0.25 * 100) + '%';
  setGain();
});
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (e.target.closest && e.target.closest('input, select, textarea')) return;
  if (e.key === 'm' || e.key === 'M') toggleMute();
  else if (e.key === ' ' && song && !e.target.closest?.('button')) { e.preventDefault(); state.playing ? pause() : play(); }
});

// ---------- your own records: drop or choose a .mid ----------
async function readFile(file) {
  stop();
  try {
    if (!file) throw new NeedleSkip('nothing arrived (was that a file?)');
    if (file.size > MAX_BYTES) throw new NeedleSkip(`that record is ${Math.round(file.size / 1024)} KB, which is too heavy for a moth to lift (2 MB at most)`);
    load(new Uint8Array(await file.arrayBuffer()), file.name.replace(/\.midi?$/i, ''), 'drop:' + file.name);
    $('needle').textContent = `“${file.name}” is on the turntable. Press Play.`;
    if (state.ready) await play();
  } catch (e) { skip(e); }
}
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('dragging'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
addEventListener('drop', e => {
  e.preventDefault(); document.body.classList.remove('dragging');
  void readFile(e.dataTransfer && e.dataTransfer.files[0]);
});
$('file').addEventListener('change', e => { void wake(); void readFile(e.target.files[0]); e.target.value = ''; });

// ---------- Web MIDI: a keyboard in, a synth out (only after a click, never sysex) ----------
VOICES.forEach((v, i) => $('live-voice').add(new Option(v, i, false, i === state.liveVoice)));
$('live-voice').addEventListener('change', e => { state.liveVoice = +e.target.value; });
if (!engine.webmidi) {
  $('midi-connect').disabled = true;
  $('midi-status').textContent = 'This browser has no Web MIDI, so no cables today. That is all right: the jukebox plays perfectly well on its own, and the moths do not mind.';
}
$('midi-connect').addEventListener('click', async () => {
  if (!engine.webmidi) return;
  void wake(); // the click wakes the moths too, so a keyboard can play them
  state.midi.asked++;
  $('midi-status').textContent = 'Asking the browser for the MIDI cables…';
  try {
    access = await navigator.requestMIDIAccess({ sysex: false });
  } catch (e) {
    $('midi-status').textContent = 'The browser said no to the MIDI cables (' + (e && e.message || e) + '). The jukebox still plays on its own.';
    return;
  }
  access.onstatechange = () => wire();
  wire();
});
function wire() {
  const ins = [...access.inputs.values()], outs = [...access.outputs.values()];
  state.midi.inputs = ins.map(i => i.name); state.midi.outputs = outs.map(o => o.name);
  for (const i of ins) i.onmidimessage = onMidiIn;
  const sel = $('midi-out'), keep = sel.value;
  sel.textContent = ''; sel.add(new Option('(the moths only)', ''));
  outs.forEach(o => sel.add(new Option(o.name || 'a MIDI output', o.id, false, o.id === keep)));
  sel.disabled = !outs.length;
  const inTxt = ins.length ? `Listening to ${ins.map(i => i.name || 'a keyboard').join(', ')}: play it and a moth sings.` : 'No MIDI keyboard found.';
  const outTxt = outs.length ? ` ${outs.length} output${outs.length === 1 ? '' : 's'} found: pick one to send the record to a real synth.` : ' No MIDI outputs found.';
  $('midi-status').textContent = inTxt + outTxt;
}
const live = new Map();
function onMidiIn(e) {
  const [st, d1 = 0, d2 = 0] = e.data;
  const hi = st & 0xF0, ch = st & 0x0F;
  if (hi === 0x90 && d2 > 0) {
    state.midi.live++;
    if (ch === DRUMS) { post({ type: 'now', event: { k: 'bonk', amp: d2 / 127 } }); return; }
    const id = 'live' + ch + ':' + d1;
    if (live.has(id)) post({ type: 'now', event: { k: 'off', id: live.get(id) } });
    const nid = ++noteId; live.set(id, nid);
    post({ type: 'now', event: { k: 'on', id: nid, ch: 15, freq: freqOf(d1), wave: state.liveVoice, amp: d2 / 127 } });
    $('midi-status').textContent = `A moth sings ${pitchName(d1)} (velocity ${d2}) from your keyboard.`;
  } else if (hi === 0x80 || (hi === 0x90 && d2 === 0)) {
    const id = 'live' + ch + ':' + d1;
    if (live.has(id)) { post({ type: 'now', event: { k: 'off', id: live.get(id) } }); live.delete(id); }
  } else if (hi === 0xB0 && (d1 === 123 || d1 === 120)) {
    for (const nid of live.values()) post({ type: 'now', event: { k: 'off', id: nid } });
    live.clear();
  }
}
$('midi-out').addEventListener('change', e => {
  midiOutPanic();
  state.midi.out = e.target.value ? access.outputs.get(e.target.value) : null;
  if (state.midi.out && state.playing) midiOutPrograms();
});
const outAt = t => performance.now() + Math.max(0, (t - now()) * 1000);
function midiSend(data, t) { const o = state.midi.out; if (!o) return; try { o.send(data, t === undefined ? undefined : outAt(t)); state.midi.outSent++; } catch {} }
function midiOutNote(n, t0, t1) {
  if (!state.midi.out) return;
  midiSend([0x90 | n.ch, n.pitch, n.vel], t0);
  midiSend([0x80 | n.ch, n.pitch, 64], t1);
}
function midiOutPrograms() { if (song) for (const c of song.channels) if (c.ch !== DRUMS) midiSend([0xC0 | c.ch, c.prog]); }
function midiOutChannelOff(ch) {
  const o = state.midi.out; if (!o) return;
  try { o.clear?.(); } catch {}
  midiSend([0xB0 | ch, 123, 0]);
}
function midiOutPanic() {
  const o = state.midi.out; if (!o) return;
  try { o.clear?.(); } catch {} // drop anything still queued with a timestamp
  for (let ch = 0; ch < 16; ch++) midiSend([0xB0 | ch, 123, 0]);
}

draw();
window.__jukebox.loaded = true;

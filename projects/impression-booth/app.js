/* Gerald's Impression Booth: the booth itself (DOM, microphone, WebAudio).
 * House rules, enforced below:
 *   - nothing leaves the browser (no fetch, no upload, no storage);
 *   - the live microphone only ever feeds an AnalyserNode, never the speakers;
 *   - every mic track is stopped the moment recording ends. */
(function () {
  'use strict';
  const B = window.BoothLogic;
  const $ = s => document.querySelector(s);
  const Ctx = window.AudioContext || window.webkitAudioContext;

  const state = {
    caps: B.capabilities(window),
    ctx: null,
    clip: null, clipFrom: null, clipNorm: 1, crushed: null,
    recording: false, recorder: null, stream: null, micNodes: null, lastTracks: [], startedAt: 0, timer: 0,
    micError: null, lastBlob: null, lastDownload: null, playing: null, raf: 0,
  };
  window.__booth = state; // the trustees (and the tests) may look, but not touch

  /* ------------------------------------------------------------ small helpers */
  function audio() {
    if (!state.ctx) state.ctx = new Ctx();
    if (state.ctx.state === 'suspended') state.ctx.resume();
    return state.ctx;
  }
  function say(text, kind = '') {
    const s = $('#status');
    s.textContent = text;
    s.dataset.kind = kind;
  }
  function setMic(on) {
    $('#mic-light').classList.toggle('on', on);
    $('#mic-text').textContent = on ? 'Microphone ON (recording)' : 'Microphone OFF';
  }
  function ramp(param, points) {
    param.setValueAtTime(points[0][1], points[0][0]);
    for (let i = 1; i < points.length; i++) param.linearRampToValueAtTime(points[i][1], points[i][0]);
  }
  function channelsOf(buf) {
    return Array.from({length: buf.numberOfChannels}, (_, c) => buf.getChannelData(c));
  }

  /* ------------------------------------------------------------ recording */
  async function record() {
    if (state.recording) return stopRecording();
    stopPlayback();
    const ctx = audio();
    say('Asking for the microphone. Your browser decides; the booth only asks.');
    $('#rec').disabled = true;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio: true});
    } catch (err) {
      const p = B.micProblem(err);
      state.micError = p.kind;
      $('#rec').disabled = false;
      say(p.text, 'problem');
      $('#sample').classList.add('beckon');
      return;
    }
    state.micError = null;
    state.stream = stream;
    state.lastTracks = stream.getTracks();
    setMic(true);

    // Mic -> analyser, and NOWHERE else. Never ctx.destination: that way lies feedback.
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    src.connect(an);
    state.micNodes = {src, an};

    const mime = B.pickMime(t => MediaRecorder.isTypeSupported(t));
    let rec;
    try {
      rec = mime ? new MediaRecorder(stream, {mimeType: mime}) : new MediaRecorder(stream);
    } catch (err) {
      releaseMic();
      $('#rec').disabled = false;
      say('This browser would not start a recorder (' + err.name + '). Try the sample voice.', 'problem');
      return;
    }
    const chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      releaseMic(); // already done by stopRecording; harmless twice, vital if the browser stopped us
      const blob = new Blob(chunks, {type: rec.mimeType || mime || 'audio/webm'});
      state.lastBlob = {size: blob.size, type: blob.type};
      if (!blob.size) { say('The tape came out blank. Try again?', 'problem'); return; }
      try {
        const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
        setClip(buf, 'mic');
      } catch (err) {
        say('Gerald could not read the tape (' + (err && err.name) + '). The sample voice still works.', 'problem');
      }
    };
    state.recorder = rec;
    rec.start(200);
    state.recording = true;
    state.startedAt = performance.now();
    state.timer = setTimeout(stopRecording, B.MAX_SECONDS * 1000);
    document.body.classList.add('recording');
    $('#rec').disabled = false;
    $('#rec-label').textContent = 'STOP';
    say('Recording. Say something Gerald would say. Press again to stop early.', 'live');
    draw();
  }

  function stopRecording() {
    if (!state.recording) return;
    state.recording = false;
    clearTimeout(state.timer);
    document.body.classList.remove('recording');
    $('#rec-label').textContent = 'REC';
    $('#countdown').textContent = B.countdown(B.MAX_SECONDS * 1000);
    if (state.recorder && state.recorder.state !== 'inactive') state.recorder.stop();
    releaseMic(); // right now, not "eventually"
    say('Developing your voice...');
  }

  function releaseMic() {
    if (state.stream) state.stream.getTracks().forEach(t => t.stop());
    state.stream = null;
    if (state.micNodes) { state.micNodes.src.disconnect(); state.micNodes.an.disconnect(); state.micNodes = null; }
    setMic(false);
  }

  /* ------------------------------------------------------------ the sample voice */
  // "hello", made of oscillators: a sawtooth glottis, three band-pass formants, a puff of noise for the h.
  async function makeHello(sampleRate) {
    const H = B.HELLO, len = Math.ceil(H.duration * sampleRate);
    const oc = new OfflineAudioContext(1, len, sampleRate);
    const glottis = oc.createOscillator();
    glottis.type = 'sawtooth';
    ramp(glottis.frequency, H.pitch);
    const vib = oc.createOscillator(), vibDepth = oc.createGain();
    vib.frequency.value = 5.5; vibDepth.gain.value = 3;
    vib.connect(vibDepth).connect(glottis.frequency);
    const voicing = oc.createGain();
    ramp(voicing.gain, H.voicing);
    glottis.connect(voicing);

    const noiseBuf = new AudioBuffer({length: len, sampleRate, numberOfChannels: 1});
    const nd = noiseBuf.getChannelData(0), r = B.rng(4);
    for (let i = 0; i < len; i++) nd[i] = r() * 2 - 1;
    const noise = oc.createBufferSource(), breath = oc.createGain();
    noise.buffer = noiseBuf;
    ramp(breath.gain, H.breath);
    noise.connect(breath);

    const out = oc.createGain();
    out.gain.value = 1;
    out.connect(oc.destination);
    const Q = [5, 9, 12];
    H.gains.forEach((g, k) => {
      const bp = oc.createBiquadFilter(), fg = oc.createGain();
      bp.type = 'bandpass'; bp.Q.value = Q[k];
      ramp(bp.frequency, H.formants.map(f => [f[0], f[k + 1]]));
      fg.gain.value = g;
      voicing.connect(bp); breath.connect(bp);
      bp.connect(fg).connect(out);
    });
    glottis.start(); vib.start(); noise.start();
    return oc.startRendering();
  }

  async function useSample() {
    stopPlayback();
    if (state.recording) stopRecording();
    say('Warming up the sample voice...');
    const sr = state.ctx ? state.ctx.sampleRate : 48000;
    const buf = await makeHello(sr);
    $('#sample').classList.remove('beckon');
    setClip(buf, 'sample');
  }

  /* ------------------------------------------------------------ the clip */
  function setClip(buf, from) {
    state.clip = buf;
    state.clipFrom = from;
    state.clipNorm = B.normalizeGain(channelsOf(buf));
    state.crushed = null;
    document.body.classList.add('has-clip');
    document.querySelectorAll('#strip button').forEach(b => { b.disabled = false; });
    $('#clip-info').textContent = (from === 'mic' ? 'Your clip: ' : 'Sample voice: ') + buf.duration.toFixed(2) + ' s, ' +
      buf.sampleRate + ' Hz, held in this tab only.';
    say(from === 'mic' ? 'Developed. Pick a resident from the strip and press Play.' : 'Gerald clears his throat: "hello". Pick a resident.', 'ok');
    drawClip();
  }
  function crushedBuffer(v) {
    if (state.crushed) return state.crushed;
    const c = state.clip;
    const out = new AudioBuffer({length: c.length, sampleRate: c.sampleRate, numberOfChannels: c.numberOfChannels});
    for (let ch = 0; ch < c.numberOfChannels; ch++) out.copyToChannel(B.sampleAndHold(c.getChannelData(ch), v.hold), ch);
    return (state.crushed = out);
  }

  /* ------------------------------------------------------------ the residents, as node graphs */
  // One builder for both the speakers (AudioContext) and the download (OfflineAudioContext).
  function buildVoice(ctx, v, dest, when) {
    const sources = [], oscs = [];
    const source = (buffer, rate) => {
      const s = ctx.createBufferSource();
      s.buffer = buffer; s.playbackRate.value = rate;
      sources.push(s);
      const n = ctx.createGain();
      n.gain.value = state.clipNorm;
      s.connect(n);
      return n;
    };
    const filter = (type, freq, extra = {}) => {
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq;
      if (extra.q != null) f.Q.value = extra.q;
      if (extra.gain != null) f.gain.value = extra.gain;
      return f;
    };
    const gain = g => { const n = ctx.createGain(); n.gain.value = g; return n; };
    const shaper = curve => { const w = ctx.createWaveShaper(); w.curve = curve; w.oversample = '2x'; return w; };

    if (v.id === 'gerald') {
      source(state.clip, v.rate)
        .connect(filter('highpass', v.highpass, {q: 0.7}))
        .connect(filter('peaking', v.honk.freq, {q: v.honk.q, gain: v.honk.gain}))
        .connect(shaper(B.driveCurve(v.drive)))
        .connect(gain(0.8)).connect(dest);
    } else if (v.id === 'bloop') {
      const crunchy = source(crushedBuffer(v), v.rate)
        .connect(filter('highpass', v.highpass, {q: 0.7}))
        .connect(shaper(B.bitcrushCurve(v.bits)));
      crunchy.connect(gain(0.55)).connect(dest);
      const ring = gain(0); // its gain IS the oscillator: a ring modulator
      const osc = ctx.createOscillator();
      osc.type = 'square'; osc.frequency.value = v.ring;
      osc.connect(ring.gain);
      oscs.push(osc);
      crunchy.connect(ring).connect(gain(0.6)).connect(dest);
    } else if (v.id === 'bartholomew') {
      const warm = source(state.clip, v.rate)
        .connect(filter('lowshelf', v.lowshelf.freq, {gain: v.lowshelf.gain}))
        .connect(filter('lowpass', v.lowpass, {q: 0.7}));
      warm.connect(gain(v.reverb.dry)).connect(dest);
      const R = v.reverb, ir = B.impulse(ctx.sampleRate, R.seconds, R.decay, R.seed, 2);
      const irBuf = new AudioBuffer({length: ir[0].length, sampleRate: ctx.sampleRate, numberOfChannels: 2});
      ir.forEach((d, ch) => irBuf.copyToChannel(d, ch));
      const cathedral = ctx.createConvolver();
      cathedral.normalize = true;
      cathedral.buffer = irBuf;
      warm.connect(cathedral).connect(gain(R.wet)).connect(dest);
    } else if (v.id === 'chorus') {
      const wings = gain(1 - v.flutter.depth);
      const lfo = ctx.createOscillator(), depth = gain(v.flutter.depth);
      lfo.frequency.value = v.flutter.rate;
      lfo.connect(depth).connect(wings.gain);
      oscs.push(lfo);
      wings.connect(dest);
      for (const m of v.moths) {
        const d = ctx.createDelay(1);
        d.delayTime.value = m.delay;
        const p = ctx.createStereoPanner();
        p.pan.value = m.pan;
        source(state.clip, B.centsToRate(v.rate, m.cents)).connect(d).connect(gain(m.gain)).connect(p).connect(wings);
      }
    } else {
      source(state.clip, 1).connect(dest);
    }
    const duration = B.renderSeconds(state.clip.duration, v);
    sources.forEach(s => s.start(when));
    oscs.forEach(o => { o.start(when); o.stop(when + duration); });
    return {sources, oscs, duration};
  }

  /* ------------------------------------------------------------ playback */
  function play(id) {
    if (!state.clip) return;
    stopPlayback();
    const ctx = audio(), v = B.voice(id);
    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    const g = buildVoice(ctx, v, master, ctx.currentTime + 0.03);
    const card = document.querySelector(`#strip [data-voice="${id}"]`);
    card.classList.add('playing');
    const done = setTimeout(stopPlayback, g.duration * 1000 + 100);
    state.playing = {id, master, g, card, done};
    say(v.name + ' does you.', 'ok');
  }
  function stopPlayback() {
    const p = state.playing;
    if (!p) return;
    clearTimeout(p.done);
    p.g.sources.forEach(s => { try { s.stop(); } catch {} });
    p.g.oscs.forEach(o => { try { o.stop(); } catch {} });
    p.master.disconnect();
    p.card.classList.remove('playing');
    state.playing = null;
  }

  /* ------------------------------------------------------------ the download */
  async function renderVoice(id) {
    const v = B.voice(id), sr = state.clip.sampleRate;
    const len = Math.ceil(B.renderSeconds(state.clip.duration, v) * sr);
    const oc = new OfflineAudioContext(2, len, sr);
    const master = oc.createGain();
    master.gain.value = 0.9;
    master.connect(oc.destination);
    buildVoice(oc, v, master, 0);
    const out = await oc.startRendering();
    const chans = [out.getChannelData(0), out.getChannelData(1)];
    const p = B.peak(chans);
    if (p > 0.98) chans.forEach(ch => { for (let i = 0; i < ch.length; i++) ch[i] *= 0.98 / p; });
    return B.encodeWav(chans, sr);
  }
  async function download(id, btn) {
    if (!state.clip) return;
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = 'Developing...';
    try {
      const wav = await renderVoice(id);
      const name = B.wavName(id);
      const url = URL.createObjectURL(new Blob([wav], {type: 'audio/wav'}));
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      state.lastDownload = {id, name, bytes: wav.length, head: Array.from(wav.subarray(0, 44))};
      say('Printed ' + name + ' (' + (wav.length / 1024).toFixed(0) + ' KB). Made here, saved by your browser, sent nowhere.', 'ok');
    } catch (err) {
      say('The developing tank jammed (' + (err && err.message) + ').', 'problem');
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  }

  /* ------------------------------------------------------------ pictures */
  const scope = $('#scope'), g2 = scope.getContext('2d');
  function sizeScope() {
    const r = scope.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    scope.width = Math.max(1, Math.round(r.width * dpr));
    scope.height = Math.max(1, Math.round(r.height * dpr));
  }
  function frame(color) {
    g2.clearRect(0, 0, scope.width, scope.height);
    g2.strokeStyle = 'rgba(255,220,150,0.15)';
    g2.lineWidth = 1;
    g2.beginPath(); g2.moveTo(0, scope.height / 2); g2.lineTo(scope.width, scope.height / 2); g2.stroke();
    g2.strokeStyle = color;
    g2.lineWidth = Math.max(1.5, scope.height / 90);
  }
  function draw() {
    cancelAnimationFrame(state.raf);
    if (!state.recording || !state.micNodes) return;
    const an = state.micNodes.an, data = new Float32Array(an.fftSize);
    an.getFloatTimeDomainData(data);
    const level = B.meterFraction(data);
    state.level = level;
    $('#meter-fill').style.width = (level * 100).toFixed(1) + '%';
    $('#countdown').textContent = B.countdown(B.MAX_SECONDS * 1000 - (performance.now() - state.startedAt));
    frame('#ff5a4e');
    g2.beginPath();
    for (let i = 0; i < data.length; i++) {
      const x = (i / (data.length - 1)) * scope.width, y = (0.5 - data[i] * 0.45) * scope.height;
      i ? g2.lineTo(x, y) : g2.moveTo(x, y);
    }
    g2.stroke();
    state.raf = requestAnimationFrame(draw);
  }
  function drawClip() {
    $('#meter-fill').style.width = '0%';
    if (!state.clip) { frame('#ffd27a'); return; }
    const cols = Math.min(600, scope.width), pk = B.peaks(state.clip.getChannelData(0), cols), n = state.clipNorm;
    frame('#ffd27a');
    g2.beginPath();
    pk.forEach(([lo, hi], c) => {
      const x = (c + 0.5) * (scope.width / cols);
      g2.moveTo(x, (0.5 - hi * n * 0.45) * scope.height);
      g2.lineTo(x, (0.5 - lo * n * 0.45) * scope.height + 1);
    });
    g2.stroke();
  }

  /* ------------------------------------------------------------ the strip */
  function buildStrip() {
    const ol = $('#strip');
    for (const v of B.VOICES) {
      const li = document.createElement('li');
      li.className = 'frame';
      li.dataset.voice = v.id;
      li.innerHTML = `<div class="portrait" aria-hidden="true"></div>
        <h3></h3><p class="role"></p><p class="blurb"></p>
        <div class="actions"><button type="button" class="play" disabled>Play</button>
        <button type="button" class="dl" disabled>Download WAV</button></div>`;
      li.querySelector('h3').textContent = v.name;
      li.querySelector('.role').textContent = v.title;
      li.querySelector('.blurb').textContent = v.blurb;
      li.querySelector('.play').addEventListener('click', () => play(v.id));
      const dl = li.querySelector('.dl');
      dl.addEventListener('click', () => download(v.id, dl));
      ol.appendChild(li);
    }
  }

  /* ------------------------------------------------------------ opening time */
  buildStrip();
  sizeScope();
  drawClip();
  window.addEventListener('resize', () => { sizeScope(); drawClip(); });
  $('#countdown').textContent = B.countdown(B.MAX_SECONDS * 1000);
  $('#rec').addEventListener('click', record);
  $('#sample').addEventListener('click', useSample);
  $('#hush').addEventListener('click', stopPlayback);
  setMic(false);

  const c = state.caps;
  if (!c.audio || !c.offline) {
    say('This browser has no WebAudio, so the booth is closed for repairs. Sorry!', 'problem');
    $('#rec').disabled = true; $('#sample').disabled = true;
  } else if (!c.mic || !c.recorder) {
    $('#rec').disabled = true;
    say((!c.mic ? 'No microphone access in this browser (or this page is not on a secure origin).' : 'This browser cannot record (no MediaRecorder).') +
      ' The sample voice works just the same.', 'problem');
    $('#sample').classList.add('beckon');
  } else {
    say('Insert voice. Press the big red button and talk for up to ' + B.MAX_SECONDS + ' seconds.');
  }
  state.ready = true;
  state.renderVoice = renderVoice; // for the inspectors
})();

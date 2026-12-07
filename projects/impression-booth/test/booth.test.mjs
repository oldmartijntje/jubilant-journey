#!/usr/bin/env node
// The Trustees' Sound Committee inspects Gerald's Impression Booth. No dependencies.
//   node projects/impression-booth/test/booth.test.mjs
//   NO_BROWSER=1 node projects/impression-booth/test/booth.test.mjs   (only Part I, the pure logic)
//   SHOTS=1 node projects/impression-booth/test/booth.test.mjs        (also saves test/.shots/booth.png)
// Part I tests booth-logic.js in node. Part II drives headless Chromium over DevTools with
// ALWAYS --mute-audio, plus a fake microphone (--use-fake-device-for-media-stream) and no prompt
// (--use-fake-ui-for-media-stream). The denied, no-recorder and no-mic paths are inspected too.
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const B = createRequire(import.meta.url)(path.join(ROOT, 'booth-logic.js'));
const CHROMIUM = process.env.CHROMIUM || '/usr/bin/chromium';
const PAGE = pathToFileURL(path.join(ROOT, 'index.html')).href;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  HONK ' : '  SQUAWK'} ${name}${detail ? `  (${detail})` : ''}`);
};
const close = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

console.log('\nThe Sound Committee inspects Gerald\'s Impression Booth');
console.log('\nI. The workings (pure logic, in node)');
{
  // WAV round trip
  const sr = 44100, n = 1000;
  const L = new Float32Array(n).map((_, i) => Math.sin(i / 10) * 0.8);
  const R = new Float32Array(n).map((_, i) => (i % 2 ? -1 : 1) * 0.25);
  const wav = B.encodeWav([L, R], sr);
  const head = String.fromCharCode(...wav.subarray(0, 4)) + String.fromCharCode(...wav.subarray(8, 16));
  check('WAV starts RIFF....WAVEfmt ', head === 'RIFFWAVEfmt ');
  check('WAV is 44 bytes of header plus 4 bytes per stereo frame', wav.length === 44 + n * 4, String(wav.length));
  const p = B.parseWav(wav);
  check('WAV header: 2 channels, 44100 Hz, 16 bits, right byte rate', p.channels === 2 && p.sampleRate === sr && p.bits === 16 && p.byteRate === sr * 4);
  check('RIFF size is file size minus 8', p.riffSize === wav.length - 8);
  check('samples survive the round trip within one 16-bit step', [...L].every((s, i) => Math.abs(s - p.data[0][i]) < 1 / 32767) && [...R].every((s, i) => Math.abs(s - p.data[1][i]) < 1 / 32767));
  const ext = B.parseWav(B.encodeWav([new Float32Array([1, -1, 2, -2, NaN, 0])], 8000));
  const dv = new DataView(B.encodeWav([new Float32Array([1, -1, 2, -2, NaN, 0])], 8000).buffer);
  check('full scale hits 32767 / -32768, overs are clamped, NaN is silence',
    dv.getInt16(44, true) === 32767 && dv.getInt16(46, true) === -32768 && dv.getInt16(48, true) === 32767 && dv.getInt16(50, true) === -32768 && dv.getInt16(52, true) === 0 && ext.frames === 6);
  check('an empty clip is still a valid (empty) WAV', B.parseWav(B.encodeWav([new Float32Array(0)], 48000)).frames === 0);
  check('mono WAV has block align 2', new DataView(B.encodeWav([L], sr).buffer).getUint16(32, true) === 2);

  // Bloop's crunch
  const sh = B.sampleAndHold(Float32Array.from([1, 2, 3, 4, 5, 6, 7]), 3);
  check('sample-and-hold repeats each group\'s first sample', [...sh].join() === '1,1,1,4,4,4,7');
  check('sample-and-hold with hold 1 (or 0) changes nothing', [...B.sampleAndHold(Float32Array.from([1, 2, 3]), 0)].join() === '1,2,3');
  const curve = B.bitcrushCurve(4);
  const levels = new Set([...curve].map(x => x.toFixed(4)));
  check('a 4-bit curve has at most 17 distinct levels (and at least 15)', levels.size <= 17 && levels.size >= 15, String(levels.size));
  check('the crush keeps silence silent and ends at ±1', B.quantize(0, 4) === 0 && curve[0] === -1 && curve[curve.length - 1] === 1);
  check('the curve is monotonic (a staircase, not a mess)', curve.every((x, i) => !i || x >= curve[i - 1]));
  const d = B.driveCurve(3);
  check('Gerald\'s overdrive maps ±1 to ±1 and 0 to 0', close(d[0], -1) && close(d[d.length - 1], 1) && Math.abs(d[(d.length - 1) / 2 | 0]) < 0.01);
  check('and squashes the middle upwards (that is the drive)', d[Math.round(d.length * 0.6)] > 0.2 * 1.2);

  // The cathedral
  const ir = B.impulse(48000, 3.2, 2.6, 1897, 2), ir2 = B.impulse(48000, 3.2, 2.6, 1897, 2);
  check('the cathedral is stereo and 3.2 s long', ir.length === 2 && ir[0].length === 153600);
  check('the same seed builds the same cathedral', ir[0].every((x, i) => x === ir2[0][i]));
  check('the two walls differ (it is a wide room)', ir[0].some((x, i) => x !== ir[1][i]));
  check('the echo decays: the last tenth is much quieter than the first', B.rms(ir[0].subarray(0, 15360)) > 20 * B.rms(ir[0].subarray(138240)));
  const r = B.rng(7), vals = Array.from({length: 2000}, r);
  check('the PRNG stays in [0, 1) and averages about a half', vals.every(v => v >= 0 && v < 1) && Math.abs(vals.reduce((a, b) => a + b) / 2000 - 0.5) < 0.05);

  // The residents
  check('five residents in the strip: you, Gerald, Bloop, Sir Bartholomew, the chorus', B.VOICES.map(v => v.id).join() === 'you,gerald,bloop,bartholomew,chorus');
  check('Gerald is pitched up, Sir Bartholomew down', B.voice('gerald').rate > 1.4 && B.voice('bartholomew').rate < 0.8);
  check('a fifth up (+702 cents) is ×1.5', close(B.centsToRate(1, 702), 1.5, 0.001));
  check('the chorus has several moths, all detuned differently', new Set(B.voice('chorus').moths.map(m => m.cents)).size >= 4);
  check('a 2 s clip lasts 2 s as yourself (plus a crumb)', close(B.renderSeconds(2, B.voice('you')), 2.05));
  check('Gerald is quicker than you, Sir Bartholomew far slower (and echoes on)',
    B.renderSeconds(2, B.voice('gerald')) < 1.5 && B.renderSeconds(2, B.voice('bartholomew')) > 2 / 0.72 + 3);
  const ch = B.voice('chorus'), slow = Math.min(...ch.moths.map(m => B.centsToRate(ch.rate, m.cents)));
  check('the chorus lasts as long as its slowest moth, plus its latest delay', close(B.renderSeconds(1, ch), 1 / slow + 0.071 + ch.tail));

  // Levels, pictures, countdown
  check('rms of a full-scale square is 1, of silence 0', close(B.rms(new Float32Array(100).fill(1)), 1) && B.rms(new Float32Array(10)) === 0);
  check('meter: silence is empty, full scale is full, -30 dB is half',
    B.meterFraction(new Float32Array(64)) === 0 && close(B.meterFraction(new Float32Array(64).fill(1)), 1) && close(B.meterFraction(new Float32Array(64).fill(10 ** (-30 / 20))), 0.5, 1e-6));
  check('normalising a quiet clip boosts it to 0.85, capped at 20x', close(B.normalizeGain([Float32Array.from([0.1, -0.2])]), 4.25) && B.normalizeGain([Float32Array.from([0.001])]) === 20);
  check('normalising digital silence leaves it alone', B.normalizeGain([new Float32Array(5)]) === 1);
  const pk = B.peaks(Float32Array.from([0, 0.5, -0.5, 1, -1, 0.2, 0, 0]), 4);
  check('waveform peaks are min/max pairs per column', JSON.stringify(pk) === JSON.stringify([[0, 0.5], [-0.5, 1], [-1, 0.20000000298023224], [0, 0]]));
  check('countdown: 5.0 at the start, 0.0 at the end, never negative', B.countdown(5000) === '5.0' && B.countdown(4210) === '4.2' && B.countdown(-300) === '0.0' && B.countdown(9999) === '5.0');

  // Recorder plumbing
  check('pickMime prefers webm/opus', B.pickMime(() => true) === 'audio/webm;codecs=opus');
  check('pickMime falls through to mp4 on a Safari-ish browser', B.pickMime(t => t === 'audio/mp4') === 'audio/mp4');
  check('pickMime with nothing supported (or no function) lets the browser choose', B.pickMime(() => false) === '' && B.pickMime(undefined) === '');
  check('pickMime survives an isTypeSupported that throws', B.pickMime(t => { if (t.includes('opus')) throw new Error('x'); return t === 'audio/webm'; }) === 'audio/webm');
  check('NotAllowedError means "denied"', B.micProblem({name: 'NotAllowedError'}).kind === 'denied' && /sample voice/.test(B.micProblem({name: 'NotAllowedError'}).text));
  check('NotFoundError means "no mic", NotReadableError "busy", anything else "other"',
    B.micProblem({name: 'NotFoundError'}).kind === 'nomic' && B.micProblem({name: 'NotReadableError'}).kind === 'busy' && B.micProblem(null).kind === 'other');
  const full = B.capabilities({navigator: {mediaDevices: {getUserMedia() {}}}, MediaRecorder: function () {}, AudioContext: function () {}, OfflineAudioContext: function () {}});
  const bare = B.capabilities({navigator: {}});
  check('capabilities sees a full browser and a bare one', full.mic && full.recorder && full.audio && full.offline && !bare.mic && !bare.recorder && !bare.audio);

  // The sample hello
  const H = B.HELLO, inc = pts => pts.every((p, i) => !i || p[0] > pts[i - 1][0]);
  check('the sample "hello" keyframes run forwards in time and inside its length',
    [H.pitch, H.formants, H.voicing, H.breath].every(inc) && [H.pitch, H.formants, H.voicing, H.breath].every(p => p.at(-1)[0] <= H.duration));
  check('the h is breath before voice (noise first, voicing after)', H.breath[1][1] > 0 && H.voicing.find(p => p[1] > 0)[0] > H.breath[1][0]);
  check('formants keep F1 < F2 < F3 throughout', H.formants.every(([, a, b, c]) => a < b && b < c));
  check('download names are tidy', /^impression-gerald-2026-12-07-\d\d-\d\d-\d\d\.wav$/.test(B.wavName('gerald', new Date('2026-12-07T10:11:12Z'))));
  const src = (fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'booth-logic.js'), 'utf8'))
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''); // code only, not the comments that promise it
  check('no network code anywhere in the booth (fetch, XHR, beacon, sockets, storage)', !/\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|localStorage|indexedDB|PaymentRequest)\b/.test(src));
}

/* ================================================================ II. the booth, in Chromium */
async function browserPart(title, uiFlag, scenarios) {
  console.log(`\n${title}`);
  if (!fs.existsSync(CHROMIUM)) { check('chromium is available', false, CHROMIUM); return; }
  const profile = fs.mkdtempSync(path.join(HERE, '.profile-'));
  // --mute-audio: ALWAYS. Otherwise Gerald honks through the human's speakers.
  const chrome = spawn(CHROMIUM, ['--headless', '--mute-audio', '--use-fake-device-for-media-stream', uiFlag,
    '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--no-default-browser-check',
    '--disable-gpu', '--allow-file-access-from-files', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'],
  {stdio: ['ignore', 'ignore', 'pipe']});
  try {
    const wsUrl = await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('chromium did not open a DevTools port')), 15000);
      let buf = '';
      chrome.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); res(m[1]); } });
    });
    const ws = new WebSocket(wsUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let nextId = 1; const pending = new Map(); const errors = new Map();
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { const {res, rej} = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
      const errs = errors.get(m.sessionId);
      if (!errs) return;
      if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map(a => a.value ?? a.description).join(' '));
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errs.push(m.params.entry.text);
    };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
      const id = nextId++; pending.set(id, {res, rej}); ws.send(JSON.stringify({id, method, params, sessionId}));
    });
    // Downloads go nowhere: the anchor click is intercepted below, and the browser is told to refuse anyway.
    await send('Browser.setDownloadBehavior', {behavior: 'deny'}).catch(() => {});

    // Spies, installed before the page's own scripts run.
    const SPIES = `
      window.__edges = []; window.__net = 0; window.__downloads = [];
      const realConnect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (dst, ...rest) {
        window.__edges.push([this.constructor.name, dst && dst.constructor ? dst.constructor.name : String(dst), this.__tag || '', !!(dst && dst.__isDest)]);
        if (this instanceof MediaStreamAudioSourceNode) window.__micSrcTag = true;
        return realConnect.call(this, dst, ...rest);
      };
      const realCMSS = AudioContext.prototype.createMediaStreamSource;
      AudioContext.prototype.createMediaStreamSource = function (s) { const n = realCMSS.call(this, s); n.__tag = 'mic'; return n; };
      const realAn = BaseAudioContext.prototype.createAnalyser;
      BaseAudioContext.prototype.createAnalyser = function () { const n = realAn.call(this); n.__tag = 'analyser'; return n; };
      for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource']) {
        const real = window[k];
        if (real) window[k] = new Proxy(real, { apply(t, th, a) { window.__net++; return Reflect.apply(t, th, a); }, construct(t, a) { window.__net++; return Reflect.construct(t, a); } });
      }
      navigator.sendBeacon = () => { window.__net++; return false; };
      HTMLAnchorElement.prototype.click = function () { window.__downloads.push({name: this.download, href: this.href}); };`;

    async function open(extra = '') {
      const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
      const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
      const S = (m, p) => send(m, p, sessionId);
      errors.set(sessionId, []);
      await S('Runtime.enable'); await S('Log.enable'); await S('Page.enable');
      await S('Emulation.setDeviceMetricsOverride', {width: 1200, height: 1100, deviceScaleFactor: 1, mobile: false});
      await S('Page.addScriptToEvaluateOnNewDocument', {source: SPIES + extra});
      const ev = async expr => {
        const r = await S('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true});
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      };
      const click = async sel => {
        const [x, y] = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({block: 'center'}); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
        for (const type of ['mousePressed', 'mouseReleased']) await S('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1});
      };
      const until = async (expr, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ev(expr)) return true; await sleep(50); } return false; };
      await S('Page.navigate', {url: PAGE});
      await until(`document.readyState === 'complete' && !!(window.__booth && window.__booth.ready)`);
      return {S, ev, click, until, errs: errors.get(sessionId), targetId};
    }
    // Render a voice inside the page and summarise the WAV (parsed back by the booth's own parser).
    const WAV_SUMMARY = id => `(async () => {
      const wav = await __booth.renderVoice('${id}');
      const p = BoothLogic.parseWav(wav);
      const c = __booth.clip;
      return {channels: p.channels, sr: p.sampleRate, frames: p.frames, seconds: p.frames / p.sampleRate,
        expect: BoothLogic.renderSeconds(c.duration, BoothLogic.voice('${id}')), clipSr: c.sampleRate,
        rms: BoothLogic.rms(p.data[0]), peak: BoothLogic.peak(p.data),
        lr: BoothLogic.rms(p.data[0].map((x, i) => x - p.data[1][i])),
        head: p.data[0].slice(0, 48000).reduce((a, x, i) => a + x * Math.sin(i), 0)};
    })()`;

    await scenarios({open, send, WAV_SUMMARY});
    ws.close();
  } catch (e) {
    check('the browser inspection ran to the end', false, e.stack || e.message);
  } finally {
    chrome.kill('SIGKILL');
    await sleep(300);
    fs.rmSync(profile, {recursive: true, force: true});
  }
}

if (!process.env.NO_BROWSER) {
  await browserPart('II. The booth (headless Chromium, muted, fake microphone, permission granted)', '--use-fake-ui-for-media-stream', withFakeMic);
  await browserPart('III. The curtain stays shut (headless Chromium, muted, permission DENIED)', '--use-fake-ui-for-media-stream=deny', withDeniedMic);
}
console.log(`\n${pass} honks, ${fail} squawks\n`);
process.exit(fail ? 1 : 0);


async function withFakeMic({open, send, WAV_SUMMARY}) {
    /* ---------------- 1. the happy path, with the fake microphone */
    {
      const {ev, click, until, errs, S} = await open();
      check('the booth opens with five frames in the strip, all waiting for a clip',
        await ev(`document.querySelectorAll('#strip .frame').length === 5 && [...document.querySelectorAll('#strip button')].every(b => b.disabled)`));
      check('the privacy promise is on the page, in plain words', await ev(`/Nothing leaves your browser/.test(document.querySelector('.placard').textContent) && /switches off the moment recording stops/.test(document.querySelector('.placard').textContent)`));
      check('no AudioContext (and no mic) before anyone presses anything', await ev(`__booth.ctx === null && __booth.stream === null && !document.querySelector('#mic-light').classList.contains('on')`));
      check('the big red button is ready, the countdown says 5.0', await ev(`!document.querySelector('#rec').disabled && document.querySelector('#countdown').textContent === '5.0'`));

      await click('#rec');
      check('pressing REC opens the microphone and starts recording', await until(`__booth.recording === true`));
      check('the mic light comes on, and the button now says STOP', await ev(`document.querySelector('#mic-light').classList.contains('on') && document.querySelector('#rec-label').textContent === 'STOP'`));
      check('the recorder speaks a container Chromium can decode', /webm|ogg/.test(await ev(`__booth.recorder.mimeType`)), await ev(`__booth.recorder.mimeType`));
      await sleep(1600);
      const live = await ev(`({level: __booth.level, cd: parseFloat(document.querySelector('#countdown').textContent), live: __booth.lastTracks.every(t => t.readyState === 'live')})`);
      check('the level meter moves with the fake mic\'s beep', live.level > 0.05, live.level?.toFixed(3));
      check('the countdown is counting down', live.cd < 4 && live.cd > 2, String(live.cd));
      check('the mic track is live while recording', live.live);

      await click('#rec');
      const right = await ev(`({ended: __booth.lastTracks.length > 0 && __booth.lastTracks.every(t => t.readyState === 'ended'), light: document.querySelector('#mic-light').classList.contains('on'), stream: __booth.stream})`);
      check('STOP ends every mic track at once (readyState "ended")', right.ended);
      check('and the mic light goes out with it', !right.light && right.stream === null);
      check('the clip is decoded with decodeAudioData', await until(`__booth.clip && __booth.clipFrom === 'mic'`));
      const clip = await ev(`({d: __booth.clip.duration, size: __booth.lastBlob.size, info: document.querySelector('#clip-info').textContent})`);
      check('about 1.6 seconds of clip came out of the recorder', clip.d > 1.0 && clip.d < 2.6, clip.d.toFixed(2) + ' s, ' + clip.size + ' bytes');
      check('the strip wakes up', await ev(`[...document.querySelectorAll('#strip button')].every(b => !b.disabled)`));

      const edges = await ev(`__edges`);
      const micOut = edges.filter(e => e[2] === 'mic'), anOut = edges.filter(e => e[2] === 'analyser');
      check('the live mic feeds an AnalyserNode and nothing else', micOut.length === 1 && micOut[0][1] === 'AnalyserNode', JSON.stringify(micOut));
      check('and the analyser goes nowhere (never to the speakers: no feedback)', anOut.length === 0, JSON.stringify(anOut));

      // Play every resident (the speakers are muted, the graph is real)
      for (const v of B.VOICES) {
        await click(`#strip [data-voice="${v.id}"] .play`);
        await sleep(120);
        check(`${v.name} plays (the frame lights up, the status says so)`, await ev(`__booth.playing && __booth.playing.id === '${v.id}' && document.querySelector('[data-voice="${v.id}"]').classList.contains('playing') && document.querySelector('#status').textContent.includes(${JSON.stringify(v.name)})`));
      }
      await click('#hush');
      check('Hush stops the impression', await ev(`__booth.playing === null && !document.querySelector('.frame.playing')`));
      const edges2 = await ev(`__edges`);
      const kinds = new Set(edges2.map(e => e[0]));
      check('the graphs used WaveShaper, Convolver, Delay, StereoPanner, Biquad and an Oscillator', ['WaveShaperNode', 'ConvolverNode', 'DelayNode', 'StereoPannerNode', 'BiquadFilterNode', 'OscillatorNode'].every(k => kinds.has(k)), [...kinds].join(','));

      // Render each one offline into a WAV
      const W = {};
      for (const v of B.VOICES) W[v.id] = await ev(WAV_SUMMARY(v.id));
      for (const v of B.VOICES) {
        const w = W[v.id];
        check(`${v.name}: a stereo 16-bit WAV of the right length, not silent, not clipped`,
          w.channels === 2 && w.sr === w.clipSr && Math.abs(w.seconds - w.expect) < 0.001 && w.rms > 0.01 && w.peak <= 0.99,
          `${w.seconds.toFixed(2)} s, rms ${w.rms.toFixed(3)}, peak ${w.peak.toFixed(2)}`);
      }
      check('Gerald is shorter than you, Sir Bartholomew much longer', W.gerald.seconds < W.you.seconds && W.bartholomew.seconds > W.you.seconds + 3);
      check('each resident sounds different from the raw clip', ['gerald', 'bloop', 'bartholomew', 'chorus'].every(id => Math.abs(W[id].head - W.you.head) > 1e-3));
      check('the moth chorus is spread across both ears; you are dead centre', W.chorus.lr > 0.01 && W.you.lr < 1e-4, `${W.chorus.lr.toFixed(3)} vs ${W.you.lr.toExponential(1)}`);
      check('the cathedral echoes on after the voice has stopped', await ev(`(async () => {
        const p = BoothLogic.parseWav(await __booth.renderVoice('bartholomew'));
        const after = Math.ceil(__booth.clip.duration / 0.72 * p.sampleRate) + Math.round(0.2 * p.sampleRate);
        return BoothLogic.rms(p.data[0].subarray(after, after + Math.round(0.5 * p.sampleRate))) > 0.003;
      })()`));

      await click('#strip [data-voice="gerald"] .dl');
      check('Download WAV prints a Gerald-ified .wav from a blob: URL', await until(`__booth.lastDownload && __booth.lastDownload.id === 'gerald'`) &&
        await ev(`__downloads.length === 1 && /^impression-gerald-.*\\.wav$/.test(__downloads[0].name) && __downloads[0].href.startsWith('blob:')`));
      check('the download starts with a RIFF/WAVE header', await ev(`String.fromCharCode(...__booth.lastDownload.head.slice(0, 4)) + String.fromCharCode(...__booth.lastDownload.head.slice(8, 12)) === 'RIFFWAVE'`));

      // Wait it out: the booth stops by itself at five seconds
      await click('#rec');
      await until(`__booth.recording === true`);
      const t0 = Date.now();
      const stopped = await until(`__booth.recording === false`, 9000);
      const took = (Date.now() - t0) / 1000;
      check('left alone, the booth stops itself at 5 seconds', stopped && took > 4.5 && took < 6.2, took.toFixed(2) + ' s');
      check('and switches the mic off then too', await ev(`__booth.lastTracks.every(t => t.readyState === 'ended') && !document.querySelector('#mic-light').classList.contains('on')`));
      await until(`__booth.clip && __booth.clip.duration > 3`);
      const d5 = await ev(`__booth.clip.duration`);
      check('the clip is about 5 seconds, never much more', d5 > 4.3 && d5 < 5.4, d5.toFixed(2) + ' s');

      await click('#sample');
      check('the sample voice can replace a recording', await until(`__booth.clipFrom === 'sample'`) && close(await ev(`__booth.clip.duration`), 1.05, 0.001));
      check('nothing went over the network, at all', (await ev(`__net`)) === 0);

      if (process.env.SHOTS) {
        await click('#strip [data-voice="chorus"] .play');
        await ev(`scrollTo(0, 0)`);
        const {data} = await S('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true});
        fs.mkdirSync(path.join(HERE, '.shots'), {recursive: true});
        fs.writeFileSync(path.join(HERE, '.shots', 'booth.png'), Buffer.from(data, 'base64'));
        console.log('    screenshot: test/.shots/booth.png');
      }
      check('no errors in the console (happy path)', errs.length === 0, errs.join(' | '));
    }

    /* ---------------- 3. a browser without MediaRecorder */
    {
      const p = await open(`delete window.MediaRecorder;`);
      check('no MediaRecorder: REC is disabled and the page says why', await p.ev(`document.querySelector('#rec').disabled && /no MediaRecorder/.test(document.querySelector('#status').textContent) && document.querySelector('#sample').classList.contains('beckon')`));
      await p.click('#sample');
      check('the sample voice works without a recorder', await p.until(`__booth.clipFrom === 'sample'`));
      await p.click('#strip [data-voice="chorus"] .play');
      check('and the moth chorus sings it', await p.until(`__booth.playing && __booth.playing.id === 'chorus'`));
      check('no errors in the console (no recorder)', p.errs.length === 0, p.errs.join(' | '));
    }

    /* ---------------- 4. a browser without getUserMedia */
    {
      const p = await open(`Object.defineProperty(navigator, 'mediaDevices', {value: undefined});`);
      check('no getUserMedia: REC is disabled with a polite note', await p.ev(`document.querySelector('#rec').disabled && /No microphone access/.test(document.querySelector('#status').textContent)`));
      await p.click('#sample');
      const s = await p.until(`__booth.clipFrom === 'sample'`) && await p.ev(WAV_SUMMARY('bartholomew'));
      check('Sir Bartholomew still intones the sample in his cathedral', s && s.rms > 0.005 && s.seconds > 4, s && s.seconds.toFixed(2) + ' s');
      check('no errors in the console (no mic)', p.errs.length === 0, p.errs.join(' | '));
    }
}

async function withDeniedMic({open, send, WAV_SUMMARY}) {
    /* ---------------- 5. permission denied (the browser says no, for real) */
    {
      // This browser was launched with --use-fake-ui-for-media-stream=deny: a real NotAllowedError, no stubs.
      const p = await open();
      await p.click('#rec');
      const ok = await p.until(`__booth.micError !== null`, 8000);
      check('a denied microphone is explained, not an error', ok && await p.ev(`__booth.micError === 'denied' && /Permission denied/.test(document.querySelector('#status').textContent)`), (await p.ev(`__booth.micError + ' / ' + document.querySelector('#status').textContent`)));
      check('nothing is recording, the light stays off, the button is usable again', await p.ev(`!__booth.recording && !document.querySelector('#mic-light').classList.contains('on') && !document.querySelector('#rec').disabled`));
      check('the sample voice button beckons', await p.ev(`document.querySelector('#sample').classList.contains('beckon')`));
      await p.click('#sample');
      check('the sample "hello" arrives (oscillators, formants, a puff of noise)', await p.until(`__booth.clipFrom === 'sample'`));
      const h = await p.ev(`(() => { const d = __booth.clip.getChannelData(0); const sr = __booth.clip.sampleRate;
        const seg = (a, b) => BoothLogic.rms(d.subarray(Math.round(a * sr), Math.round(b * sr)));
        return {h: seg(0.03, 0.09), e: seg(0.2, 0.3), o: seg(0.6, 0.75), tail: seg(1.0, 1.05)}; })()`);
      check('the hello has an h, a vowel louder than the h, and a quiet end', h.h > 0 && h.e > h.h && h.o > h.h && h.tail < h.e / 5, JSON.stringify(Object.fromEntries(Object.entries(h).map(([k, v]) => [k, +v.toFixed(4)]))));
      const g = await p.ev(WAV_SUMMARY('gerald'));
      check('Gerald can still do the sample voice, and it downloads', g.rms > 0.01 && g.channels === 2);
      await p.click('#strip [data-voice="bloop"] .dl');
      check('a Bloop-ified hello prints as a WAV', await p.until(`__booth.lastDownload && __booth.lastDownload.id === 'bloop' && __booth.lastDownload.bytes > 44`));
      check('no errors in the console (denied)', p.errs.length === 0, p.errs.join(' | '));
    }

}

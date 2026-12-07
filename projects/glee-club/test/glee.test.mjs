// node projects/glee-club/test/glee.test.mjs
//   NO_BROWSER=1 ...   skip the headless Chromium (muted) self-test of index.html
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { spawn } from 'node:child_process';
import { translate, renderScoreJs, build, parse, midi } from '../translate.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const require = createRequire(import.meta.url);
const Glee = require('../glee.js');
require('../score.js');
const SCORE = globalThis.GLEE_SCORE;

test('score.js is exactly what translate.mjs makes from songs.rb', () => {
  assert.equal(read('score.js'), build());
});

test('the understudy reads the DSL the way Ruby does', () => {
  const src = [
    'song "A; #tricky title", tempo: 120, by: "Flutter" do  # comment',
    '  voice :gerald, wave: :square, volume: 0.5, pan: -0.25 do',
    '    honk :c5, :e5; rest; honk :g5, beats: 2',
    '    chord :c4, :e4, :g4, beats: 0.5',
    '    repeat 2 do',
    '      c5; fs4 2; bf3 0.5',
    '    end',
    '  end',
    '  voice :bloop, wave: :noise do',
    '    crunch 8.times; crunch 2, beats: 0.25; crunch',
    '  end',
    'end',
  ].join('\n');
  const [song] = translate(src).songs;
  assert.equal(song.title, 'A; #tricky title');
  const [g, b] = song.voices;
  assert.deepEqual([g.wave, g.volume, g.pan], ['square', 0.5, -0.25]);
  assert.deepEqual(g.events.slice(0, 6), [[0, 1, 72], [1, 1, 76], [3, 2, 79], [5, 0.5, 60], [5, 0.5, 64], [5, 0.5, 67]]);
  assert.deepEqual(g.events.slice(6, 9), [[5.5, 1, 72], [6.5, 2, 66], [8.5, 0.5, 58]]);
  assert.equal(g.beats, 5.5 + 2 * 3.5);
  assert.deepEqual([b.wave, b.volume, b.pan, b.events.length, b.beats], ['noise', 0.3, 0, 11, 5]);
  assert.ok(b.events.every((e) => e[2] === 'noise'));
  assert.equal(song.source.split('\n').length, 12);
});

test('the understudy refuses what it does not understand, with a line number', () => {
  const wrap = (body) => `song "X", tempo: 100, by: "Y" do\n  voice :v do\n${body}\n  end\nend`;
  assert.throws(() => translate(wrap('    kazoo :c5')), /songs\.rb:3: the understudy does not know this line/);
  assert.throws(() => translate(wrap('    honk :h9')), /songs\.rb:3: cannot read ":h9"/);
  assert.throws(() => translate(wrap('    rest 0')), /beats must be positive/);
  assert.throws(() => translate(wrap('    honk')), /does not know/);
  assert.throws(() => translate('song "X", tempo: 100, by: "Y" do\n  voice :v, wave: :kazoo do\n  end\nend'), /unknown wave kazoo/);
  assert.throws(() => translate('song "X", tempo: 9000, by: "Y" do\nend'), /tempo/);
  assert.throws(() => translate('song "X", tempo: 100, by: "Y" do\n  voice :v do\n  end\n  voice :v do\n  end\nend'), /two voices/);
  assert.throws(() => translate('song "X", tempo: 100, by: "Y" do\n  rest\nend'), /expected song, voice or end/);
  assert.throws(() => translate('song "X", tempo: 100, by: "Y" do'), /never closed/);
  assert.throws(() => parse('end'), /end without a block/);
  assert.equal(midi('c4'), 60);
  assert.equal(midi('as5'), 82);
  assert.equal(midi('bf3'), 58);
});

test('every song is short, sane, and the whole club sings', () => {
  assert.ok(SCORE.songs.length >= 3 && SCORE.songs.length <= 4);
  for (const s of SCORE.songs) {
    const d = Glee.duration(s);
    assert.ok(d > 5 && d < 20, `${s.title} lasts ${d} s`);
    assert.ok(s.voices.length >= 2);
    for (const v of s.voices) {
      assert.ok(Glee.WAVE_GAIN[v.wave] !== undefined, v.wave);
      for (const [start, beats, pitch] of v.events) {
        assert.ok(start >= 0 && beats > 0 && start + beats <= v.beats + 1e-9);
        assert.ok(pitch === 'noise' || (pitch >= 36 && pitch <= 96), `${s.title}: pitch ${pitch}`);
      }
    }
  }
  const names = SCORE.songs.flatMap((s) => s.voices.map((v) => v.name));
  for (const n of ['gerald', 'bloop', 'mayor_mittens']) assert.ok(names.includes(n), n);
  assert.ok(names.some((n) => n.includes('moth')));
});

test('seed and LCG match the Ruby (same numbers as test_glee_club.rb)', () => {
  assert.equal(Glee.seed(''), 2166136261);
  assert.equal(Glee.seed('a'), 3826002220);
  const s = Glee.seed('Ode to the Semicolon/bloop');
  assert.equal(s, 4241389407);
  const next = Glee.lcg(s);
  for (const x of [0.995145630557, 0.016771013150, 0.006731462665]) assert.ok(Math.abs(next() - x) < 1e-11);
});

test('glee.js and glee_club.rb agree on every synth constant', () => {
  const rb = read('glee_club.rb');
  const rbConst = (name) => Number(new RegExp(`^\\s*${name} = ([\\d._]+)`, 'm').exec(rb)[1].replaceAll('_', ''));
  for (const name of ['SAMPLE_RATE', 'TAIL', 'ATTACK', 'RELEASE', 'GATE', 'NOISE_DECAY', 'PURR_HZ']) {
    assert.equal(rbConst(name), Glee[name], name);
  }
  const gains = /WAVE_GAIN = \{(.*?)\}/.exec(rb)[1];
  const rbGains = Object.fromEntries([...gains.matchAll(/(\w+): ([\d.]+)/g)].map((m) => [m[1], Number(m[2])]));
  assert.deepEqual(rbGains, Glee.WAVE_GAIN);
  const waves = /WAVES = %i\[(.*?)\]/.exec(rb)[1].split(/\s+/).sort();
  assert.deepEqual(waves, Object.keys(Glee.WAVE_GAIN).sort());
});

test('index.html: sound only after a click, no network, no payments', () => {
  const html = read('index.html');
  assert.match(html, /<script src="glee\.js"><\/script>/);
  assert.match(html, /<script src="score\.js"><\/script>/);
  for (const bad of [/fetch\(/, /XMLHttpRequest/, /WebSocket/, /PaymentRequest/, /sendBeacon/, /autoplay/i]) assert.doesNotMatch(html + read('glee.js'), bad);
  // The only live AudioContext is made in ensureAudio(), which only click handlers call.
  assert.equal((html.match(/new \(window\.AudioContext/g) || []).length, 1);
  const calls = [...html.matchAll(/ensureAudio\(\)/g)].length;
  assert.equal(calls, 3, 'defined once, called from the Play and Play-all click handlers');
  assert.match(html, /addEventListener\('click'/);
});

// Headless Chromium over DevTools. --mute-audio ALWAYS: the club must not sing through the human's speakers.
async function withChromium(fn) {
  const profile = mkdtempSync(join(tmpdir(), 'glee-profile-'));
  const chrome = spawn('/usr/bin/chromium', ['--headless', '--mute-audio', '--disable-gpu', '--no-first-run',
    '--no-default-browser-check', '--autoplay-policy=user-gesture-required', `--user-data-dir=${profile}`,
    '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const wsUrl = await new Promise((res, rej) => {
      const timer = setTimeout(() => rej(new Error('chromium did not open a DevTools port')), 15000);
      let buf = '';
      chrome.stderr.on('data', (d) => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) { clearTimeout(timer); res(m[1]); } });
    });
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let nextId = 1;
    const pending = new Map();
    const errors = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
      const id = nextId++; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => send(m, p, sessionId);
    await S('Runtime.enable');
    await S('Page.enable');
    await S('Emulation.setDeviceMetricsOverride', { width: 1000, height: 900, deviceScaleFactor: 1, mobile: false });
    const ev = async (expression) => {
      const r = await S('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const goto = async (url) => {
      await S('Page.navigate', { url });
      for (let i = 0; i < 100 && (await ev('document.readyState')) !== 'complete'; i++) await new Promise((r) => setTimeout(r, 50));
    };
    const click = async (sel) => {
      const [x, y] = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      for (const type of ['mousePressed', 'mouseReleased']) await S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    };
    await fn({ ev, goto, click, errors });
    ws.close();
  } finally {
    chrome.kill();
    rmSync(profile, { recursive: true, force: true });
  }
}

test('index.html really plays every song, in headless Chromium (muted)', { skip: process.env.NO_BROWSER || !existsSync('/usr/bin/chromium') }, async () => {
  await withChromium(async ({ ev, goto, click, errors }) => {
    const url = pathToFileURL(join(root, 'index.html')).href;
    await goto(url + '?selftest');
    const report = await ev('window.__selftest');
    assert.equal(report.error, undefined, report.error);
    assert.equal(report.songs.length, SCORE.songs.length);
    assert.equal(report.liveContexts, 0, 'no live AudioContext without a click');
    report.songs.forEach((r, i) => {
      const s = SCORE.songs[i];
      assert.equal(r.title, s.title);
      assert.ok(Math.abs(r.seconds - Glee.duration(s)) < 0.01, `${s.title}: ${r.seconds} s`);
      assert.ok(r.peak > 0.05 && r.peak < 1, `${s.title}: peak ${r.peak}`);
      assert.ok(r.rms > 0.005, `${s.title}: rms ${r.rms}`);
      assert.ok(r.sources > 10);
    });

    await goto(url);
    assert.equal(await ev('document.querySelectorAll("li.song").length'), SCORE.songs.length);
    assert.equal(await ev('document.querySelectorAll("li.song canvas").length'), SCORE.songs.length);
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(await ev('window.__glee.liveContexts()'), 0, 'silence until a click');
    await click('li.song:nth-child(3) .play');
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(await ev('window.__glee.liveContexts()'), 1);
    assert.equal(await ev('window.__glee.state()'), 'running');
    const mittens = SCORE.songs[2].voices.reduce((n, v) => n + v.events.length + (v.wave === 'purr' ? v.events.length : 0), 0);
    assert.equal(await ev('window.__glee.sources()'), mittens);
    assert.match(await ev('document.getElementById("status").textContent'), /Mayor Mittens|shuffles/);
    await click('#play-all');
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(await ev('window.__glee.liveContexts()'), 1, 'one context, reused');
    assert.ok((await ev('window.__glee.sources()')) > mittens);
    await click('#stop');
    assert.equal(await ev('window.__glee.sources()'), 0);
    assert.equal(await ev('document.getElementById("status").textContent'), 'Hushed.');
    assert.deepEqual(errors, []);
  });
});

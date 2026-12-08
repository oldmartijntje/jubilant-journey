/* The Lamp Rodeo: the page (canvas, inputs, WebAudio). The physics lives in rodeo-physics.js. */
(function () {
  'use strict';
  const P = window.RodeoPhysics;
  const $ = id => document.getElementById(id);
  const canvas = $('arena'), g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const els = {
    announcer: $('announcer'), gate: $('gate'), saddle: $('saddle'), time: $('time'), best: $('best'),
    leanDot: $('lean-dot'), flapBar: $('flap-bar'), board: $('board'), wipe: $('wipe'), sound: $('sound'), calm: $('calm'),
    reinKeys: $('rein-keys'), reinMouse: $('rein-mouse'), reinPad: $('rein-pad'),
  };
  const STORE = 'lamp-rodeo-records';
  const urlSeed = (() => { const s = new URLSearchParams(location.search).get('seed'); return s != null && /^\d+$/.test(s) ? Number(s) >>> 0 : null; })();

  const S = {
    mode: 'idle',              // idle | riding | paused | thrown
    ride: null, chute: 0, acc: 0, lastTs: 0, thrownAt: 0, pausedBy: '',
    keys: {left: false, right: false}, flapQueued: false,
    pointer: 0, pointerDX: 0, locked: false, lockTried: false, lockFailed: false,
    stick: 0, padIndex: null, padId: '', padPrev: [],
    cheer: 0, shake: 0, flapAnim: 0, lastLineAt: -9, counts: {},
    board: [], freshRank: 0,
  };
  // A window for the test-taker (and the curious).
  const debug = window.__rodeo = {
    get mode() { return S.mode; }, get ride() { return S.ride; }, get locked() { return S.locked; },
    get inputs() { return {keys: P.keyLean(S.keys), stick: S.stick, pointer: S.pointer}; },
    get pad() { return S.padId; }, get board() { return S.board; },
    audioStarted: false, sounds: {}, rumbles: 0, lines: [], frames: 0,
  };

  /* ================================================================ sound (only after a click) */
  const audio = {ctx: null, master: null, noise: null, buzz: null, buzzGain: null};
  function ensureAudio() { // only ever called from click handlers
    if (!audio.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const ctx = audio.ctx = new AC();
      audio.master = ctx.createGain(); audio.master.gain.value = 0.5; audio.master.connect(ctx.destination);
      const len = ctx.sampleRate;
      audio.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = audio.noise.getChannelData(0), r = P.rng(7);
      for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
      // the bulb's buzz: a mains hum that is always there but silent until a ride
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter();
      audio.buzzGain = ctx.createGain(); audio.buzzGain.gain.value = 0;
      o.type = 'sawtooth'; o.frequency.value = 100; o2.type = 'square'; o2.frequency.value = 200.7;
      lp.type = 'lowpass'; lp.frequency.value = 650;
      o.connect(lp); o2.connect(lp); lp.connect(audio.buzzGain).connect(audio.master);
      o.start(); o2.start(); audio.buzz = lp;
      debug.audioStarted = true;
    }
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return audio.ctx;
  }
  const soundOn = () => audio.ctx && els.sound.checked;
  const counted = name => { debug.sounds[name] = (debug.sounds[name] || 0) + 1; };
  function env(gain, t, peak, attack, release) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
  }
  function noise(t, dur, type, freq, q, peak, out) {
    const ctx = audio.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
    s.buffer = audio.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    env(gn, t, peak, Math.min(0.02, dur / 3), dur);
    s.connect(f).connect(gn).connect(out || audio.master);
    s.start(t, (t * 7.3) % 0.5); s.stop(t + dur + 0.05);
    return f;
  }
  const SOUNDS = {
    /* a cartoon "whoa": a buzzy voice through two formants, gliding up and down */
    whoa() {
      const ctx = audio.ctx, t = ctx.currentTime + 0.01, o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(420, t + 0.18); o.frequency.exponentialRampToValueAtTime(190, t + 0.55);
      env(gn, t, 0.35, 0.04, 0.55);
      for (const [f, q] of [[700, 6], [1150, 8]]) {
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(f * 0.7, t);
        bp.frequency.linearRampToValueAtTime(f, t + 0.25); bp.Q.value = q; o.connect(bp).connect(gn);
      }
      gn.connect(audio.master); o.start(t); o.stop(t + 0.65);
    },
    /* moth meets lamp: a falling sine and a little click */
    bonk() {
      const ctx = audio.ctx, t = ctx.currentTime + 0.01, o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.3);
      env(gn, t, 0.8, 0.005, 0.35); o.connect(gn).connect(audio.master); o.start(t); o.stop(t + 0.4);
      noise(t, 0.04, 'highpass', 3000, 0.7, 0.4);
      // and a glassy ting from the bulb
      const b = ctx.createOscillator(), bg = ctx.createGain();
      b.frequency.value = 2637; env(bg, t + 0.02, 0.12, 0.003, 0.6); b.connect(bg).connect(audio.master); b.start(t); b.stop(t + 0.7);
    },
    /* the lamp's base thumping the sawdust */
    buck() {
      const ctx = audio.ctx, t = ctx.currentTime + 0.01, o = ctx.createOscillator(), gn = ctx.createGain();
      o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.18);
      env(gn, t, 0.6, 0.004, 0.22); o.connect(gn).connect(audio.master); o.start(t); o.stop(t + 0.3);
      noise(t, 0.12, 'lowpass', 500, 0.8, 0.35);
    },
    /* wings: a few quick filtered puffs */
    flap() {
      const t = audio.ctx.currentTime + 0.01;
      for (let i = 0; i < 4; i++) noise(t + i * 0.045, 0.035, 'bandpass', 900 + i * 120, 1.2, 0.25);
    },
    /* a crowd of tiny moths: a hiss of applause and dozens of high little cheers */
    cheer(size) {
      const ctx = audio.ctx, t = ctx.currentTime + 0.01, n = Math.round(14 + 26 * (size || 1)), r = P.rng(n * 31 + debug.frames);
      const clap = ctx.createGain(); clap.gain.value = 1; clap.connect(audio.master);
      noise(t, 1.4, 'bandpass', 2500, 0.6, 0.18 * (size || 1), clap);
      for (let i = 0; i < n; i++) {
        const st = t + r() * 1.2, f = 1800 + r() * 2600, o = ctx.createOscillator(), gn = ctx.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(f, st); o.frequency.exponentialRampToValueAtTime(f * (1.2 + r() * 0.5), st + 0.08);
        env(gn, st, 0.035, 0.01, 0.09 + r() * 0.08); o.connect(gn).connect(audio.master); o.start(st); o.stop(st + 0.25);
      }
    },
    tired() {
      const ctx = audio.ctx, t = ctx.currentTime + 0.01, o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = 'square'; o.frequency.setValueAtTime(180, t); o.frequency.linearRampToValueAtTime(140, t + 0.12);
      env(gn, t, 0.06, 0.01, 0.12); o.connect(gn).connect(audio.master); o.start(t); o.stop(t + 0.2);
    },
  };
  function play(name, arg) { if (!soundOn()) return; SOUNDS[name](arg); counted(name); }
  function setBuzz(level) { // follows the lamp's mood
    if (!audio.ctx) return;
    const v = soundOn() ? level : 0;
    audio.buzzGain.gain.setTargetAtTime(v, audio.ctx.currentTime, 0.05);
    audio.buzz.frequency.setTargetAtTime(500 + 2500 * Math.min(1, level * 8), audio.ctx.currentTime, 0.05);
  }

  /* ================================================================ gamepad rumble (guarded) */
  function currentPad() {
    if (!navigator.getGamepads) return null;
    let pads;
    try { pads = navigator.getGamepads() || []; } catch (_) { return null; }
    if (S.padIndex != null && pads[S.padIndex]) return pads[S.padIndex];
    for (const p of pads) if (p && p.connected !== false) return p;
    return null;
  }
  function rumble(strong, weak, ms) {
    const pad = currentPad(), act = pad && pad.vibrationActuator;
    if (!act || typeof act.playEffect !== 'function') return;
    try {
      const p = act.playEffect('dual-rumble', {startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak});
      if (p && typeof p.catch === 'function') p.catch(() => {});
      debug.rumbles++;
    } catch (_) { /* some pads have opinions */ }
  }

  /* ================================================================ the announcer */
  function say(type, vars, force) {
    const now = S.ride ? S.ride.t : performance.now() / 1000;
    if (!force && now - S.lastLineAt < 1.1) return;   // even announcers breathe
    S.counts[type] = (S.counts[type] || 0) + 1;
    const ride = S.ride;
    const line = P.announce(type, S.counts[type], Object.assign({
      lamp: ride ? ride.lamp : '', seed: ride ? ride.seed : 0, n: S.chute,
    }, vars || {}));
    if (!line) return;
    S.lastLineAt = now;
    els.announcer.textContent = line;
    els.announcer.classList.remove('flash'); void els.announcer.offsetWidth; els.announcer.classList.add('flash');
    debug.lines.push({type, line});
  }

  /* ================================================================ scoreboard */
  function loadBoard() {
    try { S.board = P.parseBoard(localStorage.getItem(STORE) || '[]'); } catch (_) { S.board = []; }
  }
  function saveBoard() { try { localStorage.setItem(STORE, JSON.stringify(S.board)); } catch (_) { /* private mode */ } }
  function renderBoard() {
    els.board.replaceChildren();
    if (!S.board.length) {
      const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'No riders yet. Be the first moth.';
      els.board.append(li);
    }
    S.board.forEach((e, i) => {
      const li = document.createElement('li');
      if (i + 1 === S.freshRank) li.className = 'fresh';
      const b = document.createElement('b'); b.textContent = P.formatTime(e.time);
      const sm = document.createElement('small'); sm.textContent = `on ${e.lamp} · ${P.grade(e.time)}${e.date ? ' · ' + e.date : ''}`;
      li.append(b, ' ', sm); els.board.append(li);
    });
    els.best.textContent = S.board.length ? P.formatTime(S.board[0].time) : '–';
  }

  /* ================================================================ ride lifecycle */
  function newSeed() { return urlSeed != null ? urlSeed : (Math.random() * 4294967296) >>> 0; }
  function startRide() {
    S.chute++;
    S.ride = P.createRide(newSeed());
    S.mode = 'riding'; S.acc = 0; S.freshRank = 0; S.counts = {}; S.lastLineAt = -9; S.pointer = 0; S.pointerDX = 0;
    S.flapQueued = false; S.cheer = 0.6;
    els.gate.hidden = true;
    renderBoard();
    say('start', {}, true);
    play('cheer', 0.6);
  }
  function pause(reason) {
    if (S.mode !== 'riding') return;
    S.mode = 'paused'; S.pausedBy = reason;
    say('paused', {}, true);
    els.saddle.textContent = 'Grab the reins'; els.gate.hidden = false;
    setBuzz(0);
  }
  function resume() {
    if (S.mode !== 'paused') return;
    S.mode = 'riding'; S.acc = 0; els.gate.hidden = true;
  }
  function thrown(e) {
    S.mode = 'thrown'; S.thrownAt = performance.now();
    const time = e.time, ride = S.ride;
    const res = P.addScore(S.board, {time, lamp: ride.lamp, seed: ride.seed, date: new Date().toISOString().slice(0, 10)});
    S.board = res.board; S.freshRank = res.rank; saveBoard(); renderBoard();
    say('thrown', {side: e.side, time: P.formatTime(time), grade: P.grade(time)}, true);
    if (res.rank) setTimeout(() => { if (S.mode === 'thrown') say('best', {time: P.formatTime(time), rank: res.rank}, true); }, 1600);
    play('whoa');
    setTimeout(() => play('bonk'), 520);
    if (res.rank === 1 || time >= 8) setTimeout(() => play('cheer', 1.2), 900);
    rumble(1, 1, 450);
    setBuzz(0);
    S.cheer = 1;
    setTimeout(() => {
      if (S.mode === 'thrown') { els.saddle.textContent = 'Ride again'; els.gate.hidden = false; }
    }, 900);
  }
  function onEvents(events) {
    for (const e of events) {
      switch (e.type) {
        case 'buck': play('buck'); rumble(Math.min(1, e.strength / 6), 0.5, 120); S.shake = Math.min(12, e.strength * 2);
          say('buck'); break;
        case 'wobble': play('whoa'); say('wobble', {side: e.side}, true); break;
        case 'recover': say('recover'); S.cheer = Math.max(S.cheer, 0.5); break;
        case 'flap': play('flap'); S.flapAnim = 0.35; say('flap'); break;
        case 'flap-tired': play('tired'); say('flap-tired'); break;
        case 'milestone': play('cheer', Math.min(1.5, 0.5 + e.seconds / 30)); S.cheer = 1; say('milestone', {s: e.seconds}, true); break;
        case 'thrown': thrown(e); break;
      }
    }
  }
  const canRestart = () => S.mode === 'idle' || (S.mode === 'thrown' && performance.now() - S.thrownAt > 700);
  function go() { // start, restart or resume, whichever makes sense
    if (S.mode === 'paused') resume();
    else if (canRestart()) startRide();
  }
  function queueFlap() { if (S.mode === 'riding') S.flapQueued = true; }

  /* ================================================================ Pointer Lock */
  function lockError() {
    if (S.lockFailed) return;     // the event and the rejected promise both arrive; announce once
    S.lockFailed = true;
    say('lockerror', {}, true);
  }
  function grabReins() {
    S.lockFailed = false;
    if (!canvas.requestPointerLock) { lockError(); return; }
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(lockError);
    } catch (_) { lockError(); }
  }
  document.addEventListener('pointerlockchange', () => {
    const was = S.locked;
    S.locked = document.pointerLockElement === canvas;
    if (S.locked) S.lockFailed = false;
    if (was && !S.locked) { S.pointer = 0; pause('mouse'); }  // Esc: the rider let go of the reins
    reins();
  });
  document.addEventListener('pointerlockerror', lockError);
  document.addEventListener('mousemove', e => { if (S.locked) S.pointerDX += e.movementX || 0; });

  canvas.addEventListener('click', () => {
    ensureAudio();
    if (S.locked) { if (S.mode === 'riding') queueFlap(); else go(); return; }
    go();
    grabReins();
  });
  els.saddle.addEventListener('click', () => {
    ensureAudio();
    const relock = S.mode === 'paused' && S.pausedBy === 'mouse';
    go();
    canvas.focus();
    if (relock) grabReins();
  });
  els.wipe.addEventListener('click', () => {
    ensureAudio();
    S.board = []; S.freshRank = 0; saveBoard(); renderBoard();
    els.announcer.textContent = 'The sawdust is raked. A fresh arena awaits.';
  });
  els.sound.addEventListener('change', () => { if (els.sound.checked) ensureAudio(); else setBuzz(0); });

  /* ================================================================ calm arena (reduced motion) */
  // The lamp still bucks (that's the ride), but the camera stops shaking and the signs stop flashing.
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const CALM = 'lamp-rodeo-calm';
  try { els.calm.checked = localStorage.getItem(CALM) === '1'; } catch (_) { /* private mode */ }
  const calm = () => calmQuery.matches || els.calm.checked;
  const applyCalm = () => document.documentElement.classList.toggle('calm', calm());
  calmQuery.addEventListener('change', applyCalm);
  els.calm.addEventListener('change', () => {
    try { localStorage.setItem(CALM, els.calm.checked ? '1' : '0'); } catch (_) { /* private mode */ }
    applyCalm();
  });
  applyCalm();

  /* ================================================================ keyboard */
  const LEFT = new Set(['ArrowLeft', 'KeyA']), RIGHT = new Set(['ArrowRight', 'KeyD']), FLAP = new Set(['Space', 'ArrowUp', 'KeyW']);
  document.addEventListener('keydown', e => {
    if (e.target instanceof HTMLInputElement) return;
    const onButton = e.target instanceof HTMLButtonElement;
    if (LEFT.has(e.code)) { S.keys.left = true; e.preventDefault(); }
    else if (RIGHT.has(e.code)) { S.keys.right = true; e.preventDefault(); }
    else if (FLAP.has(e.code) && !(onButton && e.code === 'Space')) { if (!e.repeat) queueFlap(); e.preventDefault(); }
    else if (e.code === 'Enter' && !onButton) { go(); e.preventDefault(); }   // silent unless you have clicked once
    else if (e.code === 'KeyP') { S.mode === 'paused' ? resume() : pause('keys'); }
    else if (e.code === 'Escape' && !S.locked) pause('keys');
    else return;
    reins();
  });
  document.addEventListener('keyup', e => {
    if (LEFT.has(e.code)) S.keys.left = false;
    if (RIGHT.has(e.code)) S.keys.right = false;
  });
  window.addEventListener('blur', () => { S.keys.left = S.keys.right = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause('hidden'); });

  /* ================================================================ Gamepad */
  window.addEventListener('gamepadconnected', e => {
    const pad = e.gamepad || currentPad();
    if (pad) { S.padIndex = pad.index; S.padId = pad.id || 'a gamepad'; }
    els.announcer.textContent = `A gamepad trots into the arena${pad && pad.id ? ': ' + pad.id.slice(0, 40) : ''}. Press A to ride!`;
    reins();
  });
  window.addEventListener('gamepaddisconnected', e => {
    if (!e.gamepad || e.gamepad.index === S.padIndex) { S.padIndex = null; S.padId = ''; S.stick = 0; S.padPrev = []; }
    reins();
  });
  function pollPad() {
    const pad = currentPad();
    if (!pad) { S.stick = 0; return; }
    if (S.padIndex == null) { S.padIndex = pad.index; S.padId = pad.id || 'a gamepad'; reins(); }
    const pressed = i => { const b = pad.buttons && pad.buttons[i]; return !!(b && (typeof b === 'object' ? b.pressed || b.value > 0.5 : b > 0.5)); };
    const edge = i => pressed(i) && !S.padPrev[i];
    let stick = P.deadzone(pad.axes ? pad.axes[0] : 0);
    if (pressed(14)) stick -= 1;
    if (pressed(15)) stick += 1;
    S.stick = P.clamp(stick, -1, 1);
    if (edge(0)) { if (S.mode === 'riding') queueFlap(); else go(); }
    if (edge(9)) { if (S.mode === 'riding') pause('pad'); else go(); }
    S.padPrev = (pad.buttons || []).map((_, i) => pressed(i));
  }

  function reins() {
    els.reinMouse.classList.toggle('on', S.locked);
    els.reinPad.classList.toggle('on', !!S.padId);
    els.reinPad.title = S.padId;
  }

  /* ================================================================ the loop */
  function frame(ts) {
    debug.frames++;
    const dt = S.lastTs ? Math.min(0.1, (ts - S.lastTs) / 1000) : 0;
    S.lastTs = ts;
    pollPad();
    S.pointer = P.pointerLean(S.pointer, S.pointerDX, dt); S.pointerDX = 0;
    if (S.mode === 'riding') {
      S.acc += dt;
      const lean = P.mixLean({keys: P.keyLean(S.keys), stick: S.stick, pointer: S.pointer});
      while (S.acc >= P.DT && S.mode === 'riding') {
        S.acc -= P.DT;
        const flap = S.flapQueued; S.flapQueued = false;
        onEvents(P.step(S.ride, {lean, flap}));
      }
      if (S.ride) setBuzz(S.mode === 'riding' ? 0.03 + Math.min(0.09, Math.abs(S.ride.lampVel) * 0.02) : 0);
    }
    S.cheer = Math.max(0.08, S.cheer - dt * 0.4);
    S.shake = Math.max(0, S.shake - dt * 40);
    S.flapAnim = Math.max(0, S.flapAnim - dt);
    hud();
    draw(ts / 1000);
    requestAnimationFrame(frame);
  }
  function hud() {
    const r = S.ride;
    els.time.textContent = P.formatTime(r ? r.t : 0);
    const lean = r && S.mode === 'riding' ? r.lean : P.mixLean({keys: P.keyLean(S.keys), stick: S.stick, pointer: S.pointer});
    els.leanDot.style.left = `${50 + lean * 46}%`;
    els.flapBar.style.width = `${r ? (1 - r.flapCool / r.rules.flapCooldown) * 100 : 100}%`;
  }

  /* ================================================================ drawing */
  const crowd = (() => { const r = P.rng(1933), list = [];
    for (let row = 0; row < 3; row++) for (let i = 0; i < 34; i++)
      list.push({x: 20 + i * 27.5 + (row % 2) * 13 + r() * 6, y: 318 + row * 24, hue: 25 + r() * 30, ph: r() * 6.28, size: 0.8 + r() * 0.35});
    return list; })();
  const HANG = {x: 160, y: 120};   // the arena light the thrown moth bonks into (on the left; mirrored for the right)

  function draw(t) {
    g.save();
    if (S.shake && !calm()) g.translate((Math.sin(t * 90) * S.shake) / 2, (Math.cos(t * 70) * S.shake) / 3);
    // the night sky and the festoon lights
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0d0e1a'); sky.addColorStop(0.55, '#1f1b2e'); sky.addColorStop(1, '#2a2030');
    g.fillStyle = sky; g.fillRect(-20, -20, W + 40, H + 40);
    g.strokeStyle = '#000a'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 40);
    for (let x = 0; x <= W; x += 80) g.quadraticCurveTo(x + 40, 70, x + 80, 40);
    g.stroke();
    for (let x = 40; x < W; x += 80) bulb(x, 58, 6, 0.6 + 0.4 * Math.sin(t * 3 + x));
    for (const side of [-1, 1]) hangingLamp(W / 2 + side * (W / 2 - HANG.x), HANG.y, t);

    // the stands and the tiny moth crowd
    g.fillStyle = '#2b1f1a'; g.fillRect(0, 300, W, 110);
    for (let row = 0; row < 3; row++) { g.fillStyle = row % 2 ? '#3a2a20' : '#33251c'; g.fillRect(0, 330 + row * 24, W, 6); }
    for (const m of crowd) {
      const hop = Math.max(0, Math.sin(t * (6 + m.ph) + m.ph)) * 9 * S.cheer;
      tinyMoth(m.x, m.y - hop, m.size, m.hue, Math.sin(t * 20 + m.ph) * S.cheer);
    }
    // the fence
    g.fillStyle = '#6b4426';
    for (let x = 0; x < W; x += 60) g.fillRect(x + 4, 395, 10, 70);
    g.fillRect(0, 405, W, 12); g.fillRect(0, 437, W, 12);
    // sawdust
    const dirt = g.createLinearGradient(0, 455, 0, H);
    dirt.addColorStop(0, '#8a6a43'); dirt.addColorStop(1, '#5c4128');
    g.fillStyle = dirt; g.fillRect(-20, 455, W + 40, H);
    g.fillStyle = '#0003'; g.beginPath(); g.ellipse(W / 2, 550, 120, 16, 0, 0, 6.29); g.fill();

    lamp(t);
    if (S.mode === 'thrown') flyingMoth(t);
    g.restore();

    if (S.mode === 'paused') banner('PAUSED', 'the reins are on the ground');
  }
  function bulb(x, y, r, glow) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r * 4);
    gr.addColorStop(0, `rgba(255,220,140,${0.5 * glow})`); gr.addColorStop(1, 'rgba(255,200,100,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 4, 0, 6.29); g.fill();
    g.fillStyle = '#ffe9b0'; g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill();
  }
  function hangingLamp(x, y, t) {
    const swing = Math.sin(t * 1.3 + x) * 0.05 + (S.mode === 'thrown' ? Math.sin(t * 9) * 0.12 * Math.max(0, 1 - (performance.now() - S.thrownAt) / 2500) : 0);
    g.save(); g.translate(x, 0); g.rotate(swing);
    g.strokeStyle = '#222'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, y - 18); g.stroke();
    g.fillStyle = '#3d4b3a'; g.beginPath(); g.moveTo(-26, y); g.lineTo(26, y); g.lineTo(10, y - 20); g.lineTo(-10, y - 20); g.closePath(); g.fill();
    bulb(0, y + 4, 7, 0.9);
    g.restore();
  }
  function tinyMoth(x, y, s, hue, wing) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = `hsl(${hue} 30% ${55 + wing * 5}%)`;
    g.beginPath(); g.ellipse(-5, -2, 6, 4 + wing * 2, -0.5, 0, 6.29); g.ellipse(5, -2, 6, 4 + wing * 2, 0.5, 0, 6.29); g.fill();
    g.fillStyle = `hsl(${hue} 25% 30%)`; g.beginPath(); g.ellipse(0, 0, 2.5, 6, 0, 0, 6.29); g.fill();
    g.restore();
  }

  const BASE = {x: W / 2, y: 548}, POLE = 230;
  function lamp(t) {
    const r = S.ride, angle = r ? r.lampAngle : Math.sin(t * 1.2) * 0.03;
    const glow = 0.75 + 0.25 * Math.sin(t * 37) * (S.mode === 'riding' ? Math.min(1, Math.abs(r.lampVel)) : 0.2);
    g.save(); g.translate(BASE.x, BASE.y); g.rotate(angle);
    // the cord, whipping like a tail
    g.strokeStyle = '#1a1a1a'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -4);
    const whip = r ? r.lampVel * 12 : 0;
    g.bezierCurveTo(-40, 10 + whip, -90, -10 - whip, -150, 6 + whip * 0.5); g.stroke();
    // base, pole, shade
    g.fillStyle = '#2b2b33'; g.beginPath(); g.ellipse(0, 0, 46, 10, 0, 0, 6.29); g.fill();
    g.fillStyle = '#b08a2e'; g.fillRect(-4, -POLE, 8, POLE);
    g.fillStyle = '#c9a046'; for (let y = -POLE + 40; y < 0; y += 60) g.fillRect(-7, y, 14, 6);
    bulb(0, -POLE + 12, 10, glow);
    const sh = g.createLinearGradient(-60, 0, 60, 0);
    sh.addColorStop(0, '#c8432b'); sh.addColorStop(0.5, '#e86a4a'); sh.addColorStop(1, '#a8331f');
    g.fillStyle = sh; g.beginPath();
    g.moveTo(-62, -POLE + 30); g.lineTo(62, -POLE + 30); g.lineTo(38, -POLE - 40); g.lineTo(-38, -POLE - 40); g.closePath(); g.fill();
    g.fillStyle = '#ffd98a'; for (let i = -54; i <= 54; i += 12) { g.beginPath(); g.arc(i, -POLE + 33, 3, 0, 6.29); g.fill(); }  // tassels
    // eyes on the shade, because of course the lamp has opinions
    g.fillStyle = '#2b0d07';
    const mad = S.mode === 'riding' ? 1 : 0.2;
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 16, -POLE - 6, 5, 6, 0, 0, 6.29); g.fill();
      g.strokeStyle = '#2b0d07'; g.lineWidth = 3; g.beginPath(); g.moveTo(s * 26, -POLE - 18 - 4 * mad); g.lineTo(s * 8, -POLE - 14 + 2 * mad); g.stroke(); }
    // the rider, perched on top
    if (S.mode !== 'thrown') {
      g.translate(0, -POLE - 40);
      g.rotate((r ? r.tilt : 0) - angle);
      rider(t, false);
    }
    g.restore();
  }
  function rider(t, dizzy) {
    const flap = S.flapAnim > 0 ? Math.sin(t * 60) : Math.sin(t * 8) * 0.25;
    const lean = S.ride ? S.ride.lean : 0;
    g.save(); g.translate(0, -34);
    // wings
    g.fillStyle = '#d7c49e'; g.strokeStyle = '#7a6040'; g.lineWidth = 1.5;
    for (const s of [-1, 1]) {
      g.save(); g.scale(s, 1); g.rotate(-0.3 - flap * 0.5 + (s === Math.sign(lean) ? 0.25 : 0));
      g.beginPath(); g.ellipse(22, -6, 24, 15, -0.4, 0, 6.29); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(17, 12, 14, 9, 0.5, 0, 6.29); g.fill(); g.stroke();
      g.fillStyle = '#9b7b52'; g.beginPath(); g.arc(24, -8, 5, 0, 6.29); g.fill(); g.fillStyle = '#d7c49e';
      g.restore();
    }
    // body
    g.fillStyle = '#8c7354'; g.beginPath(); g.ellipse(0, 6, 9, 22, 0, 0, 6.29); g.fill();
    g.fillStyle = '#a58a66'; g.beginPath(); g.arc(0, -18, 10, 0, 6.29); g.fill();
    // eyes
    g.fillStyle = '#111';
    if (dizzy) { g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.fillText('x  x', 0, -15); }
    else for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 4 + lean * 2, -19, 2.4, 0, 6.29); g.fill(); }
    // antennae
    g.strokeStyle = '#5a4630'; g.lineWidth = 1.5;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 4, -26); g.quadraticCurveTo(s * 10, -46, s * 18, -44); g.stroke(); }
    // the hat
    g.fillStyle = '#6b3f1d';
    g.beginPath(); g.ellipse(0, -28, 17, 4, 0, 0, 6.29); g.fill();
    g.beginPath(); g.moveTo(-9, -28); g.quadraticCurveTo(-10, -42, 0, -40); g.quadraticCurveTo(10, -42, 9, -28); g.closePath(); g.fill();
    g.fillStyle = '#c8432b'; g.fillRect(-9, -32, 18, 3);
    g.restore();
  }
  function flyingMoth(t) {
    // off it goes, in an arc, into the arena light on that side: BONK. Then it slides down, dizzy.
    const k = Math.min(1, (performance.now() - S.thrownAt) / 520);
    const side = S.ride.thrownSide || 1;
    const sx = BASE.x, sy = BASE.y - POLE - 74;
    const tx = W / 2 + side * (W / 2 - HANG.x), ty = HANG.y + 30;
    let x, y, spin;
    if (k < 1) { x = sx + (tx - sx) * k; y = sy + (ty - sy) * k - Math.sin(k * Math.PI) * 120; spin = side * k * 8; }
    else {
      const d = Math.min(1, (performance.now() - S.thrownAt - 520) / 900);
      x = tx - side * 30 * d; y = ty + (500 - ty) * d * d; spin = side * (8 + d * 2);
      if (d < 0.6) { g.fillStyle = '#ffe9b0'; g.font = 'bold 28px ' + getComputedStyle(document.body).getPropertyValue('--slab');
        g.textAlign = 'center'; g.fillText('BONK!', tx, ty - 40); }
      for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.1; g.fillStyle = '#ffd24a';
        g.beginPath(); g.arc(x + Math.cos(a) * 26, y - 50 + Math.sin(a) * 8, 3.5, 0, 6.29); g.fill(); }
    }
    g.save(); g.translate(x, y + 34); g.rotate(spin); rider(t, k >= 1); g.restore();
  }
  function banner(big, small) {
    g.fillStyle = '#000a'; g.fillRect(0, H / 2 - 60, W, 110);
    g.textAlign = 'center'; g.fillStyle = '#ffcf6b'; g.font = 'bold 54px serif'; g.fillText(big, W / 2, H / 2);
    g.font = '20px sans-serif'; g.fillStyle = '#f4e7cf'; g.fillText(small, W / 2, H / 2 + 34);
  }

  loadBoard(); renderBoard(); reins();
  requestAnimationFrame(frame);
})();

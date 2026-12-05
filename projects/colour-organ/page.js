// The Colour Organ's hands and ears: DOM, history, the picker and the sound.
// The thinking lives in organ.js.
(function () {
  'use strict';
  const O = window.ColourOrgan;
  const $ = id => document.getElementById(id);

  // ---------- feature detection ----------
  const parse = O.makeRouteParser(typeof window.URLPattern === 'function' ? window.URLPattern : null);
  const nav = window.navigation && typeof window.navigation.addEventListener === 'function'
    && typeof window.navigation.entries === 'function' ? window.navigation : null;
  const hasShowPicker = typeof HTMLInputElement.prototype.showPicker === 'function';
  const AC = window.AudioContext || window.webkitAudioContext || null;

  const state = {
    engine: {
      history: nav ? 'Navigation API' : 'history.pushState + popstate/hashchange',
      routes: parse.engine,
      picker: hasShowPicker ? 'showPicker()' : 'click() fallback',
      speculation: !!(window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules')),
    },
    played: [],      // every note that was played (or would have been, if asleep): { hex, why, name, sounded }
    pickerVia: null, // how the picker was last opened
    awake: false,
  };
  window.__organ = state; // for curious visitors and the tests

  // ---------- engine list ----------
  const engineList = [
    ['History', state.engine.history],
    ['Routes', state.engine.routes === 'URLPattern' ? 'URLPattern' : 'a regular expression (no URLPattern here)'],
    ['Colour picker', state.engine.picker],
    ['Speculation Rules', state.engine.speculation ? 'supported: the hall may prerender' : 'not supported: the hall loads the ordinary way'],
    ['Sound', AC ? 'Web Audio, asleep until your first click' : 'no Web Audio, so a very quiet organ'],
  ];
  function drawEngine() {
    const ul = $('engine'); ul.textContent = '';
    for (const [k, v] of engineList) {
      const li = document.createElement('li');
      const b = document.createElement('b'); b.textContent = k + ': ';
      li.append(b, v); ul.append(li);
    }
  }
  drawEngine();

  // ---------- presets: datalist + big keys ----------
  const presetBox = $('presets'), datalist = $('swatches');
  O.PRESETS.forEach((p, i) => {
    const opt = document.createElement('option');
    opt.value = '#' + p.hex; opt.label = p.name;
    datalist.append(opt);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'key preset';
    b.style.setProperty('--c', '#' + p.hex);
    b.dataset.hex = p.hex;
    b.setAttribute('aria-keyshortcuts', String(i + 1));
    const n = O.colourToNote(p.hex);
    b.title = p.name + ': ' + (n.rest ? 'a rest' : n.name + ', ' + n.timbre);
    const label = document.createElement('span'); label.className = 'key-label'; label.textContent = p.name;
    const k = document.createElement('kbd'); k.textContent = i + 1;
    b.append(label, k);
    b.addEventListener('click', () => goToNote(p.hex));
    presetBox.append(b);
  });

  // ---------- sound: off until the first click ----------
  let ctx = null, synth = null;
  const volume = $('volume'), volOut = $('vol-out'), muteBtn = $('mute');
  const showVol = () => { volOut.value = Math.round((+volume.value / O.MASTER_MAX) * 100) + '%'; };
  showVol();
  function wake() {
    if (state.awake || !AC) return;
    try {
      ctx = new AC();
      synth = O.createSynth(ctx, +volume.value);
      if (muteBtn.getAttribute('aria-pressed') === 'true') synth.setMuted(true);
      state.awake = true;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (!state.played.length) say('The organ is awake. Pick a colour.', 'Volume starts low. The speakers are sacred.');
    } catch (e) { console.warn('The organ would not wake:', e); }
    document.removeEventListener('pointerdown', wake, true);
    document.removeEventListener('keydown', wake, true);
  }
  document.addEventListener('pointerdown', wake, true);
  document.addEventListener('keydown', wake, true);
  volume.addEventListener('input', () => { showVol(); if (synth) synth.setVolume(+volume.value); });
  function toggleMute() {
    const m = muteBtn.getAttribute('aria-pressed') !== 'true';
    muteBtn.setAttribute('aria-pressed', String(m));
    muteBtn.firstChild.textContent = m ? 'Unmute (' : 'Mute (';
    if (synth) synth.setMuted(m);
  }
  muteBtn.addEventListener('click', toggleMute);

  // ---------- playing a note (sound + stage) ----------
  const WHY = {
    played: 'played',
    backwards: 'played backwards (you pressed Back)',
    forwards: 'replayed (you pressed Forward)',
    'standing still': 'played again',
    typed: 'played from the address bar',
  };
  function say(main, detail) { $('now-playing').textContent = main; $('now-detail').textContent = detail || ' '; }
  function playNote(hex, why) {
    const note = O.colourToNote(hex);
    const sounded = !!(synth && !synth.muted && !note.rest);
    if (synth) synth.play(note);
    state.played.push({ hex: note.hex, why, name: note.name, type: note.type, freq: note.freq, sounded });
    $('stage').style.setProperty('--c', '#' + note.hex);
    $('stage').classList.remove('flash'); void $('stage').offsetWidth; $('stage').classList.add('flash');
    const preset = O.PRESETS.find(p => p.hex === note.hex);
    const title = (preset ? preset.name + ' ' : '#' + note.hex + ' ') + (note.rest ? 'is a rest' : 'is ' + note.name);
    say(title + ', ' + (WHY[why] || why) + '.',
      note.rest ? 'Silence. Gerald is thinking.'
        : note.timbre + ' at ' + note.freq.toFixed(1) + ' Hz' + (synth ? (synth.muted ? ' (muted)' : '') : ' (silently: click anywhere to wake the organ)'));
  }

  // ---------- history: the song lives here ----------
  // Fallback bookkeeping when there's no Navigation API: our own copy of the entries, kept in sessionStorage.
  const LOG_KEY = 'colour-organ-log';
  let log = null, logIndex = 0;
  if (!nav) {
    try { const saved = JSON.parse(sessionStorage.getItem(LOG_KEY)); if (saved && Array.isArray(saved.urls)) log = saved.urls; } catch (e) {}
    const here = history.state && history.state.organ ? history.state.i : null;
    if (!log || here === null || here >= log.length) { log = [location.href]; logIndex = 0; history.replaceState({ organ: true, i: 0 }, ''); }
    else logIndex = here;
  }
  const saveLog = () => { try { sessionStorage.setItem(LOG_KEY, JSON.stringify({ urls: log })); } catch (e) {} };

  function entries() {
    if (nav) return { urls: nav.entries().map(e => e.url), current: nav.currentEntry ? nav.currentEntry.index : 0 };
    return { urls: log.slice(), current: logIndex };
  }

  function goToNote(hex) {
    const h = O.normaliseHex(hex);
    if (!h) return;
    const route = O.nextRoute(location.href, h, parse);
    if (nav) {
      // the navigate listener does the playing, for clicks and typed URLs alike
      const r = nav.navigate(route, { history: 'push' });
      r.finished.catch(() => {});
      r.committed.catch(() => {});
    } else {
      history.pushState({ organ: true, i: logIndex + 1 }, '', route);
      log = log.slice(0, logIndex + 1).concat(location.href); logIndex++; saveLog();
      playNote(h, 'played');
      drawStrip();
    }
  }

  if (nav) {
    nav.addEventListener('navigate', e => {
      if (!e.canIntercept || e.downloadRequest) return;
      const dest = new URL(e.destination.url), here = new URL(location.href);
      if (dest.origin !== here.origin || dest.pathname !== here.pathname || dest.search !== here.search) return; // somewhere else entirely (the hall, say)
      const r = parse(e.destination.url);
      let why = 'played';
      if (e.navigationType === 'traverse') why = O.traversalDirection(nav.currentEntry.index, e.destination.index);
      e.intercept({
        focusReset: 'manual',
        scroll: 'manual',
        handler() {
          if (r) playNote(r.hex, why);
          else say('Back to the silence before the song.', 'Press Forward to start it again.');
        },
      });
    });
    nav.addEventListener('currententrychange', drawStrip);
  } else {
    window.addEventListener('popstate', e => {
      const st = e.state;
      if (!st || !st.organ) return; // typed into the address bar: hashchange handles it
      const why = O.traversalDirection(logIndex, st.i);
      logIndex = st.i;
      const r = parse(location.href);
      if (r) playNote(r.hex, why);
      else say('Back to the silence before the song.', 'Press Forward to start it again.');
      drawStrip();
    });
    window.addEventListener('hashchange', () => {
      if (history.state && history.state.organ) return; // one of ours, already handled
      const r = parse(location.href);
      log = log.slice(0, logIndex + 1).concat(location.href); logIndex++; saveLog();
      history.replaceState({ organ: true, i: logIndex }, '');
      if (r) playNote(r.hex, 'typed');
      drawStrip();
    });
  }

  function jumpTo(entryIndex) {
    if (nav) {
      const e = nav.entries()[entryIndex];
      if (e) nav.traverseTo(e.key).finished.catch(() => {});
    } else history.go(entryIndex - logIndex);
  }
  function back() { if (nav) { if (nav.canGoBack) nav.back().finished.catch(() => {}); } else history.back(); }
  function forward() { if (nav) { if (nav.canGoForward) nav.forward().finished.catch(() => {}); } else history.forward(); }
  $('back').addEventListener('click', back);
  $('fwd').addEventListener('click', forward);

  // ---------- the strip of swatches ----------
  function currentSong() {
    const { urls, current } = entries();
    return { song: O.songFromUrls(urls, parse), current };
  }
  function drawStrip() {
    const { song, current } = currentSong();
    const strip = $('strip'); strip.textContent = '';
    if (!song.length) {
      const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'No notes yet. History is a blank stave.';
      strip.append(li);
    }
    for (const s of song) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'swatch';
      b.style.setProperty('--c', '#' + s.hex);
      b.dataset.hex = s.hex; b.dataset.index = s.index;
      const n = O.colourToNote(s.hex);
      b.setAttribute('aria-label', '#' + s.hex + ', ' + n.name + (s.index === current ? ' (you are here)' : s.index > current ? ' (the future)' : ''));
      if (s.index === current) { b.classList.add('here'); b.setAttribute('aria-current', 'step'); }
      if (s.index > current) b.classList.add('future');
      const lab = document.createElement('span'); lab.textContent = n.name; b.append(lab);
      b.addEventListener('click', () => jumpTo(s.index));
      li.append(b); strip.append(li);
    }
    $('hall-link').href = O.hallUrl(song.map(s => s.hex));
  }
  drawStrip();

  // ---------- playing the whole song (does not touch history) ----------
  function playSong(hexes, label) {
    if (!hexes.length) { say('There is no song yet.', 'Pick some colours first.'); return; }
    if (!synth) { say('The organ is asleep.', 'Click anything to wake it, then try again.'); return; }
    const t0 = ctx.currentTime + 0.05;
    hexes.forEach((h, i) => synth.play(O.colourToNote(h), 0.35, t0 + i * 0.3));
    state.played.push({ hex: null, why: label, count: hexes.length, sounded: !synth.muted });
    say('Playing ' + hexes.length + ' notes ' + label + '.', label === 'backwards' ? 'It sounds like a moth flying into a lamp in reverse.' : 'Bravo.');
  }
  $('play-all').addEventListener('click', () => playSong(currentSong().song.map(s => s.hex), 'forwards'));
  $('play-rev').addEventListener('click', () => playSong(O.reverseSong(currentSong().song).map(s => s.hex), 'backwards'));

  // ---------- the picker ----------
  const input = $('colour');
  function openPicker() {
    if (hasShowPicker) {
      try { input.showPicker(); state.pickerVia = 'showPicker'; return; }
      catch (e) { /* no user activation, or not allowed here: fall through */ }
    }
    try { input.click(); state.pickerVia = 'click'; } catch (e) { input.focus(); state.pickerVia = 'focus'; }
  }
  $('pick').addEventListener('click', openPicker);
  input.addEventListener('change', () => goToNote(input.value));

  // ---------- keyboard shortcuts ----------
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    const typing = t instanceof HTMLInputElement && t.type !== 'button' || t instanceof HTMLTextAreaElement;
    const onButton = t instanceof HTMLButtonElement || t instanceof HTMLAnchorElement;
    if (typing && t.type !== 'color') return;
    if ((e.key === ' ' && !onButton && !typing) || e.key === 'p' || e.key === 'P') { e.preventDefault(); openPicker(); return; }
    if (/^[1-9]$/.test(e.key) && O.PRESETS[+e.key - 1]) { e.preventDefault(); goToNote(O.PRESETS[+e.key - 1].hex); return; }
    if (e.key === '[') { e.preventDefault(); back(); return; }
    if (e.key === ']') { e.preventDefault(); forward(); return; }
    if (e.key === 'm' || e.key === 'M') { e.preventDefault(); toggleMute(); }
  });

  state.goToNote = goToNote; // handy for the console
  state.song = () => currentSong();
})();

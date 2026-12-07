/* The Word-by-Word Tea Taster: the page (DOM + WebAudio). The pure logic lives in taster-logic.js. */
(function () {
  'use strict';
  const T = window.TeaTaster;
  const $ = id => document.getElementById(id);
  const els = {
    samples: $('samples'), text: $('text'), locale: $('locale'), stamp: $('stamp'), pour: $('pour'), stop: $('stop'),
    sound: $('sound'), pace: $('pace'), paceOut: $('pace-out'), bubble: $('bubble'), tea: $('tea'), sentence: $('sentence'),
    card: $('card'), cardKind: $('card-kind'), cardWord: $('card-word'), cardScore: $('card-score'),
    cardGraphemes: $('card-graphemes'), cardCounts: $('card-counts'), cardNotes: $('card-notes'),
    verdict: $('verdict'), vLine: $('verdict-line'), vBiscuits: $('verdict-biscuits'), vFav: $('verdict-fav'), vPronounce: $('verdict-pronounce'),
    ledger: $('ledger'), table: document.querySelector('.table'),
  };
  // A little window for the test-taker (and the curious) to peek through.
  const debug = window.__taster = {audioStarted: false, sounds: 0, tastings: 0, done: false, last: null};

  /* ================================================================ sound (only after a click) */
  const audio = {ctx: null, master: null, noise: null};
  function ensureAudio() { // called from click handlers only
    if (!audio.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.55;
      audio.master.connect(audio.ctx.destination);
      const len = audio.ctx.sampleRate * 1.5;
      audio.noise = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const d = audio.noise.getChannelData(0);
      let seed = 12345; // deterministic noise, why not
      for (let i = 0; i < len; i++) { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; d[i] = seed / 2147483648 - 1; }
      debug.audioStarted = true;
    }
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return audio.ctx;
  }
  const soundOn = () => els.sound.checked && audio.ctx;

  function noiseSource(ctx) { const s = ctx.createBufferSource(); s.buffer = audio.noise; return s; }

  /* The slurp: filtered noise sweeping upwards (air through tea), then a few bubbles. */
  function slurp(p) {
    if (!soundOn()) return; const ctx = audio.ctx, t = ctx.currentTime + 0.02;
    const src = noiseSource(ctx), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    bp.type = 'bandpass'; bp.Q.value = p.q;
    bp.frequency.setValueAtTime(p.startFreq, t);
    bp.frequency.exponentialRampToValueAtTime(p.endFreq, t + p.duration);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9, t + 0.05);
    g.gain.setValueAtTime(0.9, t + p.duration * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + p.duration);
    src.connect(bp).connect(g).connect(audio.master);
    src.start(t, Math.random() * 0.3); src.stop(t + p.duration + 0.05);
    for (let i = 0; i < p.bubbles; i++) bubble(t + p.duration * (0.55 + 0.12 * i), p.bubbleFreq * (1 + 0.18 * i));
    debug.sounds++;
  }
  function bubble(t, f) {
    const ctx = audio.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.2, t + 0.04);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g).connect(audio.master); o.start(t); o.stop(t + 0.07);
  }
  /* A garnish (emoji) is crunched: three bursts of bright noise. */
  function crunch() {
    if (!soundOn()) return; const ctx = audio.ctx, t0 = ctx.currentTime + 0.02;
    for (let i = 0; i < 3; i++) {
      const t = t0 + i * 0.07, src = noiseSource(ctx), hp = ctx.createBiquadFilter(), g = ctx.createGain();
      hp.type = 'highpass'; hp.frequency.value = 2500 + i * 700;
      g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      src.connect(hp).connect(g).connect(audio.master); src.start(t, i * 0.2); src.stop(t + 0.06);
    }
    debug.sounds++;
  }
  /* A crumb (punctuation) is a tiny tick of the spoon. */
  function tick() {
    if (!soundOn()) return; const ctx = audio.ctx, t = ctx.currentTime + 0.02, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = 1900;
    g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g).connect(audio.master); o.start(t); o.stop(t + 0.1);
    debug.sounds++;
  }
  /* Between sentences, Gerald clinks his cup on the saucer. */
  function clink() {
    if (!soundOn()) return; const ctx = audio.ctx, t = ctx.currentTime + 0.02;
    for (const [f, a] of [[2380, 0.22], [3170, 0.14], [5120, 0.06]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      o.connect(g).connect(audio.master); o.start(t); o.stop(t + 0.75);
    }
    debug.sounds++;
  }
  /* The verdict: a pompous harrumph (two low, buzzy syllables). */
  function harrumph() {
    if (!soundOn()) return; const ctx = audio.ctx, t0 = ctx.currentTime + 0.05;
    [[150, 0], [118, 0.22]].forEach(([f, dt]) => {
      const t = t0 + dt, o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 0.85, t + 0.18);
      lp.type = 'lowpass'; lp.frequency.value = 700;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(lp).connect(g).connect(audio.master); o.start(t); o.stop(t + 0.22);
    });
    debug.sounds++;
  }
  function soundFor(item) {
    if (item.kind === 'sip') slurp(T.slurpParams(item.text, item.graphemes.length));
    else if (item.kind === 'garnish') crunch();
    else tick();
  }

  /* ================================================================ the menu */
  let activeSample = null;
  T.SAMPLES.forEach(s => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = s.label; b.dataset.sample = s.id; b.setAttribute('aria-pressed', 'false');
    b.lang = s.locale;
    b.addEventListener('click', () => chooseSample(s));
    els.samples.append(b);
  });
  function chooseSample(s) {
    activeSample = s.id;
    els.text.value = s.text; els.locale.value = s.locale;
    for (const b of els.samples.children) b.setAttribute('aria-pressed', String(b.dataset.sample === s.id));
    updatePassport();
  }
  els.text.addEventListener('input', () => {
    activeSample = null;
    for (const b of els.samples.children) b.setAttribute('aria-pressed', 'false');
  });

  function updatePassport() {
    const p = T.passport(els.locale.value.trim());
    const st = els.stamp;
    st.replaceChildren();
    st.classList.toggle('rejected', !p.ok);
    if (!p.ok) { st.textContent = p.reason; els.text.lang = ''; return p; }
    const native = document.createElement('span'); native.className = 'native'; native.textContent = p.nativeName; native.lang = p.tag;
    const row = (a, b) => { const r = document.createElement('span'); r.className = 'row'; r.append(Object.assign(document.createElement('span'), {textContent: a}), Object.assign(document.createElement('span'), {textContent: b})); return r; };
    st.append(native,
      row(p.languageName, p.scriptName + ' script'),
      row(p.regionName ? 'Region: ' + p.regionName : 'Region: unknown', p.direction.toUpperCase()),
      row(p.maximized, p.segmenterSupported ? 'Segmenter: admitted' : 'Segmenter: on probation'),
      Object.assign(document.createElement('span'), {className: 'row no', textContent: 'Stamp No. ' + p.stampNo + ' · Pond Customs'}));
    st.style.setProperty('--stamp', `hsl(${parseInt(p.stampNo, 10) % 360} 55% 38%)`);
    els.text.lang = p.tag; els.text.dir = p.direction; els.sentence.lang = p.tag; els.sentence.dir = p.direction;
    return p;
  }
  els.locale.addEventListener('input', updatePassport);
  els.pace.addEventListener('input', () => { els.paceOut.value = els.pace.value + ' ms'; });

  /* ================================================================ the tasting */
  let run = 0; // incremented to cancel a tasting in progress
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const say = text => { els.bubble.textContent = text; };

  function showCard(item) {
    const n = T.notesFor(item.text, item.graphemes.length);
    els.card.hidden = false;
    els.cardKind.textContent = item.kind === 'sip' ? 'A sip' : item.kind === 'garnish' ? 'A garnish' : 'A crumb';
    els.cardWord.textContent = item.text; els.cardWord.lang = els.sentence.lang;
    els.cardScore.textContent = item.kind === 'sip' ? n.score + ' / 100' : '';
    els.cardGraphemes.replaceChildren(...item.graphemes.map(g => Object.assign(document.createElement('li'), {textContent: g})));
    const pr = new Intl.PluralRules('en');
    const unit = (k, one, many) => `${k} ${pr.select(k) === 'one' ? one : many}`;
    els.cardCounts.textContent = `${unit(item.graphemes.length, 'grapheme', 'graphemes')} · ${unit(item.codePoints, 'code point', 'code points')} · ${unit(item.codeUnits, 'UTF-16 code unit', 'UTF-16 code units')}`;
    const rows = item.kind === 'sip'
      ? [['Body', n.body], ['Notes of', n.note], ['Finish', n.finish], ['Steeped', n.steep], ['Biscuit', n.biscuit ? 'Yes, one has earned it 🍪' : 'No']]
      : item.kind === 'garnish'
        ? [['Garnish', 'crunched politely'], ['Glued from', unit(item.codePoints, 'code point', 'code points') + ', yet ' + unit(item.graphemes.length, 'grapheme', 'graphemes')]]
        : [['Crumb', 'swept from the saucer']];
    els.cardNotes.replaceChildren(...rows.flatMap(([k, v]) => [Object.assign(document.createElement('dt'), {textContent: k}), Object.assign(document.createElement('dd'), {textContent: v})]));
    return n;
  }
  function remark(item, n) {
    if (item.kind === 'garnish') return `A garnish: “${item.text}”. ${item.codePoints} code points pretending to be one. Crunch.`;
    if (item.kind === 'crumb') return `“${item.text}”. A crumb. I shall ignore it.`;
    return `Ah. “${item.text}”. ${cap(n.body)}, with notes of ${n.note}. The finish: ${n.finish}.${n.biscuit ? ' A biscuit, please.' : ''}`;
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  function ledgerEntry(item, n) {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; li.className = item.kind + (item.kind === 'sip' && n.biscuit ? ' biscuit' : '');
    const w = Object.assign(document.createElement('span'), {className: 'w', textContent: item.text}); w.lang = els.sentence.lang;
    const note = item.kind === 'sip' ? `${n.body}; ${n.note} · ${n.score}` : item.kind === 'garnish' ? `garnish · ${item.graphemes.length} grapheme` : 'crumb';
    b.append(w, Object.assign(document.createElement('span'), {className: 'n', textContent: note}));
    b.addEventListener('click', () => { ensureAudio(); soundFor(item); showCard(item); say(remark(item, n)); });
    li.append(b); els.ledger.append(li);
  }

  async function pour() {
    const p = updatePassport();
    if (!p.ok) { say('I cannot taste tea with a forged passport. Fix the language tag.'); return; }
    const text = els.text.value;
    const me = ++run; debug.tastings++; debug.done = false;
    ensureAudio(); // the click on "Pour & taste" is what lets sound begin
    const sentences = T.taste(text, p.tag);
    const summary = T.summarise(sentences, p.tag);
    debug.last = {locale: p.tag, sentences, summary};

    // lay the sentence out as segments
    els.sentence.replaceChildren(); els.ledger.replaceChildren(); els.verdict.hidden = true; els.card.hidden = true;
    const spans = [];
    let at = 0;
    for (const s of sentences) for (const item of s.items) {
      if (item.index > at) els.sentence.append(text.slice(at, item.index)); // the whitespace in between
      const span = Object.assign(document.createElement('span'), {className: 'seg', textContent: item.text});
      spans[item.index] = span; els.sentence.append(span);
      at = item.index + item.text.length;
    }
    if (at < text.length) els.sentence.append(text.slice(at));
    const total = sentences.reduce((k, s) => k + s.items.length, 0);
    if (!total) { say('I cannot taste an empty cup.'); debug.done = true; return; }
    els.stop.disabled = false; els.pour.textContent = 'Pour again';
    say('Hush. I am tasting.');
    let k = 0;
    for (let si = 0; si < sentences.length; si++) {
      for (const item of sentences[si].items) {
        if (me !== run) return;
        const span = spans[item.index];
        els.sentence.querySelectorAll('.now').forEach(e => { e.classList.remove('now'); e.classList.add('tasted'); });
        if (span) { span.classList.add('now', item.kind); }
        const n = showCard(item);
        say(remark(item, n));
        soundFor(item);
        ledgerEntry(item, n);
        els.table.classList.remove('sipping'); void els.table.offsetWidth; if (item.kind === 'sip') els.table.classList.add('sipping');
        k++; els.tea.style.setProperty('--level', `${Math.max(4, 85 - 81 * k / total)}%`);
        const extra = item.kind === 'sip' ? T.slurpParams(item.text, item.graphemes.length).duration * 400 : 0;
        await wait(+els.pace.value + extra);
      }
      if (si < sentences.length - 1) { if (me !== run) return; clink(); say('*clink* One cleanses the palate between sentences.'); await wait(+els.pace.value); }
    }
    if (me !== run) return;
    els.sentence.querySelectorAll('.now').forEach(e => { e.classList.remove('now'); e.classList.add('tasted'); });
    finish(summary);
  }

  function finish(summary) {
    els.verdict.hidden = false;
    els.vLine.textContent = summary.line;
    els.vBiscuits.textContent = '🍪'.repeat(Math.min(summary.counts.biscuits, 24));
    els.vFav.replaceChildren();
    if (summary.favourites.length) {
      const fav = Object.assign(document.createElement('span'), {textContent: summary.favouritesLine}); fav.lang = els.sentence.lang;
      els.vFav.append('Finest leaves: ', fav, ` (average ${summary.average} / 100)`);
    }
    els.vPronounce.textContent = '“' + summary.pronouncement + '”';
    say(summary.pronouncement + ' Harrumph.');
    harrumph();
    els.stop.disabled = true;
    debug.done = true;
  }

  els.pour.addEventListener('click', pour);
  els.stop.addEventListener('click', () => {
    run++; els.stop.disabled = true; ensureAudio(); tick();
    say('*ptoo* Gerald spits it out. Most undignified.'); debug.done = true;
  });
  els.sound.addEventListener('change', () => { if (els.sound.checked) ensureAudio(); });

  chooseSample(T.SAMPLES[0]);
})();

// The Royal Archive of Sealed Scrolls: the reading room, the desk and the shelves.
// Every piece of text that reaches the page goes in by textContent. Scrolls from links are untrusted, and treated so.
'use strict';
(() => {
  const A = window.Archive;
  const $ = s => document.querySelector(s);
  const SVG = 'http://www.w3.org/2000/svg';

  /* ------------------------------------------------------------- tiny builders (textContent only, never innerHTML) */
  function el(tag, props = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else n.setAttribute(k, v);
    }
    for (const k of kids) n.append(k);
    return n;
  }
  function svgEl(tag, attrs = {}, text) {
    const n = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text !== undefined) n.textContent = text;
    return n;
  }

  /* ------------------------------------------------------------- colours */
  const COLOUR = /^#[0-9a-f]{6}$/;
  function normaliseColour(c) {
    c = String(c ?? '').trim().toLowerCase();
    if (COLOUR.test(c)) return c;
    if (/^#[0-9a-f]{3}$/.test(c)) return '#' + [...c.slice(1)].map(x => x + x).join('');
    const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(c);
    if (m) return '#' + m.slice(1, 4).map(x => Math.min(255, +x).toString(16).padStart(2, '0')).join('');
    return null;
  }
  function shade(hex, f) {   // f < 0 darkens towards black, f > 0 lightens towards white
    const n = parseInt(hex.slice(1), 16);
    return '#' + [n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f).toString(16).padStart(2, '0')).join('');
  }

  /* ------------------------------------------------------------- the wax seal, with His Mothship's crest */
  function wobble(cx, cy, r, seed) {
    const pts = [];
    for (let i = 0; i < 48; i++) {
      const t = i / 48 * Math.PI * 2;
      const rr = r + 2.6 * Math.sin(t * 7 + seed) + 1.6 * Math.sin(t * 11 + seed * 2.3) + 1.1 * Math.sin(t * 3 + seed * 0.7);
      pts.push(`${(cx + rr * Math.cos(t)).toFixed(2)} ${(cy + rr * Math.sin(t)).toFixed(2)}`);
    }
    return `M${pts.join(' L')} Z`;
  }
  const MOTH = [
    'M49.2 26.5 C42 16.5 31.5 17.5 32 25 C32.5 31 41.5 31.5 49.2 30.2 Z',      // forewing, left
    'M50.8 26.5 C58 16.5 68.5 17.5 68 25 C67.5 31 58.5 31.5 50.8 30.2 Z',      // forewing, right
    'M49.2 31.2 C42.5 32.5 37 37.5 40.5 40.2 C43.5 42 47.5 37.5 49.2 34 Z',    // hindwing, left
    'M50.8 31.2 C57.5 32.5 63 37.5 59.5 40.2 C56.5 42 52.5 37.5 50.8 34 Z',    // hindwing, right
  ];
  function drawSeal(svg, colour, initials, {seed = 1.7, label} = {}) {
    svg.replaceChildren();
    const c = COLOUR.test(colour) ? colour : '#7a1f2b';
    const dark = shade(c, -0.55), deep = shade(c, -0.65), light = shade(c, 0.5);
    svg.setAttribute('aria-label', label ?? `A wax seal in ${c}, stamped ${initials} beneath His Mothship's crest`);
    svg.dataset.colour = c;
    // two ribbon tails behind the wax
    svg.append(svgEl('path', {d: 'M40 70 L28 116 L36 110 L42 117 L50 74 Z', fill: dark}));
    svg.append(svgEl('path', {d: 'M60 70 L72 116 L64 110 L58 117 L50 74 Z', fill: shade(c, -0.3)}));
    // the wax itself, a little uneven, with a pressed ring
    svg.append(svgEl('path', {d: wobble(50, 50, 44, seed), fill: c, class: 'wax', stroke: deep, 'stroke-width': 1}));
    svg.append(svgEl('path', {d: wobble(50, 50, 40, seed + 1), fill: 'none', stroke: light, 'stroke-opacity': 0.35, 'stroke-width': 1.5}));
    svg.append(svgEl('circle', {cx: 50, cy: 50, r: 31, fill: shade(c, 0.1), stroke: dark, 'stroke-width': 2.2}));
    svg.append(svgEl('circle', {cx: 50, cy: 50, r: 28.5, fill: 'none', stroke: dark, 'stroke-width': 0.7, 'stroke-dasharray': '1.2 2'}));
    // the crest, embossed: a highlight just below, the impression above
    const crest = (fill, dy) => {
      const g = svgEl('g', {fill, transform: `translate(0 ${dy})`});
      for (const d of MOTH) g.append(svgEl('path', {d}));
      g.append(svgEl('ellipse', {cx: 50, cy: 31, rx: 1.6, ry: 6.5}));
      g.append(svgEl('path', {d: 'M49.4 25 C48 20.5 45.5 19 44 19 M50.6 25 C52 20.5 54.5 19 56 19', fill: 'none', stroke: fill, 'stroke-width': 0.9, 'stroke-linecap': 'round'}));
      return g;
    };
    svg.append(crest(light, 0.8), crest(dark, 0));
    const size = initials.length >= 3 ? 15 : initials.length === 2 ? 18 : 21;
    const text = (fill, dy) => svgEl('text', {x: 50, y: 64.5 + dy, 'text-anchor': 'middle', 'font-family': 'Georgia, serif', 'font-weight': 'bold',
      'font-size': size, 'letter-spacing': 1, fill}, initials);
    svg.append(text(light, 0.8), text(dark, 0));
    svg.append(svgEl('path', {d: 'M33 72 Q50 79 67 72', fill: 'none', stroke: dark, 'stroke-width': 0.8}));
  }

  /* ------------------------------------------------------------- state, for the curious (and the tests) */
  const state = {wax: '#7a1f2b', last: null, shown: null, nibbled: null, visit: [], unrolls: 0};
  let settled = Promise.resolve();

  /* ------------------------------------------------------------- the desk */
  const petitioner = $('#petitioner'), decree = $('#decree'), wax = $('#wax');
  const roll = () => document.querySelector('input[name=roll]:checked').value;
  function refreshPreview() {
    $('#count').textContent = decree.value.length;
    drawSeal($('#seal-preview'), state.wax, A.initials(petitioner.value));
  }
  function setWax(c, how) {
    const n = normaliseColour(c);
    if (!n) return false;
    state.wax = n;
    wax.value = n;
    $('#wax-hex').textContent = how ? `${n}, ${how}` : n;
    refreshPreview();
    return true;
  }
  petitioner.addEventListener('input', refreshPreview);
  decree.addEventListener('input', refreshPreview);
  wax.addEventListener('input', () => setWax(wax.value, 'from the pot'));

  // The EyeDropper: Chromium only, and only from a click. Elsewhere, the pot of wax (<input type=color>) does the job.
  const dropper = $('#eyedropper'), note = $('#eyedropper-note');
  if ('EyeDropper' in window) {
    dropper.hidden = false;
    note.textContent = 'Click, then click any colour on your screen: the wax will match it. Or choose from the pot.';
    dropper.addEventListener('click', async () => {
      try {
        const {sRGBHex} = await new window.EyeDropper().open();
        if (!setWax(sRGBHex, 'taken from your screen')) note.textContent = 'The Archivist could not make out that colour.';
        else note.textContent = 'The wax has been matched to your screen.';
      } catch (e) {
        note.textContent = e && e.name === 'AbortError' ? 'The petitioner changed their mind. The wax is unchanged.' : 'The eye-dropper slipped. Choose from the pot instead.';
      }
    });
  } else {
    note.textContent = 'This browser keeps no EyeDropper (a Chromium nicety), so choose your wax from the pot.';
  }

  const linkFor = fragment => location.href.replace(/#.*$/, '') + '#' + fragment;
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const firstLine = t => { const l = t.trim().split('\n')[0].trim(); return l.length > 60 ? l.slice(0, 57) + '…' : l; };

  $('#petition').addEventListener('submit', async ev => {
    ev.preventDefault();
    const btn = $('#seal');
    btn.disabled = true;
    try {
      if (!decree.value.trim()) { decree.focus(); return; }
      const s = await A.seal({decree: decree.value, petitioner: petitioner.value, colour: state.wax, date: today()}, roll());
      state.last = s;
      state.nibbled = null;
      const link = linkFor(s.fragment);
      $('#sealed').hidden = false;
      $('#ceremony').textContent = s.line;
      $('#weights').textContent = `${s.raw.length.toLocaleString('en')} bytes of decree, rolled into ${s.bytes.length.toLocaleString('en')} bytes of ${s.format === 'gzip' ? 'royal' : 'economy'} scroll, written as ${s.fragment.length.toLocaleString('en')} characters of link.`;
      $('#link').value = link;
      $('#open-new').href = link;
      $('#copy-status').textContent = '';
      $('#nibble-report').textContent = '';
      state.visit.unshift({title: firstLine(s.payload.d), note: `${s.payload.p || 'anonymous'}; ${s.format === 'gzip' ? 'royal roll' : 'economy roll'}; ${s.pct >= 0 ? `reduced ${s.pct}%` : `grown ${-s.pct}%`}`, colour: s.payload.c, fragment: s.fragment});
      try { sessionStorage.setItem('royal-archive-visit', JSON.stringify(state.visit.slice(0, 30))); } catch { /* the shelf forgets; no matter */ }
      renderShelf($('#shelf-visit'), state.visit, 'Nothing yet. The shelf waits.');
      open(s.fragment);
    } finally {
      btn.disabled = false;
    }
  });

  $('#copy').addEventListener('click', async () => {
    const field = $('#link');
    try {
      await navigator.clipboard.writeText(field.value);
      $('#copy-status').textContent = 'Copied. The scroll may now be sent by any courier.';
    } catch {
      field.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { /* no clipboard at all */ }
      $('#copy-status').textContent = ok ? 'Copied. The scroll may now be sent by any courier.' : 'The clipboard is locked. The link is selected: copy it by hand.';
    }
  });

  $('#nibble').addEventListener('click', async () => {
    const s = state.last;
    if (!s) return;
    const n = await A.nibble(s.bytes, s.format);
    const fragment = A.refragment(n.bytes, s.format);
    state.nibbled = {fragment, index: n.index};
    $('#nibble-report').textContent = `Bloop nibbled byte ${n.index} (${A.hex(n.before)} became ${A.hex(n.after)}), ${n.how}. ` +
      (s.format === 'gzip' ? 'The Archivist is unrolling it now.' : 'This is an economy roll, with no checksum. Let us see whether anyone notices.');
    open(fragment);
  });

  /* ------------------------------------------------------------- the reading room */
  function open(fragment) {
    if (location.hash.slice(1) === fragment) settle(fragment);
    else location.hash = fragment;   // hashchange will unroll it
  }
  function settle(fragment) {
    settled = settled.then(() => unrollInto(fragment)).catch(e => console.error(e));
    return settled;
  }
  window.addEventListener('hashchange', () => { if (location.hash.startsWith('#scroll=')) settle(location.hash.slice(1)); });

  async function unrollInto(fragment) {
    let result = null, error = null;
    try { result = await A.unroll(fragment); } catch (e) { error = e; }
    state.unrolls++;
    $('#empty-room').hidden = true;
    const info = result ?? error?.info ?? {};
    const nibbledAt = state.nibbled && state.nibbled.fragment === fragment ? state.nibbled.index : -1;
    if (result) {
      const p = result.payload;
      state.shown = {ok: true, payload: p, format: result.format};
      $('#refusal').hidden = true;
      $('#reading').hidden = false;
      $('#scroll-decree').textContent = p.d;
      $('#scroll-petitioner').textContent = p.p || 'a petitioner who did not give a name';
      $('#scroll-date').textContent = p.t ? `sealed ${p.t}` : '';
      drawSeal($('#scroll-seal'), p.c, A.initials(p.p), {seed: (A.crc32(new TextEncoder().encode(p.p)) % 1000) / 100});
      const s = $('#scroll');
      s.removeAttribute('data-unrolling'); void s.offsetWidth; s.setAttribute('data-unrolling', '');
      if (nibbledAt >= 0) $('#nibble-report').textContent += ' The Archivist noticed nothing amiss, and unrolled it. That is the trouble with economy rolls: read the decree closely.';
    } else {
      state.shown = {ok: false, kind: error.kind ?? 'unknown', message: error.message};
      $('#reading').hidden = true;
      $('#refusal').hidden = false;
      $('#refusal-title').textContent = error.kind ? error.message : 'The Archivist is unable to unroll this scroll.';
      $('#refusal-detail').textContent = error.detail ?? String(error);
      $('#refusal-browser').textContent = info.browserSays ? `The browser's own DecompressionStream said: ${info.browserSays}` : '';
    }
    renderNotes(info, nibbledAt);
  }

  /* ------------------------------------------------------------- the Archivist's notes */
  const REGION = ['b-magic', 'b-magic', 'b-method', 'b-flags', 'b-mtime', 'b-mtime', 'b-mtime', 'b-mtime', 'b-xfl', 'b-os'];
  const SHOW = 384;
  function renderNotes(info, nibbledAt) {
    const notes = $('#notes');
    if (!info.bytes) { notes.hidden = true; return; }
    notes.hidden = false;
    const b = info.bytes, h = info.header;
    const total = info.raw ? `It unrolls to ${info.raw.length.toLocaleString('en')} bytes. ` : '';
    $('#notes-summary').textContent = h
      ? `A royal roll of ${b.length.toLocaleString('en')} bytes: a ${h.headerLength}-byte gzip header, ${h.body.length.toLocaleString('en')} bytes of deflate, and an 8-byte trailer. ${total}`
      : `An economy roll of ${b.length.toLocaleString('en')} bytes of bare deflate: no header, no trailer, no checksum. ${total}`;
    const classOf = i => {
      if (!h) return 'b-body';
      if (i < 10) return REGION[i];
      if (i < h.headerLength) return 'b-extra';
      if (i >= h.trailer.offset + 4) return 'b-isize';
      if (i >= h.trailer.offset) return 'b-crc';
      return 'b-body';
    };
    const shown = new Set();
    for (let i = 0; i < Math.min(b.length, SHOW); i++) shown.add(i);
    if (h) for (let i = h.trailer.offset; i < b.length; i++) shown.add(i);
    if (nibbledAt >= 0) shown.add(nibbledAt);
    const dump = $('#hexdump');
    dump.replaceChildren();
    let lastRow = -1;
    for (const i of [...shown].sort((x, y) => x - y)) {
      const row = Math.floor(i / 16);
      if (row !== lastRow) {
        if (lastRow >= 0 && row > lastRow + 1) dump.append(`\n   … ${((row - lastRow - 1) * 16).toLocaleString('en')} bytes of deflate, which the Archivist summarises as "more of the same"`);
        if (lastRow >= 0) dump.append('\n');
        dump.append(i.toString(16).padStart(4, '0').replace(/.$/, '0') + '  ');
        for (let k = row * 16; k < i; k++) dump.append('   ');
        lastRow = row;
      }
      const span = el('span', {class: classOf(i) + (i === nibbledAt ? ' b-nibbled' : ''), text: A.hex(b[i])});
      if (i === nibbledAt) span.title = 'Bloop was here';
      dump.append(span, ' ');
    }
    const body = $('#fields tbody');
    body.replaceChildren();
    $('#fields').hidden = !h;
    if (h) {
      for (const f of h.fields) {
        const bytes = A.hexBytes(b.subarray(f.offset, f.offset + Math.min(f.length, 8))) + (f.length > 8 ? ' …' : '');
        const first = el('td', {}, el('span', {class: 'swatch ' + (f.offset < 10 ? REGION[f.offset] : 'b-extra')}), bytes);
        body.append(el('tr', {}, first, el('td', {text: f.name}), el('td', {class: 'v', text: f.value}), el('td', {text: f.note})));
      }
      const crcBytes = A.hexBytes(b.subarray(h.trailer.offset, h.trailer.offset + 4));
      const sizeBytes = A.hexBytes(b.subarray(h.trailer.offset + 4));
      body.append(el('tr', {}, el('td', {}, el('span', {class: 'swatch b-crc'}), crcBytes), el('td', {text: 'Checksum (CRC-32)'}),
        el('td', {class: 'v', text: h.trailer.crcHex}), el('td', {text: 'The CRC-32 of the decree before rolling, little-endian. On unrolling, the browser sums the words again; if the sums differ, the seal is broken.'})));
      body.append(el('tr', {}, el('td', {}, el('span', {class: 'swatch b-isize'}), sizeBytes), el('td', {text: 'Length (ISIZE)'}),
        el('td', {class: 'v', text: `${h.trailer.isize.toLocaleString('en')} bytes`}), el('td', {text: 'The decree\'s length before rolling, modulo 4 GiB. A second, cruder seal.'})));
    }
    $('#notes-trailer').textContent = h ? '' : 'Without a header there is nothing for the Archivist to annotate, and without a trailer nothing to check a nibble against.';
  }

  /* ------------------------------------------------------------- the shelves */
  function scrollIcon(colour) {
    const s = svgEl('svg', {class: 'roll', viewBox: '0 0 30 22', 'aria-hidden': 'true'});
    s.append(svgEl('rect', {x: 3, y: 5, width: 24, height: 12, rx: 2, fill: '#e9dbb6', stroke: '#8a6d2c', 'stroke-width': 1}));
    s.append(svgEl('ellipse', {cx: 3.5, cy: 11, rx: 2.5, ry: 6, fill: '#d8c597', stroke: '#8a6d2c', 'stroke-width': 1}));
    s.append(svgEl('circle', {cx: 17, cy: 15, r: 4.5, fill: COLOUR.test(colour) ? colour : '#555'}));
    return s;
  }
  function renderShelf(ul, items, emptyText) {
    ul.replaceChildren();
    if (!items.length) { ul.append(el('li', {class: 'empty', text: emptyText})); return; }
    for (const it of items) {
      const a = el('a', {href: '#' + it.fragment, text: it.title});
      a.addEventListener('click', ev => { ev.preventDefault(); state.nibbled = it.nibbled ?? null; open(it.fragment); });
      ul.append(el('li', {}, scrollIcon(it.colour), el('div', {}, a, el('small', {text: it.note}))));
    }
  }
  const HISTORIC_WAX = {ok: null, crc: '#e8b92f', palace: '#5aa02c'};
  const PRESET = ['#7a1f2b', '#2b4a7a', '#c9a24a'];
  renderShelf($('#shelf-historic'), A.HISTORIC.map((h, i) => ({...h, colour: HISTORIC_WAX[h.expect] ?? PRESET[i % 3]})));
  try {
    const saved = JSON.parse(sessionStorage.getItem('royal-archive-visit') ?? '[]');
    if (Array.isArray(saved)) state.visit = saved.filter(x => x && typeof x.fragment === 'string' && typeof x.title === 'string' && typeof x.note === 'string').slice(0, 30);
  } catch { /* a fresh visit */ }
  renderShelf($('#shelf-visit'), state.visit, 'Nothing yet. The shelf waits.');

  /* ------------------------------------------------------------- open the doors */
  refreshPreview();
  window.archive = {state, drawSeal, setWax, normaliseColour, settled: () => settled};
  if (location.hash.startsWith('#scroll=')) settle(location.hash.slice(1));
  settled.then(() => { document.documentElement.dataset.ready = 'yes'; });
})();

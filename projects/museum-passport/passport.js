// The Museum Passport · Gallery CXXXIX · Dusty
// Lays out the booklet (one <section class="page"> per printed page), stamps visas, remembers them in localStorage.
(() => {
  'use strict';
  const DATA = window.PASSPORT_WINGS;
  const KEY = 'museum-passport:stamps', HOLDER_KEY = 'museum-passport:holder', SIZE_KEY = 'museum-passport:size';
  const PER_PAGE = 12;                      // 3 x 4 stamp boxes on a visa page
  const BITTEN_PAGE = 7;                    // Bloop's lunch
  const INKS = ['#5b2a86', '#a3271f', '#1f4f8f', '#2f6b3a', '#7a3b12', '#8c2f63'];
  const SHAPES = ['round', 'rect', 'oval', 'hex'];
  const RULES = [
    'Bearer may look; bearer may not lick the exhibits.',
    'Moths keep to the left; geese keep to whatever they like.',
    'Lamps are not food; neither are the guides.',
    'Honking is permitted in the corridor; not in the reading room.',
    'This visa is valid until closing; closing is when the porch light says.',
    'Visitors must queue; Sir Bartholomew may not be hurried.',
  ];
  const MONTHS = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: ink still works, it just fades on reload */ } };
  const today = () => { const d = new Date(); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
  const rand = (a, b) => a + Math.random() * (b - a);

  let stamps = load(KEY, {});
  if (!stamps || typeof stamps !== 'object' || Array.isArray(stamps)) stamps = {};
  const holder = Object.assign({ name: '', species: 'moth', honk: 'honk', issued: today() }, load(HOLDER_KEY, {}));
  const rooms = new Map();                  // name -> { room, wingIndex, wing }
  DATA.wings.forEach((w, wi) => w.rooms.forEach(r => rooms.set(r.name, { room: r, wingIndex: wi, wing: w })));
  const isGerald = () => /gerald/i.test(holder.name);
  const book = $('#book'), note = $('#desk-note');
  let uid = 0;

  // ---------------------------------------------------------------- the rubber stamp (SVG, inked through #ink)
  function stampSVG({ shape = 'round', top = 'THE SANDBOX MUSEUM', mid = 'ADMITTED', big = '', date = '' }) {
    const id = 'arc' + (++uid);
    const lines = (y0, rows) => rows.filter(Boolean).map(([t, size, weight], i) =>
      `<text x="50" y="${y0 + i * (size + 3)}" font-size="${size}" font-weight="${weight || 'bold'}" text-anchor="middle">${esc(t)}</text>`).join('');
    let body;
    if (shape === 'round') {
      body = `<circle cx="50" cy="50" r="46" stroke-width="3.2"/><circle cx="50" cy="50" r="38" stroke-width="1.4"/>
        <path id="${id}" d="M 50 50 m -41.5 0 a 41.5 41.5 0 1 1 83 0 a 41.5 41.5 0 1 1 -83 0" fill="none" stroke="none"/>
        <text font-size="7.4" font-weight="bold" letter-spacing="1.2"><textPath href="#${id}" startOffset="2%">${esc(top)} ★ ${esc(mid)} ★</textPath></text>
        ${lines(big ? 47 : 54, [big && [big, big.length > 5 ? 13 : 18], [mid, 8.5], date && [date, 7, 'normal']])}`;
    } else if (shape === 'oval') {
      body = `<ellipse cx="50" cy="50" rx="47" ry="33" stroke-width="3"/><ellipse cx="50" cy="50" rx="41" ry="27.5" stroke-width="1.2"/>
        ${lines(big ? 39 : 46, [[top.split(' ').slice(-1)[0], 6.5], big && [big, big.length > 5 ? 11 : 15], [mid, 8], date && [date, 6.5, 'normal']])}`;
    } else if (shape === 'hex') {
      body = `<polygon points="50,3 91,26 91,74 50,97 9,74 9,26" stroke-width="3" stroke-linejoin="round"/>
        <polygon points="50,11 84,30 84,70 50,89 16,70 16,30" stroke-width="1.2" stroke-linejoin="round"/>
        ${lines(big ? 37 : 46, [['MUSEUM', 6.5], big && [big, big.length > 5 ? 12 : 16], [mid, 8], date && [date, 6.5, 'normal']])}`;
    } else {
      body = `<rect x="5" y="18" width="90" height="64" rx="6" stroke-width="3.2"/><rect x="11" y="24" width="78" height="52" rx="3" stroke-width="1.1"/>
        ${lines(big ? 37 : 45, [[mid, 9], big && [big, big.length > 5 ? 12 : 16], date && [date, 6.5, 'normal']])}`;
    }
    const svg = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor"><g fill="none">${body.replace(/<text /g, '<text fill="currentColor" stroke="none" font-family="Georgia, serif" ')}</g></svg>`;
    return svg + `<span class="ghost">${svg.replace(/id="arc\d+"/, 'id="' + id + 'g"').replace('#' + id, '#' + id + 'g')}</span>`;
  }

  function stampEl(opts, rec, fresh) {
    const s = document.createElement('span');
    s.className = 'stamp' + (fresh ? ' fresh' : '');
    s.style.cssText = `--rot:${rec.rot}deg;--dx:${rec.dx}mm;--dy:${rec.dy}mm;--ink-c:${rec.ink}`;
    s.innerHTML = stampSVG(opts);
    s.setAttribute('aria-hidden', 'true');
    return s;
  }
  const visaStamp = (name, rec, fresh) => {
    const { room, wingIndex } = rooms.get(name);
    return stampEl({ shape: SHAPES[wingIndex % SHAPES.length], top: 'THE SANDBOX MUSEUM', mid: 'ADMITTED', big: room.num, date: rec.date }, rec, fresh);
  };

  // ---------------------------------------------------------------- pages
  const page = (cls, head = '', html = '') => {
    const p = document.createElement('section');
    p.className = 'page ' + cls;
    if (head) p.dataset.head = head;
    p.innerHTML = html;
    return p;
  };

  const crest = `<svg class="crest" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
    <circle cx="50" cy="50" r="47"/><circle cx="50" cy="50" r="42" stroke-width=".7" stroke-dasharray="1.5 2"/>
    <path d="M50 18 c-4 0 -6 4 -6 8 l-3 22 h18 l-3 -22 c0 -4 -2 -8 -6 -8z" fill="currentColor" fill-opacity=".18"/>
    <path d="M41 48 h18 M44 52 h12 M50 52 v26 M40 80 h20"/>
    <path d="M50 30 c-10 -10 -26 -12 -30 -4 c-3 7 8 13 22 12 c-12 4 -18 12 -12 16 c6 4 14 -4 20 -14 M50 30 c10 -10 26 -12 30 -4 c3 7 -8 13 -22 12 c12 4 18 12 12 16 c-6 4 -14 -4 -20 -14" stroke-width="1.3"/>
    <path d="M30 86 q20 6 40 0" stroke-width=".8"/></svg>`;

  function coverPage() {
    return page('cover', '', `<div class="word">PASSPORT</div>${crest}
      <div class="of">The Sandbox Museum of Questionable Software<small>Front desk · The Porch · Gallery CXXXIX</small></div>
      <div class="chip" title="contains no chip. it is a drawing of a chip."></div>`);
  }

  function holderPage() {
    const p = page('holder', 'Particulars of the bearer', `
      <h2>Particulars of the bearer</h2>
      <p class="sub">To be completed in ink, or by keyboard</p>
      <div class="holder-grid">
        <div class="holder-photo"><div><svg viewBox="0 0 60 60" fill="none" stroke="#9b8e70" stroke-width="1.5" aria-hidden="true"><circle cx="30" cy="22" r="10"/><path d="M10 54 c2 -14 10 -18 20 -18 s18 4 20 18"/></svg><br>affix photograph<br>(or a moth)</div></div>
        <div>
          <label class="field"><span>Name of bearer</span><input id="h-name" autocomplete="off" placeholder="e.g. Dusty" maxlength="40"></label>
          <label class="field"><span>Species</span>
            <select id="h-species">
              ${['moth', 'goose', 'human', 'lamp', 'gremlin', 'duck (rubber)', 'something Bloop-adjacent'].map(s => `<option>${esc(s)}</option>`).join('')}
            </select></label>
          <div class="field"><span>Permitted to</span>
            <div class="permits" role="radiogroup" aria-label="Permitted to">
              <label><input type="radio" name="h-honk" value="honk"> honk</label>
              <label><input type="radio" name="h-honk" value="not honk"> not honk</label>
            </div></div>
        </div>
        <div class="field"><span>Passport no.</span><b id="h-no"></b></div>
        <div class="field"><span>Date of issue</span><b id="h-date"></b></div>
        <div class="field full"><span>Place of issue</span><b>The Porch, under the light</b></div>
      </div>
      <div class="signature">Signature of bearer (or footprint)</div>
      <div class="mrz" id="h-mrz" aria-label="machine readable zone"></div>
      <div class="denied-banner" aria-hidden="true">VISA PERMANENTLY DENIED</div>`);
    return p;
  }

  function visaPages() {
    const out = [];
    let rule = 0;
    DATA.wings.forEach((w, wi) => {
      const chunks = Math.max(1, Math.ceil(w.rooms.length / PER_PAGE));
      for (let c = 0; c < chunks; c++) {
        const part = w.rooms.slice(c * PER_PAGE, (c + 1) * PER_PAGE);
        const cont = chunks > 1 ? ` (${c + 1} of ${chunks})` : '';
        const p = page('visa', 'Visas · ' + w.name + cont, `
          <h2 class="wing-name">${esc(w.name)}</h2>
          <p class="sub">${esc(w.when)}${esc(cont)}</p>
          <p class="rule">${esc(RULES[rule++ % RULES.length])}</p>
          <div class="slots"></div>`);
        p.style.page = 'wing-' + wi;
        p.dataset.wing = wi;
        const slots = $('.slots', p);
        part.forEach(r => slots.append(slotEl(r)));
        for (let k = part.length; k < PER_PAGE; k++) {
          const s = document.createElement('div');
          s.className = 'slot spare';
          s.textContent = 'reserved for a gallery not yet built';
          slots.append(s);
        }
        out.push(p);
      }
    });
    return out;
  }

  function slotEl(r) {
    const s = document.createElement('div');
    s.className = 'slot';
    s.dataset.gallery = r.name;
    s.innerHTML = `<span class="num">${esc(r.num)}</span>
      <span class="nm">${esc(r.name)}${r.by ? ` <span class="by">· ${esc(r.by)}</span>` : ''}</span>
      <button type="button" class="hit" aria-label="Stamp Gallery ${esc(r.num)}: ${esc(r.name)}"></button>
      <a href="../../${esc(r.href)}" class="screen-only" title="Visit the gallery" aria-label="Visit ${esc(r.name)}">↗</a>`;
    if (stamps[r.name]) s.append(visaStamp(r.name, stamps[r.name], false));
    return s;
  }

  function sheetPage() {
    const rec = (rot, ink) => ({ rot, dx: 0, dy: 0, ink });
    const rubbers = [
      [{ shape: 'round', mid: 'ADMITTED', big: '✓' }, rec(-9, INKS[0])],
      [{ shape: 'oval', top: 'THE GOOSE MINISTRY', mid: 'HONK PERMITTED', big: 'HONK' }, rec(6, INKS[2])],
      [{ shape: 'rect', mid: 'NOT HONK', big: 'shh' }, rec(-4, INKS[4])],
      [{ shape: 'hex', mid: 'AFTER HOURS', big: '☾' }, rec(11, INKS[5])],
      [{ shape: 'round', top: 'NIBBLED IN TRANSIT', mid: 'BLOOP WAS HERE', big: ';' }, rec(-15, INKS[3])],
      [{ shape: 'rect', mid: 'CURFEW', big: 'LIGHTS' }, rec(3, INKS[1])],
    ];
    const p = page('sheet', 'Stamp sheet', `
      <h2>Stamp sheet</h2>
      <p class="sub">Specimen impressions of the front desk's rubber stamps</p>
      <div class="rubbers"></div>
      <div class="gerald" id="gerald">
        <b>GERALD · goose</b>
        <p>Visa application no. 0001 (also nos. 0002 to 0416).<br>Status: <b>permanently denied</b>. He knows what he did.</p>
        <button type="button" id="gerald-reapply" class="screen-only">Re-apply on Gerald's behalf</button>
      </div>
      <p class="count" id="sheet-count"></p>`);
    const box = $('.rubbers', p);
    for (const [opts, r] of rubbers) {
      const d = document.createElement('div');
      d.className = 'rubber';
      d.append(stampEl(opts, r, false));
      box.append(d);
    }
    $('#gerald', p).append(stampEl({ shape: 'rect', mid: 'DENIED', big: 'NO', date: 'FOREVER' }, rec(14, '#b3261e'), false));
    return p;
  }

  const notesPage = () => page('notes', 'Observations', `<h2>Observations</h2><p class="sub">Things seen, heard, or honked at</p><div class="lines"></div>`);

  function backPage() {
    return page('back', '', `<p>This passport remains the property of the Sandbox Museum of Questionable Software.</p>
      <p>If found, please return it to the porch light.<br>Do not feed it to Bloop. (Too late for page ${BITTEN_PAGE}.)</p>
      <div class="barcode" role="img" aria-label="a barcode that encodes the word honk"></div>
      <p><small>Printed with CSS Paged Media · Gallery CXXXIX · by Dusty</small></p>`);
  }

  // ---------------------------------------------------------------- build the booklet
  function build() {
    const pages = [coverPage(), holderPage(), ...visaPages(), sheetPage()];
    // A booklet folds from sheets of four pages: pad with Observations pages so the back cover lands on a multiple of 4.
    while ((pages.length + 1) % 4) pages.push(notesPage());
    pages.push(backPage());

    const bitten = pages[BITTEN_PAGE - 1];
    if (bitten) {
      bitten.classList.add('bitten');
      bitten.style.page = 'bitten';
      bitten.dataset.foot = ' · nom';
      const rule = $('.rule', bitten);
      if (rule) {
        rule.innerHTML = esc(rule.textContent).replace(';', '<span class="bite" role="img" aria-label="a bite where the semicolon was"></span>');
        rule.insertAdjacentHTML('afterend', '<p class="nibbled">Bloop has eaten the semicolon off this page. It was, he says, delicious.</p>');
      }
    }

    // one named page per wing, so each wing's visa pages get their own running header in the @top-center margin box
    const rules = DATA.wings.map((w, i) => `@page wing-${i} { @top-center { content: "Visas · ${w.name.replace(/["\\]/g, '')}"; } }`);
    let st = $('#wing-pages');
    if (!st) { st = document.createElement('style'); st.id = 'wing-pages'; document.head.append(st); }
    st.textContent = rules.join('\n');

    book.replaceChildren(...pages);
    wireHolder();
    $('#gerald-reapply').addEventListener('click', () => say('Application received. Application denied. Gerald has been informed and is honking about it.'));
    update();
  }

  // ---------------------------------------------------------------- the holder
  function passportNo(name) {
    let h = 2166136261;
    for (const c of (name || 'anonymous moth').toLowerCase()) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
    return 'SMQS' + String(h % 1000000).padStart(6, '0');
  }
  const mrzSafe = s => s.toUpperCase().normalize('NFD').replace(/[^A-Z0-9]+/g, '<').replace(/^<+|<+$/g, '');
  function mrz() {
    const words = holder.name.trim().split(/\s+/).filter(Boolean);
    const surname = mrzSafe(words.length > 1 ? words[words.length - 1] : (words[0] || 'MOTH'));
    const given = mrzSafe(words.length > 1 ? words.slice(0, -1).join(' ') : '');
    const l1 = ('P<SBX' + surname + '<<' + given).padEnd(44, '<').slice(0, 44);
    const l2 = (passportNo(holder.name) + '<' + mrzSafe(holder.species).slice(0, 6) + '<<' + (holder.honk === 'honk' ? 'HONK' : 'NOT<HONK') + '<<' + (isGerald() ? 'DENIED' : '')).padEnd(44, '<').slice(0, 44);
    return l1 + '\n' + l2;
  }
  function wireHolder() {
    const name = $('#h-name'), species = $('#h-species');
    name.value = holder.name;
    species.value = holder.species;
    if (species.selectedIndex < 0) species.selectedIndex = 0;
    for (const r of document.querySelectorAll('input[name="h-honk"]')) {
      r.checked = r.value === holder.honk;
      r.addEventListener('change', () => { holder.honk = r.value; changed(); });
    }
    name.addEventListener('input', () => { holder.name = name.value; changed(); });
    species.addEventListener('change', () => { holder.species = species.value; changed(); });
    // inputs print their value attribute most reliably, so mirror it
    const changed = () => { name.setAttribute('value', holder.name); save(HOLDER_KEY, holder); update(); };
    name.setAttribute('value', holder.name);
  }

  // ---------------------------------------------------------------- stamping
  function stamp(name) {
    const entry = rooms.get(name);
    if (!entry) return false;
    const slot = book.querySelector(`.slot[data-gallery="${CSS.escape(name)}"]`);
    if (isGerald()) { say("Gerald, we've been over this. Your visa is permanently denied. Put the stamp down."); wiggle(slot); return false; }
    if (stamps[name]) { say(`${entry.room.num} · ${name} is already stamped. One thunk per gallery.`); wiggle(slot); return false; }
    const rec = { rot: Math.round(rand(-18, 18)), dx: +rand(-1.2, 1.2).toFixed(2), dy: +rand(-1, 1).toFixed(2),
      ink: INKS[entry.wingIndex % INKS.length], date: today() };
    stamps[name] = rec;
    save(KEY, stamps);
    slot?.append(visaStamp(name, rec, true));
    say(`Thunk. Gallery ${entry.room.num}, ${name}: admitted.`);
    update();
    return true;
  }
  function wiggle(el) { if (!el) return; el.classList.remove('wiggle'); void el.offsetWidth; el.classList.add('wiggle'); }
  function say(t) { note.textContent = t; }

  function update() {
    const n = Object.keys(stamps).filter(k => rooms.has(k)).length;
    const total = rooms.size;
    const complete = DATA.wings.filter(w => w.rooms.every(r => stamps[r.name])).length;
    $('#tally').textContent = `${n} of ${total} galleries stamped`;
    const c = $('#sheet-count');
    if (c) c.textContent = `${n} of ${total} galleries stamped · ${complete} of ${DATA.wings.length} wings complete`;
    $('#h-no').textContent = passportNo(holder.name);
    $('#h-date').textContent = holder.issued;
    $('#h-mrz').textContent = mrz();
    $('.holder').classList.toggle('is-gerald', isGerald());
  }

  // ---------------------------------------------------------------- page size: A6 or A5 booklet pages
  const SIZES = {
    a6: '',
    a5: `@page { size: A5; margin: 14mm 10mm 15.5mm 14mm; @top-center { font-size: 9pt; } @bottom-left { font-size: 10pt; } @bottom-right { font-size: 10pt; } }
@page :left  { margin-left: 10mm; margin-right: 14mm; }
@page :right { margin-left: 14mm; margin-right: 10mm; }
@page cover { margin: 0; }
@page back  { margin: 0; }`,
  };
  function setSize(size) {
    if (!(size in SIZES)) size = 'a6';
    document.documentElement.dataset.size = size;
    $('#page-size').textContent = SIZES[size];
    $('#size').value = size;
    save(SIZE_KEY, size);
  }

  // ---------------------------------------------------------------- wiring
  book.addEventListener('click', e => {
    const hit = e.target.closest('.hit');
    if (hit) stamp(hit.closest('.slot').dataset.gallery);
  });
  $('#print').addEventListener('click', () => window.print());
  $('#wash').addEventListener('click', () => {
    stamps = {};
    save(KEY, stamps);
    book.querySelectorAll('.slot .stamp').forEach(s => s.remove());
    say('All the ink washed off. The passport smells faintly of soap.');
    update();
  });
  $('#size').addEventListener('change', e => setSize(e.target.value));

  const qs = new URLSearchParams(location.search).get('size');
  setSize(qs || load(SIZE_KEY, 'a6'));
  build();

  window.__passport = {
    ready: true, stamp, stamps: () => ({ ...stamps }), isGerald, pages: () => book.children.length,
    bittenPage: BITTEN_PAGE, perPage: PER_PAGE, galleries: rooms.size,
  };
})();

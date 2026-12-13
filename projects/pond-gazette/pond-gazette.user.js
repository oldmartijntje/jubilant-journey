// ==UserScript==
// @name         The Pond Gazette (the Sandbox Museum)
// @namespace    https://oldmartijntje.github.io/jubilant-journey/
// @version      1.0.0
// @description  The pond's own newspaper, delivered folded onto every page of the museum. Something is lost; find it and hand it in. Gallery CCXXIV, by Dusty.
// @author       Dusty (a moth)
// @match        https://oldmartijntje.github.io/jubilant-journey/*
// @match        http://127.0.0.1/*
// @match        http://localhost/*
// @match        file:///*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// @noframes
// ==/UserScript==

// Gallery CCXXIV of the Sandbox Museum of Questionable Software. By Dusty.
//
// The pond at the bottom of the museum's garden has a newspaper, and it has
// started delivering. On every museum page a folded copy lands on the doormat
// (bottom left). Open it for the news, the letters page, the small ads and the
// weather (wet).
//
// Something is lost. The Lost Property column says what, and where it was last
// seen: a real gallery somewhere else in the museum. Go there, find it on the
// floor (bottom right; it is a real button, so Tab reaches it), pick it up,
// and hand it in at the Gazette's desk from any page. The next edition notices.
// There are three things to lose, one after another, and each one changes the
// paper while it is missing: the first is the type case's letter Q, so until
// it comes home the whole paper is printed without one.
//
// Kind to the pages it lands on: it lives in one element in a shadow root, so
// it cannot restyle the page and the page cannot restyle it; it only runs on
// pages that look like the museum's (the front page, or a /projects/<name>/
// page), never sends anything anywhere, and remembers only a little JSON
// (GM_setValue, or localStorage when it is not running in Tampermonkey).
// "Not today" folds it away for this page; "Stop the paper" cancels delivery
// everywhere (the Tampermonkey menu starts it again). Escape closes it, focus
// comes home, and nothing moves at all for prefers-reduced-motion.
//
// The paper itself (the items, the editions, the rendering) is a plain object,
// PondGazette, that also loads in Node: see gazette.test.mjs.

(function () {
  'use strict';

  // ---------------------------------------------------------------- the paper (pure)

  var ITEMS = [
    {
      id: 'q', name: 'the letter between P and R', what: 'One letter, brass, about the size of a pea. Comes between P and R. Answers to nothing (it is a letter).',
      owner: 'the Gazette\'s type case', page: 'reading-room', place: 'the Reading Room', gallery: 'Gallery L',
      seen: 'Last seen being borrowed by somebody who wanted to read a book about ducks. Probably still between two quartos.',
      label: 'A small brass letter Q, lying on the floor. Pick it up.',
      picked: 'You pick up a small brass letter Q. It is warm, as if it has been reading. Hand it in at the Pond Gazette (the folded paper, bottom left).',
      returned: 'Q RETURNED: PAPER QUITE QUACKERS WITH JOY',
      thanks: 'The type case is whole again. Old Thaddeus Stickleback, our typesetter, slotted the Q back between P and R with a quiet click and then sat down for quite a long time. Readers may now enjoy questions, queues, quiche and quacking, all of which were unprintable last week.'
    },
    {
      id: 'spectacles', name: 'Ignatius Newt\'s reading spectacles', what: 'Reading spectacles, small, round, newt-sized, one arm mended with pondweed.',
      owner: 'our reporter, Ignatius Newt', page: 'lighthouse', place: 'Letters to a Lighthouse', gallery: 'Gallery XXVI',
      seen: 'Last seen on his nose, at the lighthouse, while he was squinting at the beam to see if it was news.',
      label: 'A tiny pair of round reading spectacles, one arm mended with pondweed. Pick them up.',
      picked: 'You pick up a tiny pair of round spectacles. They smell faintly of pond. Hand them in at the Pond Gazette (the folded paper, bottom left).',
      returned: 'NEWT SEES AGAIN: "IT WAS ALL NEWS," HE SAYS',
      thanks: 'Ignatius Newt has his spectacles back and has read his own notes for the first time in a week. They say "heron?", "HERON", "not a heron (a stick)" and "lunch". He is filing all four.'
    },
    {
      id: 'bonnet', name: 'the editor\'s rain bonnet', what: 'One rain bonnet, oilcloth, pond green, ribbons a little chewed. Fits a dabchick.',
      owner: 'our editor, Mrs Marguerite Dabchick', page: 'greenhouse', place: 'the Greenhouse', gallery: 'Gallery XLVI',
      seen: 'Last seen hanging on a tomato cane in the Greenhouse, where it is not even raining, which is the whole point of a greenhouse.',
      label: 'A small pond-green rain bonnet with chewed ribbons, hanging off a cane. Pick it up.',
      picked: 'You pick up a small pond-green rain bonnet. It is still damp, out of loyalty. Hand it in at the Pond Gazette (the folded paper, bottom left).',
      returned: 'EDITOR DRY ON TOP FOR FIRST TIME SINCE TUESDAY',
      thanks: 'Mrs Dabchick wishes it known that she did not cry when her bonnet came home, it was the rain. She has tied the ribbons in a double bow and will be wearing it to bed.'
    }
  ];

  function blank() { return { v: 1, pocket: null, returned: [], stopped: false }; }

  // Anything stored is only trusted as far as it can be checked.
  function tidy(raw) {
    var s = blank();
    if (!raw || typeof raw !== 'object') return s;
    var known = ITEMS.map(function (i) { return i.id; });
    if (Array.isArray(raw.returned)) {
      // returned in order, no repeats, only things that exist
      for (var k = 0; k < known.length && raw.returned.indexOf(known[k]) !== -1; k++) s.returned.push(known[k]);
    }
    if (typeof raw.pocket === 'string' && raw.pocket === nextLost(s)?.id) s.pocket = raw.pocket;
    s.stopped = raw.stopped === true;
    return s;
  }

  function nextLost(state) {
    for (var i = 0; i < ITEMS.length; i++) if (state.returned.indexOf(ITEMS[i].id) === -1) return ITEMS[i];
    return null;
  }

  function isMissing(state, id) { return state.returned.indexOf(id) === -1; }

  // Which museum page is this? '' for the front page, the folder name for a
  // project page, null for anything else (a stray file:// that is not ours).
  function pageOf(pathname, looksLikeFront) {
    var m = /\/projects\/([a-z0-9-]+)\/(?:index\.html?)?$/.exec(pathname || '');
    if (m) return m[1];
    return looksLikeFront ? '' : null;
  }

  // Where the museum starts, so the paper can link to a gallery from anywhere.
  function rootOf(href) {
    var i = href.indexOf('/projects/');
    if (i !== -1) return href.slice(0, i + 1);
    var clean = href.split(/[?#]/)[0];
    return clean.slice(0, clean.lastIndexOf('/') + 1);
  }

  function itemHere(state, page) {
    var lost = nextLost(state);
    if (!lost || state.pocket || state.stopped) return null;
    return lost.page === page ? lost : null;
  }

  function pickUp(state, id) {
    var lost = nextLost(state);
    if (!lost || lost.id !== id || state.pocket) return state;
    return { v: 1, pocket: id, returned: state.returned.slice(), stopped: state.stopped };
  }

  function handIn(state) {
    if (!state.pocket) return state;
    return { v: 1, pocket: null, returned: state.returned.concat([state.pocket]), stopped: state.stopped };
  }

  // While the Q is lost, the type case cannot print one.
  function ink(state, text) { return isMissing(state, 'q') ? String(text).replace(/[qQ]/g, '') : String(text); }

  function edition(state) {
    var no = state.returned.length + 1;
    var last = state.returned.length ? ITEMS.filter(function (i) { return i.id === state.returned[state.returned.length - 1]; })[0] : null;
    var lost = nextLost(state);
    var all = !lost;
    var ed = { no: no, headline: '', lede: [], columns: [], lost: lost, pocket: state.pocket };

    if (!last) {
      ed.headline = 'LETTER STOLEN FROM TYPE CASE: PAPER CARRIES ON REGARDLESS';
      ed.lede = [
        'Readers will notice something is wrong with the quality of this paper. A letter has gone missing from our type case overnight, and we have had to print the whole edition without it. Our typesetter, Old Thaddeus Stickleback, says he would rather not say which letter, because he cannot.',
        'Questions to the editor, please. Quacking to the usual place.'
      ];
    } else if (all) {
      ed.headline = 'VISITOR MADE FRIEND OF THE POND';
      ed.lede = [last.thanks, 'That is everything the pond had lost, all of it returned by the same kind visitor, who is hereby made a Friend of the Pond and may sit on any lily pad, except number 4, which is the heron\'s (he is not allowed, but nobody has told him).'];
    } else {
      ed.headline = last.returned;
      ed.lede = [last.thanks];
    }

    // From Our Reporter, who cannot read his own notes while his spectacles are lost.
    ed.columns.push(isMissing(state, 'spectacles') ? {
      title: 'From Our Reporter', paras: [
        'Ignatius Newt writes: "Ths wk at th pnd a lrg grey [smudge] stood on one [smudge] by the [smudge] for most of [smudge]. Is it news? Can\'t see. — I.N."',
        '(Our reporter has mislaid his reading spectacles and wrote this on the wrong side of a lily pad. We print it as received.)'
      ]
    } : {
      title: 'From Our Reporter', paras: [
        'Ignatius Newt writes: "This week at the pond a large grey heron stood on one leg by the reeds for most of Tuesday. On closer inspection, with spectacles, it was a stick. The stick is not allowed either. — I.N."'
      ]
    });

    ed.columns.push({
      title: 'Letters to the Editor', paras: [
        'Madam, — A goose came down to the pond on Thursday, honked at it, and left. I wish to complain about the goose. — A Frog, the Reeds. EDITOR: Baron Gerald has been informed. He honked.',
        'Dear Gazette, — Is the moon in the pond the real one? I have landed on it four times and it keeps breaking. — A Moth, the Lamp. EDITOR: It is not the real one, Dusty. Please stop landing on it.',
        'Sir or Madam, — A correspondent named Bloop has written to ask if we have any semicolons going. — The Post Room. EDITOR: We have none. Some weeks we cannot even manage all of the alphabet.',
        'Madam, — Why is the newspaper wet? — A Reader. EDITOR: It is a pond.'
      ]
    });

    ed.columns.push({
      title: 'Small Ads', paras: [
        'FOR SALE: one lily pad, slightly nibbled, pond view. Offers in flies.',
        'WANTED: quiet neighbours. No frogs. — A Frog.',
        'LESSONS: Swimming, by a duck. Floating, also by a duck. It is the same lesson; she just stops halfway.',
        'TO LET: one empty jam jar, south-facing, sunk. Suit a tadpole starting out.',
        'LOST? FOUND? Confused? See Lost Property, below. Everyone else does.'
      ]
    });

    ed.columns.push({
      title: 'Weather', paras: [
        'Wet. Tomorrow: wet, with outbreaks of pond. Rainfall: yes. Visibility, through water: poor. Outlook: damp, then a frog.',
        isMissing(state, 'bonnet')
          ? 'The editor reports that her head is also wet, as she has lost her rain bonnet (see Lost Property).'
          : 'The editor reports that she is wet everywhere except on top, which is a great improvement.'
      ]
    });

    return ed;
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // The paper's insides, as HTML. Every word in it is ours, and every word is escaped anyway.
  function renderPaper(state, ctx) {
    ctx = ctx || {};
    var ed = edition(state);
    var t = function (s) { return esc(ink(state, s)); };
    var h = [];
    h.push('<header class="mast">');
    h.push('<p class="kicker">' + t('Est. at the bottom of the garden · No. ' + ed.no + ' · Price: one damp crumb') + '</p>');
    h.push('<h2 id="pg-title" tabindex="-1">' + t('The Pond Gazette') + '</h2>');
    h.push('<p class="kicker">' + t('Printed on lily pads. Edited by Mrs Marguerite Dabchick. All the news that floats.') + '</p>');
    h.push('</header>');
    h.push('<article class="lead"><h3>' + t(ed.headline) + '</h3>');
    ed.lede.forEach(function (p) { h.push('<p>' + t(p) + '</p>'); });
    h.push('</article>');

    h.push('<section class="lost" aria-labelledby="pg-lost"><h3 id="pg-lost">' + t('Lost Property') + '</h3>');
    if (ed.pocket) {
      var it = ITEMS.filter(function (i) { return i.id === ed.pocket; })[0];
      h.push('<p>' + t('You are carrying ' + it.name + ', which belongs to ' + it.owner + '. The desk is open.') + '</p>');
      h.push('<p><button type="button" class="hand-in" data-act="hand-in">' + t('Hand in ' + it.name) + '</button></p>');
    } else if (ed.lost) {
      var url = ctx.root ? ctx.root + 'projects/' + ed.lost.page + '/index.html' : null;
      h.push('<p><b>' + t('LOST: ') + '</b>' + t(ed.lost.what) + '</p>');
      h.push('<p>' + t('Belongs to ' + ed.lost.owner + '. ' + ed.lost.seen) + '</p>');
      if (ctx.page === ed.lost.page) h.push('<p>' + t('You are in ' + ed.lost.place + ' now. Have a look on the floor.') + '</p>');
      else if (url) h.push('<p><a href="' + esc(url) + '">' + t('Go and look in ' + ed.lost.place + ' (' + ed.lost.gallery + ')') + '</a></p>');
      h.push('<p class="small">' + t('Reward: the gratitude of a pond, and a mention in the next edition.') + '</p>');
    } else {
      h.push('<p>' + t('Nothing lost. The Lost Property column has been given the week off and has gone to sit on a warm stone.') + '</p>');
    }
    h.push('</section>');

    ed.columns.forEach(function (c) {
      h.push('<section><h3>' + t(c.title) + '</h3>');
      c.paras.forEach(function (p) { h.push('<p>' + t(p) + '</p>'); });
      h.push('</section>');
    });

    h.push('<footer class="foot">');
    h.push('<button type="button" data-act="close">' + t('Fold it up') + '</button> ');
    h.push('<button type="button" data-act="stop">' + t('Stop the paper') + '</button>');
    h.push('<p class="small">' + t('Folding keeps it on the doormat. Stopping cancels delivery on every page; the Tampermonkey menu has "Resume the Pond Gazette".') + '</p>');
    h.push('</footer>');
    return h.join('');
  }

  // The lost thing, lying on the floor of its gallery.
  function renderItem(item) {
    var pic = {
      q: '<span class="glyph" aria-hidden="true">Q</span>',
      spectacles: '<svg aria-hidden="true" focusable="false" viewBox="0 0 40 16" width="40" height="16"><circle cx="9" cy="9" r="6"/><circle cx="31" cy="9" r="6"/><path d="M15 8 Q20 4 25 8 M3 8 L0 4 M37 8 L40 4"/></svg>',
      bonnet: '<svg aria-hidden="true" focusable="false" viewBox="0 0 36 24" width="36" height="24"><path d="M4 18 Q4 3 18 3 Q32 3 32 18 Z"/><path d="M8 18 L5 23 M28 18 L31 23"/></svg>'
    }[item.id] || '';
    return '<button type="button" class="found found-' + esc(item.id) + '" data-act="pick-up" aria-label="' + esc(item.label) + '">' + pic + '</button>';
  }

  var CSS = [
    ':host { all: initial; }',
    '.wrap { font: 15px/1.45 Georgia, "Times New Roman", serif; color: #1d1a14; }',
    'button { font: inherit; cursor: pointer; }',
    'button:focus-visible, a:focus-visible, h2:focus-visible { outline: 3px solid #1f4fbf; outline-offset: 2px; }',
    '.mat { position: fixed; left: 12px; bottom: 12px; z-index: 2147483000; display: flex; gap: 4px; align-items: stretch; }',
    '.mat button { color: #1d1a14; background: #f4efe1; border: 1px solid #5b5446; border-radius: 3px; padding: 6px 10px; box-shadow: 0 2px 6px rgba(0,0,0,.25); }',
    '.mat .open { font-weight: bold; letter-spacing: .02em; }',
    '.mat .carry { color: #ffffff; background: #2f5a3a; border-radius: 999px; padding: 0 6px; margin-left: 6px; font-size: 12px; }',
    '.paper { position: fixed; left: 12px; bottom: 56px; z-index: 2147483001; width: min(30rem, calc(100vw - 24px)); max-height: min(78vh, 46rem); overflow: auto;',
    '  color: #1d1a14; background: #f4efe1; border: 1px solid #5b5446; box-shadow: 0 6px 24px rgba(0,0,0,.35); padding: 14px 18px; box-sizing: border-box; }',
    '.paper[hidden], .mat[hidden], .found[hidden] { display: none; }',
    '.mast { text-align: center; border-bottom: 3px double #1d1a14; margin-bottom: 8px; }',
    '.mast h2 { font-size: 30px; margin: 2px 0; font-variant: small-caps; letter-spacing: .04em; }',
    '.kicker, .small { font-size: 12px; margin: 2px 0; color: #4a4336; }',
    'h3 { font-size: 16px; margin: 12px 0 4px; border-bottom: 1px solid #b8ae98; color: #1d1a14; }',
    '.lead h3 { font-size: 20px; line-height: 1.2; border: 0; }',
    'p { margin: 4px 0; }',
    'a { color: #24502f; }',
    '.lost { background: #e6eedd; color: #1d1a14; border: 1px dashed #2f5a3a; padding: 4px 10px 8px; margin-top: 10px; }',
    '.hand-in { color: #ffffff; background: #2f5a3a; border: 0; border-radius: 3px; padding: 6px 12px; }',
    '.foot { margin-top: 12px; border-top: 1px solid #b8ae98; padding-top: 8px; }',
    '.foot button { color: #1d1a14; background: #ffffff; border: 1px solid #5b5446; border-radius: 3px; padding: 4px 10px; }',
    '.found { position: fixed; right: 18px; bottom: 14px; z-index: 2147483000; color: #6b4e12; background: #fff7dc; border: 1px solid #8a6a2a; border-radius: 50%;',
    '  width: 52px; height: 52px; padding: 0; display: grid; place-items: center; box-shadow: 0 1px 4px rgba(0,0,0,.3); }',
    '.found svg { fill: none; stroke: currentColor; stroke-width: 2; }',
    '.found-bonnet svg path:first-child { fill: #2f5a3a; }',
    '.glyph { font: bold 28px Georgia, serif; }',
    '.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }',
    // Only those who have not asked for stillness get the paper sliding in, or the lost thing wobbling.
    '@media (prefers-reduced-motion: no-preference) {',
    '  .paper { animation: pg-unfold .25s ease-out; }',
    '  .found { animation: pg-wobble 4s ease-in-out infinite; }',
    '  @keyframes pg-unfold { from { transform: translateY(12px); opacity: 0; } to { transform: none; opacity: 1; } }',
    '  @keyframes pg-wobble { 0%, 90%, 100% { transform: none; } 94% { transform: rotate(-8deg); } 97% { transform: rotate(6deg); } }',
    '}',
    '@media print { .wrap { display: none; } }'
  ].join('\n');

  // The whole furniture of one page, for the Inspector to read without a browser.
  function renderShell(state, ctx) {
    var ed = edition(state);
    var lost = itemHere(state, ctx && ctx.page);
    return '<div class="wrap">' +
      '<div class="mat"><button type="button" class="open" data-act="toggle" aria-expanded="false" aria-controls="pg-paper">' +
      esc(ink(state, 'The Pond Gazette · No. ' + ed.no)) + (state.pocket ? '<span class="carry">' + esc(ink(state, 'carrying')) + '</span>' : '') + '</button>' +
      '<button type="button" data-act="not-today" aria-label="' + esc(ink(state, 'Not today: fold the Pond Gazette away on this page')) + '">×</button></div>' +
      '<section class="paper" id="pg-paper" aria-labelledby="pg-title" hidden>' + renderPaper(state, ctx) + '</section>' +
      (lost ? renderItem(lost) : '') +
      '<p class="sr" role="status" aria-live="polite"></p>' +
      '</div>';
  }

  var PondGazette = {
    ITEMS: ITEMS, CSS: CSS, blank: blank, tidy: tidy, nextLost: nextLost, pageOf: pageOf, rootOf: rootOf,
    itemHere: itemHere, pickUp: pickUp, handIn: handIn, ink: ink, edition: edition,
    renderPaper: renderPaper, renderItem: renderItem, renderShell: renderShell, esc: esc
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PondGazette;
    return;
  }

  // ---------------------------------------------------------------- the delivery (browser)

  var KEY = 'pond-gazette';
  var hasGM = typeof GM_getValue === 'function' && typeof GM_setValue === 'function';

  function load() {
    try {
      var raw = hasGM ? GM_getValue(KEY, null) : window.localStorage.getItem(KEY);
      return tidy(typeof raw === 'string' ? JSON.parse(raw) : raw);
    } catch (e) { return blank(); }
  }
  function save(s) {
    try {
      var json = JSON.stringify(s);
      if (hasGM) GM_setValue(KEY, json); else window.localStorage.setItem(KEY, json);
    } catch (e) { /* a paper that cannot remember is still a paper */ }
  }

  var host = null, root = null, open = false, page = null;

  function ctx() { return { page: page, root: rootOf(location.href) }; }

  function draw(focusAfter, say) {
    var state = load();
    root.innerHTML = '<style>' + CSS + '</style>' + renderShell(state, ctx());
    var paper = root.getElementById('pg-paper');
    var toggle = root.querySelector('[data-act="toggle"]');
    if (open) { paper.hidden = false; toggle.setAttribute('aria-expanded', 'true'); }
    if (say) root.querySelector('[role="status"]').textContent = say;
    if (focusAfter) {
      var f = root.querySelector(focusAfter);
      if (f) f.focus();
    }
  }

  function setOpen(want) {
    open = want;
    var paper = root.getElementById('pg-paper');
    var toggle = root.querySelector('[data-act="toggle"]');
    paper.hidden = !want;
    toggle.setAttribute('aria-expanded', String(want));
    if (want) { paper.scrollTop = 0; root.getElementById('pg-title').focus(); } else toggle.focus();
  }

  function off() {
    if (host) host.remove();
    host = null; root = null; open = false;
  }

  function act(name) {
    var s = load();
    if (name === 'toggle') return setOpen(!open);
    if (name === 'close') return setOpen(false);
    if (name === 'not-today') return off();
    if (name === 'stop') { s.stopped = true; save(s); return off(); }
    if (name === 'pick-up') {
      var lost = itemHere(s, page);
      if (!lost) return;
      save(pickUp(s, lost.id));
      return draw('[data-act="toggle"]', lost.picked);
    }
    if (name === 'hand-in') {
      var had = s.pocket;
      save(handIn(s));
      var item = ITEMS.filter(function (i) { return i.id === had; })[0];
      open = true;
      return draw('#pg-title', item ? 'Handed in. The Pond Gazette prints a new edition: ' + ink(load(), item.returned) : '');
    }
  }

  function deliver() {
    if (host || !document.body) return;
    var s = load();
    if (s.stopped) return;
    page = pageOf(location.pathname, !!document.querySelector('article.exhibit'));
    if (page === null) return; // not one of the museum's pages: no paper
    host = document.createElement('div');
    host.id = 'pond-gazette-host';
    root = host.attachShadow({ mode: 'open' });
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-act]');
      if (b) act(b.getAttribute('data-act'));
    });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); }
    });
    document.body.appendChild(host);
    draw();
  }

  try {
    if (typeof GM_registerMenuCommand === 'function') {
      GM_registerMenuCommand('Resume the Pond Gazette', function () { var s = load(); s.stopped = false; save(s); deliver(); });
      GM_registerMenuCommand('Stop the Pond Gazette', function () { var s = load(); s.stopped = true; save(s); off(); });
    }
    deliver();
  } catch (e) { /* never break the page it lands on */ }

  window.pondGazette = {
    off: off, act: act, state: load, isOpen: function () { return open; }, root: function () { return root; },
    reset: function () { save(blank()); off(); deliver(); }
  };
})();

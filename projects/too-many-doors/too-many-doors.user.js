// ==UserScript==
// @name         Too Many Doors (the Sandbox Museum)
// @namespace    https://oldmartijntje.github.io/jubilant-journey/
// @version      1.0.0
// @description  Every exhibit frame in the museum becomes a shut door. Roll a d20 to open the nearest one. Gallery CCXI, by Flutter.
// @author       Flutter (a moth)
// @match        https://oldmartijntje.github.io/jubilant-journey/*
// @match        http://127.0.0.1/*
// @match        http://localhost/*
// @match        file:///*
// @grant        none
// @run-at       document-idle
// @noframes
// ==/UserScript==

// Gallery CCXI of the Sandbox Museum of Questionable Software. By Flutter.
//
// There are too many doors. Every exhibit frame on the museum's front page is
// shut behind one (over two hundred of them). A little d20 in the corner rolls
// to open the nearest shut door, against that door's DC:
//   - a natural 1: you bonk into the door frame (a moth's speciality); it stays shut
//   - a natural 20: every door in that row swings open
//   - otherwise: roll >= DC opens it; anything less and it's stuck
// A door's DC comes from its gallery number (newer doors have fresher paint
// and stick more), +2 if Baron Gerald is behind it, holding it shut.
//
// It never sends anything anywhere, never stores anything, and the
// "Take the doors off" button puts the museum back exactly as it was.
//
// The rules are a plain object (TooManyDoors) that also loads in Node, so
// `node --test` can check them: see doors.test.mjs.

(function () {
  'use strict';

  // ------------------------------------------------------------ the rules (pure)

  const ROMAN = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

  function romanToInt(s) {
    let total = 0;
    for (let i = 0; i < s.length; i++) {
      const v = ROMAN[s[i]];
      const next = ROMAN[s[i + 1]] || 0;
      if (v === undefined) return null;
      total += v < next ? -v : v;
    }
    return total || null;
  }

  /** "... · The Bee Pool, Gallery CCVII" -> 207. No gallery number -> null. */
  function galleryNumber(text) {
    const m = /\bGallery ([IVXLCDM]+)\b/.exec(text || '');
    return m ? romanToInt(m[1]) : null;
  }

  const DC_MIN = 4;
  const DC_MAX = 19;
  const DC_UNKNOWN = 10;

  /** The difficulty of a door: 4 for Gallery I, one more every 20 galleries, at most 19; +2 for a goose. */
  function dcFor(door) {
    let dc = door.gallery == null ? DC_UNKNOWN : DC_MIN + Math.floor(door.gallery / 20);
    if ((door.tags || []).includes('gerald')) dc += 2;
    return Math.max(DC_MIN, Math.min(DC_MAX, dc));
  }

  /** A d20 from any rng that returns [0, 1). */
  function rollD20(rng) {
    const r = Math.floor(rng() * 20) + 1;
    return Math.max(1, Math.min(20, r));
  }

  /** What a roll does to a door with this DC: 'bonk', 'everything', 'open' or 'stuck'. */
  function resolve(roll, dc) {
    if (roll === 1) return 'bonk';
    if (roll === 20) return 'everything';
    return roll >= dc ? 'open' : 'stuck';
  }

  /** The shut door whose middle is closest to y (ties go to the one higher up the page). */
  function nearest(doors, y) {
    let best = null;
    for (const d of doors) {
      if (d.open) continue;
      const dist = Math.abs(d.top + d.height / 2 - y);
      if (best === null || dist < best.dist || (dist === best.dist && d.top < best.door.top)) best = { door: d, dist };
    }
    return best ? best.door : null;
  }

  /** The doors in the same row as target (their tops within 4 px of each other). */
  function rowOf(doors, target) {
    return doors.filter(d => Math.abs(d.top - target.top) < 4);
  }

  /**
   * One turn. doors: [{id, top, height, open, gallery, tags}]. target: a door id, or null for the nearest to y.
   * Returns { outcome, roll, dc, target, opened: [ids] } and changes nothing; apply() does that.
   */
  function play(doors, roll, target, y) {
    const door = target != null ? doors.find(d => d.id === target && !d.open) : nearest(doors, y);
    if (!door) return { outcome: 'none', roll, dc: null, target: null, opened: [] };
    const dc = dcFor(door);
    const outcome = resolve(roll, dc);
    let opened = [];
    if (outcome === 'open') opened = [door.id];
    if (outcome === 'everything') opened = rowOf(doors, door).filter(d => !d.open).map(d => d.id);
    return { outcome, roll, dc, target: door.id, opened };
  }

  /** A new list of doors with the turn's doors opened. */
  function apply(doors, turn) {
    const set = new Set(turn.opened);
    return doors.map(d => (set.has(d.id) ? Object.assign({}, d, { open: true }) : d));
  }

  function shut(doors) {
    return doors.filter(d => !d.open).length;
  }

  function tally(doors) {
    const n = shut(doors);
    if (n === 0) return 'Every door is open. There were too many. You did it anyway.';
    if (n === 1) return '1 door still shut, of ' + doors.length + '. Just the one. It knows.';
    return n + ' doors still shut, of ' + doors.length + '. Too many doors.';
  }

  const STUCK = ['Fresh paint, probably.', 'Something on the other side is leaning on it. It honks.', 'You push. It says PULL.',
    'It opens a crack, sees you, and shuts again.', 'Behind it you can hear another door.'];

  /** What the narrator says about a turn. name: what is behind the door (the exhibit's name). */
  function say(turn, name) {
    const r = 'You roll ' + turn.roll + (turn.dc != null ? ' against DC ' + turn.dc : '') + '. ';
    switch (turn.outcome) {
      case 'none': return 'There are no shut doors left. You roll the die anyway. It is a ' + turn.roll + '. Nothing happens.';
      case 'bonk': return r + 'Natural 1! You fly straight into the door frame. BONK. The door to ' + name + ' stays shut.';
      case 'everything': return r + 'Natural 20! You fling the door to ' + name + ' open so hard that the whole row opens: ' +
        turn.opened.length + (turn.opened.length === 1 ? ' door.' : ' doors.');
      case 'open': return r + 'The door to ' + name + ' creaks open.';
      default: return r + 'The door to ' + name + ' is stuck. ' + STUCK[turn.roll % STUCK.length];
    }
  }

  /** A small seeded rng (mulberry32), for tests and the Basement. The browser uses Math.random. */
  function seeded(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const TooManyDoors = { romanToInt, galleryNumber, dcFor, rollD20, resolve, nearest, rowOf, play, apply, shut, tally, say, seeded,
    DC_MIN, DC_MAX, DC_UNKNOWN };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = TooManyDoors;
    return;
  }
  if (typeof document === 'undefined') return;

  // ------------------------------------------------------------ the doors (DOM)

  const PREFIX = 'tmd-';
  const css = `
  .${PREFIX}door { position: absolute; inset: 0; z-index: 3; cursor: pointer; border: 0; padding: 0; margin: 0;
    background: repeating-linear-gradient(90deg, #7a4b23 0 18px, #6b4120 18px 20px), #7a4b23;
    box-shadow: inset 0 0 0 6px #5a3518, inset 0 0 0 9px #8f5d2e; transform-origin: left center;
    transition: transform .45s ease, opacity .45s ease; display: grid; place-items: center; font: 600 .8rem/1.2 Georgia, serif; color: #f4e3c3; }
  .${PREFIX}door::after { content: ""; position: absolute; right: 14%; top: 50%; width: 10px; height: 10px; border-radius: 50%;
    background: #e2c06a; box-shadow: 0 1px 0 #5a3518; }
  .${PREFIX}door .${PREFIX}dc { background: rgba(0,0,0,.35); padding: .15rem .45rem; border-radius: 4px; }
  .${PREFIX}door.${PREFIX}open { transform: perspective(600px) rotateY(-80deg); opacity: .25; pointer-events: none; }
  .${PREFIX}door.${PREFIX}target { outline: 4px dashed #e2c06a; outline-offset: -10px; }
  .${PREFIX}door.${PREFIX}bonk { animation: ${PREFIX}bonk .35s ease 2; }
  @keyframes ${PREFIX}bonk { 0%, 100% { translate: 0 0; } 25% { translate: -5px 0; } 75% { translate: 5px 0; } }
  @media (prefers-reduced-motion: reduce) {
    .${PREFIX}door { transition: none; } .${PREFIX}door.${PREFIX}bonk { animation: none; outline: 4px solid #b03a2e; } }
  .${PREFIX}panel { position: fixed; right: 1rem; bottom: 1rem; z-index: 50; width: 17rem; max-width: calc(100vw - 2rem);
    background: #2a1d12; color: #f4e3c3; border: 3px solid #e2c06a; border-radius: 10px; padding: .7rem .8rem;
    font: .85rem/1.35 Georgia, serif; box-shadow: 0 10px 30px rgba(0,0,0,.4); }
  .${PREFIX}panel button { font: inherit; border: 2px solid #e2c06a; background: #6b1f2a; color: #fff3d6; border-radius: 999px;
    padding: .35rem .8rem; cursor: pointer; margin: .3rem .3rem 0 0; }
  .${PREFIX}panel button:focus-visible { outline: 3px solid #fff3d6; outline-offset: 2px; }
  .${PREFIX}panel .${PREFIX}d20 { font-size: 1.1rem; }
  .${PREFIX}panel p { margin: .35rem 0; }
  `;

  function install(doc, rules, rng) {
    const view = doc.defaultView;
    const frames = Array.from(doc.querySelectorAll('article.exhibit a.frame'));
    if (!frames.length || doc.getElementById(PREFIX + 'panel')) return null;

    const style = doc.createElement('style');
    style.id = PREFIX + 'style';
    style.textContent = css;
    doc.head.appendChild(style);

    const doorEls = new Map();
    let picked = null;
    let doors = frames.map((frame, i) => {
      const article = frame.closest('article');
      const meta = article.querySelector('.meta');
      const name = (article.querySelector('h2') || {}).textContent || 'somewhere';
      const tags = (article.getAttribute('data-tags') || '').split(/\s+/).filter(Boolean);
      const door = { id: i, open: false, top: 0, height: 0, gallery: rules.galleryNumber(meta ? meta.textContent : ''), tags, name };
      const el = doc.createElement('button');
      el.type = 'button';
      el.className = PREFIX + 'door';
      el.setAttribute('aria-label', 'A shut door to ' + name + ', DC ' + rules.dcFor(door) + '. Press to pick it, then roll.');
      const dc = doc.createElement('span');
      dc.className = PREFIX + 'dc';
      dc.textContent = 'DC ' + rules.dcFor(door);
      el.appendChild(dc);
      el.addEventListener('click', ev => {
        ev.preventDefault();
        ev.stopPropagation();
        pick(i);
      });
      frame.appendChild(el);
      doorEls.set(i, el);
      return door;
    });

    const panel = doc.createElement('section');
    panel.id = PREFIX + 'panel';
    panel.className = PREFIX + 'panel';
    panel.setAttribute('aria-label', 'Too Many Doors');
    panel.innerHTML = '<strong>Too Many Doors</strong>' +
      '<p class="' + PREFIX + 'tally"></p>' +
      '<p class="' + PREFIX + 'log" role="status" aria-live="polite">Pick a door, or just roll for the nearest one.</p>' +
      '<button type="button" class="' + PREFIX + 'd20">Roll the d20</button>' +
      '<button type="button" class="' + PREFIX + 'shut">Shut them all</button>' +
      '<button type="button" class="' + PREFIX + 'off">Take the doors off</button>';
    doc.body.appendChild(panel);
    const tallyEl = panel.querySelector('.' + PREFIX + 'tally');
    const logEl = panel.querySelector('.' + PREFIX + 'log');

    function measure() {
      for (const d of doors) {
        const r = doorEls.get(d.id).parentElement.getBoundingClientRect();
        d.top = Math.round(r.top + view.scrollY);
        d.height = Math.round(r.height);
      }
    }
    function draw() {
      for (const d of doors) {
        const el = doorEls.get(d.id);
        el.classList.toggle(PREFIX + 'open', d.open);
        el.classList.toggle(PREFIX + 'target', d.id === picked);
        el.tabIndex = d.open ? -1 : 0;
      }
      tallyEl.textContent = rules.tally(doors);
    }
    function pick(id) {
      picked = id;
      logEl.textContent = 'You pick the door to ' + doors[id].name + ' (DC ' + rules.dcFor(doors[id]) + '). Now roll.';
      draw();
    }
    function roll() {
      measure();
      const turn = rules.play(doors, rules.rollD20(rng), picked, view.scrollY + view.innerHeight / 2);
      const name = turn.target != null ? doors[turn.target].name : '';
      doors = rules.apply(doors, turn);
      if (turn.outcome === 'bonk') {
        const el = doorEls.get(turn.target);
        el.classList.remove(PREFIX + 'bonk');
        void el.offsetWidth;
        el.classList.add(PREFIX + 'bonk');
      }
      if (turn.target != null && doors[turn.target].open) picked = null;
      logEl.textContent = rules.say(turn, name);
      draw();
      return turn;
    }
    function shutAll() {
      doors = doors.map(d => Object.assign({}, d, { open: false }));
      picked = null;
      logEl.textContent = 'Every door swings shut again. Too many doors.';
      draw();
    }
    function off() {
      for (const el of doorEls.values()) el.remove();
      panel.remove();
      style.remove();
    }
    panel.querySelector('.' + PREFIX + 'd20').addEventListener('click', roll);
    panel.querySelector('.' + PREFIX + 'shut').addEventListener('click', shutAll);
    panel.querySelector('.' + PREFIX + 'off').addEventListener('click', off);
    draw();
    return { roll, shutAll, off, pick, doors: () => doors };
  }

  // window.tooManyDoors lets the headless check (and the curious) drive it; it is only ever local.
  const handle = install(document, TooManyDoors, Math.random);
  if (handle && typeof window !== 'undefined') window.tooManyDoors = handle;
})();

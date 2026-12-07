/* The Order of Precedence: the rules, kept apart from the hall so they can be tested in node.
   Classic script (works from file://); exposes globalThis.Precedence, and module.exports under node. */
(function (root) {
  'use strict';

  /* Rank 1 enters first. Audacity is how keen a guest is to cut in (0 = never). */
  const GUESTS = [
    {id: 'patron', name: 'The Patron', title: 'Mom, whose painting started it all', rank: 1, audacity: 0, mono: 'P', tint: '#6a3d8f',
      motto: 'Her own painting stays offline. She loves Sir Bartholomew’s.'},
    {id: 'bartholomew', name: 'Sir Bartholomew Wigglesworth III', title: 'Moth of the First Rank (full name, please)', rank: 2, audacity: 0, mono: 'B', tint: '#1f4e79',
      motto: 'Sir Bartholomew does not cut. He is cut <em>for</em>.'},
    {id: 'wick', name: 'Wick', title: 'The Lamp, Keeper of the Museum', rank: 3, audacity: 0.2, mono: 'W', tint: '#b8860b',
      motto: 'Glows. Has three moths. Is mostly forgiven.'},
    {id: 'mittens', name: 'Mayor Mittens', title: 'Who Banned Soup', rank: 4, audacity: 1.2, mono: 'M', tint: '#7a1f2b',
      motto: 'Politics is the art of standing slightly further forward.'},
    {id: 'dusty', name: 'Dusty', title: 'Moth, Dusty', rank: 5, audacity: 0.5, mono: 'D', tint: '#7d6b57',
      motto: 'Steps aside for anyone. Sometimes for no one.'},
    {id: 'flutter', name: 'Flutter', title: 'Moth, Fluttering', rank: 6, audacity: 0.8, mono: 'F', tint: '#2f7d6d',
      motto: 'Does not cut. Merely drifts, forwards.'},
    {id: 'guard', name: 'The Night Guard', title: 'Refresher of Tags and Weather', rank: 7, audacity: 0.4, mono: 'N', tint: '#33415c',
      motto: 'On duty, therefore technically in a hurry.'},
    {id: 'gerald', name: 'Gerald', title: 'A Goose', rank: 8, audacity: 3, mono: 'G', tint: '#c8a100',
      motto: 'Honk.'},
    {id: 'bloop', name: 'Bloop', title: 'Gremlin, Eater of Semicolons', rank: 9, audacity: 2, mono: ';', tint: '#3f7f2a',
      motto: 'Will eat every semicolon in the herald’s mouth.'},
  ];

  /* Latecomers, stamped from the <template> one at a time. */
  const ARRIVALS = [
    {id: 'knocker', name: 'The Porch Knocker', title: 'Says “BOO! hihi”', rank: 6.5, audacity: 1, mono: 'K', tint: '#5b5b8a',
      motto: 'Knocked on the porch bedroom door. Sir Bartholomew was not startled.', arrival: 'says “BOO! hihi”. Sir Bartholomew Wigglesworth III is, naturally, not startled'},
    {id: 'semicolon', name: 'A Lone Semicolon', title: 'Nervous; very nervous', rank: 10, audacity: 0.3, mono: ';', tint: '#8a8a8a',
      motto: 'Would like to stand as far from Bloop as possible; please.', arrival: 'stands as far from Bloop as decorum allows'},
    {id: 'soup', name: 'The Soup', title: 'Banned', rank: 99, audacity: 1.5, mono: 'S', tint: '#a0522d',
      motto: 'Not on the list. Joined the queue anyway.', arrival: 'is not on the list. Mayor Mittens is visibly appalled'},
    {id: 'trifle', name: 'The Trifle', title: 'Dessert, Ceremonial', rank: 5.5, audacity: 0, mono: 'T', tint: '#c2577a',
      motto: 'Carried in on a cushion. Outranks most moths.', arrival: 'is carried in on a cushion, wobbling with dignity'},
  ];

  const byIdOf = list => Object.fromEntries(list.map(g => [g.id, g]));
  const ALL = byIdOf(GUESTS.concat(ARRIVALS));

  /* mulberry32: small, seedable, the same chaos every time. */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rankOf = (id, byId = ALL) => byId[id].rank;
  const sortedIds = (ids, byId = ALL) => ids.slice().sort((a, b) => rankOf(a, byId) - rankOf(b, byId));
  function inversions(ids, byId = ALL) {
    let n = 0;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (rankOf(ids[i], byId) > rankOf(ids[j], byId)) n++;
    return n;
  }
  const isInOrder = (ids, byId = ALL) => inversions(ids, byId) === 0;

  /* The deterministic opening shuffle: guests arrive "roughly" in order. */
  function openingQueue(seed, list = GUESTS) {
    const ids = list.map(g => g.id);
    const r = rng(seed ^ 0x51ED);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.max(0, i - 1 - Math.floor(r() * 3));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    return ids;
  }

  /* Pick the next bit of chaos. Returns {type, actor, target} or null if nobody is bold enough. */
  function planMove(ids, rand, byId = ALL) {
    const bold = ids.map((id, i) => ({id, i, w: byId[id].audacity})).filter(c => c.w > 0 && ids.length > 1);
    const total = bold.reduce((s, c) => s + c.w, 0);
    if (!total) return null;
    let pick = rand() * total, chosen = bold[bold.length - 1];
    for (const c of bold) { if ((pick -= c.w) < 0) { chosen = c; break; } }
    const {id: actor, i} = chosen;
    const roll = rand();
    if (i > 0 && roll < 0.6) {
      const steps = 1 + Math.floor(rand() * Math.min(3, i));
      return {type: 'cut', actor, target: ids[i - steps]};
    }
    if (i > 0 && roll < 0.85) return {type: 'swap', actor, target: ids[i - 1]};
    if (i < ids.length - 1) return {type: 'defer', actor, target: ids[i + 1]};
    return {type: 'cut', actor, target: ids[i - 1]};
  }

  /* Apply a move to an array of ids; mirrors exactly what the hall does with before()/after()/replaceWith(). */
  function applyMove(ids, move) {
    const out = ids.slice();
    const {type, actor, target} = move;
    const ai = out.indexOf(actor);
    if (ai < 0) throw new Error(`unknown guest ${actor}`);
    if (type === 'swap') {
      const ti = out.indexOf(target);
      [out[ai], out[ti]] = [out[ti], out[ai]];
      return out;
    }
    out.splice(ai, 1);
    if (type === 'cut') out.splice(out.indexOf(target), 0, actor);
    else if (type === 'defer') out.splice(out.indexOf(target) + 1, 0, actor);
    else if (type === 'banish') out.push(actor);
    else throw new Error(`unknown move ${type}`);
    return out;
  }

  /* A cut or swap is objectionable when the actor outranks nobody they passed. */
  function passed(ids, move) {
    const ai = ids.indexOf(move.actor), ti = ids.indexOf(move.target);
    if (move.type === 'cut' || move.type === 'swap') return ti < ai ? ids.slice(ti, ai) : [];
    return [];
  }
  function offended(ids, move, byId = ALL) {
    const me = rankOf(move.actor, byId);
    return passed(ids, move).filter(id => rankOf(id, byId) < me);
  }

  /* The Lord Chamberlain's plan: insertion sort, as a list of cut moves. */
  function restorePlan(ids, byId = ALL) {
    let cur = ids.slice();
    const moves = [];
    for (let i = 1; i < cur.length; i++) {
      const id = cur[i];
      let j = i;
      while (j > 0 && rankOf(cur[j - 1], byId) > rankOf(id, byId)) j--;
      if (j < i) { const m = {type: 'cut', actor: id, target: cur[j]}; moves.push(m); cur = applyMove(cur, m); }
    }
    return moves;
  }

  /* The herald's words. Bloop eats every semicolon when Bloop is involved. */
  const LINES = {
    cut: [
      '{a} cuts in ahead of {t}; the hall gasps',
      '{a} slips in front of {t}; nobody saw a thing',
      '{a} discovers urgent business ahead of {t}; how convenient',
    ],
    swap: [
      '{a} trades places with {t}; with a bow; of sorts',
      '{a} and {t} exchange places; {t} is not consulted',
    ],
    defer: [
      '{a} steps politely behind {t}; such manners',
      '{a} waves {t} ahead; a moth of breeding',
    ],
    banish: ['Objection sustained; {a} is escorted to the back of the queue'],
  };
  const nameOf = (id, byId = ALL) => byId[id].name;
  function proclaim(move, n = 0, byId = ALL) {
    const set = LINES[move.type];
    let line = set[n % set.length].replaceAll('{a}', nameOf(move.actor, byId)).replaceAll('{t}', move.target ? nameOf(move.target, byId) : '');
    if (move.actor === 'bloop' || move.target === 'bloop') line = line.replaceAll(';', '') + ' (Bloop has eaten the semicolons)';
    return line.charAt(0).toUpperCase() + line.slice(1) + '.';
  }

  const api = {GUESTS, ARRIVALS, ALL, rng, rankOf, sortedIds, inversions, isInOrder, openingQueue, planMove, applyMove, passed, offended, restorePlan, proclaim, nameOf};
  root.Precedence = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* The Seating Plan: guests, levels, table geometry and the rules engine.
   Plain classic script (no modules) so index.html works from file:// and
   solve.mjs can load the very same source in Node. Exposes globalThis.SP. */
(function (g) {
  'use strict';

  const GUESTS = {
    gerald:  { name: 'Baron Gerald',       short: 'Gerald',      traits: [] },
    bloop:   { name: 'Bloop',              short: 'Bloop',       traits: ['noisy'] },
    dusty:   { name: 'Dusty',              short: 'Dusty',       traits: [] },
    flutter: { name: 'Flutter',            short: 'Flutter',     traits: [] },
    bart:    { name: 'Sir Bartholomew',    short: 'Bartholomew', traits: [] },
    wick:    { name: 'Wick',               short: 'Wick',        traits: ['aflame'] },
    duck:    { name: 'the Rubber Duck',    short: 'the Duck',    traits: ['noisy'] },
    chamb:   { name: 'the Lord Chamberlain', short: 'Chamberlain', traits: [] },
    somm:    { name: 'the Sommelier',      short: 'Sommelier',   traits: [] },
    kettle:  { name: 'the Kettle',         short: 'Kettle',      traits: ['noisy'] },
    trifle:  { name: 'the Trifle',         short: 'Trifle',      traits: ['edible'] },
    pie:     { name: 'Mrs. Pork Pie',      short: 'Pork Pie',    traits: ['edible'] }
  };

  const TRAIT_TEXT = { edible: 'anything edible', noisy: 'anything noisy', aflame: 'anything aflame' };
  const TAG_PHRASE = {
    door:   ['must sit next to the gift shop door', 'will not sit by the gift shop door (draughts)'],
    candle: ['must be seated nearest the candelabra', 'cannot abide the candelabra (too bright)'],
    head:   ['must take the head of the table', 'will not take the head of the table'],
    foot:   ['must take the foot of the table', 'will not take the foot of the table'],
    below:  ['must sit below the salt', 'refuses to sit below the salt']
  };

  /* Rules: [kind, ...args]
     together a b | apart a b | notBeside a trait | beside a trait
     at a tag | notAt a tag | opposite a b | notOpposite a b
     between a b c | emptyOpposite a */
  const LEVELS = [
    { id: 1, title: 'A Modest Supper', blurb: 'Four chairs. A warm-up for the nerves.',
      shape: 'round', n: 4, tags: { 0: ['candle'], 1: ['door'] },
      guests: ['gerald', 'trifle', 'wick', 'duck'],
      rules: [['at', 'duck', 'candle'], ['at', 'gerald', 'door'], ['notBeside', 'gerald', 'edible']],
      toast: 'Flawless. The Trifle survives the evening, and I am quietly moved.' },
    { id: 2, title: 'Six at the Round Table', blurb: 'Round tables have no head. Quarrels have no end.',
      shape: 'round', n: 6, tags: { 0: ['door'], 3: ['candle'] },
      guests: ['bloop', 'dusty', 'flutter', 'gerald', 'pie', 'somm'],
      rules: [['at', 'bloop', 'door'], ['at', 'flutter', 'candle'], ['together', 'dusty', 'flutter'],
              ['notBeside', 'gerald', 'edible'], ['together', 'somm', 'bloop']],
      toast: 'Lovely. Dusty and Flutter are beside one another, as moths ought to be. I may need a moment.' },
    { id: 3, title: 'Below the Salt', blurb: 'The long table has rank. The salt marks the line.',
      shape: 'long', k: 3, saltAfter: 0, tags: { 0: ['door'], 4: ['candle'] },
      guests: ['chamb', 'somm', 'kettle', 'duck', 'bart', 'pie'],
      rules: [['notAt', 'chamb', 'below'], ['at', 'bart', 'candle'], ['together', 'kettle', 'duck'],
              ['opposite', 'somm', 'pie'], ['at', 'kettle', 'door'], ['together', 'chamb', 'bart']],
      toast: 'Rank observed, salt respected. The Chamberlain nods. He has not nodded since 1998.' },
    { id: 4, title: 'Moths and Flames', blurb: 'Eight guests, and one of them is on fire (pleasantly).',
      shape: 'round', n: 8, tags: { 0: ['door'], 4: ['candle'] },
      guests: ['dusty', 'flutter', 'bart', 'wick', 'gerald', 'duck', 'trifle', 'kettle'],
      rules: [['at', 'wick', 'candle'], ['beside', 'flutter', 'aflame'], ['between', 'bart', 'dusty', 'flutter'],
              ['notBeside', 'gerald', 'edible'], ['at', 'gerald', 'door'], ['apart', 'duck', 'kettle'],
              ['notOpposite', 'duck', 'wick']],
      toast: 'Flutter sits beside the flame and I sit between two friends. This is what the evening was for.' },
    { id: 5, title: 'The Salt Line', blurb: 'Eight seats, two rows, one cellar of salt.',
      shape: 'long', k: 4, saltAfter: 1, tags: { 0: ['door'], 7: ['candle'] },
      guests: ['gerald', 'bloop', 'chamb', 'somm', 'kettle', 'pie', 'duck', 'flutter'],
      rules: [['at', 'bloop', 'door'], ['notAt', 'chamb', 'below'], ['at', 'flutter', 'candle'],
              ['notBeside', 'gerald', 'edible'], ['together', 'somm', 'chamb'], ['apart', 'kettle', 'duck'],
              ['together', 'bloop', 'duck'], ['at', 'pie', 'below']],
      toast: 'The salt line holds. Bloop is by the door, and the door is, for once, undamaged.' },
    { id: 6, title: 'Nobody Opposite the Kettle', blurb: 'Seven guests, eight chairs. The empty one is not an accident.',
      shape: 'round', n: 8, tags: { 0: ['door'], 2: ['candle'] },
      guests: ['kettle', 'gerald', 'bloop', 'dusty', 'flutter', 'somm', 'trifle'],
      rules: [['emptyOpposite', 'kettle'], ['at', 'somm', 'candle'], ['at', 'bloop', 'door'],
              ['notBeside', 'gerald', 'edible'], ['together', 'dusty', 'flutter'],
              ['apart', 'bloop', 'kettle'], ['between', 'trifle', 'somm', 'bloop'],
              ['notOpposite', 'gerald', 'bloop']],
      toast: 'An empty chair, a content kettle, and no whistling. A small, sad triumph.' },
    { id: 7, title: 'The Head of the Table', blurb: 'Heads and feet. Protocol is a kind of weather.',
      shape: 'long', k: 3, head: true, saltAfter: 1, tags: { 0: ['door'], 5: ['candle'] },
      guests: ['chamb', 'wick', 'gerald', 'bart', 'duck', 'kettle', 'pie', 'dusty'],
      rules: [['at', 'chamb', 'head'], ['notAt', 'gerald', 'head'], ['notBeside', 'gerald', 'edible'],
              ['notAt', 'bart', 'below'], ['at', 'dusty', 'candle'], ['beside', 'dusty', 'aflame'],
              ['at', 'kettle', 'foot'], ['apart', 'duck', 'kettle'], ['at', 'pie', 'door'],
              ['notOpposite', 'bart', 'wick']],
      toast: 'The Chamberlain holds the head. Dusty holds the flame. I hold my tears, barely.' },
    { id: 8, title: 'The Grand State Banquet', blurb: 'Ten seats, ten opinions, one chance. Courage, dear sir.',
      shape: 'long', k: 4, head: true, saltAfter: 1, tags: { 3: ['door'], 6: ['candle'] },
      guests: ['gerald', 'bloop', 'dusty', 'flutter', 'bart', 'wick', 'chamb', 'somm', 'kettle', 'trifle'],
      rules: [['at', 'chamb', 'head'], ['at', 'wick', 'candle'], ['at', 'bloop', 'door'],
              ['notBeside', 'gerald', 'edible'], ['together', 'dusty', 'flutter'], ['notAt', 'somm', 'below'],
              ['apart', 'bloop', 'kettle'], ['between', 'bart', 'chamb', 'somm'],
              ['at', 'kettle', 'below'], ['notOpposite', 'trifle', 'gerald'], ['beside', 'flutter', 'aflame']],
      toast: 'Ten at table, every rule kept, and not one guest in tears. Excepting me. Magnificent.' }
  ];

  /* ---- table geometry (viewBox 640 x 440) ---- */
  function buildTable(level) {
    const seats = [];
    const add = (x, y, out) => { seats.push({ x, y, out, tags: [], adj: [], opp: null }); return seats.length - 1; };
    const link = (a, b) => { seats[a].adj.push(b); seats[b].adj.push(a); };
    const oppose = (a, b) => { seats[a].opp = b; seats[b].opp = a; };
    let salt = null;
    if (level.shape === 'round') {
      const n = level.n, R = 140;
      for (let i = 0; i < n; i++) {
        const a = (-90 + i * 360 / n) * Math.PI / 180;
        add(320 + R * Math.cos(a), 220 + R * Math.sin(a), [Math.cos(a), Math.sin(a)]);
      }
      for (let i = 0; i < n; i++) link(i, (i + 1) % n);
      if (n % 2 === 0) for (let i = 0; i < n / 2; i++) oppose(i, i + n / 2);
    } else {
      const k = level.k;
      const x0 = 150, x1 = 490, step = k > 1 ? (x1 - x0) / (k - 1) : 0;
      for (let i = 0; i < k; i++) add(x0 + step * i, 120, [0, -1]);
      for (let i = 0; i < k; i++) add(x0 + step * i, 320, [0, 1]);
      for (let i = 0; i + 1 < k; i++) { link(i, i + 1); link(k + i, k + i + 1); }
      for (let i = 0; i < k; i++) oppose(i, k + i);
      if (level.head) {
        const h = add(62, 220, [-1, 0]), f = add(578, 220, [1, 0]);
        link(h, 0); link(h, k); link(f, k - 1); link(f, 2 * k - 1); oppose(h, f);
        seats[h].tags.push('head'); seats[f].tags.push('foot');
      }
      if (level.saltAfter !== undefined) {
        for (let c = level.saltAfter + 1; c < k; c++) { seats[c].tags.push('below'); seats[k + c].tags.push('below'); }
        salt = (seats[level.saltAfter].x + seats[level.saltAfter + 1].x) / 2;
      }
    }
    for (const [i, tags] of Object.entries(level.tags || {})) seats[i].tags.push(...tags);
    return { seats, salt };
  }

  /* ---- rules ---- */
  const nm = id => GUESTS[id].name;
  const cap = s => s[0].toUpperCase() + s.slice(1);
  function describe(r) {
    const [k, a, b, c] = r;
    switch (k) {
      case 'together': return `${cap(nm(a))} and ${nm(b)} wish to sit together.`;
      case 'apart': return `${cap(nm(a))} will not sit beside ${nm(b)}.`;
      case 'notBeside': return `${cap(nm(a))} must not sit beside ${TRAIT_TEXT[b]}.`;
      case 'beside': return `${cap(nm(a))} must sit beside ${TRAIT_TEXT[b]}.`;
      case 'at': return `${cap(nm(a))} ${TAG_PHRASE[b][0]}.`;
      case 'notAt': return `${cap(nm(a))} ${TAG_PHRASE[b][1]}.`;
      case 'opposite': return `${cap(nm(a))} must sit opposite ${nm(b)}.`;
      case 'notOpposite': return `${cap(nm(a))} will not sit opposite ${nm(b)}.`;
      case 'between': return `${cap(nm(a))} must sit between ${nm(b)} and ${nm(c)}.`;
      case 'emptyOpposite': return `Nobody will sit opposite ${nm(a)}.`;
    }
  }
  function involved(r) { return r.slice(1).filter(x => GUESTS[x]); }

  /* assign: array seat -> guestId | null. Returns 'ok' | 'bad' | 'pending' per rule. */
  function evaluate(level, table, assign) {
    const S = table.seats, pos = {};
    assign.forEach((gid, i) => { if (gid) pos[gid] = i; });
    const full = level.guests.every(gid => pos[gid] !== undefined);
    const has = (s, t) => assign[s] && GUESTS[assign[s]].traits.includes(t);
    return level.rules.map(r => {
      const [k, a, b, c] = r;
      const pa = pos[a], pb = pos[b], pc = pos[c];
      switch (k) {
        case 'together': return pa === undefined || pb === undefined ? 'pending' : S[pa].adj.includes(pb) ? 'ok' : 'bad';
        case 'apart': return pa === undefined || pb === undefined ? 'pending' : S[pa].adj.includes(pb) ? 'bad' : 'ok';
        case 'notBeside': {
          if (pa === undefined) return 'pending';
          if (S[pa].adj.some(s => has(s, b))) return 'bad';
          return full || S[pa].adj.every(s => assign[s]) ? 'ok' : 'pending';
        }
        case 'beside': {
          if (pa === undefined) return 'pending';
          if (S[pa].adj.some(s => has(s, b))) return 'ok';
          return full || S[pa].adj.every(s => assign[s]) ? 'bad' : 'pending';
        }
        case 'at': return pa === undefined ? 'pending' : S[pa].tags.includes(b) ? 'ok' : 'bad';
        case 'notAt': return pa === undefined ? 'pending' : S[pa].tags.includes(b) ? 'bad' : 'ok';
        case 'opposite': return pa === undefined || pb === undefined ? 'pending' : S[pa].opp === pb ? 'ok' : 'bad';
        case 'notOpposite': return pa === undefined || pb === undefined ? 'pending' : S[pa].opp === pb ? 'bad' : 'ok';
        case 'between': return pa === undefined || pb === undefined || pc === undefined ? 'pending'
          : S[pa].adj.includes(pb) && S[pa].adj.includes(pc) ? 'ok' : 'bad';
        case 'emptyOpposite': {
          if (pa === undefined) return 'pending';
          const o = S[pa].opp;
          return o === null ? 'ok' : assign[o] ? 'bad' : 'ok';
        }
      }
      return 'pending';
    });
  }
  const isSolved = (level, table, assign) =>
    level.guests.every(gid => assign.includes(gid)) && evaluate(level, table, assign).every(s => s === 'ok');

  g.SP = { GUESTS, LEVELS, buildTable, evaluate, isSolved, describe, involved };
})(typeof globalThis !== 'undefined' ? globalThis : this);

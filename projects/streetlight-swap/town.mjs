// town.mjs: the night the streetlights swapped places. The world, the lights, and the titles.
// No sockets in here: the server hands moves in and gets back what to tell whom.
// Lines with {T} in them are addressed to somebody, and {T} is filled in per listener, always wrongly.

/** A small seeded random (mulberry32), so a night can be played again exactly. */
export function seeded(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The posts, in the order they stand along the two streets, and the light that belongs on each.
export const POSTS = [
  { id: 'bakery', place: 'Bakery Corner', home: 'crumb' },
  { id: 'bridge', place: 'The Canal Bridge', home: 'doris' },
  { id: 'library', place: 'Library Steps', home: 'hush' },
  { id: 'station', place: 'Station Square', home: 'platform' },
  { id: 'park', place: 'The Park Gate', home: 'twinkle' },
  { id: 'harbour', place: 'The Harbour Wall', home: 'beam' },
  { id: 'mothlane', place: 'Moth Lane', home: 'bulb' },
  { id: 'chippy', place: 'The Chip Shop', home: 'open' },
];

export const LIGHTS = {
  crumb: { name: 'Old Crumb', kind: 'a gas lamp', colour: '#ffcf7a',
    home: 'It smells of bread again. Old Crumb hums.',
    away: 'Old Crumb sniffs. "No bread here at all."' },
  doris: { name: 'Wobbly Doris', kind: 'a lantern', colour: '#ffe9a8',
    home: 'Doris can see herself in the canal. She waves. Her reflection waves back.',
    away: 'Doris looks down for the water. There is no water. She wobbles.' },
  hush: { name: 'The Reading Lamp', kind: 'a green-shaded lamp', colour: '#9fe3b0',
    home: '"Shh," it says, contentedly, to nobody.',
    away: '"Shh," it says, to a pigeon. The pigeon was not talking.' },
  platform: { name: 'Platform Nine', kind: 'a sodium lamp', colour: '#ffad5c',
    home: 'Platform Nine checks the clock. On time. It glows a satisfied orange.',
    away: 'Platform Nine keeps announcing trains. There are no trains here.' },
  twinkle: { name: 'Twinkle', kind: 'a string of fairy lights', colour: '#ffb3e0',
    home: 'Twinkle drapes itself over the gate like it never left the party.',
    away: 'Twinkle is twinkling at whoever will look. Mostly a bin.' },
  beam: { name: 'Little Beam', kind: "the lighthouse's nephew", colour: '#cfe8ff',
    home: 'Little Beam sweeps the sea once, very seriously, then once more for luck.',
    away: 'Little Beam sweeps round and round anyway, lighting the backs of houses.' },
  bulb: { name: 'Big Bulb', kind: 'a plain, enormous bulb', colour: '#fff6d6',
    home: 'The moths are back. One of them, Flutter, bonks into Big Bulb at once. Both are fine.',
    away: 'A moth follows Big Bulb all the way here, and bonks into it, to be sure.' },
  open: { name: 'OPEN', kind: 'a neon sign who thinks it is a streetlight', colour: '#ff8a8a',
    home: 'OPEN buzzes over the chip shop. Everything smells of vinegar. Perfect.',
    away: 'OPEN is telling everybody this place is open. It is not.' },
};

// A few lights have found somewhere they like better than home. Letting them stay there makes them very happy.
export const PREFERS = { open: 'library', twinkle: 'mothlane', doris: 'harbour' };
export const PREFERS_LINE = {
  open: 'OPEN, over the library, at night. "Everybody comes in now," it says. Everybody does.',
  twinkle: 'Twinkle has never had so many moths to dance with.',
  doris: 'Doris has found the sea, which is a very large canal, and is speechless.',
};

export const SCARVES = [
  { scarf: 'green', colour: '#7ad48a' }, { scarf: 'red', colour: '#ff8f8f' }, { scarf: 'yellow', colour: '#ffe066' },
  { scarf: 'blue', colour: '#8fc2ff' }, { scarf: 'striped', colour: '#e3b8ff' }, { scarf: 'tartan', colour: '#ffb36b' },
  { scarf: 'polka-dot', colour: '#ffffff' }, { scarf: 'very long', colour: '#9ff0e8' },
];

// ---------------------------------------------------------------------------
// The titles. You are never called what you are. You say you're a Professor? Evening, Admiral.
// ---------------------------------------------------------------------------
export const TITLES = [
  'Your Grace', 'Admiral', 'Madam Mayor', 'Professor', 'Lamp', 'Captain', 'Your Worship', 'Chief Inspector',
  'Lighthouse Keeper', 'Duchess', 'Field Marshal', 'Archdeacon', 'Commodore', 'Head Chef', 'Ambassador',
  'Reverend', 'Coach', 'Sergeant', 'Your Excellency', 'Grand Moth', 'Night Watchman', 'Lady Mayoress', 'Doctor',
  'Lord Chancellor', 'Ringmaster', 'Sir', 'Dame', 'Lamplighter', 'Bishop', 'Your Majesty', 'Postmistress',
  'Station Master', 'Head Girl', 'Bandleader', 'Detective', 'Vice-Admiral', 'Lollipop Lady', 'Pope',
];
// What everybody is until they say otherwise (they came with a ladder, after all).
export const ASSUMED = 'Lamplighter';
export const MAX_CLAIM = 40;

const ALIAS = { dr: 'doctor', prof: 'professor', capt: 'captain', cpt: 'captain', sgt: 'sergeant', rev: 'reverend',
  adm: 'admiral', insp: 'inspector', ma: 'madam', mam: 'madam', maam: 'madam', ladyship: 'lady', mayoress: 'mayor', profs: 'professor' };
const FILLER = new Set(['the', 'my', 'a', 'an', 'your', 'of', 'mr', 'mrs', 'ms', 'miss', 'mx', 'madam', 'lady']);

/** The words of a title, lower case, with abbreviations spelled out and "the"/"your" and friends left out. */
export function titleWords(s) {
  const words = String(s || '').toLowerCase().replace(/['’]/g, '').split(/[^a-z]+/).filter(Boolean).map(w => ALIAS[w] || w);
  const meant = words.filter(w => !FILLER.has(w));
  return meant.length ? meant : words;
}

/** Is this title (near enough) the one they say is theirs? "Mayor", "Madam Mayor" and "Lady Mayoress" are the same person. */
export function isTheirs(title, claim) {
  const t = titleWords(title), c = titleWords(claim);
  if (!t.length || !c.length) return false;
  return t.every(w => c.includes(w)) || c.every(w => t.includes(w));
}

/** Tidies what somebody says their title is: no control characters, no shouting length. */
export function cleanClaim(s) {
  return String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_CLAIM);
}

/**
 * The next wrong title for somebody: never the one they say is theirs, never the one they were called last time.
 * who: { claim, lastTitle, spare } (changed in place).
 */
export function wrongTitle(who, rng) {
  const claim = who.claim || ASSUMED;
  const pool = TITLES.filter(t => t !== who.lastTitle && !isTheirs(t, claim));
  let title;
  if (pool.length) {
    title = pool[Math.floor(rng() * pool.length)];
  } else {
    // Somebody has claimed to be almost everything. The town improvises.
    do { who.spare = (who.spare || 0) + 1; title = `Deputy Lamp-Post No. ${who.spare}`; } while (title === who.lastTitle || isTheirs(title, claim));
  }
  who.lastTitle = title;
  return title;
}

// ---------------------------------------------------------------------------
// The town.
// ---------------------------------------------------------------------------
const postById = Object.fromEntries(POSTS.map(p => [p.id, p]));
const lightName = id => LIGHTS[id].name;

export class Town {
  constructor({ seed = 1 } = {}) {
    this.rng = seeded(seed);
    this.night = 0;
    this.players = new Map();     // id -> { id, scarf, colour, claim, lastTitle, at }
    this.nextId = 1;
    this.newNight();
  }

  /** Every light wanders off: a derangement, so no light starts at home. */
  newNight() {
    const ids = POSTS.map(p => p.home);
    let order;
    do {
      order = ids.slice();
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    } while (order.some((id, i) => id === POSTS[i].home));
    this.hung = Object.fromEntries(POSTS.map((p, i) => [p.id, order[i]]));
    this.kept = new Set();
    this.night += 1;
    this.dawn = false;
    this.swaps = 0;
  }

  isHome(postId) { return this.hung[postId] === postById[postId].home; }
  settled(postId) { return this.isHome(postId) || this.kept.has(postId); }

  /** The whole town, as the page needs it. */
  snapshot() {
    return {
      night: this.night,
      dawn: this.dawn,
      swaps: this.swaps,
      posts: POSTS.map(p => {
        const id = this.hung[p.id];
        const homePost = POSTS.find(q => q.home === id);
        return { id: p.id, place: p.place, light: { id, name: LIGHTS[id].name, kind: LIGHTS[id].kind, colour: LIGHTS[id].colour, belongs: homePost.place },
          home: this.isHome(p.id), kept: this.kept.has(p.id), likes: PREFERS[id] === p.id };
      }),
      players: [...this.players.values()].map(({ id, scarf, colour, at }) => ({ id, scarf, colour, at })),
    };
  }

  /** A new lamplighter comes out with a ladder. */
  join() {
    const used = new Set([...this.players.values()].map(p => p.scarf));
    const s = SCARVES.find(x => !used.has(x.scarf)) || SCARVES[this.nextId % SCARVES.length];
    const p = { id: this.nextId++, scarf: s.scarf, colour: s.colour, claim: '', lastTitle: null, at: null };
    this.players.set(p.id, p);
    return { player: p, say: [
      { to: p.id, text: `Evening, {T}. The streetlights have swapped places in the night. You are the lamplighter in the ${p.scarf} scarf.` },
      { others: p.id, text: `{T}, a lamplighter in a ${p.scarf} scarf has come out with a ladder.` },
    ] };
  }

  leave(id) {
    const p = this.players.get(id);
    if (!p) return { say: [] };
    this.players.delete(id);
    return { say: [{ others: id, text: `{T}, the lamplighter in the ${p.scarf} scarf has gone home to bed.` }] };
  }

  /** Somebody tells the town what they are really called. The town nods, and carries on. */
  setTitle(id, claim) {
    const p = this.players.get(id);
    const c = cleanClaim(claim);
    if (!c) return { say: [{ to: id, text: 'Sorry, {T}, the town did not catch that. What should we call you?' }] };
    p.claim = c;
    return { say: [{ to: id, text: `Noted, {T}. We shall certainly remember that you are "${c}".` }] };
  }

  /** Where a lamplighter is standing (so the others can see their scarf at that post). */
  standAt(id, postId) {
    const p = this.players.get(id);
    if (postId !== null && !postById[postId]) return { say: [{ to: id, text: 'There is no such post, {T}.' }] };
    p.at = postId;
    return { say: [], quiet: true };
  }

  swap(id, a, b) {
    const p = this.players.get(id);
    if (!postById[a] || !postById[b]) return { say: [{ to: id, text: 'There is no such post, {T}.' }] };
    if (a === b) return { say: [{ to: id, text: '{T}, swapping a light with itself is just admiring it. It does appreciate that.' }] };
    if (this.dawn) return { say: [{ to: id, text: 'It is morning, {T}. The lights are off and asleep. Ask for another night.' }] };
    const promised = [a, b].find(x => this.kept.has(x));
    if (promised) {
      return { say: [{ to: id, text: `Steady on, {T}: ${lightName(this.hung[promised])} was promised it could stay at ${postById[promised].place}. Take the promise back first.` }] };
    }
    [this.hung[a], this.hung[b]] = [this.hung[b], this.hung[a]];
    this.swaps += 1;
    p.at = b;
    const lines = [a, b].map(x => {
      const lid = this.hung[x];
      const at = postById[x].place;
      if (this.isHome(x)) return `${lightName(lid)} is home at ${at}. ${LIGHTS[lid].home}`;
      if (PREFERS[lid] === x) return `${lightName(lid)} is at ${at}, and rather likes it.`;
      return `${lightName(lid)} is at ${at}. ${LIGHTS[lid].away}`;
    }).join(' ');
    const where = `${postById[a].place} and ${postById[b].place}`;
    const say = [
      { to: id, text: `Up the ladder, {T}: you swap the lights at ${where}. ${lines}` },
      { others: id, text: `{T}, the lamplighter in the ${p.scarf} scarf swaps the lights at ${where}. ${lines}` },
    ];
    return { say: say.concat(this.#maybeDawn()) };
  }

  /** "Let it stay": a light that is not at home may stay where it is, if it likes it there. Or the promise is taken back. */
  keep(id, postId, keep = true) {
    const p = this.players.get(id);
    if (!postById[postId]) return { say: [{ to: id, text: 'There is no such post, {T}.' }] };
    if (this.dawn) return { say: [{ to: id, text: 'It is morning, {T}. Everybody is asleep. Ask for another night.' }] };
    const lid = this.hung[postId], at = postById[postId].place;
    if (keep) {
      if (this.isHome(postId)) return { say: [{ to: id, text: `${lightName(lid)} is already home, {T}. It can stay anyway. It was going to.` }] };
      if (this.kept.has(postId)) return { say: [{ to: id, text: `{T}, ${lightName(lid)} already knows it may stay at ${at}.` }] };
      this.kept.add(postId);
      const why = PREFERS[lid] === postId ? PREFERS_LINE[lid] : `${lightName(lid)} is not sure it likes ${at}, but it is touched to be asked.`;
      return { say: [
        { to: id, text: `{T}, you tell ${lightName(lid)} it may stay at ${at}. ${why}` },
        { others: id, text: `{T}, the lamplighter in the ${p.scarf} scarf says ${lightName(lid)} may stay at ${at}. ${why}` },
      ].concat(this.#maybeDawn()) };
    }
    if (!this.kept.has(postId)) return { say: [{ to: id, text: `{T}, nobody promised ${lightName(lid)} anything at ${at}.` }] };
    this.kept.delete(postId);
    return { say: [
      { to: id, text: `{T}, you take back the promise. ${lightName(lid)} understands. It sulks a little, quietly.` },
      { others: id, text: `{T}, the lamplighter in the ${p.scarf} scarf takes back the promise to ${lightName(lid)} at ${at}.` },
    ] };
  }

  /** Another night: the lights wander off again. */
  again(id) {
    const p = this.players.get(id);
    this.newNight();
    return { say: [
      { to: id, text: `A new night, {T}. You blow out the morning, and in the dark the streetlights wander off again.` },
      { others: id, text: `{T}, the lamplighter in the ${p.scarf} scarf has started another night. The streetlights have wandered off again.` },
    ] };
  }

  #maybeDawn() {
    if (this.dawn || !POSTS.every(p => this.settled(p.id))) return [];
    this.dawn = true;
    const home = POSTS.filter(p => this.isHome(p.id)).length;
    const kept = POSTS.length - home;
    const tally = kept ? `${home} home, and ${kept} staying where ${kept === 1 ? 'it is' : 'they are'}, by kind permission` : 'every one of them home';
    return [{ all: true, text: `Dawn, {T}. Every streetlight is settled (${tally}), after ${this.swaps} ${this.swaps === 1 ? 'swap' : 'swaps'}. One by one, the town switches them off. On the way home, a moth called Flutter bonks into Big Bulb, which is off, which is worse.` }];
  }
}

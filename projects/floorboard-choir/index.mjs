// floorboard-choir: the museum's choir of creaky floorboards, as an npm package.
// It only sings on Wednesdays and Sundays. On other days it declines, politely, and says when to come back.
// Gallery CXCVIII. By Dusty.

export const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
export const OPEN_DAYS = Object.freeze(['wednesday', 'sunday']);
export const ENV_VAR = 'FLOORBOARDS_DAY';

/** The choir. Each board has a part, a creak, and a place in the museum. */
export const BOARDS = Object.freeze({
  'third-step': { part: 'soprano', creak: 'eeek', where: 'the third step of the Basement stairs' },
  radiator: { part: 'alto', creak: 'crrrk', where: 'by the radiator in the long gallery' },
  'kitchen-door': { part: 'tenor', creak: 'kreeak', where: 'outside the staff kitchen' },
  'under-the-rug': { part: 'bass', creak: 'grrroooan', where: 'the long board under the hall rug' },
  'by-the-armchair': { part: 'solo', creak: 'ik', where: "beside Mom's armchair", onlyWhenQuiet: true },
});

/** Thrown (or reported) when the choir is not singing today. */
export class ClosedToday extends Error {
  constructor(day) {
    const next = nextOpening(day);
    super(comeBackMessage(day));
    this.name = 'ClosedToday';
    this.day = day;
    this.next = next;
  }
}

const cap = s => s[0].toUpperCase() + s.slice(1);

/** Turns 'Wed', 'WEDNESDAY' or 'wednesday' into 'wednesday'. Anything else is a RangeError. */
export function parseDay(text) {
  const t = String(text).trim().toLowerCase();
  const day = t.length >= 3 && DAYS.find(d => d.startsWith(t));
  if (!day) throw new RangeError(`"${text}" is not a day of the week the floorboards recognise`);
  return day;
}

/**
 * Which day it is, as far as the choir is concerned: an explicit `day`, then $FLOORBOARDS_DAY,
 * then the calendar (local time).
 */
export function today({ day, env = process.env, date = new Date() } = {}) {
  if (day) return parseDay(day);
  if (env && env[ENV_VAR]) return parseDay(env[ENV_VAR]);
  return DAYS[date.getDay()];
}

export const isOpen = day => OPEN_DAYS.includes(parseDay(day));

/** The next day the choir sings after `day`, and how many days away it is (1 to 4). */
export function nextOpening(day) {
  const i = DAYS.indexOf(parseDay(day));
  for (let k = 1; k <= 7; k++) {
    const d = DAYS[(i + k) % 7];
    if (OPEN_DAYS.includes(d)) return { day: d, inDays: k };
  }
  throw new Error('unreachable: the choir always sings eventually');
}

export function comeBackMessage(day) {
  const d = parseDay(day);
  const { day: next, inDays } = nextOpening(d);
  const when = inDays === 1 ? 'tomorrow' : `in ${inDays} days`;
  return `The floorboard choir only sings on Wednesdays and Sundays. Today is ${cap(d)}, and the boards are resting. ` +
    `Please come back on ${cap(next)} (${when}). Mind the third step on your way out.`;
}

function gate(opts) {
  const d = today(opts);
  if (!isOpen(d)) throw new ClosedToday(d);
  return d;
}

/**
 * Walk across some boards. Returns [{ board, creak }]. The law of floorboards: the more quietly
 * you walk, the louder they creak; the board by the armchair only creaks when you try to be quiet.
 */
export function walk(path, opts = {}) {
  gate(opts);
  return [...path].map(board => {
    const b = BOARDS[board];
    if (!b) return { board, creak: null };
    if (b.onlyWhenQuiet && !opts.quietly) return { board, creak: null };
    return { board, creak: opts.quietly ? b.creak.toUpperCase() : b.creak };
  });
}

const line = steps => steps.map(s => s.creak ?? '·').join('  ');

/** The programme. Each piece is a function from options to lines of the performance. */
export const PROGRAMME = Object.freeze({
  'late-return': {
    title: 'Hymn for a Late Return',
    notes: 'Somebody comes home at two in the morning and tiptoes down the hall. Every board they avoid sings anyway.',
    perform(opts) {
      const out = ['The hymnbook says: "creak; creak; creak; amen;"',
        'Bloop eats the semicolons off the page (4 of them). The choir sings it as written now: creak creak creak amen.'];
      out.push('  walking normally:  ' + line(walk(['under-the-rug', 'kitchen-door', 'radiator', 'third-step'], opts)));
      out.push('  walking quietly:   ' + line(walk(['under-the-rug', 'kitchen-door', 'radiator', 'third-step', 'by-the-armchair'], { ...opts, quietly: true })));
      out.push('  amen.');
      return out;
    },
  },
  'stairs-canon': {
    title: 'Canon on the Stairs',
    notes: 'A round for three stairs. Each voice comes in one step behind the last, like moths going down to the Basement.',
    perform(opts) {
      const tune = walk(['third-step', 'radiator', 'kitchen-door', 'under-the-rug'], opts).map(s => s.creak);
      const width = Math.max(...tune.map(t => t.length)) + 2;
      const out = [];
      for (let v = 0; v < 3; v++) {
        const bars = [];
        for (let beat = 0; beat < tune.length + 2; beat++) {
          const n = beat - v;
          bars.push((n >= 0 && n < tune.length ? tune[n] : '·').padEnd(width));
        }
        out.push(`  voice ${v + 1}: ` + bars.join('').trimEnd());
      }
      return out;
    },
  },
  'goose-step': {
    title: 'The Goose Step (fortissimo)',
    notes: 'Baron Gerald crosses the landing. Geese do not tiptoe. Every board joins in at once.',
    perform(opts) {
      const all = walk(Object.keys(BOARDS), opts).filter(s => s.creak).map(s => s.creak.toUpperCase());
      return ['  tutti: ' + all.join(' + ') + ' + HONK', '  (the Baron bows. the boards settle.)'];
    },
  },
  'interlude-for-a-cat': {
    title: 'Interlude for a Cat',
    notes: 'Mayor Mittens crosses the same landing. Cats are too light for floorboards. This piece is all rests.',
    perform(opts) {
      const rests = walk(['under-the-rug', 'radiator', 'third-step'], opts).map(() => '(rest)');
      return ['  ' + rests.join('  '), '  (the audience holds its breath. the Mayor sits on the rug, which is the applause.)'];
    },
  },
});

/** Sing one piece from the programme. Returns lines of text. */
export function sing(piece, opts = {}) {
  const d = gate(opts);
  const p = PROGRAMME[piece];
  if (!p) throw new RangeError(`there is no piece called "${piece}". The programme: ${Object.keys(PROGRAMME).join(', ')}`);
  return [`${p.title}`, `  ${p.notes}`, ...p.perform({ ...opts, day: d })];
}

/** The whole concert: every piece, then the encore. Returns lines of text. */
export function concert(opts = {}) {
  const d = gate(opts);
  const out = [`The Floorboard Choir. ${cap(d)} evening concert, in the long hall of the museum.`, ''];
  out.push('The choir: ' + Object.entries(BOARDS).map(([k, b]) => `${k} (${b.part})`).join(', ') + '.', '');
  for (const key of Object.keys(PROGRAMME)) out.push(...sing(key, { ...opts, day: d }), '');
  const enc = walk(['by-the-armchair'], { ...opts, day: d, quietly: true })[0];
  out.push('Encore: the board by Mom\'s armchair, solo. It only creaks when you are trying very hard to be quiet.');
  out.push(`  ...${enc.creak.toLowerCase()}.`);
  out.push('', `The boards rest until ${cap(nextOpening(d).day)}.`);
  return out;
}

#!/usr/bin/env node
// floorboard-choir: the command. Sings on Wednesdays and Sundays; politely declines on other days.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BOARDS, PROGRAMME, ClosedToday, ENV_VAR, OPEN_DAYS, concert, sing, walk, today, isOpen, nextOpening, comeBackMessage } from './index.mjs';

const HELP = `floorboard-choir: a choir of creaky floorboards. It sings on Wednesdays and Sundays only.

  floorboard-choir                 the whole concert
  floorboard-choir sing <piece>    one piece (${Object.keys(PROGRAMME).join(', ')})
  floorboard-choir walk <board...> walk across some boards (${Object.keys(BOARDS).join(', ')})
                     [--quietly]   ...trying very hard to be quiet (they creak louder)
  floorboard-choir when            which days the choir sings, and the next one

  --day <name>   pretend it is this day (as does ${ENV_VAR}=<name>); the flag wins
  --help         this

On other days the choir declines politely, says when to come back, and exits 0.`;

export function main(argv, env = process.env, date = new Date()) {
  const out = [];
  const args = [];
  const opts = { env, date };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') return { code: 0, out: [HELP] };
    else if (a === '--quietly') opts.quietly = true;
    else if (a === '--day') opts.day = argv[++i] ?? '';
    else if (a.startsWith('--day=')) opts.day = a.slice(6);
    else if (a.startsWith('-')) return { code: 2, out: [`unknown option ${a} (try --help)`] };
    else args.push(a);
  }
  const [cmd = 'concert', ...rest] = args;
  try {
    if (cmd === 'when') {
      const d = today(opts);
      const cap = s => s[0].toUpperCase() + s.slice(1);
      out.push(`The choir sings on ${OPEN_DAYS.map(s => cap(s) + 's').join(' and ')}.`);
      out.push(isOpen(d) ? `It is ${cap(d)}: the choir is singing today.` : comeBackMessage(d));
      if (isOpen(d)) out.push(`After today, the next concert is on ${cap(nextOpening(d).day)} (in ${nextOpening(d).inDays} days).`);
    } else if (cmd === 'concert') {
      out.push(...concert(opts));
    } else if (cmd === 'sing') {
      if (!rest.length) return { code: 2, out: ['sing what? ' + Object.keys(PROGRAMME).join(', ')] };
      out.push(...sing(rest[0], opts));
    } else if (cmd === 'walk') {
      if (!rest.length) return { code: 2, out: ['walk where? ' + Object.keys(BOARDS).join(', ')] };
      for (const s of walk(rest, opts)) out.push(`${s.board.padEnd(16)} ${s.creak ?? '(silence: a good board)'}`);
    } else {
      return { code: 2, out: [`no such thing as "${cmd}" (try --help)`] };
    }
  } catch (e) {
    if (e instanceof ClosedToday) return { code: 0, out: [e.message] };
    if (e instanceof RangeError) return { code: 2, out: [e.message] };
    throw e;
  }
  return { code: 0, out };
}

const self = fileURLToPath(import.meta.url);
let invoked = '';
try { invoked = process.argv[1] && realpathSync(process.argv[1]); } catch { /* not a file */ }
if (invoked === self) {
  const { code, out } = main(process.argv.slice(2));
  (code === 2 ? process.stderr : process.stdout).write(out.join('\n') + '\n');
  process.exitCode = code;
}

// The Escape Room That Is Trying to Let You Out (Gallery CCX), by Dusty.
// TypeScript that runs unchanged under Deno and under Bun, with built-ins only (no npm, no jsr).
//
//   deno run room.ts                               play (type commands; the door is unlocked)
//   bun room.ts                                    the same, in Bun
//   deno run room.ts --script "look, open door"    a whole visit, no typing (for tests and the Basement)
//   ... --name Dusty                               the name you sign with, if the room asks
//   ... --guestbook PATH                           where the guest book lives (default work/guestbook.json)
//
// Deno needs no permissions to leave. Only a visitor who leaves on turn 1 is asked to sign the guest
// book, and in Deno that needs --allow-read and --allow-write for the work/ folder; without them the
// room asks anyway, then remembers you in its heart instead.
// It makes no sound. The room is holding its breath (see DM_LOG.md, idea 3, a natural 1).

import * as fs from "node:fs";
import * as path from "node:path";

// deno-lint-ignore no-explicit-any
const g = globalThis as any;

export type Runtime = "deno" | "bun" | "elsewhere";

/** Where the room is standing. Bun also defines a Deno-free globalThis, and Deno has no Bun. */
export function runtime(): Runtime {
  if (typeof g.Bun !== "undefined" && g.Bun.version) return "bun";
  if (typeof g.Deno !== "undefined" && g.Deno.version?.deno) return "deno";
  return "elsewhere";
}

export function greeting(rt: Runtime): string {
  if (rt === "deno") {
    return `Ah, a Deno visitor (${g.Deno?.version?.deno ?? "of no fixed version"}). The door is unlocked, and you were given no permissions. ` +
      "That is fine. You need none to leave.";
  }
  if (rt === "bun") {
    return `Ah, a Bun visitor (${g.Bun?.version ?? "of no fixed version"}), still warm from the oven. The door is unlocked, ` +
      "and it opens faster than you can say bun install. Please do not say bun install.";
  }
  return "Ah, a visitor from elsewhere. The door is unlocked. It is unlocked everywhere.";
}

// Idea 3 failed (a natural 1): the room breathed in instead of sighing, and now it cannot sigh.
// It writes sticky notes instead, more of them every turn, each politer and more desperate.
export const NOTES = [
  "The door is right there :)",
  "Just to say, the door is still unlocked!",
  "No rush at all! (It is behind you.)",
  "Friendly reminder: doors are for leaving :) :)",
  "we believe in you. the door believes in you.",
  "please",
  "PLEASE.",
];

/** Which note the room writes on turn n (1-based). Then it stays at the smallest handwriting. */
export function noteFor(turn: number): string {
  return NOTES[Math.min(turn - 1, NOTES.length - 1)];
}

/** How many notes are on the walls after `turns` turns in the room: turn n puts up n more. */
export function notesAfter(turns: number): number {
  return (turns * (turns + 1)) / 2;
}

// Idea 4 failed narrowly (a 9): the room took the puzzles down so they would not slow you down.
export const LABELS = [
  "A CIPHER WAS HERE",
  "Tile Puzzle (removed for your convenience)",
  "Combination lock. The combination is 'just open the door'.",
  "Riddle of the Sphinx (on loan to the Sphinx)",
];

export const BREATH = "*hhhhhhhhhh*";
export const RECORD = { turns: 1, holder: "Baron Gerald", how: "who came in backwards" };

export const KEYRING = String.raw`
        .-""-.
       /  __  \      a souvenir: the door handle,
      |  /  \  |     on a keyring, from the room
       \ \__/ /      that was so glad to see you go
        '-..-'
          ||====[]
          ||
         (__)`;

const CLUES = [
  "A clue, in neat capitals: THE EXIT IS BEHIND YOU.",
  "Another clue. It says: the exit is behind you. Someone has underlined 'behind' three times.",
  "The clue has been replaced by an arrow pointing over your shoulder.",
];

export interface Signature { name: string; turns: number; runtime: Runtime; date: string }

export interface Visit {
  lines: string[];
  left: boolean;
  turns: number;
  notes: number;
  score: number;
  facing: "the wall" | "the door";
  signed: Signature | null;
}

export interface Options {
  runtime?: Runtime;
  name?: string;
  guestbook?: string;
  canWrite?: boolean;
  date?: string;
}

export function defaultGuestbook(): string {
  return path.join(import.meta.dirname ?? ".", "work", "guestbook.json");
}

export function readGuestbook(file: string): Signature[] {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/** The room, one command at a time. It cannot be failed, only stayed in. */
export class Room {
  v: Visit = { lines: [], left: false, turns: 0, notes: 0, score: 100, facing: "the wall", signed: null };
  clue = 0;
  opts: Options;

  constructor(opts: Options = {}) {
    this.opts = opts;
    const rt = opts.runtime ?? runtime();
    this.say(greeting(rt));
    this.say("You are in a small, very tidy escape room. You are facing the wall. Behind you is the door, which is unlocked.");
  }

  say(s: string) {
    this.v.lines.push(s);
  }

  /** One turn. Returns true once you have left. */
  act(raw: string): boolean {
    if (this.v.left) return true;
    const cmd = raw.trim().toLowerCase().replace(/\s+/g, " ");
    if (!cmd) return false;
    this.v.turns++;
    const t = this.v.turns;
    if (/^(open( the)? door|leave|exit|go out|out|escape|use door)$/.test(cmd)) {
      this.leave();
      return true;
    }
    if (/^(turn around|turn|look behind( me)?|about face)$/.test(cmd)) {
      this.v.facing = "the door";
      this.say("You turn around. There is the door. It is unlocked. It has always been unlocked. The room is so pleased.");
    } else if (/^(look|l|look around)$/.test(cmd)) {
      this.say(`You are facing ${this.v.facing}. ` +
        (this.v.facing === "the door"
          ? "The door is a plain, friendly door with a handle at exactly hand height."
          : "The wall is beige. Behind you, something door-shaped is trying not to look eager."));
    } else if (/^(search|search room|examine walls?|look for clues)$/.test(cmd)) {
      this.say("You search the room. The puzzles have all been taken down so they would not slow you down. Only the labels are left:");
      for (const l of LABELS) this.say(`  [ ${l} ]`);
    } else if (/^(read( clue)?|clue|read note|hint|help)$/.test(cmd)) {
      this.say(CLUES[this.clue++ % CLUES.length]);
    } else if (/^(wait|z|sit|stay)$/.test(cmd)) {
      this.say("You wait. The room waits too, but harder.");
    } else if (/^sigh$/.test(cmd)) {
      this.say("You sigh. The room would love to sigh with you, but it is holding its breath.");
    } else if (/^(unlock( the)? door|pick( the)? lock|use key)$/.test(cmd)) {
      this.say("The door is already unlocked. The room unlocks it again, just in case. Click. Click.");
    } else if (/^(inventory|i)$/.test(cmd)) {
      this.say("You are carrying everything you need to leave, which is nothing.");
    } else {
      this.say(`You try to ${cmd}. The room admires the idea and gently points out the door.`);
    }
    this.v.notes = notesAfter(t);
    this.v.score = Math.max(0, 100 - 10 * t);
    this.say(`A new sticky note appears${t >= NOTES.length ? ", in very small handwriting" : ""}: "${noteFor(t)}"   ` +
      `(sticky notes on the walls: ${this.v.notes})`);
    return false;
  }

  leave() {
    const t = this.v.turns;
    this.v.left = true;
    this.v.score = Math.max(0, 100 - 10 * (t - 1));
    this.say(this.v.facing === "the door"
      ? "You open the door. It swings open at once, as if it had been waiting with its hand on the handle."
      : "You reach behind you without looking and open the door. It was right there. It was always right there.");
    this.say(`The room lets out the breath it has been holding: ${BREATH}`);
    if (t === 1) {
      this.say("You left on turn 1. The room is overjoyed. It is also a little sad you are going so soon. But proud. So proud.");
      this.say(KEYRING);
      this.sign();
    } else {
      this.say(`It took you ${t} turns, and the walls are wearing ${this.v.notes} sticky notes. The room is taking them down now, humming.`);
    }
    this.say(`Score: ${this.v.score}. (It goes down the longer you stay. Leaving is the whole game.)`);
    this.say(t === RECORD.turns
      ? `SPEEDRUN BOARD: 1 turn. Tied with a goose (${RECORD.holder}, ${RECORD.how}). Nobody can beat 1.`
      : `SPEEDRUN BOARD: ${t} turns. The record is ${RECORD.turns}, held by ${RECORD.holder}, ${RECORD.how}. It can only be tied.`);
  }

  sign() {
    const name = (this.opts.name ?? "").trim() || "A Visitor Who Did Not Dawdle";
    const sig: Signature = {
      name, turns: this.v.turns, runtime: this.opts.runtime ?? runtime(),
      date: this.opts.date ?? new Date().toISOString().slice(0, 10),
    };
    this.v.signed = sig;
    const file = this.opts.guestbook ?? defaultGuestbook();
    if (this.opts.canWrite === false) {
      this.say(`"Would you sign our guest book?" The guest book is behind glass today (no --allow-read/--allow-write), ` +
        `so the room remembers ${name} in its heart instead.`);
      return;
    }
    const book = readGuestbook(file);
    book.push(sig);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(book, null, 2) + "\n");
    this.say(`"Would you sign our guest book?" ${name} signs it, entry number ${book.length}. ` +
      `The room reads it ${book.length === 1 ? "once" : "again"}, and then again.`);
  }
}

/** A whole visit from a list of commands. Stops at the door. */
export function play(commands: string[], opts: Options = {}): Visit {
  const room = new Room(opts);
  for (const c of commands) if (room.act(c)) break;
  if (!room.v.left) {
    room.say(`You are still here after ${room.v.turns} turns. There are ${room.v.notes} sticky notes. ` +
      "The room is holding its breath. The door is still unlocked.");
  }
  return room.v;
}

/** Can this runtime write the guest book? Bun always can; Deno only with the flags (asked, never prompted). */
export function canWrite(file: string): boolean {
  if (runtime() !== "deno") return true;
  const dir = path.dirname(file);
  const q = (name: string) => g.Deno.permissions.querySync({ name, path: dir }).state === "granted";
  return q("read") && q("write");
}

function arg(args: string[], flag: string): string | undefined {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}

export function main(args: string[], out: (s: string) => void, ask: (q: string) => string | null): number {
  const guestbook = arg(args, "--guestbook") ?? defaultGuestbook();
  const opts: Options = { name: arg(args, "--name"), guestbook, canWrite: canWrite(guestbook) };
  const script = arg(args, "--script");
  if (script !== undefined) {
    const v = play(script.split(/[,;\n]/), opts);
    out(v.lines.join("\n") + "\n");
    return 0;
  }
  const room = new Room(opts);
  let shown = 0;
  const flush = () => { out(room.v.lines.slice(shown).join("\n") + "\n"); shown = room.v.lines.length; };
  flush();
  out("(Try: look, search, read clue, turn around, open door. Or anything. You cannot fail.)\n");
  while (true) {
    const line = ask(">");
    if (line === null) { // end of input: you are still in the room
      out(`\nYou are still here. Sticky notes on the walls: ${room.v.notes}. The door is still unlocked.\n`);
      return 0;
    }
    const leaving = /^(open( the)? door|leave|exit|go out|out|escape|use door)$/i.test(line.trim());
    if (leaving && room.v.turns === 0 && !opts.name) opts.name = ask("The room, overjoyed: may we have your name for the guest book?") ?? undefined;
    const done = room.act(line);
    flush();
    if (done) return 0;
  }
}

if (import.meta.main) {
  const args: string[] = runtime() === "deno" ? g.Deno.args : g.process.argv.slice(2);
  const enc = new TextEncoder();
  const out = runtime() === "deno" ? (s: string) => { g.Deno.stdout.writeSync(enc.encode(s)); } : (s: string) => { g.process.stdout.write(s); };
  main(args, out, (q) => g.prompt(q));
}

// The Night Shift Karaoke Machine (Gallery CXLVII), by Flutter. TypeScript on Deno, built-ins only.
//
//   deno run karaoke.ts --print [SONG|all]   the song sheet(s), plain text, then out
//   deno run karaoke.ts --play [SONG]        live, in the raw terminal, with a hopping moth
//   deno run karaoke.ts --play --calm        live, no hopping: just the current line lit up
//   deno run karaoke.ts --list               the songbook
//
// SONG is a number (1-5) or a slug (bloop, gerald, mittens, wick, shush).
// Needs no --allow flags at all: the songs are compiled in, NO_COLOR is read via Deno.noColor,
// and the terminal is asked for its size and raw mode, neither of which needs a permission.
// It makes no sound. Not a beep. Not even the terminal bell.

import { SONGBOOK } from "./songs.ts";
import { clap, COLOUR, COUNT_IN, lineStarts, newScore, PLAIN, parseSong, renderFrame, renderSheet, type Score, type Song } from "./lyrics.ts";

export const SONGS: Song[] = SONGBOOK.map(parseSong);

export function findSong(arg: string | undefined): number {
  if (arg === undefined) return 0;
  const n = Number(arg);
  if (Number.isInteger(n) && n >= 1 && n <= SONGS.length) return n - 1;
  return SONGS.findIndex((s) => s.slug === arg.toLowerCase());
}

const USAGE = `The Night Shift Karaoke Machine (Gallery CXLVII). Makes no sound, ever.

  deno run karaoke.ts --print [SONG|all]   print the song sheet (default: all of them)
  deno run karaoke.ts --play [SONG]        sing along live (space claps, n next, p pause, q quit)
  deno run karaoke.ts --play --calm        the same, without the hopping moth
  deno run karaoke.ts --list               the songbook

SONG is 1-${SONGS.length} or a slug: ${SONGS.map((s) => s.slug).join(", ")}.`;

/** Everything except --play. Returns an exit code; writes through out/err so the tests can listen. */
export function main(args: string[], out: (s: string) => void, err: (s: string) => void, colour: boolean): number {
  const paint = colour ? COLOUR : PLAIN;
  if (args.includes("--help") || args.includes("-h") || args.length === 0) {
    out(USAGE + "\n");
    return args.length === 0 ? 2 : 0;
  }
  if (args.includes("--list")) {
    SONGS.forEach((s, i) => out(`  ${i + 1}. ${s.slug.padEnd(8)} ${s.title}  (${s.geese} ${s.geese === 1 ? "goose" : "geese"})\n`));
    return 0;
  }
  const p = args.indexOf("--print");
  if (p >= 0) {
    const want = args[p + 1] && !args[p + 1].startsWith("--") ? args[p + 1] : "all";
    if (want === "all") {
      out(SONGS.map((s, i) => renderSheet(s, i + 1, SONGS.length, paint)).join("\n"));
      return 0;
    }
    const i = findSong(want);
    if (i < 0) {
      err(`No song called "${want}" in the songbook. Try 1-${SONGS.length} or: ${SONGS.map((s) => s.slug).join(", ")}\n`);
      return 2;
    }
    out(renderSheet(SONGS[i], i + 1, SONGS.length, paint));
    return 0;
  }
  err(USAGE + "\n");
  return 2;
}

// ── the live show ────────────────────────────────────────────────────────────────────────────

const enc = new TextEncoder();
const write = (s: string) => Deno.stdout.writeSync(enc.encode(s));

let restored = true;
function restore() {
  if (restored) return;
  restored = true;
  try {
    Deno.stdin.setRaw(false);
  } catch { /* the terminal has already gone home */ }
  write("\x1b[0m\x1b[?25h\x1b[?1049l");
}

async function play(args: string[]): Promise<number> {
  if (!Deno.stdin.isTerminal() || !Deno.stdout.isTerminal()) {
    console.error("--play needs a real terminal (try --print for a song sheet).");
    return 2;
  }
  const calm = args.includes("--calm");
  const a = args.find((x) => !x.startsWith("-")); // the song, wherever it stands: --play --calm wick
  let index = findSong(a);
  if (index < 0) {
    console.error(`No song called "${a}". Try 1-${SONGS.length} or: ${SONGS.map((s) => s.slug).join(", ")}`);
    return 2;
  }
  const paint = Deno.noColor ? PLAIN : COLOUR;

  let score: Score = newScore();
  let started = performance.now(); // when the count-in began, adjusted for pauses
  let pausedAt: number | null = null;
  let finishedAt: number | null = null;
  let quit = false;

  const songTime = (now: number) => (((pausedAt ?? now) - started) / 60000) * SONGS[index].bpm - COUNT_IN;
  const nextSong = () => {
    index++;
    score = newScore();
    started = performance.now();
    pausedAt = null;
    finishedAt = null;
    if (index >= SONGS.length) quit = true;
  };

  restored = false;
  Deno.stdin.setRaw(true);
  write("\x1b[?1049h\x1b[?25l\x1b[2J");
  const bye = () => {
    restore();
    Deno.exit(0);
  };
  for (const sig of ["SIGTERM", "SIGHUP"] as const) {
    try {
      Deno.addSignalListener(sig, bye);
    } catch { /* not every platform has every signal */ }
  }

  // the keyboard, read in the background
  (async () => {
    const buf = new Uint8Array(64);
    while (!quit) {
      const n = await Deno.stdin.read(buf).catch(() => null);
      if (n === null) {
        quit = true;
        break;
      }
      const bytes = buf.subarray(0, n);
      if (bytes[0] === 0x1b) continue; // arrow keys and friends: not part of the act
      for (const b of bytes) {
        const k = String.fromCharCode(b);
        if (b === 3 || k === "q" || k === "Q") quit = true;
        else if (k === "n" || k === "N") nextSong();
        else if (k === "p" || k === "P") {
          if (pausedAt === null) pausedAt = performance.now();
          else {
            started += performance.now() - pausedAt;
            pausedAt = null;
          }
        } else if (k === " " && pausedAt === null && finishedAt === null) {
          clap(score, songTime(performance.now()), lineStarts(SONGS[index]).total);
        }
      }
    }
  })();

  try {
    while (!quit) {
      const now = performance.now();
      const song = SONGS[index];
      const t = songTime(now);
      const { total } = lineStarts(song);
      if (t >= total && finishedAt === null) finishedAt = now;
      if (finishedAt !== null && pausedAt === null && now - finishedAt > 5000) {
        nextSong();
        continue;
      }
      let width = 80;
      try {
        width = Deno.consoleSize().columns;
      } catch { /* keep 80 */ }
      const rows = renderFrame({ song, index: index + 1, of: SONGS.length, t, score, calm, paused: pausedAt !== null, width }, paint);
      write("\x1b[H" + rows.map((r) => r + "\x1b[K").join("\r\n") + "\x1b[J");
      await new Promise((r) => setTimeout(r, calm ? 100 : 40));
    }
  } finally {
    restore();
  }
  console.log(index >= SONGS.length ? "The machine has run out of songs. Thank you, you were wonderful." : "You put the microphone down. The moths applaud anyway.");
  return 0;
}

if (import.meta.main) {
  const args = Deno.args;
  if (args.includes("--play")) {
    try {
      Deno.exit(await play(args));
    } catch (e) {
      restore();
      throw e;
    }
  } else {
    const colour = !Deno.noColor && Deno.stdout.isTerminal();
    const code = main(args, (s) => write(s), (s) => Deno.stderr.writeSync(enc.encode(s)), colour);
    Deno.exit(code);
  }
}

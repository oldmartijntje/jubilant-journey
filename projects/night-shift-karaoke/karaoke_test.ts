// deno test   (from projects/night-shift-karaoke; needs no --allow flags)
// Checks the lyric parser, the syllable timings, the applause points, the printed sheet and the live frames.
// Built-ins only, so the assertions are home-made, like everything else down here.

import { clap, COLOUR, layout, lineStarts, locate, mothAt, MOTH, newScore, parseLyric, parseSong, PLAIN, renderFrame, renderSheet, sheetLyric, syllableTimes, verdict, visibleLength } from "./lyrics.ts";
import { findSong, main, SONGS } from "./karaoke.ts";

function assert(cond: unknown, msg = "assertion failed"): asserts cond {
  if (!cond) throw new Error(msg);
}
function eq<T>(a: T, b: T, msg = "") {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A !== B) throw new Error(`${msg}\n  got:      ${A}\n  expected: ${B}`);
}
function throws(f: () => unknown, re: RegExp) {
  try {
    f();
  } catch (e) {
    assert(re.test(String(e)), `threw the wrong thing: ${e}`);
    return;
  }
  throw new Error(`expected it to throw ${re}`);
}
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

const TINY = `slug: tiny
title: A Tiny Test Song
key: Q flat
bpm: 120
geese: 1
---
4 | ^one ^two ^three ^four
# a comment nobody sings
4 | the ^mid-night ^moth`;

// ── parsing ──────────────────────────────────────────────────────────────────────────────────

Deno.test("a lyric splits into syllables, with stresses and words", () => {
  eq(parseLyric("^Bloop came ^mid-night,"), [
    { text: "Bloop", stressed: true, word: 0 },
    { text: "came", stressed: false, word: 1 },
    { text: "mid", stressed: true, word: 2 },
    { text: "night,", stressed: false, word: 2 },
  ]);
});

Deno.test("a stress mark after punctuation still counts", () => {
  const s = parseLyric('^"soup, a-^ged"');
  eq(s.map((x) => [x.text, x.stressed]), [['"soup,', true], ["a", false], ['ged"', true]]);
});

Deno.test("a whole song parses: header, beats, comments skipped", () => {
  const song = parseSong(TINY);
  eq([song.slug, song.title, song.key, song.bpm, song.geese, song.starring], ["tiny", "A Tiny Test Song", "Q flat", 120, 1, "the museum"]);
  eq(song.lines.map((l) => l.beats), [4, 4]);
  eq(song.lines[1].syllables.length, 4);
  eq(song.lines[1].source, 9);
});

Deno.test("bad song sheets are refused, kindly", () => {
  throws(() => parseSong("title: x"), /---/);
  throws(() => parseSong(TINY.replace("bpm: 120", "bpm: 9000")), /bpm/);
  throws(() => parseSong(TINY.replace("geese: 1", "geese: 6")), /geese/);
  throws(() => parseSong(TINY.replace("key: Q flat\n", "")), /missing "key"/);
  throws(() => parseSong(TINY.replace("4 | the", "the")), /line 9/);
  throws(() => parseSong(TINY.replace("^mid-night", "^mid--night")), /empty syllable/);
  throws(() => parseSong(TINY.split("---")[0] + "---\n"), /drum machine/);
});

// ── timing ───────────────────────────────────────────────────────────────────────────────────

Deno.test("four stresses in four beats land on the beats", () => {
  eq(syllableTimes(parseSong(TINY).lines[0]), [0, 1, 2, 3]);
});

Deno.test("a pickup shifts the stresses half a slot and gets tucked in front", () => {
  // "the ^mid-night ^moth": 2 stresses over 4 beats, slot 2, shifted half a slot
  eq(syllableTimes(parseSong(TINY).lines[1]), [0, 1, 2, 3]);
});

Deno.test("a line with no stresses is spread evenly", () => {
  const line = { beats: 3, syllables: parseLyric("la la la"), source: 0 };
  eq(syllableTimes(line), [0, 1, 2]);
});

Deno.test("in every song, syllable times rise strictly and stay inside the line", () => {
  for (const song of SONGS) {
    for (const line of song.lines) {
      const t = syllableTimes(line);
      eq(t.length, line.syllables.length);
      t.forEach((x, i) => {
        assert(x >= 0 && x < line.beats, `${song.slug}: ${x} outside the line`);
        if (i) assert(x > t[i - 1], `${song.slug} line ${line.source}: times don't rise`);
      });
    }
  }
});

Deno.test("every line is singable: no more than 4 syllables a second (Gerald's lungs)", () => {
  for (const song of SONGS) {
    for (const line of song.lines) {
      const perSecond = line.syllables.length / ((line.beats * 60) / song.bpm);
      assert(perSecond <= 4, `${song.slug} line ${line.source}: ${perSecond.toFixed(1)} syllables a second`);
    }
  }
});

Deno.test("line starts add up, and locate walks the song", () => {
  const song = parseSong(TINY);
  eq(lineStarts(song), { starts: [0, 4], total: 8 });
  eq(locate(song, -2), { line: 0, syllable: -1, frac: 0, done: false });
  eq(locate(song, 2.5), { line: 0, syllable: 2, frac: 0.5, done: false });
  eq(locate(song, 5).line, 1);
  eq(locate(song, 5).syllable, 1);
  assert(locate(song, 8).done);
});

Deno.test("the moth hops: up between syllables, landed on them", () => {
  const song = parseSong(TINY);
  const { cols } = layout(song.lines[0]);
  eq(cols, [0, 4, 8, 14]);
  eq(mothAt(song, 1, 6), { col: 6 + 4 + 1, height: 0 }); // landed on "two"
  eq(mothAt(song, 1.5, 6).height, 2); // top of the hop
  const mid = mothAt(song, 1.5, 6).col;
  assert(mid > 11 && mid < 6 + 8 + 2, "mid-hop it is between two and three");
});

// ── applause points ──────────────────────────────────────────────────────────────────────────

Deno.test("clapping on the beat scores, off it doesn't, and no beat counts twice", () => {
  const s = newScore();
  clap(s, 2.05, 8);
  eq([s.points, s.claps], [30, 1]);
  assert(/PERFECT/.test(s.last));
  clap(s, 2.1, 8);
  eq(s.points, 30);
  assert(/already/.test(s.last));
  clap(s, 2.75, 8);
  eq(s.points, 40, "0.25 off the beat 3 is nice");
  clap(s, 4.5, 8);
  eq(s.points, 40);
  assert(/coughs/.test(s.last));
  clap(s, -3, 8);
  assert(/nobody is singing/.test(s.last));
  clap(s, 8.0, 8);
  eq(s.points, 40, "after the song, applause is free");
});

Deno.test("the verdict climbs with the claps", () => {
  const s = newScore();
  assert(/Gerald is unmoved/.test(verdict(s, 10)));
  s.claps = 10;
  assert(/STANDING OVATION/.test(verdict(s, 10)));
});

// ── the printed sheet ────────────────────────────────────────────────────────────────────────

Deno.test("the sheet puts stresses in capitals and syllables back together with hyphens", () => {
  eq(sheetLyric(parseSong(TINY).lines[1]), "the MID-night MOTH");
});

Deno.test("--print gerald prints the whole sheet, in plain text", () => {
  let out = "", err = "";
  const code = main(["--print", "gerald"], (s) => (out += s), (s) => (err += s), false);
  eq(code, 0);
  eq(err, "");
  assert(out.startsWith("THE NIGHT SHIFT KARAOKE MACHINE  .  Gallery CXLVII  .  song 2 of 5"), out.slice(0, 80));
  for (const want of ["HONK IF YOU LOVE BARON GERALD", "key         G (for Goose) major", "(4 geese out of 5)", "[ 4]   HONK if you LOVE him", "makes no sound, ever"]) {
    assert(out.includes(want), `missing ${want}`);
  }
  assert(!out.includes("\x1b"), "no escapes without colour");
});

Deno.test("--print by number, --print all, and a missing song", () => {
  let out = "";
  eq(main(["--print", "1"], (s) => (out += s), () => {}, false), 0);
  assert(out.includes("BLOOP'S SEMICOLON SUPPER"));
  assert(out.includes("SE-mi-CO-lon"));
  out = "";
  eq(main(["--print"], (s) => (out += s), () => {}, false), 0);
  eq(out.match(/Gallery CXLVII/g)?.length, SONGS.length);
  let err = "";
  eq(main(["--print", "opera"], () => {}, (s) => (err += s), false), 2);
  assert(/No song called "opera"/.test(err));
});

Deno.test("colour only when asked, and the plain and coloured sheets say the same words", () => {
  const plain = renderSheet(SONGS[3], 4, 5, PLAIN);
  const colour = renderSheet(SONGS[3], 4, 5, COLOUR);
  assert(colour.includes("\x1b["));
  eq(colour.replace(/\x1b\[[0-9;]*m/g, ""), plain);
});

Deno.test("the songbook: five songs, all the residents, 1 to 5 geese", () => {
  eq(SONGS.length, 5);
  const all = SONGBOOK_TEXT();
  for (const who of ["Bloop", "Gerald", "Mittens", "Wick", "Quireworth", "Wigglesworth", "moth"]) assert(all.includes(who), who);
  eq(findSong("3"), 2);
  eq(findSong("SHUSH"), 4);
  eq(findSong("6"), -1);
});

function SONGBOOK_TEXT() {
  return SONGS.map((s) => s.title + s.starring + s.lines.map((l) => layout(l).text).join(" ")).join(" ");
}

// ── the live frame ───────────────────────────────────────────────────────────────────────────

const frame = (t: number, calm: boolean, width = 100) =>
  renderFrame({ song: SONGS[0], index: 1, of: 5, t, score: newScore(), calm, paused: false, width }, PLAIN);

Deno.test("a live frame lights the current line and shows the moth", () => {
  const rows = frame(1.5, false);
  assert(rows.some((r) => r.includes("> Bloop came down at midnight,")), "current line marked");
  assert(rows.some((r) => r.includes("he tiptoed through the source code")), "next line shown");
  eq(rows.filter((r) => r.includes(MOTH)).length, 1, "exactly one moth");
});

Deno.test("calm mode: no moth, no ticking dots, the line still lit", () => {
  for (const t of [-2, 0.5, 1.5, 9.3]) {
    const rows = frame(t, true);
    assert(!rows.some((r) => r.includes(MOTH)), "no moth when calm");
    assert(rows.some((r) => r.includes("> ")));
  }
  assert(frame(2.2, true).some((r) => r.includes("beat 3 of 4")));
  assert(frame(-2, true).some((r) => r.includes("count-in: 2..")));
});

Deno.test("the frame never runs wider than the terminal", () => {
  for (const r of frame(3, false, 30)) assert(visibleLength(r) <= 30, r);
});

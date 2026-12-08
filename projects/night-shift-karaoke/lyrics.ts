// lyrics.ts: everything in the Night Shift Karaoke Machine that doesn't need a terminal.
// Parsing song sheets, working out when each syllable is sung, keeping the applause score,
// and drawing (as plain strings) both the printed song sheet and a frame of the live show.
// No sound is made in this file. No sound is made in any file. Sing it yourself.

export interface Syllable {
  text: string; // as sung, punctuation and all ("night,")
  stressed: boolean;
  word: number; // which word of the line it belongs to
}

export interface Line {
  beats: number;
  syllables: Syllable[];
  source: number; // 1-based line number in the song text, for error messages
}

export interface Song {
  slug: string;
  title: string;
  key: string;
  bpm: number;
  geese: number; // difficulty, 1 to 5 geese
  starring: string;
  lines: Line[];
}

export const COUNT_IN = 4; // beats of "4.. 3.. 2.. 1.." before the first line

/** Splits one lyric ("^Bloop came ^mid-night,") into syllables. */
export function parseLyric(text: string, source = 0): Syllable[] {
  const out: Syllable[] = [];
  text.trim().split(/\s+/).filter(Boolean).forEach((word, w) => {
    for (const part of word.split("-")) {
      if (part === "" || part === "^") throw new Error(`line ${source}: an empty syllable in "${word}"`);
      const stressed = part.includes("^");
      out.push({ text: part.replace(/\^/g, ""), stressed, word: w });
    }
  });
  return out;
}

/** Parses a whole song sheet (see songs.ts for the format). Throws, kindly, on anything odd. */
export function parseSong(src: string): Song {
  const rows = src.split("\n");
  const sep = rows.findIndex((r) => r.trim() === "---");
  if (sep < 0) throw new Error('no "---" between the header and the lyrics');
  const head: Record<string, string> = {};
  rows.slice(0, sep).forEach((r, i) => {
    if (!r.trim() || r.trim().startsWith("#")) return;
    const m = r.match(/^\s*([a-z]+)\s*:\s*(.+?)\s*$/);
    if (!m) throw new Error(`line ${i + 1}: a header should look like "name: value"`);
    head[m[1]] = m[2];
  });
  for (const k of ["slug", "title", "key", "bpm", "geese"]) {
    if (!head[k]) throw new Error(`the header is missing "${k}"`);
  }
  const bpm = Number(head.bpm), geese = Number(head.geese);
  if (!(bpm >= 30 && bpm <= 300)) throw new Error(`bpm ${head.bpm} is not a speed a moth can sing at`);
  if (!Number.isInteger(geese) || geese < 1 || geese > 5) throw new Error(`difficulty must be 1 to 5 geese, not ${head.geese}`);
  const lines: Line[] = [];
  rows.slice(sep + 1).forEach((r, i) => {
    const source = sep + 2 + i;
    if (!r.trim() || r.trim().startsWith("#")) return;
    const m = r.match(/^\s*(\d+)\s*\|\s*(.+)$/);
    if (!m) throw new Error(`line ${source}: a lyric should look like "4 | ^words go ^here"`);
    const beats = Number(m[1]);
    if (beats < 1) throw new Error(`line ${source}: a line needs at least one beat`);
    lines.push({ beats, syllables: parseLyric(m[2], source), source });
  });
  if (!lines.length) throw new Error("a song with no words is just the drum machine");
  return { slug: head.slug, title: head.title, key: head.key, bpm, geese, starring: head.starring ?? "the museum", lines };
}

/** The beat on which each line starts (0 = the first line), plus the total length in beats. */
export function lineStarts(song: Song): { starts: number[]; total: number } {
  const starts: number[] = [];
  let t = 0;
  for (const l of song.lines) {
    starts.push(t);
    t += l.beats;
  }
  return { starts, total: t };
}

/**
 * When each syllable of a line is sung, in beats from the start of the line.
 * Stressed syllables are the anchors, spread evenly over the line. The unstressed ones are
 * tucked in evenly between them. If the line starts on an unstressed pickup ("the BUILD is RED"),
 * every anchor shifts half a slot later to make room. A line with no stresses is spread evenly.
 */
export function syllableTimes(line: Line): number[] {
  const n = line.syllables.length, B = line.beats;
  const anchors = line.syllables.map((s, i) => (s.stressed ? i : -1)).filter((i) => i >= 0);
  if (!anchors.length) return line.syllables.map((_, i) => (i * B) / n);
  const S = anchors.length, slot = B / S, shift = anchors[0] > 0 ? 0.5 : 0;
  const times = new Array<number>(n);
  anchors.forEach((a, k) => (times[a] = (k + shift) * slot));
  // the pickup, before the first anchor
  for (let i = 0; i < anchors[0]; i++) times[i] = (i * times[anchors[0]]) / anchors[0];
  // between anchors, and after the last one (up to the end of the line)
  anchors.forEach((a, k) => {
    const next = k + 1 < S ? anchors[k + 1] : n;
    const until = k + 1 < S ? times[anchors[k + 1]] : B;
    const gap = next - a;
    for (let j = 1; j < gap; j++) times[a + j] = times[a] + ((until - times[a]) * j) / gap;
  });
  return times;
}

/** Where we are at song time t (in beats; negative during the count-in). */
export function locate(song: Song, t: number): { line: number; syllable: number; frac: number; done: boolean } {
  const { starts, total } = lineStarts(song);
  if (t >= total) return { line: song.lines.length - 1, syllable: song.lines.at(-1)!.syllables.length - 1, frac: 1, done: true };
  if (t < 0) return { line: 0, syllable: -1, frac: 0, done: false };
  let line = starts.length - 1;
  while (starts[line] > t) line--;
  const times = syllableTimes(song.lines[line]);
  const local = t - starts[line];
  let syl = 0;
  while (syl + 1 < times.length && times[syl + 1] <= local) syl++;
  const from = times[syl], to = syl + 1 < times.length ? times[syl + 1] : song.lines[line].beats;
  return { line, syllable: syl, frac: to > from ? (local - from) / (to - from) : 0, done: false };
}

// ── applause points ──────────────────────────────────────────────────────────────────────────

export interface Score {
  points: number;
  claps: number; // beats clapped in time
  clapped: Set<number>;
  last: string;
}

export const newScore = (): Score => ({ points: 0, claps: 0, clapped: new Set(), last: "" });

/** Space was pressed at song time t (beats). Mutates and returns the score. */
export function clap(score: Score, t: number, total: number): Score {
  const beat = Math.round(t);
  const off = Math.abs(t - beat);
  if (t < -0.5 || beat >= total) {
    score.last = "nobody is singing yet, but the moths appreciate the enthusiasm";
  } else if (score.clapped.has(beat)) {
    score.last = "you already clapped that beat (Gerald saw)";
  } else if (off <= 0.15) {
    score.clapped.add(beat);
    score.points += 30;
    score.claps++;
    score.last = "PERFECT! +30 (Wick glows)";
  } else if (off <= 0.3) {
    score.clapped.add(beat);
    score.points += 10;
    score.claps++;
    score.last = "nice +10";
  } else {
    score.last = "a moth coughs politely +0";
  }
  return score;
}

export function verdict(score: Score, total: number): string {
  const r = total ? score.claps / total : 0;
  if (r >= 0.9) return "STANDING OVATION. Sir Bartholomew has removed his tiny hat.";
  if (r >= 0.6) return "The moths bonk the lamp in delight.";
  if (r >= 0.3) return "Mrs Quireworth taps one foot. Very quietly.";
  if (r > 0) return "Mayor Mittens is considering banning this song.";
  return "Baron Gerald is unmoved. Baron Gerald is always unmoved.";
}

// ── text helpers ─────────────────────────────────────────────────────────────────────────────

export interface Paint {
  bold(s: string): string;
  dim(s: string): string;
  hi(s: string): string; // the lit-up current line
  stress(s: string): string;
  ball(s: string): string;
  head(s: string): string;
}

const esc = (code: string) => (s: string) => `\x1b[${code}m${s}\x1b[0m`;
export const COLOUR: Paint = { bold: esc("1"), dim: esc("2"), hi: esc("1;33"), stress: esc("1;4;35"), ball: esc("1;33"), head: esc("1;36") };
export const PLAIN: Paint = { bold: (s) => s, dim: (s) => s, hi: (s) => s, stress: (s) => s, ball: (s) => s, head: (s) => s };

export function geeseRow(n: number): string {
  return `${"HONK ".repeat(n).trim()}${"  -".repeat(5 - n)}  (${n} ${n === 1 ? "goose" : "geese"} out of 5)`;
}

/** A line as the sheet prints it: syllables joined by "-", stressed ones in CAPITALS. */
export function sheetLyric(line: Line, paint: Paint = PLAIN): string {
  const words: string[][] = [];
  for (const s of line.syllables) {
    (words[s.word] ??= []).push(s.stressed ? paint.stress(s.text.toUpperCase()) : s.text);
  }
  return words.map((w) => w.join("-")).join(" ");
}

/** The printed song sheet, for --print and the Basement. */
export function renderSheet(song: Song, index: number, of: number, paint: Paint = PLAIN): string {
  const { total } = lineStarts(song);
  const secs = Math.round(((total + COUNT_IN) * 60) / song.bpm);
  const out = [
    paint.head(`THE NIGHT SHIFT KARAOKE MACHINE  .  Gallery CXLVII  .  song ${index} of ${of}`),
    "=".repeat(64),
    "",
    "  " + paint.bold(song.title.toUpperCase()),
    `  starring    ${song.starring}`,
    `  key         ${song.key}`,
    `  tempo       ${song.bpm} bpm, ${total} beats, about ${secs} seconds of singing`,
    `  difficulty  ${geeseRow(song.geese)}`,
    "",
    "  [beats]  lyrics (sing the CAPITALS louder)",
    "",
  ];
  for (const l of song.lines) out.push(`  [${String(l.beats).padStart(2)}]   ${sheetLyric(l, paint)}`);
  out.push("", "  This machine makes no sound, ever. The singing is up to you.", "");
  return out.join("\n");
}

// ── the live show, one frame at a time ───────────────────────────────────────────────────────

export const MOTH = "ж"; // a moth, seen from above, mid-hop

/** Lays a line out as natural words, remembering the column where each syllable starts. */
export function layout(line: Line): { text: string; cols: number[] } {
  let text = "";
  const cols: number[] = [];
  line.syllables.forEach((s, i) => {
    if (i > 0 && s.word !== line.syllables[i - 1].word) text += " ";
    cols.push(text.length);
    text += s.text;
  });
  return { text, cols };
}

function paintLine(line: Line, paint: Paint, current: boolean): string {
  let text = "";
  line.syllables.forEach((s, i) => {
    if (i > 0 && s.word !== line.syllables[i - 1].word) text += current ? paint.hi(" ") : " ";
    text += current ? (s.stressed ? paint.stress(s.text) : paint.hi(s.text)) : s.text;
  });
  return text;
}

/** Where the moth is: its column and how high it is (0 = landed on the word, 2 = top of the hop). */
export function mothAt(song: Song, t: number, indent: number): { col: number; height: number } {
  const at = locate(song, t);
  const { cols, text } = layout(song.lines[at.line]);
  const centre = (i: number) => indent + cols[i] + Math.floor((song.lines[at.line].syllables[i]?.text.length ?? 1) / 2);
  if (at.syllable < 0) {
    // the count-in: hop on the spot over the first syllable, once a beat
    const f = ((t % 1) + 1) % 1;
    return { col: centre(0), height: Math.round(2 * Math.sin(Math.PI * f)) };
  }
  const here = centre(at.syllable);
  const there = at.syllable + 1 < cols.length ? centre(at.syllable + 1) : Math.min(indent + text.length + 1, here + 3);
  return { col: Math.round(here + (there - here) * at.frac), height: Math.round(2 * Math.sin(Math.PI * at.frac)) };
}

export interface FrameState {
  song: Song;
  index: number;
  of: number;
  t: number; // song time in beats
  score: Score;
  calm: boolean;
  paused: boolean;
  width: number;
}

/** One frame of the live show, as an array of screen rows. */
export function renderFrame(st: FrameState, paint: Paint): string[] {
  const { song, t, calm, score } = st;
  const indent = 6;
  const { total } = lineStarts(song);
  const at = locate(song, t);
  const rows: string[] = [];
  rows.push(paint.head(` THE NIGHT SHIFT KARAOKE MACHINE`) + `   song ${st.index}/${st.of}   (silent: you are the sound)`);
  rows.push(` ${paint.bold(song.title)}   key: ${song.key}   difficulty: ${song.geese} ${song.geese === 1 ? "goose" : "geese"}`);
  let beatInfo: string;
  if (t < 0) beatInfo = `count-in: ${Math.ceil(-t)}..`;
  else if (at.done) beatInfo = "fin.";
  else {
    const b = Math.floor(t) % 4;
    beatInfo = calm ? `beat ${b + 1} of 4` : "beat " + [0, 1, 2, 3].map((i) => (i === b ? "*" : ".")).join(" ");
  }
  rows.push(` applause points: ${paint.bold(String(score.points))}   ${beatInfo}${st.paused ? "   PAUSED (p to carry on)" : ""}`);
  rows.push(` ${paint.dim(score.last)}`);
  rows.push("");
  const prev = at.line > 0 && t >= 0 ? song.lines[at.line - 1] : null;
  rows.push(prev ? " ".repeat(indent) + paint.dim(layout(prev).text) : "");
  rows.push("");
  // the moth's three rows of sky
  const sky = ["", "", ""];
  if (!calm && !at.done) {
    const m = mothAt(song, t, indent);
    sky[2 - m.height] = " ".repeat(Math.max(0, m.col)) + paint.ball(MOTH);
  }
  rows.push(...sky);
  const cur = song.lines[at.line];
  rows.push(" ".repeat(indent - 2) + paint.hi(">") + " " + paintLine(cur, paint, true));
  for (let k = 1; k <= 2; k++) {
    const nxt = song.lines[at.line + k];
    rows.push(nxt ? " ".repeat(indent) + paint.dim(layout(nxt).text) : "");
  }
  rows.push("");
  if (at.done) rows.push(` ${verdict(score, total)}`, "");
  rows.push(paint.dim(" space: clap on the beat   n: next song   p: pause   q: quit"));
  const w = Math.max(20, st.width);
  return rows.map((r) => (visibleLength(r) > w ? truncate(r, w) : r));
}

export const visibleLength = (s: string) => [...s.replace(/\x1b\[[0-9;]*m/g, "")].length;

function truncate(s: string, w: number): string {
  let out = "", seen = 0;
  for (const part of s.split(/(\x1b\[[0-9;]*m)/)) {
    if (part.startsWith("\x1b[")) out += part;
    else for (const ch of part) if (seen++ < w) out += ch;
  }
  return out + "\x1b[0m".repeat(s.includes("\x1b[") ? 1 : 0);
}

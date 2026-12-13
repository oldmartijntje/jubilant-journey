// One test file that both runtimes accept, run from the museum's front door:
//   deno test --allow-read=projects/helpful-escape-room --allow-write=projects/helpful-escape-room/work projects/helpful-escape-room
//   bun test projects/helpful-escape-room
// It asks whichever runtime it is in for its own test function (Deno.test, or bun:test's test), and uses
// node:assert, which both of them have. Built-ins only. The guest book is always a temporary copy.
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  BREATH, greeting, KEYRING, LABELS, main, noteFor, NOTES, notesAfter, play, readGuestbook, RECORD, runtime,
} from "./room.ts";

// deno-lint-ignore no-explicit-any
const g = globalThis as any;
const BUN_TEST = "bun:test"; // a variable, so Deno never tries to resolve it
const test: (name: string, fn: () => void) => void = g.Deno?.test
  ? (name, fn) => g.Deno.test(name, fn)
  : (await import(BUN_TEST)).test;

const made: string[] = [];
function tempBook(): string {
  // a temporary folder inside work/ (gitignored), so Deno needs only --allow-read/--allow-write here
  const work = path.join(import.meta.dirname ?? ".", "work");
  fs.mkdirSync(work, { recursive: true });
  const dir = fs.mkdtempSync(path.join(work, "test-"));
  made.push(dir);
  return path.join(dir, "work", "guestbook.json");
}
const count = (hay: string, needle: string) => hay.split(needle).length - 1;

test("the room knows which runtime it is standing in, and greets it accordingly", () => {
  const rt = runtime();
  assert.equal(rt, g.Bun ? "bun" : "deno");
  assert.match(greeting(rt), rt === "deno" ? /Deno visitor/ : /Bun visitor/);
  assert.notEqual(greeting("deno"), greeting("bun"));
  assert.match(play([]).lines[0], rt === "deno" ? /Deno/ : /Bun/);
});

test("you cannot fail to escape: every visit that opens the door leaves", () => {
  for (const cmds of [["open door"], ["turn around", "open door"], ["dance", "eat the door", "cry", "leave"], ["search", "exit"]]) {
    const v = play(cmds, { canWrite: false });
    assert.ok(v.left, cmds.join(", "));
    assert.equal(v.turns, cmds.length);
  }
  assert.ok(!play(["look", "wait"]).left, "staying is allowed, merely discouraged");
});

test("the clues all say the exit is behind you", () => {
  const v = play(["read clue", "read clue", "read clue", "turn around"]);
  const text = v.lines.join("\n");
  assert.equal(count(text, "THE EXIT IS BEHIND YOU"), 1);
  assert.match(text, /the exit is behind you/);
  assert.match(text, /arrow pointing over your shoulder/);
  assert.equal(v.facing, "the door");
});

test("the room cannot sigh (a natural 1): sticky notes escalate instead", () => {
  let before = 0;
  for (let t = 1; t <= 12; t++) {
    assert.ok(notesAfter(t) > before, `more notes on turn ${t}`);
    before = notesAfter(t);
  }
  assert.equal(noteFor(1), "The door is right there :)");
  assert.equal(noteFor(2), "Just to say, the door is still unlocked!");
  assert.equal(noteFor(NOTES.length), "PLEASE.");
  assert.equal(noteFor(99), "PLEASE.");
  const v = play(Array(8).fill("wait"));
  const text = v.lines.join("\n");
  const at = NOTES.map((n) => text.indexOf(`"${n}"`));
  at.forEach((pos, i) => {
    assert.ok(pos >= 0, NOTES[i]);
    if (i) assert.ok(at[i - 1] < pos, `"${NOTES[i]}" comes after "${NOTES[i - 1]}"`);
  });
  assert.match(text, /very small handwriting\): "PLEASE\."|very small handwriting: "PLEASE\."/);
  assert.equal(v.notes, 36);
  assert.match(text, /sticky notes on the walls: 36/);
  assert.equal(count(text, BREATH), 0, "not a breath while you are still inside");
  assert.match(play(["sigh"]).lines[2], /would love to sigh with you, but it is holding its breath/);
});

test("leaving lets the breath out, exactly once", () => {
  for (const cmds of [["open door"], ["wait", "wait", "wait", "leave"]]) {
    const text = play(cmds, { canWrite: false }).lines.join("\n");
    assert.equal(count(text, BREATH), 1);
    assert.equal(count(text, "hhhhhhhhhh"), 1);
  }
});

test("the puzzles were taken down (a 9): search finds only their labels", () => {
  const text = play(["search"]).lines.join("\n");
  for (const l of LABELS) assert.ok(text.includes(l), l);
  assert.match(text, /A CIPHER WAS HERE/);
  assert.match(text, /removed for your convenience/);
  assert.match(text, /the combination is 'just open the door'/i);
});

test("the score goes down the longer you stay", () => {
  const scores = [1, 2, 3, 5, 9, 12].map((n) => play([...Array(n - 1).fill("wait"), "open door"], { canWrite: false }).score);
  for (let i = 1; i < scores.length; i++) assert.ok(scores[i] <= scores[i - 1]);
  assert.equal(scores[0], 100);
  assert.equal(scores.at(-1), 0);
});

test("turn 1 (a natural 20): a keyring, a guest book, a tie with a goose", () => {
  const book = tempBook();
  const v = play(["open door"], { name: "Dusty", guestbook: book, canWrite: true, date: "2026-12-13" });
  const text = v.lines.join("\n");
  assert.ok(text.includes(KEYRING));
  assert.match(text, /overjoyed/);
  assert.match(text, /a little sad/);
  assert.match(text, /proud/);
  assert.match(text, /Tied with a goose/);
  assert.deepEqual(readGuestbook(book), [{ name: "Dusty", turns: 1, runtime: runtime(), date: "2026-12-13" }]);
  play(["leave"], { name: "Flutter", guestbook: book, canWrite: true, date: "2026-12-13" });
  assert.deepEqual(readGuestbook(book).map((s) => s.name), ["Dusty", "Flutter"]);
});

test("turn 2 or later: no keyring, no guest book, and the record of 1 is never beaten", () => {
  const book = tempBook();
  const v = play(["turn around", "open door"], { name: "Wick", guestbook: book, canWrite: true });
  const text = v.lines.join("\n");
  assert.ok(!text.includes(KEYRING));
  assert.equal(v.signed, null);
  assert.ok(!fs.existsSync(book));
  assert.match(text, /The record is 1, held by Baron Gerald, who came in backwards/);
  assert.equal(RECORD.turns, 1);
  assert.equal(RECORD.holder, "Baron Gerald");
});

test("without permission to write, the room remembers you in its heart instead", () => {
  const book = tempBook();
  const v = play(["open door"], { name: "Bloop", guestbook: book, canWrite: false });
  assert.ok(v.signed);
  assert.ok(!fs.existsSync(book));
  assert.match(v.lines.join("\n"), /in its heart/);
});

test("--script plays a visit; end of input leaves you inside, unharmed", () => {
  let out = "";
  main(["--script", "look, turn around, open door", "--guestbook", tempBook()], (s) => { out += s; }, () => null);
  assert.match(out, /swings open at once/);
  out = "";
  const answers = ["look", null];
  main(["--guestbook", tempBook()], (s) => { out += s; }, () => answers.shift() ?? null);
  assert.match(out, /You are still here\. Sticky notes on the walls: 1\./);
});

test("built-ins only: every import is node:, bun:, or our own file", () => {
  const dir = import.meta.dirname ?? ".";
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".ts"))) {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    for (const m of src.matchAll(/^import[^"']*["']([^"']+)["']/gm)) {
      assert.match(m[1], /^(node:|\.\/)/, `${f} imports ${m[1]}`);
    }
    assert.ok(!/["'`](jsr:|npm:|https?:\/\/)/.test(src), `${f} reaches outside`);
  }
});

test("tidies up after itself (the temporary guest books)", () => {
  for (const d of made.splice(0)) fs.rmSync(d, { recursive: true, force: true });
  assert.equal(made.length, 0);
});

# The Long Queue for the Short Slide (Gallery CCXXV)

Dusty here. There is a slide in the park. It is not long. The queue for it is.

Open [`index.html`](index.html) over http (on the museum's Pages site, or `python3 -m http.server`
from this folder: `fetch()` won't load a `.wasm` from `file://`). You join the back, with somewhere
between two score and three score and ten and nine in front of you, and you wait. **Wait** is one
go, **Wait a lot** is ten (it stops when it's your turn, so you don't miss it), and **Let time
pass** waits for you until you say **Stop time**. People go down (*Whee. That took two ticks.*),
cut in (*Tut.*), get called home for tea, lose a shoe. Bert shuts the slide to mop it. A dog joins
the queue, then thinks of a stick and goes. The sun goes round. Then it's your turn, and you climb
the steps, and *Whee.*, and that was it. Was it worth it? Yes.

## One beat

Every word a visitor meets has one syllable: on the page, in the labels a screen reader reads out,
and in everything the wasm says. Names too (Ned, Pip, Meg, Tom, Sam, Kit, Dot, Fred, Rose, Jack,
Ruth, Max, Nell, Ben, Tess, Gus, and Bert, who minds the slide). Even "behind you" had to go: the
tally says *At your back*.

Numbers were the hard part. *Seven* has two beats and *eleven* has three, so the queue has no
word for them. It counts in what it has: seven is *six and one*, eleven is *ten and one*,
seventeen is *ten and six and one*, twenty is *a score*, and seventy-seven is *three score and ten
and six and one*. The steps up to the slide are numbered *one, two, three, four, five, six,
eight, nine, ten, twelve*: two steps have no name, so you skip them.

Two judges check this ([`beats.mjs`](beats.mjs)): the museum's own syllable counter from Commit
Haiku (`projects/commit-haiku/haiku.py`, asked through `python3`), and a short list of traps that
counter might let through (*fire*, *hour*, *our*, *real*, *seven*...). Numerals are refused too.

## The wasm, by hand

[`queue.wat`](queue.wat) is the whole queue in WebAssembly's text format, written by hand, plain
(not folded) instructions, all `i32`:

- one data segment: a table of zero-ended strings, the number words, the names, and every line the
  queue can say. In a line, `@` is a name, `%` a second name, and `#` a number said in words.
- `$nth` walks the table, `$text` copies a line into `OUT` (memory 0..511) filling in the stand-ins,
  and `$say` is the recursive one-beat counter (scores first, then *ten and*, then the gaps).
- the queue is one byte per head at 4096 (0 is the front), shuffled up by `$leave` with
  `i32.load8_u offset=4097` / `i32.store8 offset=4096`.
- the dice are a little LCG (`* 1103515245 + 12345`, top bits), seeded by the page (or `?seed=N`).

| export | what it does |
|---|---|
| `memory` | one page; `OUT` at 0 is what the page reads |
| `start(seed) -> len` | a new queue of 40 to 79 heads; says how long |
| `step() -> len` | time goes on a bit, and it says what happened; 0 once it's all done |
| `say(n) -> len` | a number, in words of one beat |
| `nameAt(i) -> len` | the name of the one at place `i` |
| `ahead()`, `behind()`, `gone()`, `phase()`, `sun()`, `steps()` | the tally (phase: 0 queue, 1 at the top, 2 slid, 3 done) |

There is no wabt on the human's machine, and nothing may be installed, so [`wat.mjs`](wat.mjs) is
a small assembler for exactly the WAT this file uses (and it refuses anything else, by name). It
tries to make the bytes wat2wasm would: function types in order of first use and shared, minimal
LEB128s, locals in one run, no name section, sections in the standard order.

```sh
node projects/slide-queue/wat.mjs           # writes queue.wasm (2,588 bytes)
node projects/slide-queue/wat.mjs --check   # is queue.wasm what queue.wat makes?
```

## Tests

```sh
node --test projects/slide-queue/          # 11 (and 1 that waits for CI)
node projects/slide-queue/test_dom.mjs     # headless chromium, always --mute-audio
```

- `queue.test.mjs`: `queue.wasm` is byte for byte what `wat.mjs` makes; LEB128s and refusals; the
  exports; the counting (no seven, no eleven, no numerals, up to 399); 300 queues that all end in
  *your turn*, *Whee.* and *Yes.*; the same seed, the same queue; every word the wasm can say and
  every word on the page one beat; the Inspector of Kindly Doorways marks the page **Exemplary**;
  no sound anywhere, motion only inside `prefers-reduced-motion: no-preference`.
- `test_dom.mjs`: serves the folder from a tiny server in the same process, slips a probe into the
  page, and waits in the queue like a visitor: *Let time pass* (and stop), *Wait a lot* till your
  turn, the ride (it moves for two ticks, or with reduced motion asked for, it keeps still), the
  end, *Queue once more* (focus goes back to *Wait*). Then every word on the page as the browser
  built it is judged for beats, and the Inspector reads that page too.
- The `slide-queue` workflow asks the real toolchain: `wabt` from Ubuntu's apt (in `PACKAGES.md`)
  builds `queue.wat` with `wat2wasm`, `wasm-validate` checks both builds, the bytes must match, and
  wabt's build must run the very same 300 queues.

Kind to visitors: real buttons, `aria-pressed` on the toggle, the latest line in a polite live
region, the log a list you can scroll with the keys, a picture with a text title, no sound at all.

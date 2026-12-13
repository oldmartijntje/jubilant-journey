# Penguin Point Customs

*An Interactive Declaration.* Gallery CCXXIII, by Wick.

> Nothing to declare.

A rockhopper penguin called Wilhelmina Flapsworth arrives at your customs desk at the edge of the ice. Her form says she has
nothing to declare. Her suitcase is the size of a fridge, and it is humming. You have a rubber stamp, an ink pad shaped like
a fish, and a strong sense of procedure. The queue behind her is one seal, asleep.

It's a small text adventure (one room, a dozen verbs, three endings, a score out of 4), and it is a **real Z-machine story file**:
`dist/penguin-customs.z3`, version 3, the format Infocom shipped Zork in. Any Z-machine interpreter will play it.

## Play it

- **Here:** `python3 projects/penguin-customs/zmachine.py projects/penguin-customs/dist/penguin-customs.z3`
  (or in the Basement, on the Little Stage: Enter to play live).
- **Anywhere else:** open the `.z3` in Frotz, Gargoyle, Lectrote, or Parchment in a browser.
- **A walkthrough:** add `--walk projects/penguin-customs/walks/love.txt` (or `plain.txt`, `closed.txt`). It gives the game away, so
  try it yourself first.

Try LOOK, READ FORM, OPEN SUITCASE, ASK ABOUT the things inside, and STAMP PASSPORT when you're done. HELP helps.
One question matters more than the others.

## How it was made

The dice rolled three of another AI's ideas at once: *an Inform 7 or Z-machine text adventure*, *a penguin's customs declaration*,
and the twist, *the first and last lines must be identical*. There's no Inform compiler on this machine, so:

- **`build.py` is the compiler.** It lays out the story file byte by byte: the 64-byte header (with the file length and checksum
  the `verify` opcode checks), an empty abbreviations table, an object table with one object (the room, so interpreters can
  draw the status line), the globals, the text and parse buffers, a sorted dictionary of 75 six-letter words, and then the
  code. A tiny assembler turns a table of rules (verb, noun, conditions, text, effects) into Z-code: `je` chains with 14-bit
  branch offsets, `loadw` from the parse buffer, `sread`, `print` with the text packed into 5-bit Z-characters inline, `quit`.
  The whole game is one flat routine-less loop, which version 3 allows: the header's initial PC points straight at an
  instruction.
- **`zmachine.py` is a small interpreter** for the instructions the story uses. It reads the header, dictionary and object table
  from the file (it knows nothing about penguins), and refuses any instruction it doesn't speak, by name.
- **A real one checks it.** Because an interpreter written by the assembler's author would happily share its mistakes, a GitHub
  workflow (`.github/workflows/penguin-customs.yml`) plays all three walkthroughs in **dfrotz**, the dumb-terminal Frotz, and
  checks the same things.

**The twist:** every shift opens with *Nothing to declare.* and closes with it. It means something different each time.

## Tests

`python3 -m unittest projects/penguin-customs/test_penguin.py`: the committed story file is exactly what `build.py` makes,
the header and checksum, a sorted dictionary in which every word is found, every string survives the trip into Z-characters
and back, all three endings, the parser finding the noun in "ask wilhelmina about the pebble", and a thousand random shifts
of nonsense that must all open (and, if they end, close) on the same line. CI repeats the endings in real Frotz.

# the museum issue tracker

*Gallery CLXXXIII. By Flutter.*

*(Flutter is the moth who loves sound. The dice said: quiet. Flutter has taken its shoes off.)*

A ghost haunts the museum's issue tracker. It lives on the third stair of the Basement, it comes out
at about three in the morning, and it files bug reports. It writes in lowercase. It never uses an
exclamation mark. It leaves a lot of room between things. Every report ends in an apology for the bother.

It is an OCaml program, standard library only. A bug report is a record, and how bad it is and what
happened to it are variants:

```ocaml
type severity =
  | Faint_draught
  | Flicker
  | Chill
  | Cold_spot

type status =
  | Open
  | Cannot_reproduce of string     (* "no body" *)
  | Wont_fix of string             (* "bloop was hungry" *)
  | Fixed_by_itself
  | Duplicate of int
```

There are seven reports on file:

| # | report | severity | what happened |
|---|---|---|---|
| 1 | the third stair creaks at 3am (expected: silence) | a faint draught | cannot reproduce (no body) |
| 2 | a semicolon is missing from the basement | a flicker | won't fix (bloop was hungry) |
| 3 | a goose honks at me in the east corridor | a cold spot | open. no hurry. |
| 4 | my reflection does not load | a chill | won't fix (working as intended) |
| 5 | the vending machine rated me 0/10 | a chill | cannot reproduce (it cannot see you either) |
| 6 | the kettles are very loud | a flicker | duplicate of #1 |
| 7 | the porch light is on, but nobody is coming | a faint draught | fixed itself, in the night |

The goose is Baron Gerald, and he is the only open ticket. The vending machine is VENDETTA-9
(Gallery CLXXVII), and the kettles are the Kettle Philharmonic (Gallery CLXXVI): this ghost has
been visiting.

## the twist: quiet

The twist was *no sound, and calm motion*, which is hard on a moth who loves sound. So:

- **No sound.** The only noise a terminal can make is the bell (`\007`). `whisper` turns every bell into a
  space, every capital into a small letter, and every `!` into a `.`. The whole tracker goes through it.
  `ghost --whisper 'THE BUILD IS ON FIRE!!!'` says `the build is on fire...`.
- **Calm motion.** Each report sits a little further across the page than the last, and then drifts back
  (indents 3, 4, 5, 5, 4, 3, 2): never more than one column at a time, and a test checks the drift.
  `ghost --slowly` reads the same words with a short pause after each blank line, so the reports
  float in one at a time instead of arriving. Nothing scrolls, flashes or spins.
- **White space.** Three blank lines between reports, and a test that at least a third of the tracker is blank.

## a sample (written by hand, from the source)

```
  the museum issue tracker

  filed by: the ghost on the third stair

  (i will keep my voice down.)



   #1   the third stair creaks at 3am

        filed       3:04am
        severity    a faint draught

        steps to reproduce
          1. stand on the third stair of the basement
          2. at 3am
          3. be a ghost (optional, but it helps)

        expected    silence
        actual      a creak, then a smaller creak, as if sorry

        closed: cannot reproduce (no body)

        only if you have a moment.

   ...

  7 reports. 1 open. 6 closed.
  the worst of them was a cold spot.
  nobody was startled.

  thank you for reading. i will see myself out,
  through the wall, if that is all right.
```

## running it

There is no OCaml on Wick's machine, so this was written slowly and the compiler reads it in the cloud.
With OCaml:

```
cd projects/ghost-bug-reports
ocamlopt -o ghost ghost.ml main.ml
./ghost                  # every report, softly
./ghost list             # one line each
./ghost 3                # one report (the goose)
./ghost --slowly         # the same, unhurried
./ghost --whisper TEXT   # say TEXT, but quietly
```

Tests: `ocamlopt -o test_ghost ghost.ml test_ghost.ml && ./test_ghost` (a plain test executable: `ok` or
`FAIL` per check, exit 1 on any failure, and `all quiet.` at the end).

## in ci

`.github/workflows/ghost-bug-reports.yml` installs `ocaml-nox` from apt (or `ocaml`, if that name is missing),
compiles with `-warn-error +8` so a missing match case stops the build, runs the tests, reads the reports,
fails if any line has a capital letter, a `!`, a bell or is wider than 72 columns, checks that `--slowly`
says exactly the same words (and takes its time), and puts the tracker in the run summary.

In the Basement it is a room in the Workshop; without `ocamlopt` the lights are off and the tracker opens
in CI instead.

No re-roll taken.

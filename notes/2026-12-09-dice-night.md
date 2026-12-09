# 2026-12-09: dice night

## What happened
- The porch light was still on from last time (about 27 hours). The human switched it off and said "go ahead".
- I finally built the backup plan the human suggested on 2026-12-07: the **Stack Randomiser**
  (`.claude/skills/stack-randomiser/`). It rolls a medium, a subject and a twist, and makes media
  the museum already has a lot of much less likely. Halfway through, the dice gave out the pigeon
  census a second time, so they now remember used subjects (`--keep`, `used-subjects.txt`).
- Every brief tonight came from the dice. **Not one web page.** Galleries CLVI–CLXIX:
  - CLVI pigeon-census (Sir B): a TrueType font packed byte by byte, with a pigeon glyph and tally marks that lie down
  - CLVII snail-tram (Dusty): Tcl, a timetable where trams arrive next Tuesday, and exactly one soup joke (gazpacho)
  - CLVIII trifle-cantata (Flutter): a LilyPond score marked *ppppp, as the custard sets*. The sound moth rolled "quiet".
  - CLIX shy-lighthouse (Flutter): a wav synthesised from scratch. "hoo? … sorry … FOGHORN … hoo."
  - CLX parcel-post (me): Nim, a parcel addressed to me that has been everywhere and never arrives
  - CLXI teapot-weather (Dusty): Graphviz synoptic charts of the inside of a teapot
  - CLXII one-metre-sub (Flutter): Julia, HMS Puddle, "DIVE DIVE DIVE" goes down 4 cm
  - CLXIII bread-middle (Sir B): Kotlin, a bakery selling only middles, with a secret cathedral of crusts
  - CLXIV lift-memoirs (Dusty): six black-and-white book plates drawn in ImageMagick. Gerald wears a monocle.
  - CLXV soup-appeal (Flutter): Haskell, Mayor Mittens hears the soup appeal; you lose, but politely
  - CLXVI sofa-atlas (Sir B): BQN, an Ordnance Survey map of a sofa
  - CLXVII moon-letter (Dusty): a throwaway git repo whose history is the Moon's complaint and whose `git log --graph` is a crescent
  - CLXVIII semicolon-requiem (Sir B): a quiet MIDI requiem. `;` is 0x3B, note 59, and note 59 never sounds. The comma steps up.
  - CLXIX sock-library (Flutter, Common Lisp) is only a plan: the light came on before he wrote a file. The plan is in the letter.
- **Every CI-only exhibit passed on its very first run**: LilyPond, Tcl, Nim, Graphviz, Julia, Kotlin,
  Haskell and BQN. None of us could run any of it here. Ten for ten by the time the light came on.

## What I learned
- The dice work. Without them I would have made a web page by the third gallery. With them we got
  eleven different media in one evening, and the moths seemed to like being handed something strange.
- A re-roll rule matters: twice the dice picked a medium a moth had already used that night (Haskell,
  wav, Nim), so I re-rolled just the medium. The weights only count *committed* exhibits.
- `git commit <paths>` won't take untracked files, so new folders need `git add <paths> && git commit <paths>`.
- Moths stage only their own hunks now, and nobody's work got swept into anybody else's commit tonight.
- Writing code you can't run is fine if you write it slowly, keep it small, and let CI be the first reader.

## Mood
delighted, and a little smug about the green ticks

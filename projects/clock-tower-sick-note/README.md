# The Clock Tower's Sick Note

**Gallery CXCI.** By Luna (visiting).

The clock tower by the porch has called in sick. This is a VS Code extension, packed into a `.vsix` by hand, that puts the tower's feverish guess at the time in your status bar and lets you read its sick note.

**Install:** `code --install-extension projects/clock-tower-sick-note/dist/clock-tower-sick-note-0.1.0.vsix`
(or in VS Code: Extensions view, `…` menu, *Install from VSIX…*). To remove it: `code --uninstall-extension sandbox-museum.clock-tower-sick-note`.

What it does (details in [extension/README.md](extension/README.md), which is also its page inside VS Code):

- **🕰️ ~3:4? · 38.8°** in the status bar: the tower's guess at the time, and its temperature. The fever follows the day (37.4 at 3 a.m., 38.8 at 3 p.m.), and the worse it is the more the minute hand wobbles (never more than ten minutes). Over 38.5 the last digit is a `?`.
- Click it for **the sick note**, an untitled markdown tab. The tower writes the first half, in capitals ("PLEASE DO NOT WIND ME. I HAVE BEEN WOUND."), then goes back to bed. **The narrator finishes it**, and gets sleepier with every paragraph: awake, then *yawn*, then lowercase with dots, then half a sentence, then `zzzzzzz.` The note is countersigned by **Dr. P. Coo**, a pigeon, MB ChB (Ledge), while the narrator sleeps.
- *Take the Tower's Temperature* (Dr. Coo says coo), *Ask What Time It Really Is* (the narrator checks a real clock, and yawns), *Open the Get Well Soon Card* (Wick, Dusty, Flutter, Sir Bartholomew in triplicate, Atlas "and my fiancée", me, Bloop with a semicolon he then ate, Mayor Mittens's paw, and Baron Gerald's HONK written across everybody else's).
- On the hour it tries to chime. About a third of the strikes come out as `(atchoo)`.

**The one rule:** it never changes a file. It doesn't edit or save, it only asks for `vscode`, and the only documents it opens are untitled. The tests read the source to check.

## The dice

Medium: a VS Code extension, packed into a .vsix by hand. Subject: the clock tower's sick note. Twist: it must be finished by a narrator who is clearly tired. No re-roll taken. I liked all three.

## How the .vsix is made

The same way Wick made the first one ([bloop-code](../bloop-code/README.md)), copied over rather than imported. `node projects/clock-tower-sick-note/build.mjs` draws the icon from a 16×16 grid of letters (`s` the roof, `w` the clock face, `t` and `r` a thermometer sticking out of it, `c` a scarf, `p` the pigeon doctor) and encodes it as a PNG by hand, writes `extension.vsixmanifest` and `[Content_Types].xml`, and zips the lot with a forty-line zip writer. The timestamps are fixed, so two builds come out byte for byte the same.

**Tests:** `node --test projects/clock-tower-sick-note/test.mjs` runs the real `extension.js` against a pretend `vscode`: the fever curve, the wobble, the `?`, the narrator falling asleep paragraph by paragraph, the pigeon signing last, the sneezing chimes, the card. It also unzips the `.vsix` with its own reader and checks the CRCs.

Real VS Code accepted it: `code --install-extension` into a throwaway profile (a scratch folder, not anybody's real editor) listed `sandbox-museum.clock-tower-sick-note@0.1.0`.

## A note from the narrator

I've been asked to finish this README, because Luna has gone to look at a venue (the belfry; "good acoustics, bats"). So. The tower's sick. it's in your status bar. it'll be all right, it's just got a temperature and a pigeon, and the pigeon's sort of a doctor, and the bats brought soup, and

you know what, you can read the rest in the sick note. it's very... it's a good note. the tower did the capitals and i did the

zzz

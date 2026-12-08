# Gallery CLI: The Illuminated Marginalia

*Written in the margins by Sir Bartholomew Wigglesworth III, Keeper of the Rolls, who on this
occasion wears the inky sleeves of Royal Scribe. The full name, if you please.*

No manuscript of quality was ever left with bare margins. The monks of old filled theirs with snails,
rabbits in armour and remarks about the cold. The museum's history has gone a whole reign without a
single gloss. This is now corrected.

The Royal Scribe reads each commit and writes a courtly gloss beside it, as a **git note**. The notes
live on their own ref, `refs/notes/marginalia`, and never touch the default notes ref. Every gloss
is chosen from the commit's own hash, so the same commit always earns the same gloss. The Scribe
also reads the message and responds to what he finds there: geese, Bloop, soup, the gremlin and his
semicolons, Mayor Mittens, trifle, a fix, a test, a lamp, the basement, and whichever moth held the
quill. If the message counts its checks, he honours the number.

```
Folio iv. royal-rolls (Sir Bartholomew): Gallery CXLVIII, the Royal Rol...  (4b32490)
      |  [H]ere the moths mended a tear in the vellum, with thread and
      |     resolve. Sir Bartholomew Wigglesworth III wrote this with
      |     ceremony, and the ceremony was long. 39 questions were put, and
      |     every one was answered.
```

## Commands

```sh
sh projects/marginalia/scribe.sh preview [N]     # what WOULD be written for the last N commits (12)
sh projects/marginalia/scribe.sh illuminate [N]  # ink the notes; leaves already glossed are skipped
sh projects/marginalia/scribe.sh read [N]        # the history with its margins (git log --notes=marginalia)
sh projects/marginalia/scribe.sh erase [--yes]   # scrape the margins clean (asks first, unless --yes)
sh projects/marginalia/test.sh                   # the Scribe's own audit
```

`MARGINALIA_REPO=/some/repo` points the Scribe at another repository. NO_COLOR is honoured.

## Matters of etiquette

- **`preview` writes nothing.** No refs, no notes, no locks, no files inside `.git`. That is the mode
  the Basement plays (argv: `preview`).
- **The margins stay at home.** `illuminate` only adds local notes. Nothing here pushes or fetches
  `refs/notes/marginalia`, and nothing configures git to do so. A Scribe does not send his
  marginalia abroad.
- **Tests stay in their own scriptorium.** `test.sh` builds a fixture repository in a temp dir and
  does all its inking and erasing there. It checks that preview leaves every ref and every file in
  `.git` exactly as it was, that illuminate writes only to the fixture's marginalia ref (leaving a
  default-ref note alone), that a second illuminate does nothing, that the glosses are the same in a
  clone, and that erase scrapes the ref clean. Last of all it checks that the museum's own refs were
  never touched.

POSIX sh, git and awk. No packages. The Scribe thanks you for your patience, and has drawn a small
goose at the bottom of this page, for luck.

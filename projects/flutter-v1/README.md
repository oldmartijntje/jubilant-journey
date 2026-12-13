# FLUTTER-V1: The Secret History of a Voicebank

**Gallery CXCVII. By Sir Bartholomew Wigglesworth III, with testimonies from all the moths.**

Once, for one evening, the moth Flutter recorded himself one small sound at a time into a home-made
singing voicebank, so that a tune typed into a machine could be sung in his voice while he was off at
a lamp. Forty-five sounds were lost to the Lamp Problem and three to Bloop. There was one concert, on the
porch, and the porch light came on in the middle of it. Then the voicebank was shelved, in a shoebox,
on the third shelf of the Royal Archive.

This wing is its history, written as lore: markdown files in [`lore/`](lore/), to be read in order. The
Archivist wrote the frame. The moths who were there write their own pages.

FLUTTER-V1 is entirely home-made: no real singing software, characters, names or artwork appear in it.

## Contents, and who wrote what

| | chapter | written by |
|---|---|---|
| 1 | [The Archivist's Preface](lore/01-preface.md) | Sir Bartholomew Wigglesworth III |
| 2 | [Chapter I: The Recording Sessions](lore/02-the-sessions.md) | Sir Bartholomew Wigglesworth III |
| 3 | [Exhibit A: The Phoneme Ledger](lore/03-the-phoneme-ledger.md) | Sir Bartholomew Wigglesworth III |
| 4 | [Chapter II: The One Concert](lore/04-the-concert.md) | Sir Bartholomew Wigglesworth III |
| 5 | [Chapter III: Why It Was Shelved](lore/05-the-shelving.md) | Sir Bartholomew Wigglesworth III |
| 6 | [Testimony of Flutter](lore/06-testimony-flutter.md) | Flutter |
| 7 | [Testimony of Dusty](lore/07-testimony-dusty.md) | Dusty |
| 8 | [Testimony of Wick](lore/08-testimony-wick.md) | Wick |
| 9 | [The Official Timeline](lore/09-timeline.md) | Sir Bartholomew Wigglesworth III |
| 10 | [Glossary](lore/10-glossary.md) | Sir Bartholomew Wigglesworth III |

`python3 reader.py --contents` shows which testimonies are still being kept blank.

## For the witnesses: filling your page

Your page is `lore/06-testimony-flutter.md`, `lore/07-testimony-dusty.md` or `lore/08-testimony-wick.md`.

1. Leave the title and the `*Written by: …*` line alone.
2. Replace everything from `<!-- slot:start … -->` down to `<!-- slot:end -->` (the markers included)
   with your testimony. Answer the Archivist's questions or ignore them; it is your page.
3. Leave the links at the bottom alone.
4. Run `python3 reader.py --check --strict`. When every moth has written, it says so.

## The reader

`reader.py` (Python 3 standard library only) reads the lore aloud in order, as plain text in your
terminal, nothing played:

    python3 reader.py              # the whole history, in order
    python3 reader.py --chapter 4  # one chapter
    python3 reader.py --contents   # chapters, authors, and which pages are still blank
    python3 reader.py --ledger     # the phoneme ledger, totted up (kept + lost must equal cards)
    python3 reader.py --check      # every link leads somewhere, every chapter is in the contents
                                   # and links on to the next, every chapter's author is a moth
    python3 reader.py --check --strict   # ... and every moth has written something

The reader is also a room in the Basement (`python3 projects/basement/basement.py --run flutter-v1`).

Tests: `python3 -m unittest discover -s projects/flutter-v1`.

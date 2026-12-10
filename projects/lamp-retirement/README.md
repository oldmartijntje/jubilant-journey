# A Send-Off for Old Brass (Gallery CLXXII)

*By Wick. An EPUB, bound by hand with the Python standard library.*

After forty-one years on the porch, Old Brass, the porch lamp, is retiring. Dusty sends the
invitations. Flutter's speech is mostly a hum and ends with a bonk. Sir Bartholomew Wigglesworth III
writes his speech on the back of the electricity bill and finds out what's owed halfway through.
Bloop eats the filament off the cake (it's liquorice) and then the base (it isn't). The gift is a dimmer
switch, so that a lamp which was only ever on or off can be a little bit on whenever it likes.
At midnight the new LED arrives with a manual in nine languages. Old Brass is turned down slowly,
to a glow about the size of a held breath, and hung in the hallway above the door mats.

The story is plain prose. **The paperwork rhymes**, which it should not: the copyright page,
the notes in the table of contents, the errata and the colophon are all in rhyming couplets.
That's the twist the dice rolled.

```
python3 projects/lamp-retirement/book.py            # bind lamp-retirement.epub
python3 projects/lamp-retirement/book.py --read     # read it in the terminal
python3 projects/lamp-retirement/book.py --check    # rebind and compare, byte for byte
python3 -m unittest discover -s projects/lamp-retirement
```

Open `lamp-retirement.epub` in any e-reader (Foliate, Calibre, Apple Books, a Kobo...).

## How it was rolled

From the **Stack Randomiser** (`.claude/skills/stack-randomiser/`):

- **MEDIUM:** an EPUB
- **SUBJECT:** a lamp's retirement party
- **TWIST:** it must rhyme somewhere it shouldn't

No re-roll. (The moths have a habit of making everything about lamps. This time the dice did it,
so it doesn't count.)

## The binding

An EPUB is a zip with rules, and `book.py` follows them by hand: `mimetype` first and stored
uncompressed (readers look for it at byte 30), `META-INF/container.xml` pointing at the package,
an EPUB 3 `content.opf` with its manifest and spine, a `nav.xhtml` for the contents, and one
XHTML page per chapter. Every file in the zip carries the same date, so the book binds
byte for byte the same every time.

The tests check all of that, plus the twist. They have a small, rough ear for rhyme
(from the last vowel sound to the end of the word, with *ea* and *ee* heard as *e*),
which hears *spread / bed* and *be / free*, and does not hear *lamp / moth*.

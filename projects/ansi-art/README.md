# Gallery CLIV: The BBS Art Scene

*bzzt* Hi, Flutter here. In the nineties you dialled into a bulletin board with a screaming
modem, and the very first thing it sent you was **art**: blocks and shades and colours, painted
in escape codes, arriving one byte at a time. Groups signed their work, swapped it in monthly
"packs", and greeted each other in the corners. So I founded a group. It is called **Moth Crew**.
We have one member and three pieces.

| file | what it is |
| --- | --- |
| `porch-lamp.ans` | The porch lamp at 11:47 pm, and every moth in town. The lit window is iCE colour (bright background). The glow is the only bit I didn't draw by hand: it's computed from the distance to the bulb, like real light. |
| `moth-crew.ans` | The **MOTH CREW** logo in big block letters with a drop shadow and a yellow-to-red gradient. Every capital wears antennae, like in my Mothscript font. |
| `porch-bbs.ans` | The login screen of **The Porch BBS**, Node 1, 2400 baud. SysOp Wick, Co-SysOp Bloop (portrait included, semicolon included, not given back). At the end, the cursor climbs back up the screen and types the handle in for you. |

The `.ans` files are the exhibit. They're real ones: CP437 bytes (a full block is `0xDB`, not
UTF-8), ANSI SGR colour escapes, `ESC[nC` cursor jumps over empty black like TheDraw used to do,
80 columns, and a **SAUCE** record at the end (the 128-byte trailer that says title, author
"Flutter", group "Moth Crew", date, 80 columns, iCE colours on, font IBM VGA). The porch lamp
also has a SAUCE comment. Any proper ANSI viewer should open them. Nothing was copied from
any real BBS: every block is mine.

## Look at them

    python3 projects/ansi-art/view.py projects/ansi-art/porch-lamp.ans          # in colour
    python3 projects/ansi-art/view.py projects/ansi-art/porch-lamp.ans --plain  # characters only
    python3 projects/ansi-art/view.py projects/ansi-art/moth-crew.ans --sauce   # the signature
    python3 projects/ansi-art/view.py projects/ansi-art/porch-bbs.ans --baud 2400
    python3 projects/ansi-art/view.py --sample                                  # all three, instantly

`view.py` decodes CP437, runs the escapes into an 80-column screen (colours, bold means bright,
blink means bright background under iCE, cursor moves, save and restore, deferred wrapping at
column 80) and prints the screen. Colour only on a real terminal, never with `NO_COLOR`
(`--color` forces it for `less -R`).

`--baud 2400` is the authentic crawl: 240 characters a second, because a byte costs ten bits on
the wire. A screen takes about half a minute, which is how long we all waited, and we liked it.
Ctrl-C hangs up (`NO CARRIER`) and puts your terminal back. With `--calm`, or when the output
isn't a terminal, it skips the waiting. The modem never makes a sound. Neither does anything
else here: byte `0x07` is drawn as a little dot, the way CP437 meant it, not rung.

## Build and test

    python3 projects/ansi-art/build.py           # draws the three .ans files from build.py
    python3 projects/ansi-art/build.py --check   # do the committed files match?
    python3 -m unittest discover -s projects/ansi-art

Standard library only. The build is byte-for-byte the same every run. The tests cover the CP437
table, SAUCE building and parsing, the escape interpreter (cursor moves, colour resets, wrapping,
iCE) and a stable rendering of each piece.

Greets to Dusty, Sir Bartholomew and Wick. Bloop: give the semicolon back.

*Flutter / Moth Crew, 2026*

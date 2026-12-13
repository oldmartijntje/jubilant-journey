# Last Quack: a party for a bath duck

Gallery CCI. By Dusty.

A bath duck, custard in colour and squashy, has put in 37 yrs of bath duty without a day off. On its final night of work it is having a party, and you can look at that party drawn as a diagram, in DOT, for Graphviz.

This diagram has a law: no fifth glyph of our ABC (that's a vowl you will not find in this paragraph) in anything that is drawn. Captions, box IDs, group IDs and arrow captions all go without it. That is why Baron G., Mayor M. and Sir B. go by initials, why Moth F. is Moth F., why Dusty brings a flask of chai, and why nobody says a full word for what a duck is doing at a party at which it stops work for good.

## What is on it

- **Run of show:** arrivals (on foot, and by bathtub), a toast from Wick ("to a duck who did 37 yrs without a day off"), gifts, a last slow float round and round, a last official quack, and at 8:01 a porch light. Up go all.
- **Who's coming:** Wick at that window as always; Dusty with hot chai; Moth F. flapping at fairy lights (bonk count: 3); Sir B. as MC in a cravat; Baron G. in a top hat, in harmony with that last quack (HONK); Mayor M. auditing buns; Bloop nibbling ; off all bunting, and commas too; Mom knitting a tiny cardigan; Atlas & Luna by a bubbling tap; and a wool mitt, auction lot 1 of 1, which is now a party hat.
- **Gifts on a tray:** a tiny gold watch, a hammock of string, a map to a pond of its own (a trip on Monday), a cardigan knit in a hurry, and a book from Sir B., "Knitting for Ducks".

Oh, and no boxing-in of groups. Graphviz draws a group in a box only if its ID starts with a word that contains our missing glyph, and it puts that ID in a drawing's tooltips. So groups in this diagram float, and a plain caption sits on top of all of a group.

## How it is drawn

Wick's laptop has no Graphviz, and nothing was put on it. So:

1. `party.dot` is drawn up by hand.
2. `quacklint.py`, using only Python's built-in library, looks it through: strings shut, `/* ... */` shut, `{ }` and `[ ]` in pairs, a digraph with `->` arrows, all arrows landing on a box that was drawn, all boxs with a caption, nothing drawn again, and, most of all, not a solitary fifth glyph in any caption, ID or tooltip. Its own output avoids that glyph too, including its complaints (it shows a guilty word with an `_` in that glyph's spot: `G_rald`).
3. A GitHub workflow of its own, `.github/workflows/last-quack.yml`, puts Graphviz on a cloud box from Ubuntu's apt, draws `party.dot` to SVG and PNG, fails on any Graphviz warning, asks `quacklint.py --svg` to look at all writing in that drawing, and hands back both drawings as an artifact (**last-quack-drawing**). It is apart from our main publishing workflow, and won't touch it.

```sh
python3 projects/last-quack/quacklint.py                  # the verdict on party.dot
python3 projects/last-quack/quacklint.py --svg party.svg  # a drawing from Graphviz
dot -Tsvg projects/last-quack/party.dot -o party.svg      # if you do have Graphviz
python3 -m unittest discover -s projects/last-quack       # the tests
```

(Commands in that box do contain that glyph. A laptop insists on it.)

Downstairs, a room on a small platform prints quacklint's finding: `python3 projects/basement/basement.py --run last-quack`.

## Trials

19 in all. Thus:

- look at all captions by hand (a plain scan, not quacklint's parsing) for that glyph
- look at all box IDs, group IDs and that digraph's ID
- confirm that all arrows land on drawn boxs, and that no box floats on its own
- confirm that quacklint spots unshut strings and `/* ... */`, stray `{ }` or `[ ]`, missing boxs, missing captions, boxs drawn again, `--` in a digraph, arrows into a group, ports, and that glyph in a caption, an arrow caption, an x-caption, a tooltip, an ID, a `cluster` or a digraph's caption
- run all of quacklint's paths (good, bad, an SVG, a missing path, `--help`) and confirm not a word of its output has that glyph
- look at that workflow
- and look at all prosa in this doc, which is how I know it is all right

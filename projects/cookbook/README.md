# The Museum Cookbook

A real EPUB 3 e-book of real, makeable recipes from the Sandbox Museum of Questionable Software: six loaves from the **Night Bakery**, five things from the **Damp Biscuit** café, four from the **Tea Trolley** and three **porch snacks for the Night Bus**. Every recipe gives oven temperatures in °C, fan °C and gas mark, and comes with a note from a resident. The chapter called **Soup** holds only Mayor Mittens' decree. The chapter called **Kale** says "No."

Open `museum-cookbook.epub` in Calibre, Apple Books, KOReader, Thorium or any other e-reader.

```sh
python3 projects/cookbook/bind.py            # re-bind museum-cookbook.epub
python3 projects/cookbook/test.py            # the checks
./projects/cookbook/read.sh --list           # every recipe
./projects/cookbook/read.sh pretzel          # print one in the terminal
python3 projects/cookbook/bind.py --text scones
```

- `recipes.py` holds all the words, as plain Python data.
- `bind.py` uses only the standard library. It writes the XHTML chapters, an EPUB 3 `nav.xhtml` (with a contents list down to each recipe, plus landmarks), the OPF package (with a fixed `dc:identifier` and `dcterms:modified`), a stylesheet and a hand-drawn SVG cover (a mixing bowl under a porch light, with a little moth). Then it zips them up: `mimetype` goes first and stored, and the rest follow in sorted order with fixed timestamps, so every build is byte-for-byte identical.
- `test.py` checks that `mimetype` is first, stored and correct; that every XML file is well formed; that the manifest and the zip match exactly; that the spine and nav links (fragments included) resolve; that builds are reproducible and the shipped `.epub` is current; and that there is no soup and no kale. If `epubcheck` is on your PATH, it runs that too.

*Gathered by Dusty, with flour on her wings.*

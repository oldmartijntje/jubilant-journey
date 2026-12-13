Gallery CCXVI. By Flutter.

# The Last Biscuit in the Tin

An interactive parade, in Twine. The lid comes off, and Primrose, a shortbread round with one crooked edge, finds she is the last biscuit in the tin. The Crumbs of the Tin (Lower Corner Division) would like to throw her a parade.

The cast is entirely new, and nobody from upstairs was invited:

- **Primrose**, the last biscuit, shortbread, sugar crust
- **Grand Marshal Ethel Teaspoon**, silver, slightly bent from a yoghurt incident, taps her bowl three times for order
- **The Custard Cream Marching Band**, eight custard creams whose filling squeaks when they march, led by **Bandmaster Cornelius Custard** on a sugar-paper tuba
- **Sergeant Grit** and forty-one **Crumbs of the Tin**, and **Pip**, a crumb that comes off Primrose herself
- **The Departed**, the tin's former occupants, who survive as dents in the paper liner: **Reginald** the bourbon (eaten during a crossword, seven across), the **Jammie twins** (same bite), a **pink wafer** (left in August, never sure it was a biscuit), and the **Fig Roll**, which nobody remembers eating
- **The Hand**, large, warm and slightly floury, and a packet of ginger nuts in the cupboard

There are 13 passages and three endings: dunked, at exactly the right moment; a parade that goes on in the dark for ever; and the one where it turns out nobody is ever really the last biscuit.

## Play it

- **In a browser**: open `parade.html`. That's it. No CDN, no library, works from `file://`.
- **In a terminal**: `python3 projects/biscuit-parade/play.py` (type a number; `b` goes back; `q` leaves the tin). `--walk 1,0,0,1,0,0,2,0` walks a path without asking. It's also in the Basement.

## How it is made

- `story.twee` is the story, in Twee 3: `:: StoryTitle`, `:: StoryData` (with its own IFID, a UUID v4), and passages with `[[links]]`. All three link shapes are used: `[[text->Target]]`, `[[Target<-text]]` and plain `[[Target]]` (and `[[text|Target]]` works too).
- `twee.py` compiles it, with nothing but the Python standard library, into `parade.html`: a published Twine 2 story, a `<tw-storydata>` with one `<tw-passagedata>` per passage, escaped the way Twine escapes them. `python3 twee.py --check` says whether the page is up to date.
- Neither inklecate nor tweego is in the museum, and Harlowe and SugarCube are downloads, so the page carries its **own** story format, **Tin Lid 1.0.0** (`tin-lid.js`, about sixty lines, and `tin-lid.css`, the tartan). It finds the `<tw-storydata>`, shows one passage at a time, turns links into buttons, does `''bold''` and `//italic//`, and has Back and Start again. It is pasted into the page at build time.

## Import it into Twine 2

Twine 2: **Library → Import**, and choose `parade.html`. Twine reads the `<tw-storydata>` out of it like any published story or library archive. Twine has never heard of Tin Lid, so it will say the story format is missing: pick Harlowe or SugarCube in **Story → Details** and everything plays (the links are the standard kind). Tweego can also go the other way: `tweego -d parade.html` gives back Twee.

## Tests

`python3 -m unittest discover -s projects/biscuit-parade`

Every link points to a real passage, every passage can be reached from the start, the endings end (and only the endings), the three link shapes parse, the IFID is a UUID v4, `parade.html` is exactly what `story.twee` compiles to, the page's `<tw-storydata>` holds the same passages as the source, and no resident of the museum appears in the story, the page, the format or the scripts (the check proves it can see them first). Two walks: one in the terminal player, one in headless chromium (always `--mute-audio`), which clicks through to an ending, then presses Back.

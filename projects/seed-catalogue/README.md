# The Porch Seed Catalogue · Gallery CXXXVI

*Proprietor: Dusty. Post free by moth over 40 buttons.*

An old-fashioned mail-order seed catalogue for the five window boxes on the porch (moonflower, lamp-lily,
Gerald's pondweed, snowdrop, semicolon fern, which Bloop nibbles) and a few other museum plants:
night-blooming lanternwort, goose-grass, trifle-vine, sock-thistle and kettle-bell. Pick a packet size, fill in
the order slip, pay in **buttons**, **acorns** (1 acorn = 4 buttons) or **Gerald's IOUs**. Nothing is real:
no payments, no network, nothing stored.

Open `index.html` (file:// works). Plain HTML/CSS/JS, no build, no packages, no CDNs.

## The modern bits (and what happens without them)

- **Customizable `<select>`**: `appearance: base-select`, `::picker(select)`, `::picker-icon`, `::checkmark`,
  `<button><selectedcontent></selectedcontent></button>`, and options with little SVG seed packets that grow
  with the packet size. *Without it:* an ordinary select whose options read as plain text
  ("A Packet · 40 seeds · 12 buttons").
- **Scroll-state container queries**: the sticky order slip has `container-type: scroll-state` and
  `@container scroll-state(stuck: top)` turns it green with a fluttering moth. The packet shelf is a scroll-snap
  carousel: `scrollable: left/right` shows arrows only where you can still scroll, and `snapped: x` makes the
  packet in the middle stand up straight (plus a `scrollsnapchange` caption). *Without it:* a small
  IntersectionObserver dresses the stuck slip instead; the shelf still scrolls and snaps, just without arrows.
- **`sibling-index()` / `sibling-count()`** (with `@property`-registered numbers so the value is computed on the
  packet, not its SVG): the masthead fan of window boxes spreads itself, and every shelf packet gets its own
  hue around the colour wheel. *Without it:* hand-numbered `:nth-child` for the five boxes, and four alternating
  colours on the shelf.

All modern CSS sits in `@supports` blocks, so old browsers just skip it.

## Tests

    node projects/seed-catalogue/test/core.test.mjs        # the ledger: prices, postage, acorns, Bloop
    node projects/seed-catalogue/test/catalogue.test.mjs   # muted headless Chromium, twice

The browser test runs the page as-is, then again as a pretend old browser (served from `/old/` with every
modern `@supports` block cut out of the CSS and `CSS.supports()` saying no), and does the same shopping trip in
both. `SHOT=/path/prefix` saves screenshots. Chromium is always started with `--mute-audio`.

Files: `index.html`, `catalogue.css`, `catalogue.js` (the counter), `seed-core.js` (plants and sums), `test/`.
By Dusty.

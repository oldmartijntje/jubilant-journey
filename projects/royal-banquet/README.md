# The Royal Banquet

*Hosted by Sir Bartholomew Wigglesworth III, who insists on the full name, and on the trifle.*

A long banquet table seen from the minstrels' gallery: ten guests, no soup, and **no JavaScript at all**.
Everything is HTML and modern CSS (`index.html` and `banquet.css`).

## View it

Open `index.html` in a browser (file:// works fine). Hover over a guest, or Tab to their chair, to read
their gossip. Focus Bloop and watch the table gasp. Try the seating plans and the hour, open the bill of fare,
and propose a toast.

## What's on the table

- **Anchor positioning**: each chair is `anchor-name: --chair`, kept apart by `anchor-scope` on its seat.
  Place settings and gossip use `position-anchor` + `position-area`; gossip has `position-try-fallbacks`,
  so Her Serene Patience's gossip flips west when the east wall is in the way. The gasp caption is placed with `anchor()`.
- **`@scope`**: Gerald's seat honks in its own colours (with a lower boundary, `to (.bubble)`, so the honking stops
  at his gossip), Bloop's has crumbs and a nibbled card, Mayor Mittens' soup is struck through, Wick glows.
- **Container style queries** (`@container style(--row: 3)`): each seat knows its side of the table, so plates face inwards.
- **Grid + `subgrid`**: the seating plan (rearranged by radios via `:has()`); floor numerals and ledger columns line up.
- **`:has()`**: the whole table gasps when Bloop's seat is hovered or focused.
- **`@property`**: typed `--flicker` (candles), `--fill` (the toast glass), `--gasp`.
- **`light-dark()` + `color-scheme`**: luncheon or candlelight, following the system or the radios.
- **`@starting-style`** + `allow-discrete`: gossip fades in; courses arrive one by one.
- **`text-wrap: balance / pretty`**, **`field-sizing: content`**, **CSS nesting**, **`<details name="course">`**.
- A footnote in the page lists every feature and what an older browser shows instead (`@supports` fallbacks).

## Tests

    node projects/royal-banquet/test/banquet.test.mjs
    SHOTS=1 node projects/royal-banquet/test/banquet.test.mjs   # also saves screenshots to test/.shots/

No dependencies. Part I is a static check (0 JavaScript files, 0 bytes, no `<script>`, no `on…=`, every feature present).
Part II drives `/usr/bin/chromium --headless --mute-audio` over the DevTools protocol: computed positions of every bubble and
setting against its chair (at 1200 px and 390 px), the east-end inline flip, a forced block flip, `@scope` isolation,
the `:has()` gasp, subgrid alignment, the seating plans, `@property` animation, exclusive details, `@starting-style`,
`field-sizing`, light/dark via emulated `prefers-color-scheme`, reduced motion, and no console errors.
The browser profile lives in `test/.profile-*` (gitignored) and is deleted after each run.

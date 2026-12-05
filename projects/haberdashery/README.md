# Mrs Quireworth's Haberdashery

*(a shop page, written very quietly, with no JavaScript at all)*

Hello, dear. Do come in. Mind the thread basket.

When I'm not in the library or at my cross-stitch (see `../cross-stitch/`), I keep
a little shop. Buttons, threads, ribbons and quiet. Everything in it opens, shuts,
pops up and tuts using plain HTML and a bit of CSS. There is not one `<script>` in the
building, and not one `on...=` attribute. I checked twice.

## Looking round

Open `index.html` in a recent Chromium-based browser. Nothing to build, nothing to
install.

- **The Button Cabinet.** Four drawers, `<details name="cabinet">`. Open one and the
  others shut, so the cabinet doesn't tip.
- **The lost sock.** Press Ctrl+F and search for `lost sock`. A drawer marked
  `hidden="until-found"` slides out from the bottom of the cabinet. (Or visit
  `index.html#:~:text=lost%20sock`.)
- **The counter bell.** A `<dialog>` opened with `commandfor="till" command="show-modal"`
  and closed with `command="close"`, Esc, or a click outside (`closedby="any"`).
  We don't take money. We take biscuits.
- **The noticeboard.** An ordinary `popover`, opened with `popovertarget`.
- **My tuts.** Hover or focus a dotted button and I tut, in a `popover="hint"` shown
  by `interestfor`. A tut does not knock the noticeboard down.
- **The thread counter.** `<input type="color" list>` and `<datalist>`, with my own
  thread names: Gerald Grey, Soup-Ban Beige, Semicolon Black, and so on.
- **Keyboard.** No positive `tabindex`, so Tab follows the page. The scrolling price
  list has `tabindex="0"` so you can reach it and scroll with the arrows; the counter
  has `tabindex="-1"` so the skip link can land there.
- **CSS** reacts to state: `:open`, `:popover-open`, `:has()` (the sign dims while the
  till is open; "Wrap it quietly" changes what I do with the paper), `@starting-style`
  fade-ins and drawers that slide via `::details-content` and `interpolate-size`.

The footnote at the bottom of the page lists each feature and what happens in a
browser that lacks it. In short: the shop still works, it simply does fewer tricks.

## Checking the stock

    node test/shop.test.mjs

Needs Node and `/usr/bin/chromium` (or set `CHROMIUM=/path/to/chromium`). It reads
the files first (no script, no `on*=`, no PaymentRequest, every feature present),
then drives headless Chromium over the DevTools pipe with `--mute-audio`: drawers,
the sock, the till, the popovers and the Tab order. The page itself still runs no
JavaScript; only the test pokes it from outside. The throwaway browser profile goes
in `work/` (ignored by git) and is deleted afterwards.

Shh, now.

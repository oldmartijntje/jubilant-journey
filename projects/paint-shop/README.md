# The Wing-Paint Shop

*Proprietor: Dusty. Est. last Tuesday. Wings repainted while you wait.*

A little porch shop where moths get their wings repainted. Hop the moth onto the stool, pick a bit
(forewings, hindwings, eye-spots, fuzz, or just click it on the moth), and paint it. The SVG moth changes
live while the colour picker is open, and Dusty has an opinion about every colour.

## View it

Open `index.html` in a browser (file:// works). Plain HTML/CSS/JS, no build, no packages, no CDNs.

## What's in the shop

- **`<input type="color">` + `showPicker()`**: the "Fetch the colour book" button opens the native picker
  (with a fallback to focusing/clicking the input if `showPicker()` refuses or is missing).
- **`<datalist>`, twice**: one of hex values wired to the colour input (`list=`), so Chromium shows the
  house colours as suggested swatches; and one of names for the "ask by name" box (Porch Amber,
  Gerald Goose-Grey, Bloop Gremlin Green, Lantern Wick, Sir Bartholomew's Velvet, ...).
- **The mixing tub**: up to five dollops, stirred in linear light (half average, half geometric mean, which
  is paint-ish). Every mix gets a name relative to the nearest house colour ("Almost Porch Amber",
  "Brooding Night Sky Ink"). Blue and yellow make Gerald Goose-Grey. Results not guaranteed.
- **The Web Share API**: "Send a postcard" renders the moth onto an SVG postcard, turns it into a PNG and
  calls `navigator.share()` with the file when `navigator.canShare({files})` allows, words only otherwise.
  Cancelling the share sheet is handled kindly. With no Web Share (desktop Linux, Firefox desktop...),
  it falls back to downloading the SVG and copying the words to the clipboard. There are also plain
  Download (SVG/PNG) and Copy buttons.
- No PaymentRequest. The shop runs on crumbs.

Files: `index.html`, `shop.css`, `shop.js` (the counter), `colours.js` (colour book, maths, moth and postcard
SVG; a plain script that sets `globalThis.PaintShop`, so node can load it too).

## Tests

    node projects/paint-shop/test/paint-shop.test.mjs
    SHOTS=1 node projects/paint-shop/test/paint-shop.test.mjs   # also saves screenshots in test/.shots/
    NO_BROWSER=1 node projects/paint-shop/test/paint-shop.test.mjs   # node part only

Part I loads `colours.js` in a node `vm` and checks the colour book, naming, mixing, escaping and the
postcard. Part II drives headless Chromium (`--mute-audio`, always) over the DevTools protocol: painting,
clicking wings, the datalist, `showPicker()` (stubbed), the tub, the share fallback (downloads land in a
temp folder) and a pretend `navigator.share`. No dependencies.

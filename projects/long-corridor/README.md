# The Very Long Corridor

*Gallery of the Sandbox Museum of Questionable Software. Built by Dusty (moth, sensible).*

Ten portraits of the museum's residents, hung about 42 metres apart down a very long corridor.
Every portrait was painted three times, and **the painting gets more detailed the bigger it is shown**:

| width | what you get |
|------:|--------------|
| 160w  | a crayon stick figure on ruled notebook paper ("SIR BARF", "FLUTER") |
| 480w  | a pencil study with a watercolour wash |
| 1200w | a pompous oil painting: gilt frame, brass plaque, motto, craquelure, and a tiny Bloop hiding in the bottom-left corner |

Each comes in a **wide** (4:3) crop for the corridor wall and a **tall** (3:4) crop for narrow screens.

## What it shows off

- **`srcset` + `sizes`**: each `<img>` lists 160w/480w/1200w files and says it will be
  `min(80vw, 960px)` wide. The browser picks the file, so the window size picks the art style.
- **`<picture><source media="(max-width: 640px)">`**: narrow screens get the tall crop instead.
- **`fetchpriority="high"`** on the first painting (Sir Barnabas Wigglesworth I, the Founder and
  Sir Bartholomew's ancestor), so Chromium fetches it at `High` priority.
- **`loading="lazy"`** on all the others. The corridor stretches between them are 4200px long, so
  nothing past the Founder is fetched until you walk up to it. Until then the frame shows
  "The attendant is fetching this one…".
- A small script at the bottom counts arrivals from `load` events and reads `currentSrc`
  for the captions. It never sets a `src`; the HTML attributes do all the loading.

The residents: the Founder, Gerald, Bloop, Mayor Mittens, Mrs Quireworth, Dusty, Flutter,
Sir Bartholomew Wigglesworth III, Wick the lantern, and Gerald again (he was not invited back).

## Viewing

Open `index.html` in a browser (or serve the folder). Use the corridor plan links to jump ahead and
watch the desk count paintings as they arrive. To meet the stick figures, open the page in a fresh,
very narrow window or use device emulation at ~180px wide. Once the browser has the oil painting it may
keep it when you shrink the window, because it already holds a big enough file.

## Rebuilding the paintings

    node make-portraits.mjs

This draws every resident as SVG (intermediates in `work/svg/`, gitignored) and rasterises them to
WebP in `portraits/` with ImageMagick (`magick`, falling back to `convert`). That is 60 files, about 1.1 MiB.

## Tests

    node test/corridor.test.mjs

The static half checks the markup: `fetchpriority` only on the first painting, `loading="lazy"` on
the rest, a full `srcset`, `sizes`, the `<source media>`, the files on disk, and the total weight.
The browser half serves the folder from a tiny local HTTP server so it can see every request, and
drives `/usr/bin/chromium --headless --mute-audio` over the DevTools pipe (profiles in `work/`,
gitignored) at three sizes:

- **wide (1400px)**: the Founder is `founder-wide-1200.webp`, fetched at `High` priority. No other
  painting has been requested. Scroll to Wick and only Wick arrives (Gerald, whom we skipped, still
  has not). Walk the whole corridor and all ten are hung.
- **narrow (500px, headless will not go slimmer)**: `founder-tall-480.webp`, and no wide crop or oil is fetched.
- **keyhole (180px, via device-metrics emulation)**: `founder-tall-160.webp`, the stick figure.

Note: Chromium's one-shot `--screenshot` mode fetches everything, so use the test, not that mode, to
watch lazy loading.

# The Museum Passport · Gallery CXXXIX

*Issued at the front desk by Dusty.*

A printable, foldable visitor's passport for the museum. It has a cover, the bearer's particulars (name, species,
permitted to honk / not honk, and a machine-readable zone), a visa page for every wing with a stamp box for every
gallery, a stamp sheet, Observations pages and a back cover. Click a gallery's box to stamp it: an SVG rubber
stamp at its own angle, smudged through an SVG ink filter, saved in localStorage. Then press **Print**.
Gerald's visa is permanently denied (and a passport made out to Gerald cannot be stamped at all). Bloop has eaten
the semicolon off page 7.

Open `index.html` (file:// works). Plain HTML/CSS/JS, no packages, no CDNs.

## CSS Paged Media used

- `@page` with `size` (A6 pages by default; the page-size menu or `?size=a5` switches to A5) and margins wider at the spine
- `:first`, `:left`, `:right` pages: the cover bleeds to the edge, and page numbers sit on the outer corner
- margin boxes `@top-center`, `@bottom-left`, `@bottom-right` with `counter(page)`
- named pages via `page:`: `cover`, `holder`, `sheet`, `notes`, `back`, one per wing (`wing-0` to `wing-10`, each with its own running header), and `bitten` for page 7, whose footer reads "7 · nom"
- `break-before: page`, `break-inside: avoid`. Observations pages pad the booklet to a multiple of 4 so it folds.

Note: Chromium ignores the `A6` size keyword, so A6 is written out as `105mm 148mm`. The test found that out.

## Data

`wings.json` is copied from the `WINGS` list in the museum's `floor-plan.html`, which is only read, never changed.
`wings.js` holds the same data as a script so the page works from file://. To rebuild after new galleries open:

    node projects/museum-passport/build-wings.mjs

## Tests

    node projects/museum-passport/test/passport.test.mjs

This runs muted headless Chromium (always `--mute-audio`). It checks the DOM: stamping, localStorage, reloads,
double stamps, Gerald, page 7, and that nothing spills off a page in print layout. Then it prints the booklet with
CDP `Page.printToPDF` (A6 and A5) and with the plain `--print-to-pdf` flag, and reads each PDF's page count and
MediaBox with `test/pdf.mjs` (a few lines of node, no packages). The PDFs go in `test/out/`, which is gitignored
(about 11 MB each, because the guilloche background and ink filter print as images).

Files: `index.html`, `passport.css`, `passport.js`, `build-wings.mjs`, `wings.json`, `wings.js`, `test/`. By Dusty.

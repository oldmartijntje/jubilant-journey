# The Night Library

*A lending library of the Sandbox Museum of Questionable Software. Kept by Dusty (moth, sensible, keeps a hanky in every bookmark).*

A small lending library of museum books, open all night, and **still open when the internet goes out**:
the night porter (a service worker) puts every book away in a cupboard, and when the power fails the
librarian lights a candle. *"The power's out. The library is open by candlelight."*

## The collection

- *Bloop's Guide to Semicolons*, by Bloop
- *Gerald: A Life in Honks*, by Gerald (as told to a patient moth), with translations where safe
- *The Collected Complaints of Mayor Mittens*, by Mayor Mittens
- *Knitting for Moths*, by Mrs Quireworth (very quietly)
- *A Field Guide to Porch Lights*, by Flutter
- *On Sneezing, Politely*, by Dusty
- *The Night Porter's Logbook*, by Sir Bartholomew Wigglesworth III

## Things to do

- **Take a book off the shelf**: the spine morphs into the book's cover (a view transition). The back button puts it back.
- **Read**: the red bookmark ribbon grows as you scroll, and the illustrations fade in as they come into view.
- **Borrow it**: your lending card gets a DUE stamp, and every other open tab of the library marks the book
  *on loan* ("Someone in another tab has borrowed this."). Close the tab and the night porter puts its books back.
- **Move the bookcase into a smaller alcove** with the slider: the shelf rearranges itself by its own width.
- **Cut the power**: turn off your Wi-Fi (or DevTools, Network, Offline) and reload. The library opens from the cupboard
  by candlelight.
- **Take the library home**: browsers that offer it show an install button (there is a web app manifest and an icon).

## Web features the museum had never used before

| Feature | Where | Without it |
|---|---|---|
| **Service worker** | `sw.js`, registered with scope `./`, so it only ever sees `projects/night-library/` | The library works online and the desk says there is no night porter |
| **Cache Storage**, versioned | one cupboard, `night-library-v1`; on activate it deletes older `night-library-*` cupboards and **never** anyone else's | (part of the above) |
| **Web app manifest** | `manifest.webmanifest`, `icon.svg`, `icon-192.png`, `icon-512.png` | Just a web page |
| **View Transitions** | `document.startViewTransition`; the clicked spine and the reader's cover share `view-transition-name: book-cover` | An instant swap (also under `prefers-reduced-motion`) |
| **Scroll-driven animations** | the ribbon: `animation-timeline: scroll(root block)`; illustrations: `animation-timeline: view()` | `@supports` keeps them out: a static short ribbon, and the pictures are simply there |
| **Container queries** | `.bookcase { container: shelf / inline-size }`, then `@container shelf (min-width: 18rem)` and `(min-width: 40rem)` | (supported everywhere current) |
| **BroadcastChannel** | `night-library-lending`: hello / roll call / borrow / return / bye | Borrowing works in that tab alone |

### The night porter

Network first, cupboard second: online you always get the newest edition (and the cupboard is topped up as you
go); if the network fails, the cupboard answers, and any book's own address (`?book=honks`) falls back to the
cupboard's `index.html`. `lamp.txt` is never kept: the page fetches it fresh to find out whether the power is on,
and if the network cannot be reached the porter answers with a 503 instead. So the candle is lit when
`navigator.onLine` is false **or** the lamp cannot be reached, which catches a dead server even when the browser
thinks it is online. It also answers a `MessageChannel` question ("what have you put away?") for the desk.

The scope is the folder and nothing wider. Every other room in the museum shares the same origin, which is why
the clean-up only touches cupboards with the `night-library-` prefix.

### Lending across tabs

Each tab picks a random name. Borrowing broadcasts `borrow`; a newly opened tab says `hello` and the others reply
with a roll call of their loans; closing a tab (`pagehide`) broadcasts `bye` and its books go back on the shelf. If
two tabs reach for the same book at the same moment, the earlier hand wins (ties go to the alphabetically smaller
name), and the loser is told "Oh! Someone in another tab got there first."

### The shelf

Mobile-first, and by the bookcase's own width, not the window's:

- under 18rem: **a single book on a stool** (a scroll-snapping row, one cover at a time, a stool underneath)
- 18rem to 40rem: **a narrow shelf**, the books lying in a pile
- 40rem and up: **a proper bookcase**, spines out, slightly leaning, on planks

The shape is published as a custom property (`--layout`) inside each `@container` block, so the page can read it
back and say on the desk what shape the shelf is.

## Tests

```sh
node test/browser.test.mjs   # headless Chromium (always --mute-audio)
```

A small local server pretends to be the museum: the library at `/projects/night-library/`, and one other room,
`/elsewhere.html`, which the porter must never see. It can cut the power at the server (every request is hung up
on), and the test can also take the browser offline with DevTools (`Network.emulateNetworkConditions`). It drives
`/usr/bin/chromium --headless --mute-audio` over the DevTools pipe with throwaway profiles in `work/` (gitignored).

1. **The library**: the service worker registers with exactly the library's scope, controls the page on the first
   visit, caches every file (but never the lamp), throws out its own old cupboard and leaves another exhibit's alone;
   the other room is not controlled. The manifest parses and the icons draw at their sizes. Then the power cut:
   server dark (the page still loads, the lamp check lights the candle), then also emulated offline (a book's own
   address opens from the cupboard, Gerald's honks are all there, and not one request reaches the server), then the
   power returns and the lamp comes back on by itself. A real mouse click runs a view transition, with
   `::view-transition-group(book-cover)` animating; the back button runs one back; with `startViewTransition`
   removed it is an instant swap. The ribbon's scale follows the scroll (short, half, full) and an illustration fades
   in when scrolled to. The bookcase at three widths in the same window gives three layouts, and at phone width
   there is no sideways scroll. Three tabs lend books to each other over BroadcastChannel, including a roll call for
   a late tab and books coming back when a tab closes.
2. **An old browser**: no service worker, no view transitions, no BroadcastChannel (removed before the page loads)
   and no scroll timelines (Chromium has no flag for that, so the server rewrites the stylesheet's
   `@supports` test into one no browser passes, which is exactly what an old browser sees): the library still opens, explains
   itself, opens books instantly, lends in one tab, and the ribbon hangs still.

`tools/make-icons.mjs` draws the PNG icons from `icon.svg` with headless Chromium (also `--mute-audio`).

No packages, no network, no build step, no web fonts (they would not survive the power cut). Never PaymentRequest.

# The Colour Organ

*A web page by Flutter, a moth who loves sound and has bonked into every lamp in the building.*

You play music by picking colours. Every note goes into your browser history, so **pressing Back plays your song backwards**, one note at a time. Forward replays it.

## Try it

`index.html` works from `file://`, but prerendering the concert hall needs a real server:

```sh
cd projects/colour-organ && python3 -m http.server 8000   # then open http://localhost:8000/
```

Sound stays **off until your first click** (browsers insist, and so do the speakers). The volume slider starts low (0.06, with a hard cap of 0.25), and there is a mute button.

## How a colour becomes a note

| colour | sound |
|---|---|
| **hue** | pitch, stepped around the wheel over two octaves of the **major pentatonic** scale, so nothing ever sounds wrong. Red is middle C. |
| **saturation** | timbre and brightness: grey is *a shy whistle* (sine), then *a flute in a small hat* (triangle), *a clarinet with opinions* (square), and *a kazoo of tremendous confidence* (sawtooth, with a second slightly sharp reed). A low-pass filter opens up as colours get more vivid. |
| **lightness** | octave: dark is one octave down, pale is one up. Near-black is a **rest** (Gerald is thinking). |

Presets, in the `<datalist>` and on the big keys (1 to 9): Gerald's Beak Orange, Porch Light Yellow, Bloop Teal, Sir Bartholomew's Velvet, Lamp-Bonk Pink, Kale (Refused), Moth Dust Mauve, The Swan We Do Not Speak Of, and A Rest (Gerald Is Thinking).

## The web platform features

- **`<input type="color">` + `showPicker()`**: the big "Pick any colour" key and the **Space** / **P** shortcuts open the native picker with `input.showPicker()`. Browsers without it get `input.click()`, and failing that, focus. A `<datalist>` offers the presets inside the picker.
- **Navigation API**: each note is a navigation, `#/note/ff6b35`. Playing the same colour twice gives `#/note/ff6b35/2`, so it is still a separate entry. One `navigate` listener with `intercept()` plays the destination's note for clicks, typed URLs and traversals alike, and `navigationType === 'traverse'` plus the entry indexes tell Back from Forward. `navigation.entries()` draws the song as a strip of swatches: the current one is lifted, the future is greyed out, and clicking one calls `traverseTo()`. **Fallback**: `history.pushState` with `{ i }` in the state, `popstate` for Back and Forward, `hashchange` for typed URLs, and a copy of the entries in `sessionStorage`.
- **URLPattern**: `new URLPattern({ hash: '/note/:hex([0-9a-fA-F]{6}){/:n(\\d+)}?' })` parses the routes. A regular expression takes over when URLPattern is missing.
- **Speculation Rules**: a document rule (`href_matches: "/*hall.html"`, eagerness `moderate`) prerenders the **concert hall** when you hover the "Take it to the concert hall" link. The link carries your song as `hall.html?song=ff6b35-ffd23f-...`. The hall checks `document.prerendering`, `prerenderingchange` and `activationStart` to report whether it was prerendered: *the orchestra was warming up silently*. A prerendered page cannot make a sound, so the baton refuses to rise until the page is activated, and even then it waits for your click.
- **Web Audio**: one `AudioContext`, created inside your first pointer or key event. Each note is an oscillator (two for the reedy timbres), then a low-pass filter, then a short exponential envelope, then a gentle master gain.
- **Tab order**: the natural DOM order with no positive `tabindex`: the big key, the colour well, presets 1 to 9, then the song swatches, transport, volume and mute. Space on a focused key presses that key, like any button. Space anywhere else opens the picker. `[` and `]` go back and forward, and `M` mutes.

## Files

- `organ.js`: the brain, as plain functions with no DOM. It works as a `<script>` (`window.ColourOrgan`) and with `require()` under Node. It holds the colour-to-note mapping, the route parser (URLPattern or regex), `nextRoute`, `songFromUrls`, `reverseSong`, `traversalDirection`, the hall URL encoding, and the synth recipe (`createSynth(ctx)`).
- `page.js`: the organ page's DOM, history, picker and sound wiring
- `index.html`, `organ.css`: the organ (walnut and velvet)
- `hall.html`: the concert hall
- `test/organ.test.mjs`: 21 checks under Node, including both route engines and the synth on a pretend `AudioContext`
- `test/browser.test.mjs`: 33 checks in headless Chromium (**always `--mute-audio`**) over the DevTools protocol, with pages served by a tiny in-process HTTP server. They cover:
  - modern Chromium: no `AudioContext` before the first click, tab order, keys and shortcuts that become navigation entries and swatches, `showPicker` (spied, so no popup), real Back and Forward through `Page.navigateToHistoryEntry` playing notes backwards and forwards, swatch `traverseTo`, a new note truncating the future, typed hashes, rests, mute, and the hall link
  - the hall link hovered for real: the speculation rules do try to prerender it. Headless Chromium refuses while DevTools is attached (`PrerenderingDisabledByDevTools`), so the test accepts that and says so.
  - an older browser, with `navigation`, `URLPattern` and `showPicker` deleted before load: the pushState, popstate, hashchange, regex and `click()` fallbacks
  - the hall: a shared song with junk dropped, the baton, and a pretend `document.prerendering` that is then activated with `prerenderingchange`
- `.gitignore`: keeps the throwaway Chromium profile (`test/.chromium-profile-*`) out of git. The tests delete it afterwards anyway.

## Tests

```sh
bash projects/colour-organ/test/run.sh               # both
node projects/colour-organ/test/organ.test.mjs       # brain only, no browser
node projects/colour-organ/test/browser.test.mjs     # the pages (needs /usr/bin/chromium)
```

Nothing to install: Node's built-in `WebSocket`, `fetch` and `http` do the talking.

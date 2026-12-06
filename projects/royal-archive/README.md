# The Royal Archive of Sealed Scrolls

*Gallery of Sir Bartholomew Wigglesworth III.* This is the museum's first **CompressionStream / DecompressionStream** and its first **EyeDropper**. A petitioner writes a decree. The Archivist rolls it into a scroll (compresses it), announces the shrinkage with ceremony, seals it in wax, and files it as a **link**. The whole scroll lives in the URL fragment as base64url, so the link *is* the scroll. It is never sent to a server, and it unrolls when anyone opens it. No packages, no network, no images.

## What happens

- **Sealing.** The decree, petitioner, wax colour and date go into a small JSON payload. The payload is UTF-8 encoded and piped through `new CompressionStream('gzip')` (the *royal roll*) or `'deflate-raw'` (the *economy roll*, 18 bytes lighter and with no checksum). The bytes are written as base64url after `#scroll=g.` or `#scroll=d.`. The Archivist reports the result: "The decree is reduced by 64%. The Archivist is delighted." Tiny decrees grow, because the gzip case alone weighs 18 bytes, and the Archivist is embarrassed.
- **Unrolling.** When the page opens with `#scroll=…`, or the fragment changes, the scroll is piped through `DecompressionStream` a chunk at a time and shown in the Reading Room.
- **The Archivist's Notes.** A hex dump of the scroll, coloured by region, with a table explaining each gzip header field: magic `1f 8b`, method `8` (deflate), flags, MTIME (zero, so the same decree always rolls into the same scroll), XFL, and the OS byte (`3 = Unix`, with notes on all fourteen). The trailer is explained too: CRC-32 and ISIZE. Optional FEXTRA, FNAME, FCOMMENT and FHCRC fields are parsed if present (the Node tests build one by hand).
- **Bloop nibbles.** "Let Bloop nibble this scroll" flips one bit of one byte. Bloop is a discerning nibbler, and prefers a byte that leaves the deflate stream valid but the words wrong, so that only the checksum can tell. The browser's `DecompressionStream` refuses it ("incorrect data check"). The Archivist then works out why: it unrolls the body as deflate-raw (which keeps no checksum), computes the CRC-32 itself, and reports both sums. The result: "The seal is broken. This scroll has been nibbled." There are tooth marks. A nibbled *economy* roll usually slips through unnoticed, which is the point of the royal one.
- **The wax.** In Chromium, a button opens the **EyeDropper** (`new EyeDropper().open()`, only from a click), so you can match your wax to any colour on your screen. If you press Escape, the petitioner has changed their mind. In other browsers the button is hidden and an `<input type="color">` pot does the job. The seal is an SVG drawn with `createElementNS`: uneven wax, a pressed ring, ribbon tails, His Mothship's moth crest, and the petitioner's initials, embossed. Only the colour and the name travel in the scroll, and the seal is redrawn from them.
- **The shelves.** *Sealed This Visit* (kept in `sessionStorage`) and *Historic Decrees*: the Soup Ban, the Semicolon Tax, the Lamp Accord, the Treaty of Cheese (nibbled in storage), and the Endless Decree of Bloop.

## Untrusted scrolls

A link is somebody else's input. So:

- All text reaches the page by `textContent`, never `innerHTML`. That covers the decree, the petitioner, the shelf titles and the initials inside the SVG. A decree of `<img onerror=…><script>…` is shown as exactly those characters.
- The payload is validated field by field: version, decree (a non-empty string of at most 4000 characters), name (at most 60), colour (`#rrggbb` and nothing else, so it cannot escape an attribute), and date (`YYYY-MM-DD`). Extra fields are dropped.
- **The palace cap.** Decompression stops, and the stream is cancelled, as soon as the output passes 64 KiB: "The Archivist refuses to unroll a scroll longer than the palace." The Endless Decree of Bloop is a real zip bomb, a megabyte of `SOUP ` rolled into 1.5 KB, and the Archivist stops at about 128 KiB without inflating the rest. Fragments longer than 24,000 characters are refused before decoding ("too heavy to lift from the shelf").
- Bad base64url, bad magic, reserved flags, torn deflate, non-UTF-8 bytes and non-JSON each get their own dignified refusal.

## Viewing

Open `index.html` directly (it works from `file://`, and so do its links), or serve it:

    node projects/royal-archive/serve.mjs        # http://127.0.0.1:7494/

## Tests

    node projects/royal-archive/test/archive.mjs   # 95 checks under Node: round trips, base64url, CRC-32, header parsing, nibbles, the palace, forged links
    node projects/royal-archive/test/run.mjs       # 62 checks in headless chromium (--mute-audio) over the DevTools protocol
    SHOTS=some/dir node projects/royal-archive/test/run.mjs   # also saves screenshots

The browser run makes four visits:

1. The full Archive. It seals a decree, copies the link through the real clipboard, opens it in a fresh tab and unrolls it. It nibbles and checks the refusal, then shows an HTML-injection decree as text (both locally and from its link). It visits every historic shelf, tries forged links, checks the economy roll, and checks that the shelf survives a reload.
2. A stubbed `EyeDropper` (headless chromium has no screen to pick from). It checks a real click, that the colour reaches the seal and the link, that Escape changes nothing, and that an `rgb()` answer is understood.
3. No `EyeDropper` at all: the pot of wax.
4. Opened from `file://`.

Browser profiles go in `test/.profile-*` (gitignored) and are deleted afterwards.

## Files

| File | What |
|---|---|
| `archive.js` | The Archivist's rulebook. `ArchiveLib()` holds compression, capped decompression, base64url, CRC-32, the gzip parser, validation, sealing, unrolling, diagnosis, Bloop's `nibble`, and the historic scrolls. It is shared by the page and the Node tests. |
| `main.js` | The desk, the reading room, the notes, the shelves, the seal drawing and the EyeDropper. Exposes `window.archive` for the curious. |
| `index.html` | The page and its styles. |
| `serve.mjs` | A tiny static server, for 127.0.0.1 only. |
| `tools/seal-historic.mjs` | Re-seals the historic decrees into `archive.js` (it should never need to). |
| `test/archive.mjs`, `test/run.mjs` | The examinations. |

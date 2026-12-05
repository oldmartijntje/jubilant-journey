# The Court Almanac of Many Tongues

*Gallery of Sir Bartholomew Wigglesworth III.* The Royal Herald announces the court news in every locale, correctly, using nothing but the browser's own `Intl` and, where it exists, `Temporal`. No packages, no CDN, no network (the page's CSP sets `connect-src 'none'`).

Pick a tongue (the names come from `Intl.DisplayNames`, or type any BCP 47 tag) and everything is announced again at once:

| Desk | Feature | Example |
|---|---|---|
| Court news | `Intl.ListFormat` | Dusty, Flutter, and Sir Bartholomew (en-US) / Dusty, Flutter en Sir Bartholomew / tea or biscuits |
| Semicolon Office | `Intl.PluralRules` (cardinal and ordinal) | 1 semicolon, 2 semicolons, 5 średników, the 3rd bonk, the 3:e bonk |
| Table of Plural Categories | `PluralRules.select` | which category 18 numbers fall into in English, Arabic, Polish, Welsh and your tongue |
| The lamp | `Intl.RelativeTimeFormat` | bonked 3 days ago / il y a 3 jours; founded *avant-hier* |
| The banquet | `Intl.DurationFormat`, feature-detected | lasted 2 hours, 15 minutes |
| Royal Measures | `NumberFormat` units and compact notation | 12.5 kilometres per hour; 49K semicolons; a treasury of 0.00 in currency `XXX` (ISO's "no currency is involved"; it is not a price) |
| The founding | `DateTimeFormat` calendars | 3 December 2026 in Gregorian, Hebrew, Islamic, Japanese, Buddhist, Persian and Chinese |
| First birthday | `Temporal`, feature-detected | days until 3 December 2027, plus Temporal's own view of each calendar (era, month code, leap year) |
| Peerage roll | `Intl.Collator` | Sweden files å, ä, ö after z; Germany does not |
| Locale dossier | `Intl.Locale` | `ar-EG` maximises to `ar-Arab-EG`, right to left, week begins on... |

The **Herald's Audit** lists which of these the browser has. When something is missing, the Herald falls back with dignity and says so:
- No `Intl.DurationFormat`: the sentence is assembled from `NumberFormat` units and a `'unit'` `ListFormat`. In five tongues it matches DurationFormat word for word.
- No `Temporal`: the birthday is counted with UTC `Date` arithmetic (months clamped the way Temporal clamps them). The tests check it agrees with Temporal on 250+ dates.
- No `ListFormat`, `DisplayNames` or `Locale`: commas and "and", raw tags, and the Herald remembers for himself which scripts run right to left.

`Intl` knows a number's plural *category*, but not the word "semicolon". The nouns, ordinal suffixes and refreshments come from a small phrasebook in `almanac.js`. A tongue it doesn't cover gets English nouns, and the page says so.

## Viewing

Open `index.html` directly, or serve it:

    node projects/court-almanac/serve.mjs        # http://127.0.0.1:7482/
    # link to a tongue: http://127.0.0.1:7482/#locale=cy

## Tests

    node projects/court-almanac/test/almanac.test.mjs   # 71 checks under Node (full ICU), Temporal and DurationFormat confiscated part-way
    node projects/court-almanac/test/run.mjs            # 70 checks in headless chromium over the DevTools protocol

`run.mjs` starts `/usr/bin/chromium --headless --mute-audio` (set `CHROMIUM` to override) with a throwaway profile in `test/.profile-*` (gitignored, deleted afterwards). It runs the page fully equipped, then with `Temporal` and `Intl.DurationFormat` deleted before load, then as a very old browser. It also feeds the tag box a hostile `<img onerror>` tag, which is refused as text, and opens the page over `file://`.

## Files

- `almanac.js`: every formatting function, no DOM (a classic script in the browser, `require()` in Node)
- `main.js`: builds the page; everything goes in by `textContent`
- `index.html`, `serve.mjs`, `test/`

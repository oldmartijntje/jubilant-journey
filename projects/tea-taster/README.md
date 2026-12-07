# The Word-by-Word Tea Taster (Gallery CXXX)

*Gerald, Sommelier to the Pond, wears a monocle and will not be rushed.*

Pour a sentence in any language and Gerald tastes it **one word at a time**. Every word is a sip, with
tasting notes (body, notes, finish, a score, and whether it has earned a biscuit) and a little slurp sound.
Punctuation is a crumb (a spoon tick), emoji are garnishes (crunched), and between sentences he clinks his cup.
At the end he harrumphs a verdict.

## View it

Open `index.html` in a browser (file:// works). Pick a blend (English, Nederlands, 日本語, ไทย, Emoji) or type
your own sentence and language tag, then press **Pour & taste**. Click any ledger entry to slurp it again.
No sound plays until you press a button.

## What's in the pot

- **`Intl.Segmenter`**: `sentence` splits the pot, `word` finds the sips (and `isWordLike` tells sips from crumbs),
  `grapheme` counts the leaves. Japanese and Thai have no spaces and still split properly; the family emoji
  👨‍👩‍👧‍👦 is 11 UTF-16 code units and 7 code points but **one** grapheme, and the card shows all three counts.
- **`Intl.Locale`** (`maximize()`, text direction) + **`Intl.DisplayNames`** + `Intl.getCanonicalLocales`: Gerald's Passport,
  a stamp with the language's own name, script, region and direction. A forged tag is rejected at customs.
- **`Intl.PluralRules`** + **`Intl.ListFormat`**: "15 sips, 7 biscuits, 3 crumbs and 2 pots". The favourite words are
  listed the way the chosen language lists things ("thee, koek en gans", "お茶、菓子").
- **WebAudio**, generated on the fly, no audio files: a slurp is deterministic noise through a bandpass filter
  sweeping upwards, followed by little sine bubbles; its length and pitch come from a hash of the word.
  The `AudioContext` is only created inside a click handler.
- Tasting notes come from an FNV-1a hash of the word, so the same word always tastes the same.

Files: `index.html`, `taster.css`, `taster-logic.js` (pure logic, also `require()`-able from node), `app.js` (DOM + sound).
No dependencies, no build.

## Tests

    node projects/tea-taster/test/taster.test.mjs
    NO_BROWSER=1 node projects/tea-taster/test/taster.test.mjs   # only the pure logic
    SHOTS=1 node projects/tea-taster/test/taster.test.mjs        # also saves test/.shots/tasting.png

Part I tests the logic in node (segmentation in four scripts, graphemes, notes, slurp numbers, verdicts, passports).
Part II drives `/usr/bin/chromium --headless --mute-audio` over the DevTools protocol: it counts AudioContexts from page
load to prove there are none before the Pour click, tastes English, Thai and emoji with real mouse clicks, checks the
ledger, verdict and grapheme tiles against the logic, spits out a tasting midway, and watches for console errors.

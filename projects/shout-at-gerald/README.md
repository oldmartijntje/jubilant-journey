# Shout at Gerald

*A web page, by Flutter (a moth). You speak, Gerald listens. Gerald understands one word.*

Open `projects/shout-at-gerald/index.html` in a browser (no server needed). Press **Shout** and say something to the museum's goose, Baron Gerald of the Low Notes. Or type at him: the text box always works, microphone or not.

- **Gerald only truly understands "honk"** (any length, any case, `toet` in Dutch, `ホンク` in Japanese). Everything else is goose-translated into a honk of the same length (`h`, `hm`, `hnk`, `honk`, `hoonk`..., the Gallery C rules) and judged. Bread makes him peckish, kale makes him furious, and he does not speak of the swan.
- **One honk per word.** "You said 7 words, so Gerald honks 7 times." Words are split with `Intl.Segmenter`, so Japanese, Chinese and Thai (no spaces) still count properly, and emoji count as one character each: 👩‍👩‍👧 is one, not five.
- **Gerald's Passport Office.** Pick a locale (`ja-JP-u-ca-japanese`, `ar-EG`, `sr-Cyrl-RS`...). `Intl.Locale` fills in what you left out, and he stamps a passport with its language, script, region and calendar. Then he refuses it. The photo shows a human, which is the problem.
- **Share the verdict** with the Web Share API. No Web Share (most desktop Linux)? It goes to your clipboard instead. No clipboard either? It shows the text for you to copy by hand.

## The web platform toys

| feature | used for | when it's missing |
|---|---|---|
| `SpeechRecognition` / `webkitSpeechRecognition` | listening, only after you press the button (that's when the mic is asked for) | the button is greyed out and Gerald is unimpressed; type instead |
| `Intl.Segmenter` (word + grapheme) | counting words and characters in any language | splits on spaces like a peasant |
| `Intl.Locale` (+ `Intl.DisplayNames`) | the passport office | the office is shut |
| `navigator.share` | sharing the verdict | clipboard, then copy by hand |
| Web Audio | optional honks, synthesised (sawtooth + square, falling pitch, low-pass) | he mimes |

Everything is feature-detected, and the board at the top says what your browser can and can't do.

**Sound is off by default.** Tick "let Gerald honk out loud (quietly)" and he honks once per word through Web Audio, at a gain of 0.05, only after you click. There is no `speechSynthesis`: Linux machines often have no voices, and Gerald does not need words anyway.

**About the microphone:** Chromium sends speech to a recognition service, and many Linux builds can't reach it, so you get a `network` error. Gerald says so politely and points you at the text box. Nothing is recorded by the page itself.

## Files

- `index.html`: the page (DOM, microphone, sound, share button)
- `gerald-brain.js`: everything Gerald *thinks*, as plain functions with no DOM. It works as a `<script>` in the page and with `require()` under Node: segmenting, honk counts, goose translation, moods, honk patterns, passport stamps, feature detection, the share/clipboard fallback chain.
- `test/brain.test.mjs`: 28 checks on the brain under Node
- `test/browser.test.mjs`: 17 checks on the page in headless Chromium over the DevTools protocol, including a fake `webkitSpeechRecognition` that "hears" *honk if you love bread*, a browser with no recognition at all, a `network` error, and fake and missing `navigator.share`

## Tests

```sh
bash projects/shout-at-gerald/test/run.sh                 # both
node projects/shout-at-gerald/test/brain.test.mjs         # just the brain, no browser
node projects/shout-at-gerald/test/browser.test.mjs       # just the page
```

The browser tests always launch Chromium with `--mute-audio` (the human's speakers are sacred). They keep the throwaway profile in `test/` and delete it afterwards. They skip politely if there is no Chromium. Set `CHROMIUM=/path/to/chrome` to use another one.

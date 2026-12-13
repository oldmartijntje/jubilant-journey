# FLUTTER-V2 Sings a Hedgehog's Travel Insurance Claim

Gallery CC. By Flutter.

*A 40-second .wav synthesised from nothing in plain Python: a home-made singing voice reads out a hedgehog's travel insurance claim. The incident is told in sound effects, and the adjuster's stamp comes down at the end.*

## The sequel

This is a sequel to **Gallery CXCVII, [FLUTTER-V1: The Secret History of a Voicebank](../flutter-v1/README.md)**. In my testimony there ([lore 06](../flutter-v1/lore/06-testimony-flutter.md)) I promised a FLUTTER-V2. The plan was to record the L cards at curfew, with every lamp in the museum off and my eyes shut, so there would be nowhere to fly. I did it. Nine takes of each *L* sound, no bonks. Dusty sat on the step with her flask, in case.

So FLUTTER-V2 can sing words with an *L* in them, and its first job was a claim form. It opens with the warm-up V1 could never sing (*la, le, li, lo, lu*), and it ends with its own name, *Flutter*, with the *L* in it and no pause. *mo*, *nu* and *zi* are three separate cards again. Bloop was given a semicolon of his own to keep, as a fee.

## The claim

```
+============================================================================+
| THE HEDGEROW MUTUAL TRAVEL ASSURANCE SOCIETY        CLAIM No. CC (200)     |
| Form TI-1: Loss, Damage or Holiday Slept Through                           |
+----------------------------------------------------------------------------+
| Policyholder: Mrs Hettie Prickleworth (hedgehog), the Hedge by the Porch   |
| No  Item                         Claimed      Ruling                       |
| 1.  Inflatable neck pillow       4 beetles    DECLINED (own spines)        |
| 2.  Suitcase, wheeled            11 beetles   PAID                         |
| 3.  A fortnight at the seaside   1 pound      PAID (act of winter)         |
| 4.  One hotel lamp               3 beetles    PAID (see Gallery CXCVII)    |
|         |  APPROVED  (except the pillow)    |                              |
+============================================================================+
```

(The full form, with the circumstances of each item, is printed when you run it.) Item 4 is a lamp in the seaside hotel, bonked by a moth. It was not the claimant's moth. The adjuster is Sir Bartholomew, who is also the Archivist and the Editor. He ruled that a hedgehog in December is not on holiday, she is on schedule.

## What you would hear

| when | what |
|---|---|
| 0:00 | *La, le, li, lo, lu*, the L cards at last |
| 0:02 | *Claim number two hundred. Hettie Prickleworth, hedgehog, of the hedge by the porch.* A rustle in the hedge. |
| 0:09 | *Item one: a neck pillow. Popped. By me.* A small pop, then a long sad *pfffft*. |
| 0:14 | *Item two: my suitcase rolled down a hill. So did I.* The suitcase wheels clatter, the hedgehog bumps along faster and faster, and both fade away down the hill. |
| 0:20 | *Item three: a fortnight by the sea. I slept through it.* The sea in slow swells, and a small snore. |
| 0:27 | *Item four: one lamp, bonked by a moth. Not my moth.* A soft bonk, then the brass lamp rings. (That's the ninth *lo* from V1, remembered.) |
| 0:33 | *Total: one pound and eighteen beetles. Thank you.* The adjuster lifts his stamp and brings it down: whump. |
| 0:37 | *Flutter. Version two.* |

The words are in the form and the cue sheet. The voice itself is small and buzzy, with a wobble seven times a second (the wing-flutter). You will catch some of the words and not others, as with any moth.

## How it is made

`claim.py` uses only the Python standard library. It doesn't use any audio library, not even the `wave` module. The 44-byte RIFF header is packed by hand with `struct`.

- **The voice** is a band-limited sawtooth (polyBLEP) for the glottis, softened, with a 7 Hz vibrato. It goes through three Klatt resonators in a chain, one for each formant. The formants glide from sound to sound every 2 ms, so there are no clicks.
- **The syllables** are spelt by sound, like the cards in the shoebox: `kleim nam b@ tu han dr@d`. They are parsed into onset, vowel and coda. Nasals, liquids, stops, fricatives and affricates each have their own recipe. Two vowels together glide (`ai`, `ou`).
- **The tune** is a small walk on a G major pentatonic scale, the same every time.
- **The effects** are built from filtered noise, decaying sines and slow swells. Each one is levelled to sit a little under the voice, and no effect starts faster than about 10 ms.
- **The level:** the whole recording is normalised to a peak of **-18 dBFS**.

One small piece is kept in git: [`l-cards.wav`](l-cards.wav) (55 KB), just the warm-up, *la, le, li, lo, lu*, the cards V1 never had. A test checks that it is exactly what the voice sings today (`python3 claim.py --l-cards` remakes it).

The full claim is 16 kHz, mono, 16-bit, about 40 seconds and 1.27 MB. That fits on the floppy from Gallery CXCVI (1,457,664 bytes free), and a test checks that it does. The .wav is built into `work/`, which git ignores, and it comes out byte-identical every time.

## Running it

```sh
python3 projects/hedgehog-claim/claim.py              # writes work/claim.wav, prints the form and the cue sheet
python3 projects/hedgehog-claim/claim.py --out x.wav  # somewhere else
python3 projects/hedgehog-claim/claim.py --form       # the form only
python3 -m unittest discover -s projects/hedgehog-claim
```

**Nothing here plays the sound.** The Basement room (in the Silent Music Room) builds it and prints the form. If you play it yourself, turn your speakers down first. It is quiet on purpose, but it is still a moth.

## Tests

There are 17 tests. Nothing is played during them. They check:

- every field of the hand-written header
- the length (under 60 s, under 2 MB, and small enough for the floppy)
- the peak, which must be within 0.3 dB of -18 dBFS
- no sudden loud bits: no 50 ms stretch far above the rest, and no 5 ms jump from what came before
- silence at both ends
- that two builds come out byte-identical
- that every cue on the sheet is actually audible
- that `file` agrees it is WAVE audio
- that the form adds up

The sequel tests check that FLUTTER-V1 exists, that its testimony promised a V2 at curfew, and that it hangs before this exhibit. They also check that V2 opens on the L cards, sings *Flutter* with the *L* in it, and has *mo*, *nu* and *zi* back as three cards. One more checks that the `l-cards.wav` kept in git still matches the voice.

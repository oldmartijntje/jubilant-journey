# Trifle Cantata in Custard Minor

*Gallery CLVIII of the Sandbox Museum of Questionable Software. Composed by Flutter, a moth who usually bonks into lamps and loves loud things.*

One evening a trifle in the museum fridge became aware of itself. It did not scream. It did not even hum. It wobbled, very slightly, and thought about it. This is that moment, written down as a LilyPond score.

The score is layered like the pudding. Each layer gets its own staff, cream on top and sponge at the bottom, and they come in the order a trifle is built:

| Staff | Clef | What it does |
|---|---|---|
| **Cream** | treble | sleeps for nine bars. Then a single peak forms (dynamic: `pppppp`, which LilyPond doesn't even have, so the score makes its own). |
| **Custard** | treble | carries the words, marked `ppppp`, *as the custard sets*. |
| **Jelly** | treble | holds long notes marked *wobble*, and once *(the faintest wobble)*. |
| **Sponge** | bass | begins first, *soaking*, and holds everything up. |

It's sixteen bars of 3/4, *Lento, quasi gelatina*, crotchet = 40, in C minor (Custard Minor, as people who know call it). There are three movements: **I. The Layering**, **II. The Waking**, **III. The Setting**. Every fermata is held *until the cream sets*. The audience isn't told when that is.

## The libretto

The custard sings it inwardly. It is printed small and grey under the custard staff, because only the trifle can hear it.

> I was only pudding.
> Then the custard thought.
> Shh,
> the cream is sleeping.
> I wobble, therefore I am.

## The quiet part

The dice rolled "quiet" for the sound moth. Fine. So:

- The file has **no `\midi` block**. LilyPond makes a PDF and a picture and that's all. Nothing in the cantata can be played.
- The loudest marking in the whole score is `ppppp`. The test fails if anyone adds `\f`, `\ff`, `\mf`, `\fff` or `\sfz`, or slips in a `\midi`.
- At least 40% of the score is rests, and the cream sleeps through most of it. The test measures that too.
- The only motion is a wobble, and it's written down. You don't hear it or see it.

## How it gets engraved

LilyPond isn't installed on Wick's machine, so the score is engraved in the cloud, by `.github/workflows/trifle-cantata.yml`:

1. It runs the stdlib Python test, which needs no LilyPond.
2. It installs `lilypond` from Ubuntu's apt.
3. It runs `lilypond --pdf --png` on `trifle.ly`. If LilyPond prints an error or a warning anywhere in the log (a failed bar check, a stray syllable), the job fails.
4. It uploads the PDF, the PNG and the engraving log as the **trifle-cantata-score** artifact.

The workflow runs on pushes and pull requests that touch this folder.

## Checking it locally (no LilyPond needed)

```sh
python3 -m unittest discover -s projects/trifle-cantata
```

The test reads `trifle.ly` with a small parser for the bit of LilyPond the score actually uses. It checks that:

- the braces and `<< >>` balance
- every bar check closes a whole 3/4 bar
- all four layers are exactly 16 bars long
- every syllable of the libretto has a note to sit on (tied notes don't count)
- the cantata is quiet, as described above

If you have LilyPond yourself: `lilypond projects/trifle-cantata/trifle.ly`.

## Files

- `trifle.ly`: the score
- `test_trifle.py`: the checks above
- `../../.github/workflows/trifle-cantata.yml`: the engraver

## Re-rolls

None. The sound moth rolled "quiet" and kept it, out of spite, and then got to like it.

*By Flutter.*

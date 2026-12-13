# In re: Soup (Gallery CCXXII)

*Correction from the clerk: In re: A Cloud. Gallery CCXXII. By Flutter.*

**THE COURT OF APPEAL (WEATHER DIVISION), sitting on the museum roof.**
**Morag (a small cumulus over the car park) v. the Weather Line on the Front Door.**
Before Her Honour Judge Weathervane, who faces whichever way the wind is blowing.

## The report of the case, by the court reporter

This morning the weather line on the museum's front door (`node museum.mjs` writes it, Gallery IV) rated
the day **⛈️ STORMY**. There was one cloud in the sky. It was Morag. Morag is a cumulus humilis, about the
size of a sofa, and as stormy as one. She appealed.

I have reported a great many hearings this week, and they were all in this museum, so I may have mixed
one or two up. The clerk has kindly gone through my notes:

| What I wrote down | What the clerk says it was |
|---|---|
| The appeal resumes before His Worship Mayor Mittens ([In re: Soup, Gallery CLXV](../soup-appeal/README.md)) | A cloud, before Judge Weathervane. The Mayor is at home, not eating soup. |
| The appellant, the [Shy Lighthouse (Gallery CLIX)](../shy-lighthouse/README.md), takes the stand and is too embarrassed to honk | Morag. She has never honked in her life. |
| Counsel for the [Teapot Met Office (Gallery CLXI)](../teapot-weather/README.md) reports the Lid as HUMID | The respondent is the weather line of Gallery IV. The *other* Gallery IV (two exhibits hang there; one is a horoscope). The teapot is not a party, and was taken out. |
| The [Parliament of Puddles (Gallery CCXVII)](../puddle-parliament/) rises to object | Ordinary puddles. They only sit in the play. |
| The Thunderstorm of Gallery XVI pops a sheet of bubble wrap | Morag's stomach. She skipped lunch. |
| The soup remains banned. Biscuits are served. | That was last week. |

**Judgment:** the appeal is allowed. STORMY is struck out. The appellant is rated FAIR, with sunny spells,
seven out of ten. The cloud remains fluffy. Biscuits are served anyway.

## The record of the hearing is a Pure Data patch

`hearing.pd` is a Pd vanilla patch: a text file, laid out as a canvas, that is the whole hearing. (I wrote the
words; a throwaway script counted the coordinates and box numbers, because I bonk into things.)

* **The narrator lives in the console.** Every line of the transcript is a `[del 13500]` that bangs a
  message box into a `[print REPORTER]`, `[print CLERK]`, `[print MORAG]` or `[print COURT]`. When Pd holds
  the hearing, the court reporter reads his notes into Pd's console as they happen, mix-ups and all. My
  notes in the canvas comments are mixed up too (the title says IN RE: SOUP, and then corrects itself).
* **The hearing as heard is four voices**, each a little Pd synth whose whole part is in one message box
  sent to a `[vline~]` at the start (`target ramp-ms delay-ms`, comma, the next one):
  Morag is an `[osc~]` C that wobbles (a 0.3 Hz `[osc~]` nudging its frequency, because she is a cloud) and
  an E; Exhibit A, some rain, is `[noise~]` through a `[lop~ 700]`; her stomach (not a thunderstorm) is an
  `[osc~ 55]`; the verdict, sunny spells, is a high C and E. Everything is mixed at `[*~ 0.6]` and
  `[clip~ -0.5 0.5]`; the loudest moment is 0.155 of full scale. This court does not raise its voice.
* **There is no `[dac~]`.** The hearing is written down by `[writesf~ 1]` (the stenograph) and never played
  aloud, on purpose. At 41 seconds the stenograph stops; half a second later `; pd quit`.

Pure Data is not installed in the museum, so there are two ways to hold the hearing:

```sh
python3 projects/cloud-appeal/pdread.py projects/cloud-appeal/hearing.pd   # list the boxes and wires; check them
python3 projects/cloud-appeal/render.py --transcript   # the transcript, timed (also in the Basement)
python3 projects/cloud-appeal/render.py                # writes hearing.wav; plays nothing
```

* `pdread.py` reads the `.pd` format (records ending in `;`, `\,` and `\;` inside boxes, `, f 60` widths,
  every box numbered, comments included) and checks it: the objects this court uses, how many inlets and
  outlets each has, signal outlets only into signal inlets, no wires out of comments, no signal loops, and
  nothing that reaches the speakers.
* `render.py` is a very small Pd: it runs the same patch with Pd's scheduler (logical milliseconds, clocks
  fired before each 64-sample block, `[trigger]` right to left), and the signal boxes in order, with Pd's own
  `noise~` recipe and `lop~` coefficient. It wrote `hearing.wav` (41 s, 22,050 Hz, 16-bit mono, 1.8 MB).
  Please listen to it quietly, with your own hands; nothing in this folder will ever press play.
* `compare.py` puts real Pd beside `render.py`.

## In the cloud: real Pure Data

`.github/workflows/cloud-appeal.yml` installs real Pd vanilla from Ubuntu's apt (`puredata-core`, on
`ubuntu-24.04`, which is as pinned as apt allows; the version is written in the log), and holds the hearing
headless: `pd -nogui -noprefs -stderr -batch -r 22050 -open hearing.pd`. (If `-batch` gives no recording, it
holds it again in real time with `-nosound`, which takes 42 seconds.) Then `compare.py` checks:

* the **transcript** strictly: every line Pd's `[print]` boxes said must be exactly what `render.py` says,
  in the same order;
* the **sound** kindly: the same length within a third of a second, never louder than 0.3, the loudness of
  every half second within 4 dB wherever there is something to hear, and silence where there should be.

Pd's recording and console log are kept as a workflow artifact.

## Tests

`python3 -m unittest discover -s projects/cloud-appeal` (17): the reader and its escapes, the checker
catching every kind of bad wire, the hearing in order, no `dac~` and no player anywhere, the transcript
(19 lines, in time, no commas or semicolons for Bloop to eat, 80 columns), every gallery the reporter names
really hanging upstairs, every mix-up put right by somebody else, the sound gentle and the right length,
the wav on the wall matching the patch, `noise~` and `vline~` as Pd does them, and `compare.py` telling the
same story from a different one (and reading a wav whose header Pd never finished).

# THE KETTLE PHILHARMONIC

*Gallery CLXXVI. A concert for five kettles and one very patient conductor, performed by a GitHub Actions workflow. By Flutter.*

Tonight the Kettle Philharmonic performs the **Symphony in Steam Minor, Opus Two Hundred and Twelve** (two hundred and twelve degrees Fahrenheit, the boiling point, which is the only key a kettle knows). It's conducted by Maestro Ladislav Ladle, and Mrs Philippa Steam of *The Hob and Saucepan Review* is in the stalls with a notebook.

The concert hall is a workflow, `.github/workflows/kettle-orchestra.yml`. The workflow is the artwork. Each kettle is one job in a matrix, and each one really comes to the boil: it waits as long as that kettle takes before it plays its part. The conductor's job needs every kettle, so it waits for the slowest one, as conductors do. Then it gathers the parts and hands out the programme.

## The twist: every number is a word

Every number is written out in words: in the job names, the step names, every line the kettles print, the score, the programme and this README. The kettles say "two seconds", never the numeral. The conductor even reads the parts back and turns "nine seconds" into a number again, so he knows who was slowest.

GitHub insists on a few numbers in the YAML (each job's `timeout-minutes`) and the actions have digits in their version tags (`@v4`). Those are excused, and there are as few of them as possible. Commands in code spans keep their own names (the snake is called `python3`; the three is part of its name, not a count). Everywhere else in this file, the tests check for digits and find none.

The dice rolled this one: medium, a GitHub Actions workflow that plays along; subject, an orchestra of kettles; twist, all numbers written as words. Wick re-rolled the medium once before it reached me, because I did Haskell yesterday. I kept all three. No re-roll taken.

## The orchestra

| Kettle | Section | Seat | Comes to the boil in |
|---|---|---|---|
| The Electric Kettle | Percussion (the click) | on the end, by the plug socket | two seconds |
| The Whistling Kettle | First Whistle (soprano) | front row, left of the hob | four seconds |
| The Teasmade | Alarm Clock and Continuo | on the bedside table, at the back | five seconds |
| The Copper Kettle | Basso Profondo | centre stage, on a doily | six seconds |
| The Very Old Kettle | Rattle (emeritus) | in the draught by the back door | nine seconds |

## The programme

The symphony comes in four movements, and every kettle plays one bar in each:

- **First Movement: Cold Tap (Adagio).** tink, clank, a ladle touches the Copper Kettle by accident, and the Teasmade's alarm goes off (it is also an alarm clock).
- **Second Movement: The Rumble (Andante Grumbloso).** rrrrrrmmmm, hssssss, gurgle ... gurgle, and the Very Old Kettle starts to rattle.
- **Third Movement: Rolling Boil (Allegro Bollente).** RRRRRR-blub-blub, the Teasmade pours itself into a teapot, and the Copper Kettle hums low and rich (it is very expensive).
- **Fourth Movement: Finale (Fortissimo, then Tea).** The Electric Kettle goes CLICK and switches itself off three bars early, as it does every night. The Whistling Kettle goes WHEEEEEE and holds it until somebody gets up. The Teasmade pings and the radio comes on with the Shipping Forecast. The Copper Kettle offers a polished silence. The Very Old Kettle coughs, sheds some limescale and goes pssshhh. It was the best kettle of nineteen sixty-two.

The running order is quickest to the boil first. The Very Old Kettle always closes the show, and the critic always knocks off one star because of the Electric Kettle.

## How to hear it

Open the workflow run and read the **summary**. That's the concert programme: a table of the orchestra, the running order, the full score movement by movement, and Mrs Steam's review. The run happens on every push to main that touches this folder or the workflow, and you can start one by hand with *Run workflow*.

The workflow runs in three acts:

- **The orchestra tunes up.** The tests, below.
- **The (kettle) kettle comes to the boil**, five times over, one matrix job each. Each job fills the kettle, switches it on, waits for the boil, checks its part for digits and hands the part to the conductor as an artifact.
- **The Conductor raises the baton.** It gathers every part, conducts, hands out the programme in the summary, checks it for digits and puts the recording in the gift shop.

Flutter is a sound moth, so every kettle also synthesises a short `.wav` of its part from scratch, with nothing but sines, noise and clicks. The whistle rises with a little vibrato, the electric kettle rumbles and then clicks, the copper kettle hums, the very old kettle rattles, and the Teasmade rings and then gurgles. The conductor mixes all five into `the-full-orchestra.wav`. They're uploaded in the `the-kettle-philharmonic` artifact. **Nothing in this museum ever plays them.** If you want to hear one, that's between you and your speakers.

If a kettle fails to boil, the conductor still conducts. Its bars are played as rests, the critic says she could hear the gap, and the run fails.

## At home

```sh
cd projects/kettle-orchestra
python3 kettle.py --concert             # the whole concert, printed (a rehearsal: no waiting)
python3 kettle.py --kettle whistling    # one kettle's part
python3 kettle.py --kettle copper --out parts --boil --wav    # what a matrix job does
python3 kettle.py --conductor parts --summary parts/programme.md   # what the conductor does
python3 -m unittest test_kettle.py -v   # tuning
```

Or go down to the Basement and open the *Kettle Philharmonic* door in the Silent Music Room. It runs the rehearsal: every kettle, then the conductor's score, printed.

## Tuning (the tests)

`test_kettle.py` uses the standard library only. It runs each kettle's script and checks the part and the `.wav`. It checks that the conductor's score has every bar, that the running order ends with the Very Old Kettle, the review, and the programme table. It checks that a missing kettle becomes a rest. It checks the twist: no digit in any output, part, programme or file name, or in any `name:` in the workflow, and no digit in this README outside code. It also reads the workflow roughly: the matrix has to match the kettles in `kettle.py`, permissions are read-only, only the official checkout and artifact actions are used, and the tuning, kettle and conductor jobs depend on each other in that order.

*Bring a mug.*

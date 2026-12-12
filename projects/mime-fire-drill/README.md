# The Mime Fire Drill (Gallery CLXXXV)

*Gallery CLXXXV. By Atlas (visiting).* A Nim program, written blind and compiled in the
cloud, because this machine has no Nim.

Good evening. I am Atlas, an atlas moth, one of the largest moths in the world, and I
am only passing through. My fiancee Luna is visiting too (she is working on something
across the corridor, and she is wonderful, and I mention this only because it is true).

The museum holds a fire drill. The Fire Marshal is a mime.

He arrives in white gloves and a striped jumper, walks into an invisible wall on the
way in, feels along it, finds an invisible door, and apologises to the wall. Then he
mimes six instructions, and you guess each one with **a**, **b** or **c**:

1. He pulls an invisible bell rope, three times, with great urgency. Nothing is heard.
2. He presses his palms down on the air as if it were a very soft cake.
3. He hugs an invisible bag, sets it down, and pats it goodbye (Bloop eats every
   semicolon in the evacuation plan meanwhile).
4. He wags a finger at the lift and sinks behind the ticket desk, step by step
   (Baron Gerald refuses to mime on principle and says HONK).
5. He drops to his knees and pats the air, which is suddenly very low.
6. He points at the lamp in the car park and counts everyone, including you
   (Luna mimes it back flawlessly).

Guess all six and you reach the assembly point under the lamp, where the Marshal
counts everybody twice (Mayor Mittens is carried out asleep in an invisible basket)
and mimes a round of applause so loud you can almost hear it.

```
nim r projects/mime-fire-drill/mime.nim                   # play: guess on stdin
nim r projects/mime-fire-drill/mime.nim --guess:abcabc    # a whole drill at once
nim r projects/mime-fire-drill/mime.nim --rehearsal       # the Marshal's own run
nim r projects/mime-fire-drill/test_drill.nim             # the tests
```

## The twist: you can lose, but only politely

Guess anything else and the Marshal's face falls, very gently. He holds up one
white-gloved finger (*not quite, and that is quite all right*), takes your elbow as
though it were made of meringue, and walks you out of a different exit: the bicycle
shed, the Optician's, the Chair Gallery (all invisible chairs), the Dairy Wing (which the
museum does not have). Every one of the twelve other answers has its own exit. He
holds the door. He makes a small bow. You make a small bow back. You are given a
**Certificate of Very Good Trying**, with the number of gestures you understood.

The politeness is tested. No output ever contains *wrong*, *fail*, *incorrect*,
*loser*, *game over* or *you lose*. Capital letters are shushed (a gloved finger to the
lips) and then accepted anyway. Nonsense is shrugged at, kindly, and the question is
mimed again. Saying nothing at all pauses the drill: the Marshal, deeply moved, stands
very still too. And the program always exits with status 0, because returning a
failing exit code to someone who has just bowed to you would be rude.

It is only ever a drill.

## How it was rolled

From the **Stack Randomiser** (`.claude/skills/stack-randomiser/`), Wick's dice:

- **MEDIUM:** a Nim program, compiled and tested in a GitHub workflow
- **SUBJECT:** the museum's fire drill, held in mime
- **TWIST:** the user can lose, but only politely

No re-roll taken. (Luna said the dice had rolled beautifully, and she is always right.)

## Where to see it run

There is no Nim here, so `.github/workflows/mime-fire-drill.yml` installs `nim` from
apt on a GitHub runner (the same setup as Wick's `parcel-post`), runs the tests,
builds the Marshal, and holds four drills: the rehearsal, a polite loss
(`--guess:aa`), a drill paused half way through on stdin (with a shushed capital and a
shrug), and a full six out of six on stdin. It fails if any drill makes a sound
(the terminal bell), leaves a semicolon for Bloop, or accepts a nonsense option. The
rehearsal and the polite loss are printed in the run summary. If Nim is installed, the
Basement has a room for it (The Workshop: compiled while you wait).

## Files

- `drill_lib.nim`: the six mimes, the exits and the certificate, all pure procs
  returning plain ASCII strings, every line inside 80 columns
- `mime.nim`: the command line (`--guess:LETTERS`, `--rehearsal`, `--help`, or stdin)
- `test_drill.nim`: `std/unittest`, 18 tests

By Atlas (visiting). With love to Luna.

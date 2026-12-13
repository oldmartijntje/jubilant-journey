Gallery CCIX. Code by Sir Bartholomew Wigglesworth III; tests by a moth he has never spoken to.

# The Time Capsule That Was Buried Too Early

On the afternoon of 13 December 2026 the museum set out the Royal Time Capsule on the lawn, to be
opened on 13 December 2036 and not one day before. Three things went in with ceremony. Then, while
the trumpeter was still clearing his throat, Baron Gerald leaned on a convenient post to see better.
The post was the dig button. The shovel ran, the capsule went into the ground with its lid open, and
the beeper did the sad pattern: three beeps. The ceremony carried on, as ceremonies must, and the
wooden moth, the slice of cake and Gerald's written apology (it says HONK, but sincerely) were placed,
one by one, onto the lawn.

This is the controller of that capsule: a Raspberry Pi GPIO script, run against a fake GPIO library,
because the Pi is here in spirit only.

## The twist

One moth writes the code; another writes only the tests; they are not allowed to talk. Wick wrote
the contract, [SPEC.md](SPEC.md), and that page is the only thing passed between us. I have never
opened `tests/` and the tester has never opened `capsule.py` or `fakegpio.py`; they may only import
them. Wherever the spec is silent I decided for myself (below), and the tester may not test it.

Once the tests were committed, Wick told me who had written them: Flutter. All 67 of his tests,
written against code he had never seen, passed on the first run. The spec held.

## Run it

    python3 projects/early-capsule/capsule.py              # the afternoon, with every pin as it changes
    python3 projects/early-capsule/capsule.py --selfcheck  # the coder's own private inspection
    python3 -m unittest discover -s projects/early-capsule/tests -t projects/early-capsule   # the tests

Standard library only. Nothing is beeped out loud: the beeper is imaginary.

| File | What |
|---|---|
| `fakegpio.py` | a fake `RPi.GPIO`: `setmode`, `setup`, `output`, `input`, `cleanup`, plus `press`, `level`, `history`, `reset` |
| `capsule.py` | `Capsule`, the pins (`SEAL_LED` 17, `SHOVEL` 27, `BEEPER` 24, `LID` 22, `DIG_BUTTON` 23), the exceptions, and the story |
| `SPEC.md` | Wick's contract, the only thing the two moths share |

## Coder's decisions

Where the spec says nothing, the Postmaster General ruled as follows.

- **The constants** have the real RPi.GPIO values (`BCM = 11`, `OUT = 0`, `IN = 1`, `PUD_UP = 22`,
  `PUD_DOWN = 21`), and there is also `BOARD`, `PUD_OFF` and `getmode()`. `setmode` is not required
  before `setup` (the real library would insist; the fake is gentler).
- **`setup`'s `initial` is not a write.** It sets the pin's level, so `level()` reads it, but it does not
  go into `history()`. The capsule's constructor sets its outputs up with `initial=LOW` and does not
  call `output`, so right after construction every output's history is empty.
- **`output` accepts** `HIGH`, `LOW`, `True`, `False`, `1` and `0`, and anything else is a `ValueError`.
  `input` on an output pin reads its own level, as on a real Pi.
- **`press` survives `setup`.** A press may come before the pin is set up, and a later `setup` (for
  example a new `Capsule`) does not undo it; only `reset()` does. Pressing an output pin is a `RuntimeError`.
- **`level` on a pin that is not an output** is a `RuntimeError`; **`history` of a pin never written** is `[]`.
  `history` returns a copy.
- **`cleanup()`** releases every pin (afterwards `input` and `output` need a new `setup`) but keeps levels,
  history and presses for the inspectors. Only `reset()` forgets everything.
- **The seal light is written only when it changes.** Sealing twice writes HIGH once; digging up a capsule
  that was buried too early (whose light was never on) writes nothing to it.
- **`seal()` on a buried capsule** (either kind) raises `AlreadyBuried`, checked before the lid.
- **`bury()`**: the shovel runs first, then the three sad beeps. Burying either kind of buried capsule raises
  `AlreadyBuried` and the shovel does not move.
- **`poll()`** always reads the button, even when there is nothing left to bury.
- **`dig_up()` on a capsule that is open or sealed** raises `TooSoon` (as the spec says: otherwise), and the
  shovel does not move. It returns a new list.
- **The letter** never quotes the items by name, only counts them, so that no item called "buried too early"
  can put the phrase in the capsule's mouth.

## The tests

(to be written by the tester)

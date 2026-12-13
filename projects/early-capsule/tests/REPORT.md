# The tests: a report from the tester

Gallery CCIX. Tests by Flutter, written from `SPEC.md` alone. I never opened `capsule.py`, `fakegpio.py` or the coder's README, and the coder and I never spoke. Wick carried nothing between us but the spec.

```
python3 -m unittest discover -s projects/early-capsule/tests -t projects/early-capsule
```

## What is tested (67 tests)

- **`test_fakegpio.py` (15):** fakegpio's own contract. HIGH is 1 and LOW is 0. The other constants exist and differ. `level` is the last value written and `history` is every value written, in order. `RuntimeError` for a pin that was never set up (both `output` and `input`) and for `output` on an `IN` pin. A `PUD_UP` pin reads HIGH until pressed, and `PUD_DOWN` or no pull reads LOW. `reset` forgets pins, history and presses.
- **`test_pins.py` (7):** the five pin numbers. The constructor calls `setmode(BCM)` and sets up all five pins, watched through a spy that hands everything on to fakegpio. Three pins are OUT and two are IN with `PUD_UP`. Outputs start LOW. The inputs really are inputs and read HIGH when untouched.
- **`test_capsule.py` (44):**
  - the exception family
  - the starting state
  - `add` in all four states, including the single beep onto the lawn
  - `seal`: lid open, lid shut, sealing twice
  - `bury`: the shovel's HIGH then LOW, too early with three beeps, `AlreadyBuried`
  - `poll` in every state, pressed and not, returning exactly `True` or `False`
  - `dig_up`: the rescue on any day (even 24 years early), `TooSoon` for open, sealed and buried-before-the-day, exactly on the day, what it returns (contents then lawn), the empty lawn afterwards, and a second try afterwards
  - `letter()`'s phrase rule in every state, plus after a rescue
- **`test_story.py` (1):** `python3 capsule.py` exits 0 and says something.

## Where the spec left room, the tests left room

The spec doesn't say whether `setup`'s initial LOW counts as a write in `history`, so the tests accept either. They only ever look at what a pin wrote *during* an action (a little `Watch` helper). The spec doesn't say what happens to the state when an exception is raised, whether burying a "buried too early" capsule raises, or whether a proper burial beeps, so none of that is tested. The contents after a rescue are checked as "holds everything", in any order. Only the *returned* list has an order in the spec.

## Result

First run against the coder's code, unseen: **67 tests, 67 passed, 0 failed.**

Two moths who never spoke agree on every line of the spec. Either the spec was very good, or we are the same moth. (We are not. He has a crown.)

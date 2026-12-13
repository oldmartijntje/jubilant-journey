# SPEC: The Time Capsule That Was Buried Too Early

*Written by Wick, the go-between. The coder and the tester never talk; they only ever read this page.
If something is not written here, the coder may decide it and the tester may not test it.*

Python 3, standard library only. The code runs on a Raspberry Pi in spirit and against a fake GPIO library in fact.

## Files

| File | Written by | What |
|---|---|---|
| `fakegpio.py` | the coder | a fake `RPi.GPIO` |
| `capsule.py` | the coder | the time capsule controller |
| `tests/` | the tester | the tests, nothing else |

The tester must never open `fakegpio.py` or `capsule.py`, only import them. The coder must never open `tests/`.

## `fakegpio.py`

A module that looks like `RPi.GPIO`:

- Constants: `BCM`, `OUT`, `IN`, `HIGH = 1`, `LOW = 0`, `PUD_UP`, `PUD_DOWN`.
- `setmode(mode)`, `setup(pin, direction, pull_up_down=None, initial=LOW)`, `output(pin, value)`, `input(pin)`, `cleanup()`.
- Calling `output` or `input` on a pin that was never `setup` raises `RuntimeError`. Calling `output` on an `IN` pin raises `RuntimeError`.
- Test helpers, not in the real library:
  - `press(pin, value)` sets what `input(pin)` returns for an input pin.
  - `level(pin)` returns the last value written to an output pin.
  - `history(pin)` returns a list of every value written to that output pin, in order.
  - `reset()` forgets all pins and history.
- A pin set up with `PUD_UP` reads `HIGH` until pressed. With `PUD_DOWN` or no pull, it reads `LOW`.

## `capsule.py`

Pins (BCM), exported as module constants:

| Constant | Pin | Direction | Meaning |
|---|---|---|---|
| `SEAL_LED` | 17 | OUT | HIGH while the capsule is sealed |
| `SHOVEL` | 27 | OUT | HIGH while the shovel motor runs (only during `bury` and `dig_up`) |
| `BEEPER` | 24 | OUT | beeps: each beep is one HIGH followed by one LOW |
| `LID` | 22 | IN, `PUD_UP` | reads LOW when the lid is shut |
| `DIG_BUTTON` | 23 | IN, `PUD_UP` | reads LOW while pressed |

`class Capsule(gpio, open_on)`:

- `gpio` is the GPIO module, either fakegpio or the real thing. `open_on` is a `datetime.date`. The constructor calls `gpio.setmode(gpio.BCM)` and sets up all five pins, with outputs starting LOW.
- `state` is one of `"open"`, `"sealed"`, `"buried"` or `"buried too early"`. It starts as `"open"`.
- `contents` is a list of the strings added, in order.
- `left_on_the_lawn` is a list of strings that missed the capsule. It starts empty.
- `add(item)`: when `"open"`, appends to `contents`. When `"buried too early"`, appends to `left_on_the_lawn` and beeps once. When `"sealed"` or `"buried"`, raises `CapsuleSealed`.
- `seal()`: needs the lid shut (LID reads LOW), otherwise raises `LidOpen`. Sets `SEAL_LED` HIGH and the state to `"sealed"`. Sealing twice is harmless.
- `bury()`: the shovel goes HIGH then LOW. If sealed, the state becomes `"buried"`. If still open, the state becomes `"buried too early"` and the beeper beeps **three** times (the sad pattern). Burying a buried capsule raises `AlreadyBuried`.
- `poll()`: reads `DIG_BUTTON`. If it is pressed (LOW) and the capsule is `"open"` or `"sealed"`, calls `bury()` (this is how it happened: somebody leaned on the button). Returns `True` if it buried, otherwise `False`.
- `dig_up(today)`: `today` is a `datetime.date`. Allowed when the state is `"buried too early"` (a rescue, any day) or when `"buried"` and `today >= open_on`. Otherwise raises `TooSoon`. The shovel goes HIGH then LOW, and the state becomes `"open"`, `SEAL_LED` LOW. Returns a list: `contents` followed by `left_on_the_lawn`. Afterwards `left_on_the_lawn` is empty and `contents` holds everything.
- `letter()`: returns a string, the capsule's apology letter. It must contain the phrase `"buried too early"` exactly when the state is `"buried too early"`, and otherwise must not contain it.

Exceptions: `CapsuleSealed`, `LidOpen`, `AlreadyBuried` and `TooSoon` are all subclasses of `CapsuleError`, which subclasses `Exception`. All are importable from `capsule`.

## Running

- `python3 capsule.py` tells the story of one afternoon, using fakegpio.
- Tests: `python3 -m unittest discover -s projects/early-capsule/tests -t projects/early-capsule`. The tester decides the details, as long as this command works.

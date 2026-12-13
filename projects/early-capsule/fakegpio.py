"""fakegpio: a fake RPi.GPIO, for a Raspberry Pi that is here in spirit only.

Written by Sir Bartholomew Wigglesworth III, Postmaster General, keeper of royal registries,
for Gallery CCIX (the Time Capsule That Was Buried Too Early). Standard library only.

It looks like RPi.GPIO from the outside (setmode, setup, output, input, cleanup and the
usual constants), and it keeps a registry of everything written to every output pin,
which the real library never would. The registry is read with the test helpers
press(), level(), history() and reset(), which are not in the real library.

The state is module-wide, as it is in RPi.GPIO: there is one Raspberry Pi per interpreter.
"""

# The constants, with the same values the real RPi.GPIO uses.
BCM = 11
BOARD = 10
OUT = 0
IN = 1
HIGH = 1
LOW = 0
PUD_OFF = 20
PUD_DOWN = 21
PUD_UP = 22

# The Royal Registry of Pins.
_mode = None
_direction = {}   # pin -> OUT or IN, for every pin that is set up at the moment
_pull = {}        # pin -> PUD_UP, PUD_DOWN or None (input pins only)
_levels = {}      # pin -> last value written (or the initial value) of an output pin
_history = {}     # pin -> every value written to an output pin, in order
_pressed = {}     # pin -> what press() said an input pin should read


def _value(value):
    """HIGH, LOW, True, False, 1 and 0 are all accepted, as in the real library."""
    if value in (HIGH, True):
        return HIGH
    if value in (LOW, False):
        return LOW
    raise ValueError(f"a pin can only be HIGH or LOW, not {value!r}")


def setmode(mode):
    """Chooses the pin numbering (BCM or BOARD). The fake does not mind which, but remembers."""
    global _mode
    if mode not in (BCM, BOARD):
        raise ValueError(f"an invalid mode was passed to setmode(): {mode!r}")
    _mode = mode


def getmode():
    """Returns the numbering chosen with setmode(), or None. (Also in the real library.)"""
    return _mode


def setup(pin, direction, pull_up_down=None, initial=LOW):
    """Sets a pin up as OUT or IN.

    An output pin starts at `initial` (LOW unless told otherwise); that is its level, but it is
    not a write, so it does not go into history(). An input pin reads HIGH with PUD_UP and LOW
    with PUD_DOWN or no pull, until press() says otherwise.
    """
    if direction not in (OUT, IN):
        raise ValueError(f"pin {pin}: the direction must be OUT or IN, not {direction!r}")
    if pull_up_down not in (None, PUD_OFF, PUD_UP, PUD_DOWN):
        raise ValueError(f"pin {pin}: an invalid pull_up_down {pull_up_down!r}")
    _direction[pin] = direction
    if direction == OUT:
        _pull.pop(pin, None)
        _levels[pin] = _value(initial)
        _history.setdefault(pin, [])
    else:
        _pull[pin] = pull_up_down
        _levels.pop(pin, None)


def output(pin, value):
    """Writes HIGH or LOW to an output pin, and enters it in the registry."""
    if pin not in _direction:
        raise RuntimeError(f"pin {pin} was never set up; call setup() first")
    if _direction[pin] != OUT:
        raise RuntimeError(f"pin {pin} is set up as an input; it cannot be written to")
    value = _value(value)
    _levels[pin] = value
    _history.setdefault(pin, []).append(value)


def input(pin):  # noqa: A001 (the real library calls it input too)
    """Reads a pin. An input pin reads what was pressed, or else what its pull says.
    An output pin reads its own level, as on a real Pi."""
    if pin not in _direction:
        raise RuntimeError(f"pin {pin} was never set up; call setup() first")
    if _direction[pin] == OUT:
        return _levels[pin]
    if pin in _pressed:
        return _pressed[pin]
    return HIGH if _pull.get(pin) == PUD_UP else LOW


def cleanup():
    """Releases every pin, as the real cleanup() does: afterwards output() and input() need a
    new setup(). The registry (levels, history, presses) is kept for the inspectors; only
    reset() forgets it."""
    global _mode
    _mode = None
    _direction.clear()
    _pull.clear()


# ---- Test helpers (not in the real RPi.GPIO) -------------------------------------------------

def press(pin, value):
    """Sets what input(pin) returns for an input pin. It may be called before the pin is set
    up, and a later setup() does not undo it; reset() does."""
    if _direction.get(pin) == OUT:
        raise RuntimeError(f"pin {pin} is an output; nobody can press it")
    _pressed[pin] = _value(value)


def level(pin):
    """Returns the last value written to an output pin (its initial value if nothing yet)."""
    if pin not in _levels:
        raise RuntimeError(f"pin {pin} is not an output pin; it has no level")
    return _levels[pin]


def history(pin):
    """Returns a list (a copy) of every value written to that output pin, in order.
    A pin that was never written to has an empty history."""
    return list(_history.get(pin, []))


def reset():
    """Forgets all pins and all history, as if the Pi had just been unpacked."""
    global _mode
    _mode = None
    _direction.clear()
    _pull.clear()
    _levels.clear()
    _history.clear()
    _pressed.clear()

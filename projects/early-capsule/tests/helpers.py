"""Shared bits for the tests. Written by Flutter from SPEC.md alone, without opening capsule.py or fakegpio.py."""
import datetime
import inspect
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
FOLDER = os.path.dirname(HERE)
if FOLDER not in sys.path:
    sys.path.insert(0, FOLDER)

import fakegpio  # noqa: E402
import capsule  # noqa: E402

OPEN_ON = datetime.date(2050, 6, 1)

# The signature the spec gives setup; used only to read a recorded call, whichever way it was spelled.
def _spec_setup(pin, direction, pull_up_down=None, initial=None):
    pass

SETUP_SIG = inspect.signature(_spec_setup)


class Spy:
    """Looks like the GPIO module (it hands every attribute through to fakegpio) and writes down setmode and setup calls."""

    def __init__(self, module):
        self._module = module
        self.calls = []

    def setmode(self, mode):
        self.calls.append(('setmode', mode))
        return self._module.setmode(mode)

    def setup(self, *args, **kwargs):
        bound = dict(SETUP_SIG.bind(*args, **kwargs).arguments)
        pins = bound['pin'] if isinstance(bound['pin'], (list, tuple)) else [bound['pin']]
        for pin in pins:  # the real RPi.GPIO also takes a list of pins; that's fine too
            self.calls.append(('setup', dict(bound, pin=pin)))
        return self._module.setup(*args, **kwargs)

    def __getattr__(self, name):
        return getattr(self._module, name)


def fresh(open_on=OPEN_ON):
    fakegpio.reset()
    return capsule.Capsule(fakegpio, open_on)


class Watch:
    """What an output pin wrote during a with-block: with Watch(pin) as w: ...; then w.writes."""

    def __init__(self, pin):
        self.pin = pin
        self.writes = None

    def __enter__(self):
        self._before = len(fakegpio.history(self.pin))
        return self

    def __exit__(self, *exc):
        self.writes = list(fakegpio.history(self.pin))[self._before:]
        return False


def shut_lid():
    fakegpio.press(capsule.LID, fakegpio.LOW)


def lean_on_button():
    fakegpio.press(capsule.DIG_BUTTON, fakegpio.LOW)


def sealed(open_on=OPEN_ON):
    c = fresh(open_on)
    shut_lid()
    c.seal()
    return c


def buried(open_on=OPEN_ON):
    c = sealed(open_on)
    c.bury()
    return c


def buried_too_early(open_on=OPEN_ON):
    c = fresh(open_on)
    c.bury()
    return c

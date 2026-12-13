#!/usr/bin/env python3
"""capsule.py: the controller of the Royal Time Capsule, which was buried too early.

Gallery CCIX of the Sandbox Museum of Questionable Software. Code by Sir Bartholomew
Wigglesworth III, Postmaster General; tests by a moth he has never spoken to. Both of us
read SPEC.md, and only SPEC.md. Standard library only.

    python3 capsule.py              the afternoon it happened, told through fakegpio
    python3 capsule.py --selfcheck  the coder's own private inspection (not the tests)

The controller runs on a Raspberry Pi in spirit. Hand it RPi.GPIO and it would dig a real
hole; hand it fakegpio and it digs an imaginary one, which is what the museum prefers.
"""

import datetime
import sys

# Pins (BCM numbering).
SEAL_LED = 17     # OUT: HIGH while the capsule is sealed
SHOVEL = 27       # OUT: HIGH while the shovel motor runs (only during bury and dig_up)
BEEPER = 24       # OUT: each beep is one HIGH followed by one LOW
LID = 22          # IN, PUD_UP: reads LOW when the lid is shut
DIG_BUTTON = 23   # IN, PUD_UP: reads LOW while pressed

PIN_NAMES = {SEAL_LED: "SEAL_LED", SHOVEL: "SHOVEL", BEEPER: "BEEPER", LID: "LID", DIG_BUTTON: "DIG_BUTTON"}

OPEN = "open"
SEALED = "sealed"
BURIED = "buried"
BURIED_TOO_EARLY = "buried too early"

SAD_PATTERN = 3   # beeps, when the capsule goes into the ground with its lid open


class CapsuleError(Exception):
    """Something has gone wrong with the Royal Time Capsule."""


class CapsuleSealed(CapsuleError):
    """The capsule is sealed (or buried properly); nothing more may be put in."""


class LidOpen(CapsuleError):
    """The lid is not shut, so the capsule cannot be sealed."""


class AlreadyBuried(CapsuleError):
    """The capsule is already in the ground."""


class TooSoon(CapsuleError):
    """It is not yet the day on which the capsule may be dug up."""


class Capsule:
    """A time capsule with a seal light, a shovel motor, a beeper, a lid switch and a dig button."""

    def __init__(self, gpio, open_on):
        self.gpio = gpio
        self.open_on = open_on
        self.state = OPEN
        self.contents = []
        self.left_on_the_lawn = []
        gpio.setmode(gpio.BCM)
        for pin in (SEAL_LED, SHOVEL, BEEPER):
            gpio.setup(pin, gpio.OUT, initial=gpio.LOW)
        for pin in (LID, DIG_BUTTON):
            gpio.setup(pin, gpio.IN, pull_up_down=gpio.PUD_UP)
        self._seal_led = gpio.LOW

    # ---- the outputs --------------------------------------------------------------------------

    def _set_seal_led(self, value):
        # The light is written only when it changes, so sealing twice is truly harmless.
        if value != self._seal_led:
            self.gpio.output(SEAL_LED, value)
            self._seal_led = value

    def _beep(self, times=1):
        for _ in range(times):
            self.gpio.output(BEEPER, self.gpio.HIGH)
            self.gpio.output(BEEPER, self.gpio.LOW)

    def _dig(self):
        self.gpio.output(SHOVEL, self.gpio.HIGH)
        self.gpio.output(SHOVEL, self.gpio.LOW)

    # ---- what the spec asks for ---------------------------------------------------------------

    def add(self, item):
        """Puts an item in the capsule, or, if the capsule went in too early, on the lawn."""
        if self.state == OPEN:
            self.contents.append(item)
        elif self.state == BURIED_TOO_EARLY:
            self.left_on_the_lawn.append(item)
            self._beep(1)
        else:
            raise CapsuleSealed(f"the capsule is {self.state}; {item!r} cannot go in")

    def seal(self):
        """Seals the capsule. The lid must be shut. Sealing twice is harmless."""
        if self.state in (BURIED, BURIED_TOO_EARLY):
            raise AlreadyBuried(f"the capsule is {self.state}; it cannot be sealed from up here")
        if self.gpio.input(LID) != self.gpio.LOW:
            raise LidOpen("the lid is open; shut it before sealing")
        self._set_seal_led(self.gpio.HIGH)
        self.state = SEALED

    def bury(self):
        """Buries the capsule: properly if it is sealed, too early if it is still open."""
        if self.state in (BURIED, BURIED_TOO_EARLY):
            raise AlreadyBuried(f"the capsule is already {self.state}")
        self._dig()
        if self.state == SEALED:
            self.state = BURIED
        else:
            self.state = BURIED_TOO_EARLY
            self._beep(SAD_PATTERN)

    def poll(self):
        """Reads the dig button. If someone is leaning on it and the capsule is still above
        ground, the capsule is buried. Returns True if it buried, otherwise False."""
        pressed = self.gpio.input(DIG_BUTTON) == self.gpio.LOW
        if pressed and self.state in (OPEN, SEALED):
            self.bury()
            return True
        return False

    def dig_up(self, today):
        """Digs the capsule up and returns everything: the contents, then what was on the lawn."""
        if self.state == BURIED_TOO_EARLY:
            pass  # a rescue, allowed on any day
        elif self.state == BURIED and today >= self.open_on:
            pass
        elif self.state == BURIED:
            raise TooSoon(f"the capsule opens on {self.open_on}; it is only {today}")
        else:
            raise TooSoon(f"the capsule is {self.state}, not buried; there is nothing to dig up")
        self._dig()
        self.state = OPEN
        self._set_seal_led(self.gpio.LOW)
        everything = self.contents + self.left_on_the_lawn
        self.contents = list(everything)
        self.left_on_the_lawn = []
        return everything

    def letter(self):
        """The capsule's apology letter, written to whoever opens it."""
        ps = ""
        if self.state == BURIED_TOO_EARLY:
            opening = ("I must apologise. I was buried too early, with my lid open, at a\n"
                       "quarter past three, because somebody leaned on the dig button.")
            if self.left_on_the_lawn:
                k = len(self.left_on_the_lawn)
                ps = (f"\nP.S. {k} thing{'s' if k != 1 else ''} did not make it in and "
                      f"{'are' if k != 1 else 'is'} on the lawn. I could hear {'them' if k != 1 else 'it'} beep.")
        elif self.state == BURIED:
            opening = ("I was sealed with ceremony and lowered with dignity. "
                       "There is nothing to apologise for, which is a first.")
        elif self.state == SEALED:
            opening = ("I am sealed and waiting by the hole. "
                       "I apologise in advance for anything the shovel might do.")
        else:
            opening = ("My lid is open and I am above ground. "
                       "I apologise for the draught.")
        n = len(self.contents)
        inside = f"I hold {n} item{'s' if n != 1 else ''}"
        inside += (", listed in the Royal Registry and not in this letter, so that no item's own words\n"
                   "can put words in my mouth.") if n else ", which is fewer than intended."
        return (f"To whoever opens this on or after {self.open_on.isoformat()},\n\n"
                f"{opening}\n{inside}\n\n"
                f"Yours in the ground (or near it),\nThe Royal Time Capsule\n"
                f"(entered in the Royal Registry by the Postmaster General){ps}")


# ---- The story of the afternoon -------------------------------------------------------------

class _TownCrier:
    """Wraps a GPIO module and announces every pin that changes. The capsule does not know."""

    def __init__(self, gpio, say):
        self._gpio = gpio
        self._say = say

    def __getattr__(self, name):
        return getattr(self._gpio, name)

    def output(self, pin, value):
        self._gpio.output(pin, value)
        word = "HIGH" if value else "LOW"
        bar = "#" if value else "_"
        self._say(f"        pin {pin:>2} {PIN_NAMES.get(pin, '?'):<10} {bar} {word}")


def story(out=print):
    import fakegpio

    fakegpio.reset()
    gpio = _TownCrier(fakegpio, out)
    open_on = datetime.date(2036, 12, 13)
    today = datetime.date(2026, 12, 13)

    def hear(line=""):
        out(line)

    hear("HEAR YE. The Royal Time Capsule: an account of the afternoon of 13 December 2026,")
    hear("entered in the Royal Registry by Sir Bartholomew Wigglesworth III, Postmaster General.")
    hear("To be opened on 13 December 2036, and NOT ONE DAY BEFORE, by order.")
    hear()
    cap = Capsule(gpio, open_on)
    hear(f"14:58  The capsule is set out on the lawn. The lid is open. State: {cap.state!r}.")
    for item in ("a letter to the future in the Postmaster's best hand",
                 "a sheet of Royal moth stamps (unlicked)",
                 "Dusty's chai recipe (the secret is more cardamom)"):
        cap.add(item)
        hear(f"15:0{len(cap.contents)}  Placed within, with ceremony: {item}.")
    hear()
    hear("15:14  The trumpeter clears his throat. The guests gather. Baron Gerald leans")
    hear("       on a convenient post, to see better. The post is the dig button.")
    fakegpio.press(DIG_BUTTON, fakegpio.LOW)
    buried = cap.poll()
    fakegpio.press(DIG_BUTTON, fakegpio.HIGH)
    hear(f"15:15  The capsule polls its button. Buried: {buried}. State: {cap.state!r}.")
    hear("       (The beeper did the sad pattern. Three beeps. Everyone heard.)")
    hear()
    hear("15:16  The ceremony continues, as ceremonies must.")
    for item in ("a small wooden moth (the official portrait of Flutter, mid-bonk)",
                 "a slice of the commemorative cake",
                 "Baron Gerald's written apology (it says HONK, but sincerely)"):
        cap.add(item)
        hear(f"       Placed within, alas, onto the lawn: {item}.")
    hear()
    hear("15:20  The capsule's letter, as it stands:")
    for line in cap.letter().splitlines():
        hear(("       | " + line).rstrip())
    hear()
    hear("15:25  A Royal Rescue is ordered. A rescue may be dug on any day.")
    everything = cap.dig_up(today)
    hear(f"       Recovered, {len(everything)} items, and the lawn is clear: {cap.left_on_the_lawn == []}.")
    hear()
    hear("15:31  The lid is shut. Firmly. The Postmaster sits on it.")
    fakegpio.press(LID, fakegpio.LOW)
    cap.seal()
    hear(f"       Sealed. State: {cap.state!r}.")
    try:
        cap.add("one more thing")
    except CapsuleSealed:
        hear("       Flutter tries to add one more thing. CapsuleSealed. Quite right.")
    hear("15:40  Buried properly, with the trumpet this time.")
    cap.bury()
    hear(f"       State: {cap.state!r}.")
    try:
        cap.dig_up(today)
    except TooSoon as e:
        hear(f"15:41  Baron Gerald tries to dig it up again to check. TooSoon: {e}.")
    hear()
    hear("Entered in the registry. Shovel runs today: "
         f"{fakegpio.history(SHOVEL).count(fakegpio.HIGH)}. "
         f"Beeps today: {fakegpio.history(BEEPER).count(fakegpio.HIGH)}. "
         f"The seal light is {'HIGH' if fakegpio.level(SEAL_LED) else 'LOW'}.")
    hear("The beeper is imaginary; nobody's speakers were troubled. GOD SAVE THE CAPSULE.")
    fakegpio.cleanup()
    return cap


def selfcheck():
    """The coder's private inspection. The real tests are in tests/, and are not mine."""
    import fakegpio as g

    def fresh():
        g.reset()
        return Capsule(g, datetime.date(2030, 1, 1))

    c = fresh()
    assert c.state == "open" and c.contents == [] and c.left_on_the_lawn == []
    assert [g.level(p) for p in (SEAL_LED, SHOVEL, BEEPER)] == [0, 0, 0]
    assert g.input(LID) == g.HIGH and g.input(DIG_BUTTON) == g.HIGH
    try:
        c.seal()
        raise AssertionError("sealed with the lid open")
    except LidOpen:
        pass
    assert c.poll() is False
    c.add("a")
    g.press(DIG_BUTTON, g.LOW)
    assert c.poll() is True and c.state == "buried too early"
    assert g.history(SHOVEL) == [1, 0] and g.history(BEEPER) == [1, 0] * 3
    assert c.poll() is False
    c.add("b")
    assert c.left_on_the_lawn == ["b"] and g.history(BEEPER) == [1, 0] * 4
    assert "buried too early" in c.letter()
    try:
        c.bury()
        raise AssertionError("buried twice")
    except AlreadyBuried:
        pass
    assert c.dig_up(datetime.date(2000, 1, 1)) == ["a", "b"]
    assert c.contents == ["a", "b"] and c.left_on_the_lawn == [] and c.state == "open"
    assert "buried too early" not in c.letter()

    c = fresh()
    g.press(LID, g.LOW)
    c.seal()
    c.seal()
    assert c.state == "sealed" and g.level(SEAL_LED) == 1
    try:
        c.add("x")
        raise AssertionError("added to a sealed capsule")
    except CapsuleSealed:
        pass
    c.bury()
    assert c.state == "buried" and g.history(BEEPER) == [] and g.history(SHOVEL) == [1, 0]
    for day in (datetime.date(2029, 12, 31),):
        try:
            c.dig_up(day)
            raise AssertionError("dug up too soon")
        except TooSoon:
            pass
    assert c.dig_up(datetime.date(2030, 1, 1)) == [] and g.level(SEAL_LED) == 0
    assert g.history(SHOVEL) == [1, 0, 1, 0]
    for e in (CapsuleSealed, LidOpen, AlreadyBuried, TooSoon):
        assert issubclass(e, CapsuleError) and issubclass(CapsuleError, Exception)

    g.reset()
    for bad in (lambda: g.output(5, 1), lambda: g.input(5)):
        try:
            bad()
            raise AssertionError("an unset pin worked")
        except RuntimeError:
            pass
    g.setup(6, g.IN)
    assert g.input(6) == g.LOW
    try:
        g.output(6, 1)
        raise AssertionError("wrote to an input")
    except RuntimeError:
        pass
    g.setup(7, g.IN, pull_up_down=g.PUD_DOWN)
    assert g.input(7) == g.LOW
    g.reset()
    print("selfcheck: all in order. (This is not the tests. Those belong to someone else.)")


if __name__ == "__main__":
    if "--selfcheck" in sys.argv[1:]:
        selfcheck()
    else:
        story()

#!/usr/bin/env python3
"""The Wizard Whose Wi-Fi Keeps Dropping: the story, in plain Python.

Ambrose Fennimore Quill, Wizard (Third Class, Networking), lives at the top
of a tower whose walls are three yards thick. His router is Old Gurgle, a
cast-iron cauldron in the basement, two hundred and fourteen stairs down.
The signal is the steam: it climbs the flue and comes out of the chimney pot
by his desk, and the more it steams the more runes light up. Too little
steam and there is no internet. Too much and Old Gurgle boils over, the
steam goes on the floor where it is no use to anybody, and there is no
internet either. Then there is only one spell: turn it off and on again,
with the Very Long Spoon (eleven feet, birch), because the switch is on the
far side of the fire.

This module has no Textual in it, so it runs (and is tested) anywhere:

    python3 cauldron.py --walk     an evening walked through, read out
    python3 cauldron.py --play     play it in plain lines (s r b w q)
    python3 cauldron.py --question the question the human was asked

The Textual app (app.py) is a window onto the very same Tower.
"""

import sys

# --------------------------------------------------------------------------
# The twist: the human was asked one question, with answers Sir Bartholomew
# wrote himself, and the human picked one. Everything below follows from it.
# --------------------------------------------------------------------------

QUESTION = "Who (or what) is the wizard's router?"
ANSWERS = (
    ("Hootenanny the owl",
     "The familiar is the router: blinks amber when sulking, needs a mouse to reboot."),
    ("The cauldron",
     "A bubbling cauldron in the basement; the signal is the steam, so the Wi-Fi "
     "drops every time it boils over, and rebooting it means turning it off and "
     "on again with a very long spoon."),
    ("A grumpy gargoyle on the roof",
     "Holds the aerial in his teeth; only raises the signal if you climb 214 stairs to ask."),
    ("A crystal ball that also streams",
     "Shows the future in 4K but buffers the present; reboot by shaking it like a snow globe."),
)
CHOSEN = 1  # the human chose the cauldron, on 2026-12-17

WIZARD = "Ambrose Fennimore Quill, Wizard (Third Class, Networking)"
ROUTER = "Old Gurgle"
STAIRS = 214
DOWNLOAD = "Grimoire of Minor Conveniences (Revised), 100 pages"
PAGES = 100

NETWORK = "QuillTower_5G (secured with a riddle)"
NEIGHBOURS = (
    "Mrs Hobb's Teashop GUEST (password: say please)",
    "YOUR CAULDRON IS VERY LOUD (love you though x)",
    "Definitely Not A Dragon 2.4G",
)

RUNES = "ᚠᚢᚦᚨ"          # one rune per bar, lit from the left
RUNES_ASCII = "IIII"
UNLIT = "·"

BOIL_OVER = 10           # heat at which Old Gurgle boils over
WARMS_EVERY = 3          # the fire is enthusiastic: +1 heat every 3 ticks
PAGES_PER_TICK = (0, 1, 2, 3, 5)   # by number of lit runes

# What the steam is doing, by heat (and what Old Gurgle says about it).
BANDS = (
    (0, 1, 0, "Cold. Not a wisp of steam.", "..."),
    (2, 3, 1, "A thin wisp of steam climbs the flue.", "Mm? Oh. Is it evening?"),
    (4, 4, 2, "A gentle steam.", "Warming up. Don't rush me."),
    (5, 5, 3, "A steady steam.", "Bloop. Bloop. Working on it."),
    (6, 7, 4, "A lovely rolling simmer.", "*hums* Ah, this is the stuff."),
    (8, 8, 3, "A rolling boil. A bit much.", "Bit warm in here, isn't it?"),
    (9, 9, 2, "FOAMING. The lid rattles.", "Ambrose. AMBROSE. Stir me."),
)
OVERFLOW_TEXT = ("Boiled over. The steam is on the floor, where it is no use to anybody.",
                 "BLORP. ...sorry.")


class Tower:
    """One evening in Quill Tower. Every move is deterministic: no dice."""

    def __init__(self, heat=5):
        self.heat = heat
        self.overflowed = False
        self.pages = 0
        self.ticks = 0
        self.reboots = 0
        self.boilovers = 0
        self.diary = []          # everything that happened, in words
        self._milestones = set()

    # ---- what you can see --------------------------------------------------
    @property
    def done(self):
        return self.pages >= PAGES

    @property
    def bars(self):
        if self.overflowed:
            return 0
        for lo, hi, bars, _, _ in BANDS:
            if lo <= self.heat <= hi:
                return bars
        return 0

    @property
    def connected(self):
        return self.bars > 0

    def steam(self):
        if self.overflowed:
            return OVERFLOW_TEXT[0]
        return next(b[3] for b in BANDS if b[0] <= self.heat <= b[1])

    def gurgle(self):
        """What Old Gurgle says right now."""
        if self.done:
            return "All downloaded. I'm going to have a little simmer to myself."
        if self.overflowed:
            return OVERFLOW_TEXT[1]
        return next(b[4] for b in BANDS if b[0] <= self.heat <= b[1])

    def runes(self, ascii_only=False):
        lit = RUNES_ASCII if ascii_only else RUNES
        unlit = "." if ascii_only else UNLIT
        return "".join(lit[i] if i < self.bars else unlit for i in range(4))

    def signal_line(self, ascii_only=False):
        word = "no signal" if not self.bars else f"{self.bars} of 4 runes"
        return f"{self.runes(ascii_only)}  {word}"

    def status(self, ascii_only=False):
        return (f"Signal {self.signal_line(ascii_only)} | heat {self.heat}/{BOIL_OVER} | "
                f"downloaded {min(self.pages, PAGES)}/{PAGES} pages")

    def art(self):
        """Old Gurgle in the basement, with as many plumes of steam as runes."""
        if self.overflowed:
            steam = ["            ", "            ", "            ", "            "]
        else:
            plumes = {0: "", 1: "(", 2: "( )", 3: "( ) (", 4: "( ) ( )"}[self.bars]
            steam = ["   " + ("  " * i if i % 2 else "") + plumes for i in range(self.bars)]
            steam = ["" for _ in range(4 - self.bars)] + steam[::-1]
        rim = "  .~~~~~~~~." if not self.overflowed else "  .~~BLORP~."
        body = [rim,
                " (          )",
                "  \\________/",
                "   ^^^^^^^^   <- the fire" if self.heat else "   ........   <- the fire (out)"]
        if self.overflowed:
            body.append("~~~~~~~~~~~~~~~~ (the floor)")
        return "\n".join(s.ljust(14) for s in steam) + "\n" + "\n".join(body)

    # ---- what you can do ---------------------------------------------------
    def _say(self, line):
        self.diary.append(line)
        return line

    def stoke(self):
        if self.done:
            return self._say("You leave the fire be. The download is finished.")
        if self.overflowed:
            return self._say("You stoke the fire under a puddle. The puddle is unmoved. "
                             "(Turn it off and on again.)")
        self.heat = min(self.heat + 2, BOIL_OVER)
        steam = f" {self.steam()}" if self.heat < BOIL_OVER else " Much too much."
        line = self._say(f"You stoke the fire. Heat {self.heat}.{steam}")
        self._check_boil()
        return line

    def stir(self):
        if self.done:
            return self._say("You give Old Gurgle a fond stir. It purrs, in a soupy way.")
        if self.overflowed:
            return self._say("You stir the puddle. It does not help. "
                             "(Turn it off and on again.)")
        if self.heat == 0:
            return self._say("You stir cold water. It is very calm about it.")
        self.heat -= 1
        return self._say(f"You stir with the Very Long Spoon. Heat {self.heat}. {self.steam()}")

    def reboot(self):
        """Turn it off and on again (the switch is on the far side of the fire)."""
        if self.done:
            return self._say("Old Gurgle is resting. Nobody reboots a resting cauldron.")
        was = self.overflowed
        self.reboots += 1
        self.overflowed = False
        self.heat = 4
        self._say(f"You run down {STAIRS} stairs with the Very Long Spoon (eleven feet, birch).")
        self._say("Reaching over the fire, you flick Old Gurgle OFF. Silence. "
                  "Then ON. A grumble, a bloop, a gentle steam.")
        if was:
            return self._say("Old Gurgle: \"Ah. Was I on the floor? I was on the floor.\" "
                             f"You climb {STAIRS} stairs back up.")
        return self._say("Old Gurgle: \"There was NOTHING wrong with me.\" "
                         f"You climb {STAIRS} stairs back up.")

    def wait(self):
        """A moment passes: the fire warms, the steam climbs, pages arrive."""
        return self.tick()

    def tick(self):
        if self.done:
            return None
        self.ticks += 1
        if not self.overflowed and self.ticks % WARMS_EVERY == 0:
            self.heat += 1
            self._check_boil()
        self.pages = min(PAGES, self.pages + PAGES_PER_TICK[self.bars])
        for mark, text in ((25, "A quarter of the Grimoire has arrived (the contents and a recipe for toast)."),
                           (50, "Half the Grimoire is here. Ambrose has already found a typo."),
                           (75, "Three quarters. The chapter on Wi-Fi is, of course, missing."),
                           (PAGES, "Downloaded! The whole Grimoire of Minor Conveniences. "
                                   "Ambrose looks up 'cauldron, boiling over, prevention of'. "
                                   "It says: stir.")):
            if self.pages >= mark and mark not in self._milestones:
                self._milestones.add(mark)
                self._say(text)
        return self.bars

    def _check_boil(self):
        if self.heat >= BOIL_OVER and not self.overflowed:
            self.overflowed = True
            self.boilovers += 1
            self._say("BLORP. Old Gurgle boils over. The runes go dark. "
                      "Upstairs, a page of the Grimoire stops halfway.")

    # ---- the ending ----------------------------------------------------------
    def ending(self):
        return ending_lines(self)


def question_lines():
    lines = ["The question Sir Bartholomew Wigglesworth III put to the human:",
             f"  {QUESTION}"]
    for i, (label, desc) in enumerate(ANSWERS):
        mark = "*" if i == CHOSEN else " "
        lines.append(f" {mark}{i + 1}. {label}: {desc}")
    lines.append(f"The human chose: {ANSWERS[CHOSEN][0].lower()}. "
                 "The other three answers are in the cupboard, sulking politely.")
    return lines


def ending_lines(tower):
    return (["THE END. The Grimoire is downloaded.",
             f"Boil-overs: {tower.boilovers}. Reboots (off and on again): {tower.reboots}. "
             f"Moments waited: {tower.ticks}.",
             ""] + question_lines())


def networks():
    return [f"* {NETWORK}  (yours; it is a cauldron)"] + [f"  {n}" for n in NEIGHBOURS]


ACTIONS = {"s": "stoke", "r": "stir", "b": "reboot", "w": "wait"}


def act(tower, key):
    """One key, as the app and --play both understand it (only w lets time pass)."""
    name = ACTIONS[key]
    before = tower.bars
    line = getattr(tower, name)()
    if tower.bars != before and not tower.overflowed and not tower.done:
        tower.diary.append(f"Old Gurgle: \"{tower.gurgle()}\" ({tower.signal_line()})")
    return line


# An evening, as Sir Bartholomew walked it: first he does it wrong...
OPENING = "wssww" + "r" + "b"


def sensible(tower):
    """...and then he does it the way the Grimoire says: stir when it rattles."""
    if tower.overflowed:
        return "b"
    if tower.heat >= 8:
        return "r"
    if tower.heat <= 4:
        return "s"
    return "w"


def walk_keys(limit=200):
    """The keys of the whole walked evening, opening and all."""
    tower, keys = Tower(), []
    for key in OPENING:
        act(tower, key)
        keys.append(key)
    while not tower.done and len(keys) < limit:
        key = sensible(tower)
        act(tower, key)
        keys.append(key)
    return "".join(keys)


def walk(ascii_only=False, out=print):
    tower = Tower()
    out(f"{WIZARD}, at the top of Quill Tower (walls three yards thick).")
    out(f"His router: {ROUTER}, a cauldron, {STAIRS} stairs down. The signal is the steam.")
    out("Networks nearby:")
    for n in networks():
        out("  " + n)
    out(f"Tonight he would like to download the {DOWNLOAD}.")
    out("")
    seen = 0
    for key in walk_keys():
        act(tower, key)
        for line in tower.diary[seen:]:
            out(f"[{ACTIONS[key]:>6}] {line}")
        seen = len(tower.diary)
        out(f"         {tower.status(ascii_only)}")
    out("")
    for line in tower.ending():
        out(line)
    return tower


def play(inp=sys.stdin, out=print, ascii_only=False):
    tower = Tower()
    out(f"{WIZARD}. Router: {ROUTER}, the cauldron. Download: {DOWNLOAD}.")
    out("Keys: s stoke, r stir, b reboot (off and on again), w wait, q leave. Then Enter.")
    out(tower.status(ascii_only))
    for raw in inp:
        key = raw.strip()[:1].lower()
        if key == "q":
            out("You leave the tower. Old Gurgle bloops goodbye.")
            return tower
        if key not in ACTIONS:
            out("s, r, b, w or q, please.")
            continue
        seen = len(tower.diary)
        act(tower, key)
        for line in tower.diary[seen:]:
            out(line)
        out(tower.gurgle() if not tower.done else "")
        out(tower.status(ascii_only))
        if tower.done:
            for line in tower.ending():
                out(line)
            return tower
    return tower


def main(argv):
    ascii_only = "--ascii" in argv
    if "--question" in argv:
        for line in question_lines():
            print(line)
    elif "--play" in argv:
        play(ascii_only=ascii_only)
    else:
        walk(ascii_only=ascii_only)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

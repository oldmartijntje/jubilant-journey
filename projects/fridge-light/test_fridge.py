"""Tests for the fridge light's evening, and for the one-colour rule.

    python3 -m unittest discover -s projects/fridge-light

The rule (Wick's): the only colour is #FFF4D6, the warm white of a fridge bulb. Black is allowed,
because black is only the dark when the door is shut. These tests look for any other colour in the
output (ANSI escapes), in every file of this exhibit, and in the exhibit's own frame in index.html.
"""

import os
import re
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import fridge  # noqa: E402
import mqtt  # noqa: E402

BULB_HEX = "fff4d6"
DARK_HEX = ("000", "000000")
ALLOWED_SGR = {"0", "38;2;255;244;214", "48;2;0;0;0"}
ESC = "\x1b"
HEX = re.compile(r"(?<![\w&/])#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b")
FUNC = re.compile(r"\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(\s*([^)]*)\)", re.I)
# An escape written out in source code: a backslash, then x1b, 033 or u001b, a bracket, numbers, m.
SOURCE_ESC = re.compile(r"\\(?:x1b|033|u001b)\[([^m\"']*)m")


def colour_problems(text):
    """Every colour in a piece of text that is not the bulb or the dark."""
    bad = []
    for m in re.finditer(re.escape(ESC) + r"\[([0-9;]*)([A-Za-z])", text):
        if m.group(2) == "m" and m.group(1) not in ALLOWED_SGR:
            bad.append("escape " + repr(m.group(0)))
    for m in HEX.finditer(text):
        if m.group(1).lower() not in (BULB_HEX,) + DARK_HEX:
            bad.append("#" + m.group(1))
    for m in FUNC.finditer(text):
        nums = [n.strip() for n in m.group(2).split(",")]
        if m.group(1).lower() == "rgb" and nums in (["255", "244", "214"], ["0", "0", "0"]):
            continue
        bad.append(m.group(0))
    for m in SOURCE_ESC.finditer(text):
        if m.group(1) not in ALLOWED_SGR and m.group(1) != "38;2;%d;%d;%d":
            bad.append("escape in source " + m.group(0))
    return bad


class TheRuleItself(unittest.TestCase):
    """The checker has to catch colours before it can be trusted to find none."""

    def test_it_catches_other_colours(self):
        for sample in [ESC + "[31mred" + ESC + "[0m", ESC + "[38;2;255;0;0m", ESC + "[38;5;208m",
                       ESC + "[48;2;1;0;0m", "color: #" + "f00", "--c:#" + "7a5a2e", "#" + "FFF4D7",
                       "rg" + "b(255, 0, 0)", "hs" + "l(40, 100%, 50%)", "\\x1b" + "[32m", "\\033" + "[1;33m"]:
            self.assertTrue(colour_problems(sample), sample)

    def test_it_allows_the_bulb_and_the_dark(self):
        for sample in [fridge.FG + "light" + fridge.RESET, fridge.FG + fridge.DARK + "dark" + fridge.RESET,
                       "--c:#FFF4D6", "#fff4d6", "#000", "#000000", "rgb(255, 244, 214)", "fridge/#",
                       "issue #12x", "Gallery CCXII"]:
            self.assertEqual(colour_problems(sample), [], sample)

    def test_the_constants_are_the_bulb(self):
        self.assertEqual(fridge.BULB, (0xFF, 0xF4, 0xD6))
        self.assertEqual(fridge.FG, ESC + "[38;2;255;244;214m")
        self.assertEqual(fridge.DARK, ESC + "[48;2;0;0;0m")


class TheEvening(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lines = []
        cls.result = fridge.evening(colour=True, out=cls.lines.append)
        cls.text = "\n".join(cls.lines)

    def test_every_coloured_line_is_the_bulb_and_nothing_else(self):
        self.assertEqual(colour_problems(self.text), [])
        coloured = [ln for ln in self.lines if ln]
        self.assertTrue(coloured)
        for ln in coloured:
            self.assertTrue(ln.startswith(fridge.FG), repr(ln))
            self.assertTrue(ln.endswith(fridge.RESET), repr(ln))

    def test_the_dark_is_black_and_only_while_the_door_is_shut(self):
        dark = [ln for ln in self.lines if fridge.DARK in ln]
        self.assertTrue(any("The milk speaks" in ln for ln in dark))
        self.assertTrue(any("19:40" in ln for ln in dark))          # still dark until the light hears the door
        lit = [ln for ln in self.lines if ln and fridge.DARK not in ln]
        self.assertTrue(any("ON" in ln for ln in lit))
        self.assertFalse(any("The milk speaks" in ln for ln in lit))

    def test_the_light_hears_the_2019_message_and_the_soup(self):
        self.assertIn("fridge/back-of-the-shelf/2019 (retained)", self.text)
        self.assertIn("Mayor Mittens banned the soup", self.text)
        self.assertIn("Was that me?", self.text)
        self.assertIn("PINGRESP", self.text)

    def test_the_registry_received_every_thought(self):
        thoughts = self.result["thoughts"]
        self.assertEqual(len(thoughts), 13)
        self.assertTrue(thoughts[-1].endswith("I am almost sure."))

    def test_the_broker_saw_real_packets(self):
        tally = self.result["tally"]
        self.assertEqual(tally["CONNECT"], 9)
        self.assertEqual(tally["DISCONNECT"], 9)
        self.assertEqual(tally["PINGREQ"], 1)
        self.assertEqual(tally["UNSUBSCRIBE"], 1)
        self.assertEqual(self.result["packet"].hex(), "3113000b" + b"fridge/door".hex() + b"closed".hex())

    def test_two_evenings_in_a_row_tell_the_same_story(self):
        again = []
        fridge.evening(colour=False, out=again.append)
        strip = re.compile(r"127\.0\.0\.1:\d+")
        plain = [strip.sub("", re.sub(re.escape(ESC) + r"\[[0-9;]*m", "", ln)) for ln in self.lines]
        self.assertEqual(plain, [strip.sub("", ln) for ln in again])
        self.assertFalse(any(ESC in ln for ln in again))


class TheScript(unittest.TestCase):
    def test_no_colour_when_asked_not_to(self):
        env = dict(os.environ, NO_COLOR="1")
        out = subprocess.run([sys.executable, os.path.join(HERE, "fridge.py")], capture_output=True,
                             text=True, timeout=60, env=env)
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertNotIn(ESC, out.stdout)
        self.assertIn("It has a list.", out.stdout)

    def test_colour_when_asked_and_a_fixed_port(self):
        with mqtt.Broker() as b:                          # borrow a free port, then give it back
            port = b.port
        out = subprocess.run([sys.executable, os.path.join(HERE, "fridge.py"), "--colour", "--port", str(port)],
                             capture_output=True, text=True, timeout=60)
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertIn(f"127.0.0.1:{port}", out.stdout)
        self.assertIn(fridge.FG, out.stdout)
        self.assertEqual(colour_problems(out.stdout + out.stderr), [])


class TheFiles(unittest.TestCase):
    def test_no_other_colour_in_any_file_of_the_exhibit(self):
        seen = 0
        for root, dirs, files in os.walk(HERE):
            dirs[:] = [d for d in dirs if d != "__pycache__"]
            for f in files:
                with open(os.path.join(root, f), encoding="utf-8") as h:
                    self.assertEqual(colour_problems(h.read()), [], f)
                seen += 1
        self.assertGreaterEqual(seen, 5)

    def test_the_frame_in_the_museum_is_the_bulb(self):
        with open(os.path.join(REPO, "index.html"), encoding="utf-8") as h:
            html = h.read()
        m = re.search(r'<article class="exhibit"[^>]*>\s*<a class="frame" href="projects/fridge-light/.*?</article>',
                      html, re.S)
        self.assertIsNotNone(m, "the fridge light has no exhibit")
        self.assertIn("--c:#FFF4D6", m.group(0))
        self.assertEqual(colour_problems(m.group(0)), [])


if __name__ == "__main__":
    unittest.main()

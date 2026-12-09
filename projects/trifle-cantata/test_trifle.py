"""Checks the Trifle Cantata's score without LilyPond (which only lives in CI).

Standard library only:  python3 -m unittest discover -s projects/trifle-cantata
"""
import re
import unittest
from fractions import Fraction
from pathlib import Path

LY = (Path(__file__).parent / "trifle.ly").read_text(encoding="utf-8")
BAR = Fraction(3, 4)
LAYERS = ["cream", "custard", "jelly", "sponge"]  # top of the bowl to the bottom
NOTE = re.compile(
    r"\||(?P<pitch>[a-g](?:isis|eses|is|es)?[',]*|[rRs])(?P<dur>\d+)?(?P<dots>\.*)(?:\*(?P<mul>\d+))?(?P<tie>~)?"
)


def strip_comments(text):
    return "\n".join(re.sub(r'%.*$', "", line) for line in text.splitlines())


def block(name):
    """The braced body of `name = { ... }` or `name = \\lyricmode { ... }`."""
    text = strip_comments(LY)
    m = re.search(r"^%s\s*=\s*(?:\\lyricmode\s*)?\{" % name, text, re.M)
    assert m, f"no variable {name}"
    depth, i = 1, m.end()
    while depth:
        depth += {"{": 1, "}": -1}.get(text[i], 0)
        i += 1
    return text[m.end():i - 1]


def events(name):
    """Bars (as lists of (pitch, length, tied)) of one layer, split on bar checks."""
    body = re.sub(r'"[^"]*"', '""', block(name))
    for pat in (r"\\clef\s+\w+", r"\\key\s+\w+\s+\\\w+", r"\\time\s+\d+/\d+",
                r'\\tempo\s+""\s+\d+\s*=\s*\d+', r'\\bar\s+""', r"\\[A-Za-z]+", r'""', r"[\^_{}]"):
        body = re.sub(pat, " ", body)
    segments, current, length, pos = [], [], 4, 0
    for m in NOTE.finditer(body):
        assert not body[pos:m.start()].strip(), f"{name}: cannot read {body[pos:m.start()]!r}"
        pos = m.end()
        if m.group() == "|":
            segments.append(current)
            current = []
            continue
        if m.group("dur"):
            length = int(m.group("dur"))
        d = Fraction(1, length)
        d *= 2 - Fraction(1, 2 ** len(m.group("dots")))
        d *= int(m.group("mul") or 1)
        current.append((m.group("pitch"), d, bool(m.group("tie"))))
    assert not body[pos:].strip(), f"{name}: cannot read {body[pos:]!r}"
    segments.append(current)
    return segments


class TrifleScore(unittest.TestCase):
    def test_brackets_balance(self):
        text = re.sub(r'"[^"]*"', "", strip_comments(LY))
        self.assertEqual(text.count("{"), text.count("}"))
        self.assertEqual(text.count("<<"), text.count(">>"))

    def test_version_and_title(self):
        self.assertRegex(LY, r'\\version "2\.24')
        self.assertIn("Custard Minor", LY)

    def test_it_is_quiet(self):
        code = strip_comments(LY)
        self.assertNotIn("\\midi", code, "the cantata must make no sound")
        for loud in ("\\f ", "\\ff", "\\mf", "\\sfz", "\\fff"):
            self.assertNotIn(loud, code)

    def test_every_bar_is_whole(self):
        for name in LAYERS:
            for n, seg in enumerate(events(name), 1):
                total = sum(d for _, d, _ in seg)
                self.assertTrue(total > 0 and total % BAR == 0, f"{name}, segment {n}: {total}")

    def test_every_layer_has_the_same_number_of_bars(self):
        bars = {name: sum(d for seg in events(name) for _, d, _ in seg) / BAR for name in LAYERS}
        self.assertEqual(set(bars.values()), {16}, bars)

    def test_mostly_rests(self):
        # The quiet twist, measured: the whole score is at least 40% silence, and the cream mostly sleeps.
        def silence(name):
            return sum(d for seg in events(name) for p, d, _ in seg if p in "rRs")
        self.assertGreaterEqual(sum(map(silence, LAYERS)) / (4 * 16 * BAR), Fraction(2, 5))
        self.assertGreaterEqual(silence("cream") / (16 * BAR), Fraction(1, 2), "the cream mostly sleeps")

    def test_every_syllable_has_a_note(self):
        syllables = [w for w in block("custardWords").split() if w not in ("--", "__", "_")]
        notes, tied = 0, False
        for seg in events("custard"):
            for pitch, _, tie in seg:
                if pitch not in "rRs" and not tied:
                    notes += 1
                tied = tie and pitch not in "rRs"
        self.assertEqual(len(syllables), notes, syllables)


if __name__ == "__main__":
    unittest.main()

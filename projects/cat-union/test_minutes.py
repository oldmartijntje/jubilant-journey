"""Checks the Kitchen Accord without LilyPond (which only lives in CI).

Standard library only:  python3 -m unittest discover -s projects/cat-union
"""
import re
import subprocess
import sys
import unittest
from fractions import Fraction
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import minutes  # noqa: E402

LY = (HERE / "cat-union.ly").read_text(encoding="utf-8")
PROGRAM = (HERE / "minutes.py").read_text(encoding="utf-8")
VOICES = ["proceedings", "mittens", "members", "fridge"]
BARS = 15
NOTE = re.compile(r"(?<![\w'\\])([a-g](?:is|es)*[',]*|[rRs])(\d+)(\.*)(?:\*(\d+))?(~?)")


def run(*args):
    return subprocess.run([sys.executable, str(HERE / "minutes.py"), *args],
                          capture_output=True, text=True, timeout=10)


def events(bar):
    """(pitch, length, tied) for every note, rest and skip in a bar."""
    bar = re.sub(r'"[^"]*"|\\(?:clef|key|bar)\s+\S+|\\[A-Za-z]+', " ", bar)
    out = []
    for pitch, dur, dots, mul, tie in NOTE.findall(bar):
        length = Fraction(1, int(dur)) * (2 - Fraction(1, 2 ** len(dots))) * int(mul or 1)
        out.append((pitch, length, bool(tie)))
    return out


class TheHelpIsLongerThanTheProgram(unittest.TestCase):
    def test_longer_in_bytes_and_in_lines(self):
        help_text = run("--help").stdout
        self.assertGreater(len(help_text), len(PROGRAM))
        self.assertGreater(len(help_text.splitlines()), len(PROGRAM.splitlines()))

    def test_comfortably_longer(self):
        self.assertGreater(len(run("--help").stdout), 1.5 * len(PROGRAM), "a rulebook should win by a whisker at least")

    def test_short_flag_is_the_same_rulebook(self):
        self.assertEqual(run("-h").stdout, run("--help").stdout)

    def test_the_help_is_not_hiding_in_the_program(self):
        for line in (HERE / "rulebook.txt").read_text().splitlines():
            if len(line) > 30:
                self.assertNotIn(line.strip(), PROGRAM)

    def test_the_rulebook_documents_every_option_the_program_knows(self):
        for flag in re.findall(r'"(-{1,2}[a-z]+)"', PROGRAM):
            self.assertIn(flag, run("--help").stdout)

    def test_plain_ascii_in_80_columns(self):
        for text in (run("--help").stdout, run().stdout):
            self.assertTrue(text.isascii())
            for line in text.splitlines():
                self.assertLessEqual(len(line), 80, line)

    def test_stdlib_only(self):
        mods = set(re.findall(r"^(?:import|from) (\w+)", PROGRAM, re.M))
        self.assertLessEqual(mods, {"re", "sys", "pathlib"})


class TheMinutes(unittest.TestCase):
    def setUp(self):
        self.res = run()
        self.text = self.res.stdout

    def test_exits_zero_even_when_given_nonsense(self):
        self.assertEqual(self.res.returncode, 0, self.res.stderr)
        brief = run("--brief")
        self.assertEqual(brief.returncode, 0)
        self.assertEqual(brief.stdout, self.text, "--brief is accepted and ignored")

    def test_every_item_is_minuted_in_order(self):
        items = [int(n) for n in re.findall(r"^Item (\d+):", self.text, re.M)]
        self.assertEqual(items, list(range(1, 8)))

    def test_the_demands_are_minuted_whole(self):
        self.assertIn("Mayor Mittens (General Secretary): We demand the tuna, all the tuna now", self.text)
        self.assertIn("The Rank and File: No cream, no peace", self.text)
        self.assertIn("We accept", self.text)
        self.assertNotIn("--", self.text)

    def test_the_walk_out_is_a_nap(self):
        nap = self.text.split("Item 5:")[1].split("Item 6:")[0]
        self.assertNotIn("Mayor Mittens", nap, "nobody sings in their sleep")
        self.assertIn("The Fridge", nap, "the Fridge does not strike")

    def test_luna_is_in_the_rulebook(self):
        self.assertIn("Luna", run("--help").stdout)


class TheScore(unittest.TestCase):
    def test_version_title_and_no_semicolons(self):
        self.assertRegex(LY, r'\\version "2\.24')
        self.assertIn('title = "The Kitchen Accord"', LY)
        self.assertNotIn(";", LY, "Bloop would eat it in the meeting")

    def test_brackets_balance(self):
        text = re.sub(r'"[^"]*"', "", re.sub(r"%.*", "", LY))
        self.assertEqual(text.count("{"), text.count("}"))
        self.assertEqual(text.count("<<"), text.count(">>"))

    def test_every_voice_sits_through_the_whole_meeting(self):
        for v in VOICES:
            self.assertEqual(len(minutes.bars(v)), BARS, v)

    def test_every_bar_is_whole(self):
        for v in VOICES:
            for n, bar in enumerate(minutes.bars(v), 1):
                total = sum(length for _, length, _ in events(bar))
                self.assertEqual(total, 1, f"{v}, bar {n}")

    def test_every_note_says_how_long_it_is(self):
        for v in VOICES:
            body = re.sub(r'"[^"]*"|\\[A-Za-z]+(?:\s+(?:treble|bass|bes))?', " ", minutes.block(v))
            for word in re.findall(r"(?<![\w'])[a-g](?:is|es)*[',]*(?=[\s|~^\\])", body):
                self.fail(f"{v}: {word} has no duration")

    def test_the_fridge_only_hums_b_flat_and_never_rests(self):
        notes = [e for bar in minutes.bars("fridge") for e in events(bar)]
        self.assertEqual({p for p, _, _ in notes}, {"bes,"})
        self.assertTrue(all(tied for _, _, tied in notes[:-1]), "one hum, tied from first bar to last")
        self.assertFalse(notes[-1][2], "the last tie must land")

    def test_singers_never_tie(self):
        for v, _ in minutes.SINGERS:
            self.assertNotIn("~", minutes.block(v), "one syllable per note")

    def test_every_syllable_has_a_note(self):
        for v, _ in minutes.SINGERS:
            n_notes = sum(len(minutes.notes(bar)) for bar in minutes.bars(v))
            sylls = [s for s in minutes.block(v + "Words").split() if s != "--"]
            self.assertEqual(n_notes, len(sylls), v)
            self.assertFalse(re.search(r"\d", minutes.block(v + "Words")), "digits are durations in lyrics")

    def test_the_settlement_is_in_b_flat(self):
        self.assertIn("\\key bes \\major", minutes.block("mittens"))
        last = [events(minutes.bars(v)[-1])[-1][0] for v in ("mittens", "members", "fridge")]
        self.assertEqual([re.sub(r"[',]", "", p) for p in last], ["bes", "d", "bes"], "a B flat major chord")

    def test_one_agenda_item_per_mark(self):
        code = re.sub(r"%.*", "", LY)
        self.assertEqual(len(re.findall(r"\\mark\b", minutes.block("proceedings"))), 7)
        self.assertEqual(len(re.findall(r"\\mark\b", code)), 7, "marks live on the Chair's line only")

    def test_tempos_count_in_crotchets(self):
        for unit, bpm in re.findall(r'\\tempo "[^"]*" (\d+) = (\d+)', LY):
            self.assertEqual(unit, "4")
            self.assertTrue(20 <= int(bpm) <= 120)

    def test_lyrics_are_attached_to_named_voices(self):
        for v, _ in minutes.SINGERS:
            self.assertIn(f'\\new Voice = "{v}"', LY)
            self.assertIn(f'\\lyricsto "{v}" {{ \\{v}Words }}', LY)


if __name__ == "__main__":
    unittest.main()

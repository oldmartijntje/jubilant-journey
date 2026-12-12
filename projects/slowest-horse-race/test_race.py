"""Checks the Slow Stakes without LilyPond (which only lives in CI).

Standard library only:  python3 -m unittest discover -s projects/slowest-horse-race
"""
import re
import sys
import unittest
from fractions import Fraction
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import race  # noqa: E402

LY = (HERE / "slow-stakes.ly").read_text(encoding="utf-8")
CODE = race.strip_comments(LY)
RACE = race.load()
HORSES = [var for var, _ in race.HORSES]
COLOUR_WORDS = ("color", "colour", "rgb", "x11", "with-color", "#(rgb", "red", "green", "blue")


def grey(hex_colour):
    r, g, b = (int(hex_colour[i:i + 2], 16) for i in (1, 3, 5))
    return r == g == b


class BlackAndWhite(unittest.TestCase):
    def test_no_colour_in_the_score(self):
        for word in COLOUR_WORDS:
            self.assertNotRegex(CODE.lower(), r"\b%s\b" % re.escape(word), f"colour in the score: {word}")

    def test_no_colour_in_the_readme(self):
        readme = (HERE / "README.md").read_text(encoding="utf-8")
        self.assertTrue(readme.isascii(), "the README art is plain ASCII: no emoji, no colour")
        self.assertNotIn("<span", readme)
        self.assertNotRegex(readme, r"#[0-9a-fA-F]{6}\b")

    def test_the_plaque_frame_is_grey(self):
        index = (HERE / ".." / ".." / "index.html").read_text(encoding="utf-8")
        m = re.search(r'href="projects/slowest-horse-race/README\.md" style="--c:(#[0-9a-fA-F]{6})"', index)
        self.assertIsNotNone(m, "no exhibit upstairs")
        self.assertTrue(grey(m.group(1)), f"{m.group(1)} is not a grey")


class TheScore(unittest.TestCase):
    def test_brackets_balance(self):
        text = re.sub(r'"[^"]*"', "", CODE)
        self.assertEqual(text.count("{"), text.count("}"))
        self.assertEqual(text.count("<<"), text.count(">>"))

    def test_version_and_title(self):
        self.assertRegex(LY, r'\\version "2\.24')
        self.assertIn('title = "The Slow Stakes"', LY)

    def test_no_semicolons(self):
        self.assertNotIn(";", LY, "Bloop got here first")

    def test_every_horse_runs_the_whole_course(self):
        course = len(RACE["commentary"])
        self.assertEqual(course, 24)
        for var in HORSES:
            self.assertEqual(len(RACE[var]), course, var)

    def test_every_bar_is_whole(self):
        text = race.strip_comments(LY)
        for var in ["commentary"] + HORSES:
            for n, seg in enumerate(race.walk(race.block(text, var)), 1):
                bars = seg["length"] / race.BAR
                self.assertTrue(bars >= 1 and bars.denominator == 1, f"{var}, segment {n}: {seg['length']}")

    def test_it_only_ever_gets_slower(self):
        bpms = [b for bar in RACE["commentary"] for _, b in bar["tempos"] if b]
        self.assertGreaterEqual(len(bpms), 5)
        self.assertEqual(bpms, sorted(bpms, reverse=True))
        self.assertEqual(len(set(bpms)), len(bpms), "every marking is slower than the last")
        self.assertLessEqual(bpms[0], 40, "Larghissimo means it")

    def test_the_midi_can_go_that_slow(self):
        # A MIDI tempo is 24 bits of microseconds per crotchet: no slower than about 3.6 a minute.
        for bar in RACE["commentary"]:
            for _, b in bar["tempos"]:
                if b:
                    self.assertLess(60_000_000 // b, 2 ** 24)

    def test_a_horse_stops_to_eat_a_hedge(self):
        bars = RACE["harry"]
        start = next(n for n, bar in enumerate(bars) if any("hedge" in t for t in bar["texts"]))
        resting = 0
        for bar in bars[start:]:
            if any(p not in "rR" for p, *_ in bar["notes"]):
                break
            resting += 1
        self.assertGreaterEqual(resting, 6, "a proper long rest")

    def test_the_goose_bar(self):
        n = next(i for i, bar in enumerate(RACE["commentary"]) if any("Gerald" in m for m in bar["marks"]))
        for var in HORSES:
            if var == "glacier":
                continue  # the goose gives way to Glacier
            pitches = {p for p, *_ in RACE[var][n]["notes"]}
            self.assertTrue(pitches <= {"r", "R"}, f"{var} did not stop for the goose")

    def test_glacier_never_moves(self):
        notes = [note for bar in RACE["glacier"] for note in bar["notes"]]
        self.assertEqual({p for p, *_ in notes}, {"g'"})
        self.assertTrue(all(tied for _, _, tied, _ in notes[:-1]))

    def test_the_photo_finish_takes_three_bars(self):
        bars = RACE["commentary"]
        n = next(i for i, bar in enumerate(bars) if any("Photo finish" in m for m in bar["marks"]))
        self.assertEqual(len(bars) - n, 3)
        for var in HORSES:
            last = RACE[var][-1]["notes"][-1]
            self.assertTrue(last[3], f"{var} has no fermata over the finish line")

    def test_it_fits_on_the_page(self):
        # CI's first engraving warned "compressing over-full page": smaller staves,
        # and the stewards' notice goes over the page.
        self.assertIn("#(set-global-staff-size 16)", CODE)
        self.assertLess(CODE.index("\\midi"), CODE.index("\\pageBreak"), "the notice starts a new page")

    def test_the_race_ends_with_a_final_barline(self):
        self.assertIn('\\bar "|."', CODE)

    def test_residents(self):
        for who in ("Bloop", "Baron Gerald", "Mayor Mittens"):
            self.assertIn(who, CODE)
        self.assertEqual(CODE.count("Baron Gerald"), 2, "Gerald: in the commentary, and on the notice")


class TheCommentary(unittest.TestCase):
    def test_the_stopwatch(self):
        times = race.stopwatch(RACE["commentary"])
        self.assertEqual(times[0], 0)
        self.assertEqual(times[4], Fraction(4 * 4 * 60, 30))
        self.assertEqual(race.clock(times[-1]), "6:25")

    def test_reading_the_race(self):
        text = "\n".join(race.commentary_lines(RACE))
        self.assertIn("Bar 1, at 0:00:", text)
        self.assertIn("Larghissimo (crotchet = 30).", text)
        self.assertIn("Hedgerow Harry: stops to eat a hedge.", text)
        self.assertIn("First: Glacier", text)
        self.assertNotIn("..", text)
        self.assertNotIn("\x1b", text, "black and white: no terminal colours")

    def test_the_tokenizer_refuses_what_it_cannot_read(self):
        with self.assertRaises(ValueError):
            list(race.tokenize("c'4 $ d'4"))


if __name__ == "__main__":
    unittest.main()

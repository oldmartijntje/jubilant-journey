"""Tests for Seven Down, the clue that refuses to be solved.

    python3 -m unittest projects/stubborn-clue/test_clue.py

Standard library only. Every test feeds scripted guesses to the awk script
and reads what it says back. Same guesses, same sulk.
"""

import os
import re
import shutil
import subprocess
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
CLUE = os.path.join(HERE, "clue.awk")
SESSION = os.path.join(HERE, "session.txt")
ANSWERS = "ESCAPE DODGER HIDDEN BOLTED ABSENT ELUDED AVOIDS WANDER".split()


def play(guesses, *flags, awk="awk"):
    """Feed guesses (a list of lines) on stdin; return what Seven Down says."""
    text = "".join(g + "\n" for g in guesses)
    out = subprocess.run([awk, *flags, "-f", CLUE], input=text,
                         capture_output=True, text=True, timeout=10)
    if out.returncode != 0:
        raise AssertionError(out.stderr)
    return out.stdout


def pattern_line(out):
    """The last pattern drawn beside the column, e.g. '_ _ D _ _ R'."""
    found = re.findall(r"^    \[.\]   ((?:[A-Z_] ){5}[A-Z_])$", out, re.M)
    return found[-1]


class TheClueSulks(unittest.TestCase):

    def test_counts_letters(self):
        out = play(["GOOSE"])
        self.assertIn("GOOSE is 5 letters. Seven Down is (6). It counted.",
                      out)
        self.assertIn("does not do extensions", play(["GREYLAG"]))
        self.assertIn("Numbers are for the Down part", play(["1234"]))

    def test_temperature(self):
        self.assertIn("Cold. Seven Down has never heard of BUTTER.",
                      play(["butter"]))
        self.assertIn("Chilly.", play(["EXXXXX"]))
        self.assertIn("Warm-ish.", play(["ESXXXX"]))
        self.assertIn("Warm. Three letters right.", play(["ESCORT"]))

    def test_getting_close_files_an_objection_and_moves_the_answer(self):
        out = play(["ESCAPX", "ESCAPE"])
        self.assertIn("Hot. 5 letters right.", out)
        self.assertIn("OBJECTION No. 1:", out)
        self.assertIn("quietly become a different word", out)
        # ESCAPE is no longer the answer, so it is merely cold now.
        self.assertNotIn("That is correct.", out)
        self.assertIn("Seven Down used to be ESCAPE. It has moved on", out)

    def test_it_cannot_be_solved(self):
        # Guess every answer it could ever be, three times round.
        out = play(ANSWERS * 3)
        self.assertGreater(out.count("That is correct."), 0)
        self.assertEqual(out.count("That is correct."),
                         out.count("it WAS correct"))
        self.assertIn("remains unsolved, as is right and proper", out)
        self.assertIn("consults its solicitor", out)

    def test_the_pattern_shifts(self):
        out = play(["HINT", "HINT"])
        self.assertEqual(pattern_line(out), "_ _ C _ _ E")
        out = play(["HINT", "HINT", "ESCAPE", "PATTERN"])
        self.assertIn("The pattern has shifted", out)
        self.assertEqual(pattern_line(out), "_ _ D _ _ R")

    def test_hints_run_out(self):
        out = play(["HINT"] * 4)
        self.assertIn("The rest is private.", out)
        self.assertEqual(pattern_line(out), "E _ C _ _ E")

    def test_refuses_to_reveal_and_has_a_solicitor(self):
        out = play(["GIVE UP", "SOLICITOR", "solicitor"])
        self.assertIn("declines to be revealed", out)
        self.assertIn("Quill, Quill & Blot", out)
        self.assertIn("WITHOUT PREJUDICE", out)
        self.assertIn("Solicitor consulted:  2 times", out)

    def test_quit_still_says_goodbye(self):
        out = play(["QUIT", "ESCAPE"])
        self.assertIn("Guesses received:     0", out)
        self.assertIn("Lost Property Crossword (Gallery CXLIII)", out)

    def test_live_mode_prompts(self):
        self.assertIn("Your guess: ", play(["GOOSE"], "-v", "live=1"))
        self.assertNotIn("Your guess", play(["GOOSE"]))

    def test_demo_session_is_deterministic(self):
        def run():
            return subprocess.run(["awk", "-v", "echo=1", "-f", CLUE, SESSION],
                                  capture_output=True, text=True,
                                  timeout=10).stdout
        first = run()
        self.assertEqual(first, run())
        self.assertIn("> BISQUE", first)
        self.assertIn("Times nearly solved:  2", first)

    @unittest.skipUnless(shutil.which("gawk"), "gawk not installed")
    def test_posix_awk_is_enough(self):
        with open(SESSION) as f:
            guesses = f.read().splitlines()
        self.assertEqual(play(guesses, "--posix", awk="gawk"), play(guesses))


class ExactlyOneSoup(unittest.TestCase):

    def test_one_joke_in_the_source(self):
        with open(CLUE) as f:
            self.assertEqual(len(re.findall("soup", f.read(), re.I)), 1)

    def test_one_joke_per_session_however_often_you_ask(self):
        out = play(["BISQUE", "BROTH", "soup", "GAZPACHO", "CONSOMME"])
        self.assertEqual(len(re.findall("soup", out, re.I)), 1)
        self.assertEqual(out.count("stock answer"), 1)
        self.assertEqual(out.count("has made its one joke"), 4)

    def test_no_joke_unless_asked(self):
        self.assertNotIn("stock answer", play(ANSWERS))


class EightyColumns(unittest.TestCase):

    def test_source(self):
        for name in ("clue.awk", "test_clue.py", "session.txt"):
            with open(os.path.join(HERE, name)) as f:
                for n, line in enumerate(f, 1):
                    self.assertLessEqual(len(line.rstrip("\n")), 80,
                                         f"{name}:{n}")

    def test_output(self):
        with open(SESSION) as f:
            guesses = f.read().splitlines()
        for out in (play(guesses), play(ANSWERS * 2 + ["HELP", "x" * 70])):
            for line in out.splitlines():
                self.assertLessEqual(len(line), 80, line)
                self.assertEqual(line, line.rstrip(), repr(line))


if __name__ == "__main__":
    unittest.main()

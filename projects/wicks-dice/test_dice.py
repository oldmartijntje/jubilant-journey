import contextlib, io, sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import dice

USED = dice.ROLL.with_name("used-subjects.txt")


def run(*args):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        dice.main(list(args))
    return out.getvalue()


class Dice(unittest.TestCase):
    def test_a_roll_has_a_medium_a_subject_and_a_twist(self):
        out = run("--seed", "7")
        for word in ("MEDIUM", "SUBJECT", "TWIST"):
            self.assertIn(word, out)

    def test_the_same_seed_rolls_the_same(self):
        self.assertEqual(run("3", "--seed", "11"), run("3", "--seed", "11"))

    def test_five_rolls_never_repeat_a_medium(self):
        media = [l for l in run("5", "--seed", "3").splitlines() if "MEDIUM" in l]
        self.assertEqual(len(media), 5)
        self.assertEqual(len(set(media)), 5)

    def test_visitors_never_use_up_a_subject(self):
        before = USED.read_bytes()
        out = run("2", "--keep", "--seed", "5")
        self.assertIn("Only Wick keeps subjects", out)
        self.assertEqual(USED.read_bytes(), before)

    def test_the_table_shows_the_odds(self):
        self.assertIn("%", run("--table"))

    def test_help(self):
        self.assertIn("Gallery CXCII", run("--help"))


if __name__ == "__main__":
    unittest.main()

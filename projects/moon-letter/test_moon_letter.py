"""Tests for the Moon's Letter of Complaint.  python3 -m unittest discover -s projects/moon-letter

A tidy moth checks: the same hashes every build, a crescent in the graph, the letter in order,
no colour anywhere, the post room's manners, and (most of all) that the museum's own
repository is exactly as it was before the Moon came round.
"""

import os
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
import moon  # noqa: E402

# Pinned once, by hand, on the night it was written. Fixed authors, fixed dates, fixed words.
MAIN = "0eeee11ab123675aaf29c59d841271e5526fd71c"
ESC = "\x1b"


def museum(*args):
    """Read-only peeks at the museum's own git, with nothing from the environment leaking in."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    return subprocess.run(["git", "-C", REPO, *args], capture_output=True, text=True, env=env).stdout


def snapshot():
    hooks = os.path.join(museum("rev-parse", "--absolute-git-dir").strip(), "hooks")
    return {
        "HEAD": museum("rev-parse", "HEAD"),
        "branch": museum("symbolic-ref", "-q", "HEAD"),
        "refs": museum("for-each-ref", "--format=%(objectname) %(refname)"),
        "config": museum("config", "--local", "--list"),
        "hooks": sorted(os.listdir(hooks)) if os.path.isdir(hooks) else [],
        "staged": museum("diff", "--cached", "--name-only"),
    }


class MoonLetter(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.before = snapshot()
        cls.repo = moon.build()
        cls.again = moon.build()

    @classmethod
    def tearDownClass(cls):
        moon.cleanup(cls.repo)
        moon.cleanup(cls.again)

    def test_museum_untouched(self):
        self.assertEqual(snapshot(), self.before)

    def test_throwaway_is_elsewhere(self):
        self.assertFalse(self.repo.path.startswith(REPO + os.sep))
        self.assertTrue(os.path.isfile(os.path.join(self.repo.git_dir, moon.MARKER)))

    def test_reproducible(self):
        self.assertEqual(self.repo.hashes(), self.again.hashes())
        self.assertIn(f"{MAIN} main", self.repo.hashes())

    def test_letter_in_order(self):
        self.assertEqual(self.repo.letter().splitlines(), moon.LETTER)
        self.assertEqual(moon.LETTER[0], "Dear Sir or Madam,")
        self.assertIn("The Moon (waxing, but not happy about it)", moon.LETTER)

    def test_signed_while_waxing(self):
        i = moon.LETTER.index("The Moon (waxing, but not happy about it)")
        self.assertTrue(moon.phase(moon.START + moon.STEP * i).startswith("waxing"))
        self.assertEqual(moon.phase(moon.START), "full")

    def test_letter_txt_is_whole_on_the_last_branch(self):
        text = self.repo.git("show", "unresolved/moths:letter.txt")
        self.assertEqual(text.splitlines(), moon.LETTER)

    def test_grievances_left_open(self):
        for branch in moon.GRIEVANCES:
            merged = self.repo.git("branch", "--merged", "main", "--list", branch)
            self.assertEqual(merged.strip(), "", branch)
        for draft in moon.DRAFTS:
            self.assertIn(draft, self.repo.git("branch", "--merged", "main", "--list", draft))

    def test_graph_is_a_crescent(self):
        rows = self.repo.moon().splitlines()
        widths = [len(r.rstrip()) for r in rows]
        mid = len(rows) // 2
        widest = max(widths)
        self.assertGreaterEqual(widest, 11)  # six lanes across at the horns
        # both horns are wide, the middle is dark and thin: a C, opening to the right
        self.assertEqual(max(widths[:mid // 2 + 3]), widest)
        self.assertEqual(max(widths[-(mid // 2 + 3):]), widest)
        self.assertTrue(all(r == "*" for r in rows[mid - 2:mid + 3]), rows[mid - 2:mid + 3])
        # the horns taper to their tips: the top and bottom rows step out one lane at a time
        self.assertEqual(rows[:6], ["| " * k + "*" for k in range(6)])
        self.assertEqual(rows[-6:], ["| " * k + "*" for k in reversed(range(6))])
        self.assertTrue(set("".join(rows)) <= set("*|/\\ "))

    def test_no_colour_anywhere(self):
        env = dict(os.environ, NO_COLOR="", CLICOLOR_FORCE="1", GIT_CONFIG_PARAMETERS="'color.ui'='always'")
        for flag in ([], ["--graph"], ["--wrapped"], ["--phases"], ["--hashes"]):
            out = subprocess.run([sys.executable, os.path.join(HERE, "moon.py"), *flag],
                                 capture_output=True, text=True, env=env, timeout=30)
            self.assertEqual(out.returncode, 0, out.stderr)
            self.assertNotIn(ESC, out.stdout + out.stderr, flag)
        self.assertEqual(snapshot(), self.before)

    def test_phases_shortlog(self):
        out = self.repo.phases()
        self.assertEqual(sum(int(line.split()[0]) for line in out.splitlines()), len(moon.LETTER))
        self.assertIn("The Moon (full)", out)


class PostRoom(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="moon-letter-")
        self.repo = moon.build(os.path.join(self.dir, "kept"))

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def reply(self, message):
        env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        env.update(GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1")
        return subprocess.run(["git", "-C", self.repo.path, "commit", "--allow-empty", "-q", "-m", message],
                              capture_output=True, text=True, env=env)

    def test_cheese_is_returned(self):
        done = self.reply("Very sorry about the Cheese.")
        self.assertNotEqual(done.returncode, 0)
        self.assertIn("about cheese", done.stderr)

    def test_colour_is_returned(self):
        done = self.reply("Sorry \x1b[33mthe light is yellow\x1b[0m")
        self.assertNotEqual(done.returncode, 0)
        self.assertIn("in colour", done.stderr)

    def test_a_civil_reply_is_received(self):
        done = self.reply("Sorry. Light off at ten.")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn("next full phase", done.stdout + done.stderr)

    def test_refuses_to_write_on_used_paper(self):
        with self.assertRaises(RuntimeError):
            moon.build(self.repo.path)


if __name__ == "__main__":
    unittest.main()

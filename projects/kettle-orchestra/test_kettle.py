"""Tuning the Kettle Philharmonic. Standard library only.

    python3 -m unittest projects/kettle-orchestra/test_kettle.py -v
"""

import os
import re
import subprocess
import sys
import tempfile
import unittest
import wave

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
WORKFLOW = os.path.join(REPO, ".github", "workflows", "kettle-orchestra.yml")
sys.path.insert(0, HERE)
import kettle as k  # noqa: E402

DIGIT = re.compile(r"[0-9]")


def run(*args):
    return subprocess.run([sys.executable, os.path.join(HERE, "kettle.py"), *args],
                          capture_output=True, text=True, timeout=60, cwd=HERE)


class Words(unittest.TestCase):
    def test_words(self):
        cases = {0: "nought", 7: "seven", 13: "thirteen", 40: "forty", 42: "forty-two",
                 100: "one hundred", 105: "one hundred and five", 212: "two hundred and twelve",
                 1000: "one thousand", 1962: "one thousand, nine hundred and sixty-two",
                 8000: "eight thousand", 2_000_001: "two million and one"}
        for n, w in cases.items():
            self.assertEqual(k.words(n), w)

    def test_and_back_again(self):
        for n in list(range(0, 1200)) + [8000, 24000, 1_000_000, 2_000_001]:
            self.assertEqual(k.number(k.words(n)), n, n)
        self.assertEqual(k.number("Two Hundred and Twelve"), 212)
        with self.assertRaises(ValueError):
            k.number("a kettleful")


class Parts(unittest.TestCase):
    def test_every_kettle_plays_four_bars_without_a_digit(self):
        keys = set()
        for kt in k.KETTLES:
            self.assertNotIn(kt.key, keys)
            keys.add(kt.key)
            self.assertEqual(len(kt.bars), len(k.MOVEMENTS))
            text = k.write_part(kt)
            self.assertIsNone(DIGIT.search(text), text)
            p = k.read_part(text)
            self.assertEqual(p["key"], kt.key)
            self.assertEqual(p["boiled"], kt.boil)
            self.assertEqual(p["bars"], list(kt.bars))
            self.assertIsNone(DIGIT.search(k.part_name(kt)))

    def test_the_very_old_kettle_is_always_last(self):
        self.assertEqual(max(k.KETTLES, key=lambda kt: kt.boil).key, "very-old")

    def test_each_script_writes_its_part_and_a_wav(self):
        with tempfile.TemporaryDirectory() as d:
            for kt in k.KETTLES:
                r = run("--kettle", kt.key, "--out", d, "--wav")
                self.assertEqual(r.returncode, 0, r.stderr)
                self.assertIsNone(DIGIT.search(r.stdout), r.stdout)
                self.assertIn(kt.title, r.stdout)
                with open(os.path.join(d, k.part_name(kt)), encoding="utf-8") as fh:
                    self.assertEqual(k.read_part(fh.read())["key"], kt.key)
                wav = os.path.join(d, k.part_name(kt)[:-len(".part")] + ".wav")
                with wave.open(wav) as w:
                    self.assertEqual((w.getnchannels(), w.getsampwidth(), w.getframerate()),
                                     (1, 2, k.RATE))
                    self.assertEqual(w.getnframes(), k.RATE * k.LENGTH)

            r = run("--conductor", d, "--summary", os.path.join(d, "programme.md"), "--wav")
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIsNone(DIGIT.search(r.stdout), r.stdout)
            with open(os.path.join(d, "programme.md"), encoding="utf-8") as fh:
                md = fh.read()
            self.assertIsNone(DIGIT.search(md), md)
            self.assertTrue(os.path.getsize(os.path.join(d, "the-full-orchestra.wav")) > k.RATE)

    def test_boiling_really_waits(self):
        with tempfile.TemporaryDirectory() as d:
            r = run("--kettle", "electric", "--out", d, "--boil")
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn("two seconds", r.stdout)


class Conductor(unittest.TestCase):
    def full(self):
        return {kt.key: k.read_part(k.write_part(kt)) for kt in k.KETTLES}

    def test_the_score(self):
        s = k.score_text(self.full())
        self.assertIsNone(DIGIT.search(s), s)
        for mv in k.MOVEMENTS:
            self.assertIn(mv, s)
        for kt in k.KETTLES:
            for bar in kt.bars:
                self.assertIn(bar, s)
        self.assertIn("Opus Two Hundred and Twelve", s)
        self.assertIn("Four stars out of five.", s)
        order = s.split("RUNNING ORDER")[1].split("THE REVIEW")[0]
        self.assertTrue(order.strip().splitlines()[-1].strip().startswith(
            "Five. The Very Old Kettle, after nine seconds"))
        self.assertIn("waited nine seconds for the Very Old Kettle", " ".join(s.split()))

    def test_programme_table(self):
        md = k.programme_markdown(self.full())
        self.assertIsNone(DIGIT.search(md), md)
        self.assertIn("| Kettle | Section | Seat | Came to the boil in |", md)
        rows = [l for l in md.splitlines() if l.startswith("| The ")]
        self.assertEqual(len(rows), len(k.KETTLES))

    def test_a_kettle_that_does_not_boil_is_a_rest(self):
        parts = self.full()
        del parts["copper"]
        s = k.score_text(parts)
        self.assertIn("The Copper Kettle did not come to the boil", s)
        self.assertIn("(a rest", s)
        self.assertIsNone(DIGIT.search(s))
        with tempfile.TemporaryDirectory() as d:
            r = run("--conductor", d)
            self.assertEqual(r.returncode, 1)
            self.assertIn("Nobody came", r.stdout)
            self.assertIsNone(DIGIT.search(r.stdout + r.stderr))

    def test_concert_prints_everything_without_a_digit(self):
        r = run("--concert")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIsNone(DIGIT.search(r.stdout))
        for kt in k.KETTLES:
            self.assertIn(kt.title, r.stdout)
        self.assertIn("THE REVIEW", r.stdout)
        self.assertLessEqual(max(len(l) for l in r.stdout.splitlines()), 100)


class Workflow(unittest.TestCase):
    def setUp(self):
        with open(WORKFLOW, encoding="utf-8") as fh:
            self.yml = fh.read()
        self.lines = [l for l in self.yml.splitlines() if not l.lstrip().startswith("#")]

    def test_matrix_matches_the_orchestra(self):
        m = re.search(r"^\s+kettle:\s*\[([^\]]*)\]", self.yml, re.M)
        self.assertIsNotNone(m)
        matrix = [x.strip() for x in m.group(1).split(",")]
        self.assertEqual(matrix, [kt.key for kt in k.KETTLES])

    def test_no_digits_in_any_name(self):
        names = [l.split("name:", 1)[1] for l in self.lines if re.match(r"^\s*-?\s*name:", l)]
        self.assertGreater(len(names), 10)
        for n in names:
            self.assertIsNone(DIGIT.search(n), n)

    def test_numbers_only_where_github_insists(self):
        for l in self.lines:
            if DIGIT.search(l.replace("python3", "python")):
                ok = re.match(r"^\s*timeout-minutes:\s*\d+$", l) or \
                     re.match(r"^\s*(- )?uses: actions/[a-z-]+@v\d+$", l) or \
                     "[0-9]" in l or l.strip() == "exit 1"
                self.assertTrue(ok, l)
        self.assertLessEqual(self.yml.count("timeout-minutes:"), 3)

    def test_house_rules(self):
        self.assertIn("permissions:\n  contents: read", self.yml)
        self.assertIn("workflow_dispatch:", self.yml)
        self.assertIn("branches: [main]", self.yml)
        self.assertIn("'projects/kettle-orchestra/**'", self.yml)
        self.assertNotIn("pull_request", self.yml)
        self.assertNotIn("secrets.", self.yml)
        self.assertNotIn("contents: write", self.yml)
        uses = re.findall(r"uses:\s*(\S+)@", self.yml)
        self.assertTrue(set(uses) <= {"actions/checkout", "actions/upload-artifact",
                                      "actions/download-artifact"}, uses)
        for job in ("tuning:", "kettle:", "conductor:"):
            self.assertIn("\n  " + job, self.yml)
        self.assertIn("needs: kettle", self.yml)
        self.assertIn("needs: tuning", self.yml)


class Readme(unittest.TestCase):
    def test_no_digits_outside_code(self):
        with open(os.path.join(HERE, "README.md"), encoding="utf-8") as fh:
            text = fh.read()
        text = re.sub(r"```.*?```", "", text, flags=re.S)
        text = re.sub(r"`[^`]*`", "", text)
        for i, line in enumerate(text.splitlines()):
            self.assertIsNone(DIGIT.search(line), line)


if __name__ == "__main__":
    unittest.main()

"""Tests for the Poetry Society (stdlib only; no R needed).

    python3 -m unittest projects/poetry-society/test_poetry.py

The R script checks the same books with stopifnot when CI draws the charts.
"""

import csv
import os
import re
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
BROTH = "so" + "up"   # the word itself may appear only once in the folder
FIND_COLS = ["id", "title", "found_in", "form", "legible_lines", "damp",
             "meeting", "first_line", "note"]
MEET_COLS = ["meeting", "date", "members_present", "bloop_present",
             "agenda_eaten_pct", "poems_read"]
MOST_LINES = {"Sonnet": 14, "Limerick": 5, "Haiku": 3}

sys.path.insert(0, HERE)
import minutes  # noqa: E402


def rows(name):
    with open(os.path.join(HERE, name), newline="", encoding="utf-8") as fh:
        return list(csv.reader(fh, strict=True))


def run_minutes():
    return subprocess.run([sys.executable, os.path.join(HERE, "minutes.py")],
                          capture_output=True, text=True, check=True).stdout


def our_files():
    for dirpath, dirnames, filenames in os.walk(HERE):
        dirnames[:] = [d for d in dirnames
                       if d not in ("__pycache__", "work")]
        for f in filenames:
            if not f.endswith((".pyc", ".png", ".svg")):
                yield os.path.join(dirpath, f)


class WellFormed(unittest.TestCase):
    def check(self, name, header):
        table = rows(name)
        self.assertEqual(table[0], header, name)
        self.assertGreater(len(table), 1, name)
        for i, row in enumerate(table[1:], 2):
            self.assertEqual(len(row), len(header), f"{name} line {i}")
            self.assertEqual(row, [c.strip() for c in row],
                             f"{name} line {i}: stray spaces")
        with open(os.path.join(HERE, name), "rb") as fh:
            raw = fh.read()
        self.assertTrue(raw.endswith(b"\n"), name)
        self.assertNotIn(b"\r", raw, name)
        raw.decode("ascii")   # plain ASCII, so R reads it the same anywhere
        return [dict(zip(header, r)) for r in table[1:]]

    def test_finds(self):
        finds = self.check("finds.csv", FIND_COLS)
        ids = [f["id"] for f in finds]
        self.assertEqual(len(ids), len(set(ids)))
        for f in finds:
            self.assertTrue(f["title"], f["id"])
            self.assertIn(f["found_in"], minutes.PLACES, f["id"])
            self.assertIn(f["form"], minutes.FORMS, f["id"])
            self.assertGreaterEqual(int(f["legible_lines"]), 0, f["id"])
            self.assertIn(int(f["damp"]), range(0, 11), f["id"])
            if f["form"] in MOST_LINES:
                self.assertLessEqual(int(f["legible_lines"]),
                                     MOST_LINES[f["form"]], f["id"])

    def test_meetings(self):
        meetings = self.check("meetings.csv", MEET_COLS)
        finds = self.check("finds.csv", FIND_COLS)
        dates = [m["date"] for m in meetings]
        self.assertEqual(dates, sorted(dates))
        for m in meetings:
            self.assertRegex(m["date"], r"^\d{4}-\d{2}-\d{2}$")
            self.assertEqual(m["bloop_present"], "1", "Bloop attends all")
            self.assertIn(int(m["agenda_eaten_pct"]), range(0, 101))
            read_here = sum(f["meeting"] == m["meeting"] for f in finds)
            self.assertEqual(read_here, int(m["poems_read"]), m["meeting"])
        self.assertEqual(sum(int(m["poems_read"]) for m in meetings),
                         len(finds))

    def test_the_trend_line_is_sad(self):
        finds = self.check("finds.csv", FIND_COLS)
        self.assertLess(minutes.slope([int(f["damp"]) for f in finds],
                                      [int(f["legible_lines"]) for f in finds]),
                        0)


class ExactlyOneJoke(unittest.TestCase):
    def test_once_in_the_whole_folder(self):
        count = 0
        for path in our_files():
            with open(path, encoding="utf-8") as fh:
                count += len(re.findall(BROTH, fh.read(), re.I))
        self.assertEqual(count, 1)

    def test_once_in_the_minutes(self):
        self.assertEqual(len(re.findall(BROTH, run_minutes(), re.I)), 1)


class EightyColumns(unittest.TestCase):
    def test_sources(self):
        for name in ("report.R", "minutes.py", "test_poetry.py"):
            with open(os.path.join(HERE, name), encoding="utf-8") as fh:
                for i, line in enumerate(fh, 1):
                    self.assertLessEqual(len(line.rstrip("\n")), 80,
                                         f"{name} line {i}")

    def test_minutes(self):
        for line in run_minutes().splitlines():
            self.assertLessEqual(len(line), 80, line)


class TheRScript(unittest.TestCase):
    """No R here, so only a read-through: CI does the drawing."""

    def setUp(self):
        with open(os.path.join(HERE, "report.R"), encoding="utf-8") as fh:
            self.src = fh.read()

    def code(self):
        code = re.sub(r'"(?:[^"\\]|\\.)*"', '""', self.src)
        return re.sub(r"#[^\n]*", "", code)

    def test_base_graphics_only(self):
        for banned in ("library(", "require(", "install.packages", "ggplot",
                       "::"):
            self.assertNotIn(banned, self.code())

    def test_draws_both_files_and_checks_the_books(self):
        for needed in ("finds.csv", "meetings.csv", "png(", "svg(",
                       "stopifnot(", "barplot(", "pie(", "abline(",
                       "poetry-society.png", "poetry-society.svg"):
            self.assertIn(needed, self.src)

    def test_brackets_balance(self):
        code = self.code()
        for o, c in ("()", "[]", "{}"):
            self.assertEqual(code.count(o), code.count(c), o + c)


if __name__ == "__main__":
    unittest.main()

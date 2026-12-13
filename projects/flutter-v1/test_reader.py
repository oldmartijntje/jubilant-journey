"""Tests for the Archivist's reader (Gallery CXCVII). python3 -m unittest discover -s projects/flutter-v1"""

from pathlib import Path
import contextlib
import io
import os
import re
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import reader  # noqa: E402


def run(*args):
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
        code = reader.main(list(args))
    return code, out.getvalue()


class Copy(unittest.TestCase):
    """A copy of the archive to spill ink on. The real one is never written to."""

    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.root = os.path.join(self.tmp, "flutter-v1")
        shutil.copytree(os.path.join(HERE, "lore"), os.path.join(self.root, "lore"))
        shutil.copy(os.path.join(HERE, "README.md"), self.root)

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def page(self, name):
        return os.path.join(self.root, "lore", name)

    def edit(self, name, old, new):
        with open(self.page(name), encoding="utf-8") as f:
            text = f.read()
        self.assertIn(old, text)
        with open(self.page(name), "w", encoding="utf-8") as f:
            f.write(text.replace(old, new))

    def fill(self, name, words):
        with open(self.page(name), encoding="utf-8") as f:
            text = f.read()
        text = re.sub(r"<!-- slot:start.*?<!-- slot:end -->", words, text, flags=re.S)
        with open(self.page(name), "w", encoding="utf-8") as f:
            f.write(text)


class TheRealArchive(unittest.TestCase):
    def test_in_order(self):
        self.assertEqual(reader.check(), [])
        self.assertEqual(run("--check")[0], 0)

    def test_every_moth_has_a_page_and_the_archivist_wrote_the_frame(self):
        chs = reader.chapters()
        self.assertEqual([c.number for c in chs], list(range(1, len(chs) + 1)))
        testimonies = {c.witness(): c for c in chs if c.is_testimony}
        self.assertEqual(set(testimonies), {"Flutter", "Dusty", "Wick"})
        for moth, c in testimonies.items():
            self.assertEqual(c.author, moth)
        frame = [c for c in chs if not c.is_testimony]
        self.assertTrue(all(c.author == "Sir Bartholomew Wigglesworth III" and not c.awaiting for c in frame))

    def test_testimonies_are_blank_or_filled_by_their_moth(self):
        # Blank today; filled later by Flutter, Dusty and Wick. Either way this must pass.
        for c in reader.chapters():
            if c.is_testimony and c.awaiting:
                self.assertIn(f"being kept for {c.witness()}", c.text)
                self.assertIn("<!-- slot:end -->", c.text)

    def test_readme_names_the_gallery_and_the_authors(self):
        with open(os.path.join(HERE, "README.md"), encoding="utf-8") as f:
            text = f.read()
        self.assertIn("Gallery CXCVII. By Sir Bartholomew Wigglesworth III, with testimonies from all the moths.", text)
        for c in reader.chapters():
            row = [ln for ln in text.splitlines() if f"(lore/{c.name})" in ln]
            self.assertEqual(len(row), 1, c.name)
            self.assertIn(c.author, row[0])

    def test_the_ledger_balances(self):
        rows, total, problems = reader.ledger()
        self.assertEqual(problems, [])
        self.assertEqual(total[1:], (160, 112, 48))
        self.assertEqual([r for r in rows if r[0] == "the L family"][0][2], 0)   # the Lamp Problem
        self.assertIn("The ledger balances", run("--ledger")[1])

    def test_read_aloud_in_order_with_no_markdown_left(self):
        code, out = run()
        self.assertEqual(code, 0)
        where = [out.index(c.title + "\n") for c in reader.chapters()]
        self.assertEqual(where, sorted(where))
        self.assertNotIn("<!--", out)
        self.assertNotIn("](", out)
        self.assertNotIn("**", out)
        self.assertTrue(all(len(ln) <= reader.WIDTH for ln in out.splitlines() if not ln.startswith("~")))

    def test_one_chapter_and_a_missing_one(self):
        code, out = run("--chapter", "4")
        self.assertEqual(code, 0)
        self.assertIn("The One Concert", out)
        self.assertNotIn("Glossary", out)
        self.assertEqual(run("--chapter", "99")[0], 2)

    def test_the_voice_cannot_sing_its_own_name(self):
        with open(os.path.join(HERE, "lore", "03-the-phoneme-ledger.md"), encoding="utf-8") as f:
            self.assertIn("Fu-tter", f.read())


class TheCheck(Copy):
    def test_a_broken_link_is_caught(self):
        self.edit("04-the-concert.md", "(05-the-shelving.md)", "(05-the-shelfing.md)")
        problems = reader.check(self.root)
        self.assertTrue(any("05-the-shelfing.md leads nowhere" in p for p in problems), problems)
        self.assertTrue(any("does not link on to 05-the-shelving.md" in p for p in problems), problems)
        self.assertEqual(run("--check", "--root", self.root)[0], 1)

    def test_a_chapter_missing_from_the_contents_is_caught(self):
        with open(self.page("11-appendix.md"), "w", encoding="utf-8") as f:
            f.write("# Appendix\n\n*Written by: Sir Bartholomew Wigglesworth III*\n\nA footnote.\n\n---\n"
                    "[← Previous](10-glossary.md) · [Contents](../README.md)\n")
        problems = reader.check(self.root)
        self.assertIn("lore/11-appendix.md is not in the README's contents", problems)
        self.assertIn("lore/10-glossary.md does not link on to 11-appendix.md", problems)

    def test_an_impostor_is_caught(self):
        self.edit("07-testimony-dusty.md", "*Written by: Dusty*", "*Written by: Baron Gerald*")
        problems = reader.check(self.root)
        self.assertTrue(any("Baron Gerald, who is not one of the moths" in p for p in problems), problems)
        self.assertTrue(any("kept for Dusty, but signed by Baron Gerald" in p for p in problems), problems)

    def open_slots(self):
        """The testimony pages still waiting for their moth (they fill in, one by one)."""
        names = ("06-testimony-flutter.md", "07-testimony-dusty.md", "08-testimony-wick.md")
        return [n for n in names if "<!-- slot:end -->" in (Path(self.root) / "lore" / n).read_text(encoding="utf-8")]

    def test_a_half_closed_slot_and_an_emptied_one_are_caught(self):
        open_ = self.open_slots()
        if not open_:
            self.skipTest("every moth has written a page")
        self.edit(open_[0], "<!-- slot:end -->", "")
        self.assertTrue(any("not closed" in p for p in reader.check(self.root)))
        if len(open_) > 1:
            self.fill(open_[1], "")
            self.assertTrue(any("emptied but nothing was written" in p for p in reader.check(self.root)))

    def test_strict_waits_for_every_moth(self):
        self.assertEqual(reader.check(self.root), [])
        open_ = self.open_slots()
        self.assertEqual(len(reader.check(self.root, strict=True)), len(open_))
        lines = {"06-testimony-flutter.md": "It was a good voice. bzzz.",
                 "07-testimony-dusty.md": "I swept twice because the first time was for the floor.",
                 "08-testimony-wick.md": "I could not hear it. I could see Dusty put her tea down."}
        for n in open_:
            self.fill(n, lines[n])
        self.assertEqual(reader.check(self.root, strict=True), [])
        code, out = run("--check", "--strict", "--root", self.root)
        self.assertEqual(code, 0)
        self.assertIn("Every moth has written a page.", out)

    def test_an_unbalanced_ledger_is_caught(self):
        self.edit("03-the-phoneme-ledger.md", "| 45 | 0 | 45 |", "| 45 | 1 | 45 |")
        problems = reader.check(self.root)
        self.assertTrue(any("the L family has 45 cards, but 1 kept and 45 lost" in p for p in problems))
        self.assertTrue(any("the kept add up to 113" in p for p in problems))


if __name__ == "__main__":
    unittest.main()

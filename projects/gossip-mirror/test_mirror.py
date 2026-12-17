#!/usr/bin/env python3
"""Tests for the Gossip Mirror (Gallery CCXXX): a hand-drawn SVG that cannot keep a secret."""
import re
import shutil
import subprocess
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
SVG = HERE / "mirror.svg"
NS = {"s": "http://www.w3.org/2000/svg"}
TEXT = SVG.read_text(encoding="utf-8")
ROOT = ET.fromstring(TEXT)


def words(el):
    return " ".join("".join(el.itertext()).split())


class Drawing(unittest.TestCase):
    def test_well_formed_with_a_title_a_description_and_a_language(self):
        self.assertEqual(ROOT.tag, "{http://www.w3.org/2000/svg}svg")
        self.assertEqual(ROOT.get("lang"), "en")
        self.assertEqual(words(ROOT.find("s:title", NS)), "The Gossip Mirror")
        self.assertIn("cannot keep a secret", words(ROOT.find("s:desc", NS)))

    def test_no_script_at_all(self):
        self.assertIsNone(ROOT.find(".//s:script", NS))
        for el in ROOT.iter():
            for attr in el.attrib:
                self.assertFalse(attr.lower().startswith("on"), f"{el.tag} has {attr}")
        self.assertNotIn("javascript:", TEXT)

    def test_kind_to_people_who_would_rather_things_kept_still(self):
        self.assertRegex(TEXT, r"@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.shine \{ animation: none")


class Secrets(unittest.TestCase):
    def secrets(self):
        return ROOT.findall(".//s:g[@class='secret']", NS)

    def test_six_secrets_each_mirrored_on_the_glass_and_said_out_loud(self):
        secrets = self.secrets()
        self.assertEqual([g.get("id") for g in secrets], [f"s{n}" for n in range(1, 7)])
        reveals = ROOT.find(".//s:g[@class='reveals']", NS)
        for n, g in enumerate(secrets, 1):
            mirrored = g.find(".//s:text[@class='mirrored']", NS)
            self.assertIn("scale(-1 1)", mirrored.get("transform"), "written the wrong way round on the glass")
            said = reveals.find(f"s:g[@class='reveal r{n}']/s:text[@class='said']", NS)
            self.assertEqual(words(said), f'"{words(mirrored)}"', "the mirror says exactly what it was told")
            self.assertTrue(reveals.find(f"s:g[@class='reveal r{n}']/s:text[@class='oops']", NS) is not None,
                            "and then realises")

    def test_each_secret_is_a_link_with_a_name_and_a_way_back(self):
        for n, g in enumerate(self.secrets(), 1):
            a = g.find("s:a", NS)
            self.assertEqual(a.get("href"), f"#s{n}")
            self.assertRegex(a.get("aria-label"), r"^A smudge on the glass\. Ask the mirror what .+ told it\.$")
            close = ROOT.find(f".//s:g[@class='reveal r{n}']/s:a[@class='close']", NS)
            self.assertEqual(close.get("href"), "#mirror-title")

    def test_the_reveals_sit_on_top_and_each_has_its_target_rule(self):
        self.assertGreater(TEXT.index('<g class="reveals">'), TEXT.index('<g id="s6" class="secret">'),
                           "SVG has no z-index: what is drawn last is on top")
        for n in range(1, 7):
            self.assertIn(f"#s{n}:target ~ .reveals .r{n} {{ opacity: 1;", TEXT)
        self.assertIn("svg:has(.secret:target) .blush { opacity: .3; }", TEXT, "and it blushes")


class Reviews(unittest.TestCase):
    def reviews(self):
        return ROOT.findall(".//s:g[@role='listitem']", NS)

    def test_written_by_real_museum_objects(self):
        museum = (REPO / "index.html").read_text(encoding="utf-8")
        museum += "".join(p.read_text(encoding="utf-8", errors="ignore")
                          for p in (REPO / "projects").glob("*/README.md"))
        reviewers = [words(r.find("s:text[@class='reviewer']", NS)) for r in self.reviews()]
        self.assertEqual(len(reviewers), 7)
        for name in reviewers:
            self.assertTrue(name.removeprefix("The ").lower() in museum.lower(), f"{name} is not a museum object")

    def test_the_stars_match_their_labels_and_the_average(self):
        total = 0
        for r in self.reviews():
            stars = r.find("s:g[@aria-label]", NS)
            lit = len(stars.findall("s:use[@class='star-on']", NS))
            self.assertEqual(len(stars.findall("s:use", NS)), 5)
            self.assertEqual(stars.get("aria-label"), f"{lit} star{'s' if lit != 1 else ''} out of 5")
            total += lit
        avg = f"{total / len(self.reviews()):.1f}"
        line = words(ROOT.find(".//s:text[@class='avg']", NS))
        self.assertTrue(line.startswith(f"{avg} out of 5, from 7 museum objects"), line)
        self.assertIn(f"(the mirror reads it as {avg[::-1]})", line, "a mirror reads numbers backwards")


@unittest.skipUnless(shutil.which("chromium"), "no chromium here")
class InABrowser(unittest.TestCase):
    def shot(self, fragment):
        out = Path(tempfile.mkdtemp()) / "shot.png"
        subprocess.run(["chromium", "--headless", "--mute-audio", "--disable-gpu", "--hide-scrollbars",
                        "--window-size=800,1270", "--virtual-time-budget=3000", f"--screenshot={out}",
                        f"file://{SVG}{fragment}"], capture_output=True, timeout=60)
        data = out.read_bytes()
        shutil.rmtree(out.parent)
        return data

    def test_choosing_a_secret_changes_the_picture(self):
        plain, told = self.shot(""), self.shot("#s3")
        self.assertTrue(plain.startswith(b"\x89PNG") and told.startswith(b"\x89PNG"))
        self.assertNotEqual(plain, told)


if __name__ == "__main__":
    unittest.main()

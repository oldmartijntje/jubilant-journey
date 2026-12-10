"""Tests for A Send-Off for Old Brass. Run: python3 -m unittest discover -s projects/lamp-retirement"""
import io
import re
import sys
import unittest
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import book  # noqa: E402

OPF = "{http://www.idpf.org/2007/opf}"


def last_word(line):
    words = re.findall(r"[a-z]+", line.lower())
    return words[-1] if words else ""


def tail(word):
    """From the last vowel sound to the end, with a few spellings of one sound folded
    together (spread/bed, be/free). A rough ear, not a dictionary."""
    m = re.search(r"[aeiouy]+[^aeiouy]*$", word)
    t = m.group(0) if m else word
    for spelling, sound in (("ea", "e"), ("ee", "e"), ("ie", "e")):
        if t.startswith(spelling):
            t = sound + t[len(spelling):]
    return t


def rhymes(a, b):
    a, b = last_word(a), last_word(b)
    return a == b or tail(a) == tail(b)


class TheBinding(unittest.TestCase):
    def setUp(self):
        self.data = book.bind()
        self.z = zipfile.ZipFile(io.BytesIO(self.data))

    def test_mimetype_comes_first_and_is_stored(self):
        first = self.z.infolist()[0]
        self.assertEqual(first.filename, "mimetype")
        self.assertEqual(first.compress_type, zipfile.ZIP_STORED)
        self.assertEqual(self.z.read("mimetype"), b"application/epub+zip")
        # readers sniff the bytes at offset 30
        self.assertEqual(self.data[30:38], b"mimetype")

    def test_it_binds_the_same_every_time(self):
        self.assertEqual(self.data, book.bind())

    def test_the_committed_book_is_up_to_date(self):
        self.assertEqual(book.OUT.read_bytes(), self.data, "run book.py to rebind")

    def test_every_xml_file_is_well_formed(self):
        for name in self.z.namelist():
            if name.endswith((".xml", ".opf", ".xhtml")):
                ET.fromstring(self.z.read(name))

    def test_container_points_at_the_package(self):
        root = ET.fromstring(self.z.read("META-INF/container.xml"))
        paths = [e.get("full-path") for e in root.iter() if e.get("full-path")]
        self.assertEqual(paths, ["OEBPS/content.opf"])

    def test_manifest_and_spine_agree_with_the_files(self):
        pkg = ET.fromstring(self.z.read("OEBPS/content.opf"))
        items = {i.get("id"): i.get("href") for i in pkg.iter(OPF + "item")}
        for href in items.values():
            self.assertIn("OEBPS/" + href, self.z.namelist())
        for ref in pkg.iter(OPF + "itemref"):
            self.assertIn(ref.get("idref"), items)
        navs = [i for i in pkg.iter(OPF + "item") if i.get("properties") == "nav"]
        self.assertEqual(len(navs), 1)

    def test_required_metadata(self):
        opf = self.z.read("OEBPS/content.opf").decode()
        for tag in ("dc:identifier", "dc:title", "dc:language", 'property="dcterms:modified"'):
            self.assertIn(tag, opf)

    def test_every_page_says_its_language(self):
        for name in self.z.namelist():
            if name.endswith(".xhtml"):
                self.assertIn('lang="en"', self.z.read(name).decode())


class TheEar(unittest.TestCase):
    def test_it_hears_rhymes(self):
        for a, b in (("spread", "bed"), ("be", "free"), ("nine", "line"), ("glow", "know")):
            self.assertTrue(rhymes(a, b), (a, b))

    def test_it_hears_non_rhymes(self):
        for a, b in (("lamp", "moth"), ("cake", "soup"), ("brass", "goose")):
            self.assertFalse(rhymes(a, b), (a, b))


class TheTwist(unittest.TestCase):
    """It must rhyme somewhere it shouldn't."""

    def couplets_rhyme(self, lines):
        for a, b in zip(lines[0::2], lines[1::2]):
            self.assertTrue(rhymes(a, b), f"{last_word(a)!r} / {last_word(b)!r}")

    def test_the_copyright_page_rhymes(self):
        self.couplets_rhyme(book.COPYRIGHT)

    def test_the_errata_rhyme(self):
        self.couplets_rhyme(book.ERRATA)

    def test_the_colophon_rhymes(self):
        self.couplets_rhyme(book.COLOPHON)

    def test_every_chapter_has_a_rhyming_note_in_the_contents(self):
        self.assertEqual(set(book.TOC_RHYMES), {c[0] for c in book.CHAPTERS})

    def test_the_story_itself_is_prose(self):
        """The chapters are where rhyme belongs least, so none of them is verse."""
        for _, _, paras in book.CHAPTERS:
            for p in paras:
                self.assertGreater(len(p), 60)


class TheReading(unittest.TestCase):
    def test_the_terminal_reading_has_every_chapter_in_order(self):
        text = book.read(book.bind())
        at = [text.index(t.upper()) for _, t, _ in book.CHAPTERS]
        self.assertEqual(at, sorted(at))
        self.assertIn("Old Brass", text)

    def test_the_terminal_reading_fits(self):
        for line in book.read(book.bind()).splitlines():
            self.assertLessEqual(len(line), 80, line)

    def test_gerald_is_told_to_go_to_bed_exactly_once(self):
        self.assertEqual(book.read(book.bind()).count("Go to bed"), 1)


if __name__ == "__main__":
    unittest.main()

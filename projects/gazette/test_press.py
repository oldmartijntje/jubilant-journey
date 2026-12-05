"""Tests for the Wigglesworth press: python3 -m unittest discover projects/gazette"""
import datetime
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import zlib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import press  # noqa: E402

DATE = datetime.date(2026, 12, 5)


class TestPress(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pdf, cls.warnings = press.build_pdf(DATE)
        cls.raw, _ = press.build_pdf(DATE, compress=False)

    def test_header_and_eof(self):
        self.assertTrue(self.pdf.startswith(b"%PDF-"))
        self.assertTrue(self.pdf.rstrip().endswith(b"%%EOF"))

    def test_xref_offsets_point_at_objects(self):
        for data in (self.pdf, self.raw):
            startxref = int(re.search(rb"startxref\s+(\d+)\s+%%EOF\s*$", data).group(1))
            self.assertEqual(data[startxref:startxref + 4], b"xref")
            m = re.match(rb"xref\s+0 (\d+)\s+", data[startxref:])
            count = int(m.group(1))
            pos = startxref + m.end()
            entries = [data[pos + 20 * i: pos + 20 * (i + 1)] for i in range(count)]
            self.assertEqual(entries[0], b"0000000000 65535 f \n")
            for n, e in enumerate(entries[1:], 1):
                self.assertEqual(len(e), 20)
                off = int(e[:10])
                self.assertTrue(data[off:].startswith(b"%d 0 obj" % n), n)
            self.assertIn(b"/Size %d" % count, data)

    def test_page_count(self):
        self.assertEqual(len(re.findall(rb"/Type /Page\b", self.pdf)), 1)
        self.assertIn(b"/Count 1", self.pdf)
        self.assertEqual(len(press.IMPOSITION), 8)
        self.assertEqual(sorted(press.IMPOSITION), list(range(1, 9)))
        self.assertEqual(len(set(press.IMPOSITION.values())), 8)

    def test_escaping(self):
        self.assertEqual(press.pdf_string("a(b)c\\d"), b"(a\\(b\\)c\\\\d)")
        self.assertEqual(press.pdf_string("café —"), b"(caf\xe9 \x97)")
        self.assertEqual(press.pdf_string("\n"), b"(\\012)")

    def test_streams_decompress_and_lengths(self):
        for m in re.finditer(rb"/Length (\d+) >>\nstream\n", self.pdf):
            n = int(m.group(1))
            body = self.pdf[m.end():m.end() + n]
            self.assertEqual(self.pdf[m.end() + n:m.end() + n + 10], b"\nendstream")
            self.assertIn(b"BT", zlib.decompress(body))

    def test_no_overflow(self):
        self.assertEqual(self.warnings, [])

    def test_crossword_is_consistent(self):
        entries = press.crossword_entries()
        words = {(d, w) for _, d, _, _, w in entries}
        expected = {(d, w) for d in press.CLUES for w in press.CLUES[d]}
        self.assertEqual(words, expected)

    def test_date_changes_issue(self):
        other, _ = press.build_pdf(datetime.date(2026, 12, 25), compress=False)
        self.assertIn(b"Friday 25 December 2026", other)

    @unittest.skipUnless(shutil.which("pdftotext") and shutil.which("qpdf"), "poppler/qpdf absent")
    def test_external_tools(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "g.pdf")
            with open(path, "wb") as f:
                f.write(self.pdf)
            subprocess.run(["qpdf", "--check", path], check=True, capture_output=True)
            text = subprocess.run(["pdftotext", path, "-"], check=True,
                                  capture_output=True).stdout.decode("utf-8")
            for phrase in ("Wigglesworth", "GOOSE HONKS", "Prize Crossword", "Bloop",
                           "Mayor Mittens", "Quireworth", "café"):
                self.assertIn(phrase, text)


if __name__ == "__main__":
    unittest.main()

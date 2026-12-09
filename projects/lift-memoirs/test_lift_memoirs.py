"""Tests for Going Up: The Memoirs of Lift No. 2.

    python3 -m unittest discover -s projects/lift-memoirs

A tidy moth checks the book three ways:
  1. the commands are well-formed (bash -n, and every plate has its own magick call),
  2. the plates on the shelf are 600x840 and greyscale right down in the PNG header
     (stdlib only, no ImageMagick needed),
  3. if magick and the DejaVu fonts are here, the script redraws every plate
     pixel for pixel, and ImageMagick agrees there is no colour in any of them.
"""

import os
import re
import shutil
import struct
import subprocess
import tempfile
import unittest
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(HERE, "draw.sh")
PLATES = os.path.join(HERE, "plates")
NAMES = (
    "plate-0-frontispiece",
    "plate-1-installed",
    "plate-2-floors",
    "plate-3-out-of-order",
    "plate-4-gerald",
    "plate-5-ding",
)
MAGICK = shutil.which("magick")


def png_chunks(path):
    with open(path, "rb") as fh:
        data = fh.read()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", path
    pos, chunks = 8, []
    while pos < len(data):
        (length,) = struct.unpack(">I", data[pos:pos + 4])
        kind = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + length]
        (crc,) = struct.unpack(">I", data[pos + 8 + length:pos + 12 + length])
        assert zlib.crc32(kind + body) == crc, f"bad CRC in {kind!r} of {path}"
        chunks.append((kind, body))
        pos += 12 + length
    return chunks


def has_fonts():
    if not MAGICK:
        return False
    out = subprocess.run([MAGICK, "-list", "font"], capture_output=True, text=True).stdout
    return all(f"Font: {f}\n" in out for f in ("DejaVu-Serif", "DejaVu-Serif-Bold", "DejaVu-Serif-Italic"))


class TheCommands(unittest.TestCase):
    def setUp(self):
        with open(SCRIPT, encoding="utf-8") as fh:
            self.text = fh.read()

    def test_bash_can_read_it(self):
        if not shutil.which("bash"):
            self.skipTest("no bash")
        subprocess.run(["bash", "-n", SCRIPT], check=True)

    def test_one_magick_call_per_plate_and_one_for_the_book(self):
        calls = re.findall(r"^magick ", self.text, re.M)
        self.assertEqual(len(calls), len(NAMES) + 1)
        for name in NAMES:
            self.assertIn(f'finish "{name}"', self.text)

    def test_no_colour_is_ever_named(self):
        # Only black, white, gray<N> and the paper. The lift does not hold with colour.
        for colour in re.findall(r"-(?:fill|stroke)\s+(\S+)", self.text):
            self.assertRegex(colour, r"^(black|white|none|gray\d*)$")
        self.assertIn("PAPER=gray97", self.text)

    def test_quotes_balance_on_every_draw(self):
        for draw in re.findall(r'-draw "([^"]*)"', self.text):
            self.assertEqual(draw.count("'") % 2, 0, draw)


class ThePlatesOnTheShelf(unittest.TestCase):
    def test_every_plate_is_600_by_840_and_greyscale(self):
        for name in NAMES:
            path = os.path.join(PLATES, name + ".png")
            kind, ihdr = png_chunks(path)[0]
            self.assertEqual(kind, b"IHDR")
            width, height, depth, colour_type = struct.unpack(">IIBB", ihdr[:10])
            self.assertEqual((width, height), (600, 840), name)
            self.assertIn(colour_type, (0, 4), f"{name}: PNG colour type {colour_type} is not grey")

    def test_no_timestamps_in_the_plates(self):
        for name in NAMES:
            kinds = {k for k, _ in png_chunks(os.path.join(PLATES, name + ".png"))}
            self.assertNotIn(b"tIME", kinds, name)

    def test_the_book_has_six_pages(self):
        with open(os.path.join(PLATES, "memoirs.pdf"), "rb") as fh:
            pdf = fh.read()
        self.assertTrue(pdf.startswith(b"%PDF-"))
        self.assertEqual(len(re.findall(rb"/Type\s*/Page\b(?!s)", pdf)), len(NAMES))

    def test_the_shelf_is_not_too_heavy(self):
        total = sum(os.path.getsize(os.path.join(PLATES, f)) for f in os.listdir(PLATES))
        self.assertLess(total, 1_000_000)


@unittest.skipUnless(has_fonts(), "needs magick and the DejaVu serif fonts")
class TheRedraw(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix="lift-memoirs-")
        subprocess.run(["bash", SCRIPT], check=True, capture_output=True,
                       env={**os.environ, "OUT": cls.tmp})

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def identify(self, path, fmt):
        return subprocess.run([MAGICK, "identify", "-format", fmt, path],
                              check=True, capture_output=True, text=True).stdout

    def test_redraws_pixel_for_pixel(self):
        for name in NAMES:
            shelf = self.identify(os.path.join(PLATES, name + ".png"), "%#")
            fresh = self.identify(os.path.join(self.tmp, name + ".png"), "%#")
            self.assertEqual(shelf, fresh, f"{name} drew differently; rerun draw.sh")

    def test_magick_sees_no_colour(self):
        for name in NAMES:
            path = os.path.join(self.tmp, name + ".png")
            self.assertEqual(self.identify(path, "%[colorspace]"), "Gray", name)
            self.assertIn(self.identify(path, "%[type]"), ("Grayscale", "Bilevel"), name)


if __name__ == "__main__":
    unittest.main()

"""Tests for Recalculating: the Tuesday Group.

    python3 -m unittest discover -s projects/gps-therapy

Flutter checks the picture three ways:
  1. the script and the credits are well-formed (bash -n, CREDITS.md safe to roll),
  2. the PNGs on the wall have the right shape, and the credits are longer than the
     picture (stdlib only, read from the PNG headers),
  3. if magick is here, it redraws both pictures and the pixels match, and the things
     that were drawn are where they were drawn, in the colours they were drawn in.
ImageMagick versions can differ, so the redraw is compared on this machine only.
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
CREDITS = os.path.join(HERE, "CREDITS.md")
PICTURE = os.path.join(HERE, "therapy.png")
ROLL = os.path.join(HERE, "credits.png")
MAGICK = shutil.which("magick")


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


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


def size(path):
    kind, ihdr = png_chunks(path)[0]
    assert kind == b"IHDR"
    return struct.unpack(">II", ihdr[:8])


def luminance(hexcolour):
    def channel(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (int(hexcolour[i:i + 2], 16) for i in (1, 3, 5))
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)


def contrast(a, b):
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


class TheScript(unittest.TestCase):
    def setUp(self):
        self.text = read(SCRIPT)

    def test_bash_can_read_it(self):
        subprocess.run(["bash", "-n", SCRIPT], check=True)

    def test_drawn_from_nothing(self):
        # Two magick calls, each starting from a plain colour (xc:), and no files read in.
        calls = re.findall(r"^magick .*$", self.text, re.M)
        self.assertEqual(len(calls), 2)
        for call in calls:
            self.assertIn("xc:", call)
        self.assertNotRegex(self.text, r"\.(jpe?g|gif|svg|ttf|otf|webp)\b")
        self.assertNotRegex(self.text, r"https?://")

    def test_quotes_balance_on_every_draw(self):
        for draw in re.findall(r'-draw "([^"]*)"', self.text):
            self.assertEqual(draw.count("'") % 2, 0, draw)

    def test_no_timestamps_asked_for(self):
        self.assertIn("exclude-chunks=date,time,tIME", self.text)

    def test_words_are_readable(self):
        palette = dict(re.findall(r"(\w+)='(#[0-9a-f]{6})'", self.text))
        pairs = [("INK", "PAPER"), ("INK", "WALL"), ("CREAM", "NIGHT"), ("GOLD", "NIGHT"),
                 ("PAPER", "TAGRED")]
        for ink, ground in pairs:
            self.assertGreaterEqual(contrast(palette[ink], palette[ground]), 4.5, (ink, ground))


class TheCredits(unittest.TestCase):
    def setUp(self):
        self.lines = read(CREDITS).splitlines()

    def test_draw_sh_rolls_this_very_file(self):
        self.assertIn('done < "$HERE/CREDITS.md"', read(SCRIPT))

    def test_safe_to_annotate(self):
        # ImageMagick treats % as an escape and a leading @ as a file to read.
        for line in self.lines:
            self.assertNotIn("%", line)
            self.assertFalse(line.lstrip("-# ").startswith("@"), line)
            self.assertNotIn("\\", line)

    def test_every_credit_fits_its_column(self):
        credits = [l[2:].split(": ", 1) for l in self.lines if l.startswith("- ")]
        self.assertGreater(len(credits), 50)
        for role, name in credits:
            self.assertLessEqual(len(role), 40, role)
            self.assertLessEqual(len(name), 44, name)

    def test_the_moths_pets_are_credited(self):
        text = read(CREDITS)
        section = text.split("## The Moths' Pets", 1)[1].split("\n## ", 1)[0]
        for pet, owner in [("Lantern", "Flutter's"), ("Hoover", "Dusty's"),
                           ("The Hon. Pemberton", "Sir Bartholomew's"), ("Ember", "Wick's")]:
            self.assertRegex(section, re.escape(pet) + r".*\(" + re.escape(owner) + r"\)")

    def test_everybody_in_the_picture_is_credited(self):
        script, credits = read(SCRIPT), read(CREDITS)
        billed = {"GAIL": "Gail, a satnav", "DR POLE": "Dr Pole", "THE CLOCK": "The Speaking Clock",
                  "LIFT No. 2": "Lift No. 2", "BERYL": "Beryl, a smoke alarm",
                  "NAV 2009": "Nav-O-Matic 2009"}
        tags = re.findall(r'^tag \d+ \d+ "([^"]+)"', script, re.M)
        self.assertEqual(sorted(tags), sorted(billed))
        for tag in tags:
            self.assertIn("- " + billed[tag], credits, tag)
        self.assertIn("sandbox-radio", credits)

    def test_it_ends_at_the_destination(self):
        self.assertEqual(self.lines[-1], "You have reached your destination.")


class OnTheWall(unittest.TestCase):
    def test_the_picture_is_1200_by_800(self):
        self.assertEqual(size(PICTURE), (1200, 800))

    def test_the_credits_are_longer_than_the_exhibit(self):
        width, height = size(ROLL)
        self.assertEqual(width, 1200)
        self.assertGreater(height, 3 * size(PICTURE)[1])
        credited = sum(1 for l in read(CREDITS).splitlines() if l.startswith("- "))
        drawn = len(re.findall(r'^tag ', read(SCRIPT), re.M))
        self.assertGreater(credited, 5 * drawn)

    def test_eight_bit_colour_and_no_timestamps(self):
        for path in (PICTURE, ROLL):
            chunks = png_chunks(path)
            depth, colour_type = struct.unpack(">BB", chunks[0][1][8:10])
            self.assertEqual(depth, 8, path)
            self.assertIn(colour_type, (2, 3, 6), path)
            self.assertNotIn(b"tIME", {k for k, _ in chunks}, path)

    def test_not_too_heavy(self):
        self.assertLess(os.path.getsize(PICTURE) + os.path.getsize(ROLL), 1_500_000)


@unittest.skipUnless(MAGICK, "needs ImageMagick")
class TheRedraw(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix="gps-therapy-")
        subprocess.run(["bash", SCRIPT], check=True, capture_output=True,
                       env={**os.environ, "OUT": cls.tmp})

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def fmt(self, path, fmt):
        return subprocess.run([MAGICK, path, "-format", fmt, "info:"],
                              check=True, capture_output=True, text=True).stdout

    def test_redraws_pixel_for_pixel(self):
        for name in ("therapy.png", "credits.png"):
            self.assertEqual(self.fmt(os.path.join(HERE, name), "%#"),
                             self.fmt(os.path.join(self.tmp, name), "%#"),
                             f"{name} drew differently; rerun draw.sh")

    def test_things_are_where_they_were_drawn(self):
        picture = os.path.join(self.tmp, "therapy.png")
        spots = {
            "the wall": ((700, 150), "EADCC2"),
            "the banner": ((386, 90), "FFFAF0"),
            "the rug": ((250, 700), "6F9374"),
            "Gail's map": ((384, 450), "CFE3C4"),
            "the pin on the poster": ((104, 110), "B3261E"),
            "Dr Pole's needle, pointing north": ((600, 370), "B3261E"),
            "Beryl's light": ((1072, 500), "E0322A"),
            "the middle of the wall clock": ((1130, 72), "1F1A15"),
            "the caption band": ((10, 790), "141419"),
        }
        for what, ((x, y), colour) in spots.items():
            self.assertEqual(self.fmt(picture, f"%[hex:p{{{x},{y}}}]")[:6], colour, what)

    def test_the_credits_are_night_with_words_on(self):
        roll = os.path.join(self.tmp, "credits.png")
        self.assertEqual(self.fmt(roll, "%[hex:p{5,5}]")[:6], "141419")
        colours = int(self.fmt(roll, "%k"))
        self.assertGreater(colours, 20)  # cream, gold and their antialiasing


if __name__ == "__main__":
    unittest.main()

"""Tests for Form FS-1(D): A Dragon Applies for a Fire Safety Certificate.

    python3 -m unittest discover -s projects/dragon-fire-certificate

The Inspector checks the paperwork three ways:
  1. the commands are well-formed (bash -n on every script),
  2. the form on the shelf (decoded here with zlib and struct, no ImageMagick needed):
     800x1100, 8-bit RGB, the red REFUSED stamp is on it (the first ending), and the
     box marked FOR OFFICE USE ONLY holds a second ending that is really there
     (thousands of pixels of it, in five lines) and really hidden (no pixel in the box
     is more than one step of red away from the paper),
  3. if magick and the DejaVu fonts are here, draw.sh redraws the same pixels, and
     reveal.sh brings out exactly the hidden pixels, white on black.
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
DRAW = os.path.join(HERE, "draw.sh")
REVEAL = os.path.join(HERE, "reveal.sh")
PREVIEW = os.path.join(HERE, "preview.sh")
FORM = os.path.join(HERE, "form.png")
MAGICK = shutil.which("magick")
PAPER = (0xF4, 0xE7, 0xC9)
SECRET = (0xF5, 0xE7, 0xC9)


def box():
    """The office box, read from draw.sh so there is one source of truth."""
    with open(DRAW) as fh:
        src = fh.read()
    nums = {k: int(v) for k, v in re.findall(r"\b(BOX_[XY][01])=(\d+)", src)}
    return nums["BOX_X0"], nums["BOX_Y0"], nums["BOX_X1"], nums["BOX_Y1"]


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


def decode(path):
    """A small PNG reader: 8-bit greyscale, RGB or RGBA, not interlaced. Returns (w, h, rows of RGB)."""
    chunks = png_chunks(path)
    w, h, depth, ctype, _, _, interlace = struct.unpack(">IIBBBBB", chunks[0][1])
    assert depth == 8 and interlace == 0 and ctype in (0, 2, 6), (depth, ctype, interlace)
    bpp = {0: 1, 2: 3, 6: 4}[ctype]
    raw = zlib.decompress(b"".join(b for k, b in chunks if k == b"IDAT"))
    stride, prev, rows, pos = w * bpp, bytearray(w * bpp), [], 0
    for _ in range(h):
        f, line = raw[pos], bytearray(raw[pos + 1:pos + 1 + stride])
        pos += 1 + stride
        for i in range(stride):
            a = line[i - bpp] if i >= bpp else 0
            b = prev[i]
            c = prev[i - bpp] if i >= bpp else 0
            if f == 1:
                line[i] = (line[i] + a) & 255
            elif f == 2:
                line[i] = (line[i] + b) & 255
            elif f == 3:
                line[i] = (line[i] + (a + b) // 2) & 255
            elif f == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                line[i] = (line[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        prev = line
        if bpp == 1:
            rows.append([(v, v, v) for v in line])
        else:
            rows.append([tuple(line[x * bpp:x * bpp + 3]) for x in range(w)])
    return w, h, rows


def has_fonts():
    if not MAGICK:
        return False
    out = subprocess.run([MAGICK, "-list", "font"], capture_output=True, text=True).stdout
    return all(f"Font: {f}\n" in out for f in ("DejaVu-Sans", "DejaVu-Sans-Bold", "DejaVu-Serif-Bold", "DejaVu-Serif-Italic"))


_FORM = None


def form():
    global _FORM
    if _FORM is None:
        _FORM = decode(FORM)
    return _FORM


def inside_box(rows):
    """The inside of the office box, two pixels in from its ruled edge (the rule is antialiased)."""
    x0, y0, x1, y1 = box()
    return [rows[y][x0 + 2:x1 - 1] for y in range(y0 + 2, y1 - 1)]


class TheCommands(unittest.TestCase):
    def test_every_script_parses(self):
        for script in (DRAW, REVEAL, PREVIEW):
            with self.subTest(script=os.path.basename(script)):
                subprocess.run(["bash", "-n", script], check=True)

    def test_the_drawing_is_imagemagick(self):
        with open(DRAW) as fh:
            src = fh.read()
        self.assertIn("magick -size", src)
        self.assertIn("+antialias", src, "the secret must be drawn without antialiasing")

    def test_the_box_fits_on_the_page(self):
        x0, y0, x1, y1 = box()
        self.assertTrue(0 < x0 < x1 < 800 and 0 < y0 < y1 < 1100)


class TheFormOnTheShelf(unittest.TestCase):
    def test_size_and_kind(self):
        w, h, _ = form()
        self.assertEqual((w, h), (800, 1100))
        self.assertLess(os.path.getsize(FORM), 400_000)

    def test_no_timestamps_and_a_hint_in_the_comment(self):
        chunks = png_chunks(FORM)
        kinds = [k for k, _ in chunks]
        self.assertNotIn(b"tIME", kinds)
        texts = b" ".join(b for k, b in chunks if k == b"tEXt")
        self.assertIn(b"The last bit.", texts)
        self.assertNotIn(b"date:", texts)

    def test_the_first_ending_is_a_red_stamp(self):
        _, _, rows = form()
        stamp_red = sum(1 for row in rows[480:760] for (r, g, b) in row[340:780] if r > 150 and g < 90 and b < 90)
        self.assertGreater(stamp_red, 8000, "REFUSED should be stamped in red")

    def test_the_photograph_has_a_green_dragon(self):
        _, _, rows = form()
        green = sum(1 for row in rows[200:372] for (r, g, b) in row[540:750] if g > r + 40 and g > b + 40)
        self.assertGreater(green, 4000)


class TheSecondEnding(unittest.TestCase):
    def test_the_box_is_only_paper_and_secret(self):
        colours = {px for row in inside_box(form()[2]) for px in row}
        self.assertEqual(colours, {PAPER, SECRET})

    def test_it_is_really_there(self):
        ink = sum(row.count(SECRET) for row in inside_box(form()[2]))
        self.assertGreater(ink, 5000)

    def test_it_is_five_lines_long(self):
        inked = [SECRET in row for row in inside_box(form()[2])]
        bands = sum(1 for i, v in enumerate(inked) if v and (i == 0 or not inked[i - 1]))
        self.assertEqual(bands, 5)

    def test_it_is_really_hidden(self):
        worst = max(abs(a - b) for row in inside_box(form()[2]) for px in row for a, b in zip(px, PAPER))
        self.assertLessEqual(worst, 1, "visible to the naked eye")

    def test_the_parity_trick_holds(self):
        # The paper is even in red and the secret odd, so the last bit of red is the message.
        self.assertEqual(PAPER[0] % 2, 0)
        self.assertEqual(SECRET[0] % 2, 1)
        self.assertEqual(PAPER[1:], SECRET[1:])


@unittest.skipUnless(has_fonts(), "magick or the DejaVu fonts are missing")
class TheRedraw(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        subprocess.run(["bash", DRAW], check=True, capture_output=True,
                       env={**os.environ, "OUT": cls.tmp.name})

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_redraws_the_same_pixels(self):
        self.assertEqual(decode(os.path.join(self.tmp.name, "form.png")), form())

    def test_reveal_brings_out_exactly_the_hidden_pixels(self):
        dest = os.path.join(self.tmp.name, "second-ending.png")
        out = subprocess.run(["bash", REVEAL, dest], check=True, capture_output=True, text=True).stdout
        self.assertIn("#####", out)
        _, _, rows = decode(dest)
        white = sum(1 for row in rows for px in row if px[0] > 128)
        ink = sum(row.count(SECRET) for row in inside_box(form()[2]))
        self.assertEqual(white, ink)

    def test_preview_shows_the_first_ending_only(self):
        out = subprocess.run(["bash", PREVIEW], check=True, capture_output=True, text=True).stdout
        self.assertIn("REFUSED", out)
        self.assertNotIn("GRANTED", out)


if __name__ == "__main__":
    unittest.main()

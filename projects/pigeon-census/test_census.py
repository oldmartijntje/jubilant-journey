"""The Census Office's inspections. python3 -m unittest discover -s
projects/pigeon-census (from the museum's front door)."""

import io
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build    # noqa: E402
import census   # noqa: E402
from ttfread import Font  # noqa: E402

GLYPHS = build.load_glyphs()
FONT = Font.open(build.TTF_OUT)


def run(*args):
    buf = io.StringIO()
    with redirect_stdout(buf):
        code = census.main(list(args))
    return code, buf.getvalue().rstrip("\n").split("\n")


class TheFoundry(unittest.TestCase):
    def test_committed_font_is_fresh_and_reproducible(self):
        with open(build.TTF_OUT, "rb") as f:
            self.assertEqual(f.read(), build.build_ttf(GLYPHS))
        self.assertEqual(build.build_ttf(GLYPHS), build.build_ttf(GLYPHS))

    def test_every_checksum_adds_up(self):
        self.assertEqual(FONT.bad_checksums(), [])

    def test_the_ten_tables(self):
        self.assertEqual(sorted(FONT.tables), sorted(
            ["OS/2", "cmap", "glyf", "head", "hhea", "hmtx", "loca",
             "maxp", "name", "post"]))
        self.assertEqual(FONT.table("glyf")[:0], b"")
        magic = struct.unpack_from(">I", FONT.table("head"), 12)[0]
        self.assertEqual(magic, 0x5F0F3CF5)

    def test_monospaced_as_the_census_act_requires(self):
        hmtx = FONT.table("hmtx")
        widths = {struct.unpack_from(">H", hmtx, 4 * i)[0]
                  for i in range(FONT.num_glyphs)}
        self.assertEqual(widths, {build.ADVANCE})
        fixed = struct.unpack_from(">I", FONT.table("post"), 12)[0]
        self.assertEqual(fixed, 1)
        self.assertEqual(FONT.table("OS/2")[32 + 3], 9)   # panose: mono

    def test_names(self):
        self.assertIn("Royal Census Pica".encode("utf-16-be"),
                      FONT.table("name"))
        self.assertIn("Wigglesworth".encode("utf-16-be"),
                      FONT.table("name"))

    def test_every_glyph_survives_the_round_trip(self):
        self.assertEqual(FONT.num_glyphs, len(GLYPHS))
        for name, cp, rows in GLYPHS:
            if cp is not None:
                self.assertEqual(FONT.pixels(cp), rows, name)

    def test_lowercase_borrows_the_capitals(self):
        for c in "abcxyz":
            self.assertEqual(FONT.cmap[ord(c)], FONT.cmap[ord(c.upper())])

    def test_unknown_characters_get_the_box(self):
        self.assertEqual(FONT.pixels(0x263A), GLYPHS[0][2])

    def test_outlines_wind_the_right_way(self):
        """Signed area of the contours equals the ink: outer clockwise
        (negative by the shoelace formula, y up), holes anticlockwise."""
        for name, _, rows in GLYPHS:
            area = 0
            for pts in build.outline(rows):
                for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
                    area += x0 * y1 - x1 * y0
            ink = sum(r.count("#") for r in rows) * build.PX ** 2
            self.assertEqual(-area / 2, ink, name)

    def test_the_box_has_a_hole(self):
        # (the O does not: its corners only touch, so it is four strokes)
        self.assertEqual(len(build.outline(GLYPHS[0][2])), 2)
        o = build.outline(GLYPHS[[g[0] for g in GLYPHS].index("O")][2])
        self.assertEqual(len(o), 4)

    def test_specials(self):
        self.assertIn(0xE000, FONT.cmap)                 # {pigeon}
        for n in range(1, 6):
            rows = FONT.pixels(0xE001 + n)
            self.assertEqual(sum(r == "#####" for r in rows), min(n, 4))


class EightyColumns(unittest.TestCase):
    MODES = [(), ("--ascii",), ("--form",), ("--specimen",),
             ("--specimen", "--ascii"), ("--help",),
             ("--banner", "The Royal Census of Pigeons, {pigeon}{crown}"),
             ("--banner", "Supercalifragilisticpigeon", "--ascii")]

    def test_nothing_printed_is_wider_than_80(self):
        for mode in self.MODES:
            code, lines = run(*mode)
            self.assertEqual(code, 0)
            self.assertGreater(len(lines), 3, mode)
            for line in lines:
                self.assertLessEqual(len(line), 80, (mode, line))

    def test_no_file_in_the_case_is_wider_than_80(self):
        for f in os.listdir(HERE):
            if f.endswith((".py", ".txt", ".md", ".html")):
                with open(os.path.join(HERE, f), encoding="utf-8") as fh:
                    text = fh.read().split("\n")
                for n, line in enumerate(text, 1):
                    self.assertLessEqual(len(line), 80,
                                         f"{f}:{n}")

    def test_the_form_is_exactly_80(self):
        _, lines = run("--form")
        self.assertEqual({len(line) for line in lines}, {80})


class TheReturns(unittest.TestCase):
    def test_totals(self):
        rows, rejected = census.load_returns()
        self.assertEqual(sum(r[2] for r in rows), 78)
        self.assertTrue(any("goose" in r for r in rejected))
        _, lines = run()
        self.assertTrue(any("ALL DISTRICTS" in x and "78" in x
                            for x in lines))

    def test_tally(self):
        self.assertEqual(census.tally(0), "-")
        self.assertEqual(census.tally(7), "||||/||")
        self.assertEqual(census.tally(10, True), "")
        self.assertEqual(census.tally(3, True), "")

    def test_tokens(self):
        self.assertEqual(census.tokens("A{pigeon}"), [0x41, 0xE000])

    def test_banner_is_drawn_from_the_font(self):
        lines = census.banner(FONT, "I", ascii_=True)
        self.assertEqual(len(lines), 8)
        self.assertIn("######", lines[0])


@unittest.skipUnless(shutil.which("magick"), "magick is not installed")
class ThePrintedEdition(unittest.TestCase):
    def test_png(self):
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "census.png")
            with redirect_stdout(io.StringIO()):
                self.assertEqual(census.png(FONT, out), 0)
            size = subprocess.run(["magick", "identify", "-format", "%w",
                                   out], capture_output=True, text=True)
            self.assertGreater(int(size.stdout), 900)


if __name__ == "__main__":
    unittest.main()

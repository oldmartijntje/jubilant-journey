#!/usr/bin/env python3
"""Mothscript's checks: python3 -m unittest discover -s projects/mothscript"""

import os
import struct
import subprocess
import sys
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import banner  # noqa: E402
import build  # noqa: E402

GLYPHS = build.load()
BY_CP = {g.codepoint: g for g in GLYPHS}
PSF = build.psf2(GLYPHS)
BDF = build.bdf(GLYPHS)


class TheDrawing(unittest.TestCase):
    def test_every_glyph_is_8_by_16(self):
        for g in GLYPHS:
            self.assertEqual(len(g.rows), 16, g.name)
            for r in g.rows:
                self.assertEqual(len(r), 8, g.name)
                self.assertLessEqual(set(r), {"#", "."}, g.name)

    def test_the_top_and_bottom_rows_are_air(self):
        for g in GLYPHS:
            self.assertEqual(g.rows[0], "........", g.name)
            self.assertEqual(g.rows[15], "........", g.name)

    def test_printable_ascii_is_all_there(self):
        for cp in range(0x20, 0x7F):
            self.assertIn(cp, BY_CP, chr(cp))

    def test_the_specials_are_in_the_private_use_area(self):
        for name, cp in banner.SPECIALS.items():
            self.assertIn(cp, BY_CP, name)
            self.assertTrue(0xE000 <= cp <= 0xF8FF)
        self.assertIn(build.MISSING, BY_CP)

    def test_every_capital_is_a_moth(self):
        for c in "ABCDEFGHIJKLMNOPQRSTUVWXYZ":
            g = BY_CP[ord(c)]
            self.assertEqual(g.rows[1:3], (".#....#.", "..#..#.."), c)

    def test_only_space_is_blank(self):
        for g in GLYPHS:
            inked = any("#" in r for r in g.rows)
            self.assertEqual(inked, g.codepoint != 0x20, g.name)

    def test_no_two_glyphs_look_the_same(self):
        seen = {}
        for g in GLYPHS:
            self.assertNotIn(g.rows, seen, f"{g.name} looks like {seen.get(g.rows)}")
            seen[g.rows] = g.name

    def test_a_slipped_pencil_is_caught(self):
        good = "= U+0041 A\n" + "........\n" * 16
        build.parse(good)
        with self.assertRaises(build.GlyphError):
            build.parse("= U+0041 A\n" + "........\n" * 15)
        with self.assertRaises(build.GlyphError):
            build.parse("= U+0041 A\n" + "........\n" * 15 + ".......\n")
        with self.assertRaises(build.GlyphError):
            build.parse("= U+0041 A\n" + "........\n" * 15 + "...x....\n")
        with self.assertRaises(build.GlyphError):
            build.parse(good + good)
        with self.assertRaises(build.GlyphError):
            build.parse("........\n")


class ThePSF2(unittest.TestCase):
    def test_header_fields(self):
        magic, version, headersize, flags, length, charsize, height, width = struct.unpack_from("<4sIIIIIII", PSF)
        self.assertEqual(magic, b"\x72\xb5\x4a\x86")
        self.assertEqual(version, 0)
        self.assertEqual(headersize, 32)
        self.assertEqual(flags, 1)
        self.assertEqual(length, 256)
        self.assertEqual(charsize, 16)
        self.assertEqual((height, width), (16, 8))

    def test_sizes_add_up(self):
        table = PSF[32 + 256 * 16:]
        self.assertEqual(table.count(b"\xff"), 256)
        self.assertTrue(table.endswith(b"\xff"))
        self.assertEqual(len(PSF), 32 + 256 * 16 + len(table))

    def test_unicode_table_round_trips(self):
        head, bitmaps, table = build.read_psf2(PSF)
        self.assertEqual(len(bitmaps), 256)
        drawn = set()
        for g in GLYPHS:
            slot = build.slot_of(g.codepoint)
            self.assertEqual(table[slot][0], g.codepoint, g.name)
            self.assertEqual(table[slot][1:], build.ALIASES.get(g.codepoint, []))
            self.assertEqual(bitmaps[slot], g.bits(), g.name)
            drawn.add(slot)
        for slot in set(range(256)) - drawn:
            self.assertEqual(table[slot], [])
            self.assertEqual(bitmaps[slot], bytes(16))
        every = [cp for cps in table.values() for cp in cps]
        self.assertEqual(len(every), len(set(every)), "a code point is claimed twice")

    def test_ascii_sits_at_home(self):
        _, _, table = build.read_psf2(PSF)
        for cp in range(0x20, 0x7F):
            self.assertEqual(table[cp][0], cp)

    def test_bits_are_msb_first(self):
        self.assertEqual(build.Glyph(1, "x", ("#.......",) + ("........",) * 15).bits()[0], 0x80)


class TheBDF(unittest.TestCase):
    def setUp(self):
        self.lines = BDF.splitlines()

    def test_frame(self):
        self.assertEqual(self.lines[0], "STARTFONT 2.1")
        self.assertEqual(self.lines[-1], "ENDFONT")
        self.assertTrue(BDF.endswith("\n"))
        BDF.encode("ascii")

    def test_properties_are_counted(self):
        start = next(i for i, l in enumerate(self.lines) if l.startswith("STARTPROPERTIES"))
        end = self.lines.index("ENDPROPERTIES")
        self.assertEqual(int(self.lines[start].split()[1]), end - start - 1)
        for l in self.lines[start + 1:end]:
            key, _, value = l.partition(" ")
            self.assertTrue(key.isupper() and value, l)
            if value.startswith('"'):
                self.assertTrue(value.endswith('"') and len(value) >= 2, l)

    def test_chars_are_counted_and_well_formed(self):
        chars = next(l for l in self.lines if l.startswith("CHARS "))
        starts = [i for i, l in enumerate(self.lines) if l.startswith("STARTCHAR ")]
        self.assertEqual(int(chars.split()[1]), len(starts))
        self.assertEqual(len(starts), len(GLYPHS))
        self.assertEqual(self.lines.count("ENDCHAR"), len(starts))
        encodings = []
        for i in starts:
            block = self.lines[i:self.lines.index("ENDCHAR", i) + 1]
            keys = [l.split()[0] for l in block]
            self.assertEqual(keys[:6], ["STARTCHAR", "ENCODING", "SWIDTH", "DWIDTH", "BBX", "BITMAP"])
            self.assertEqual(block[4], "BBX 8 16 0 -3")
            rows = block[6:-1]
            self.assertEqual(len(rows), 16, block[0])
            for r in rows:
                self.assertRegex(r, r"^[0-9A-F]{2}$")
            g = BY_CP[int(block[1].split()[1])]
            self.assertEqual(bytes(int(r, 16) for r in rows), g.bits())
            encodings.append(g.codepoint)
        self.assertEqual(encodings, sorted(set(encodings)))

    def test_ascent_and_descent_fill_the_cell(self):
        props = dict(l.split(" ", 1) for l in self.lines if l.startswith("FONT_"))
        self.assertEqual(int(props["FONT_ASCENT"]) + int(props["FONT_DESCENT"]), 16)


class TheCommittedFonts(unittest.TestCase):
    def test_the_built_files_match_the_source(self):
        with open(build.PSF_OUT, "rb") as f:
            self.assertEqual(f.read(), PSF, "mothscript.psf is stale: run build.py")
        with open(build.BDF_OUT, "rb") as f:
            self.assertEqual(f.read(), BDF.encode("ascii"), "mothscript.bdf is stale: run build.py")

    def test_the_build_is_reproducible(self):
        self.assertEqual(build.psf2(build.load()), PSF)


class TheBanner(unittest.TestCase):
    def test_a_small_banner_is_stable(self):
        want = [
            " #    #",
            "  #  #",
            "",
            "###  ###",
            " #    #    #",
            " #    #",
            " #    #   ##       ##",
            " ######    #       ##",
            " #    #    #",
            " #    #    #",
            " #    #    #       ##",
            "###  ### #####     ##",
            "                  #",
            "",
        ]
        self.assertEqual(banner.render("Hi;", ascii_art=True), want)

    def test_half_blocks_halve_the_height(self):
        full = banner.render("Moth", ascii_art=True)
        half = banner.render("Moth")
        self.assertEqual(len(half), (len(full) + 1) // 2)
        self.assertEqual(half[0], " ▀▄  ▄▀")

    def test_specials_by_name_and_boxes_for_strangers(self):
        self.assertEqual(banner.codepoints("a{moth}b"), [0x61, 0xE000, 0x62])
        self.assertEqual(banner.codepoints("{soup}"), [build.MISSING])
        self.assertEqual(banner.render("☃", ascii_art=True), banner.render("{nope}", ascii_art=True))

    def test_wrapping(self):
        cps = banner.codepoints("honk honk honk")
        self.assertEqual([len(l) for l in banner.wrap(cps, 10)], [9, 4])
        self.assertEqual([len(l) for l in banner.wrap(banner.codepoints("x" * 23), 10)], [10, 10, 3])
        for line in banner.render("The quick brown goose honks", width=80):
            self.assertLessEqual(len(line), 80)

    def test_sample_is_quick_quiet_and_colourless(self):
        env = dict(os.environ, NO_COLOR="1")
        t = time.monotonic()
        p = subprocess.run([sys.executable, os.path.join(HERE, "banner.py"), "--sample"],
                           stdin=subprocess.DEVNULL, capture_output=True, text=True, env=env, timeout=10)
        self.assertLess(time.monotonic() - t, 10)
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertNotIn("\x1b", p.stdout)
        self.assertNotIn("\a", p.stdout)
        self.assertIn("MOTHSCRIPT", p.stdout.splitlines()[0].upper())
        self.assertEqual(p.stdout, "\n".join(banner.sample()) + "\n")

    def test_specimen_shows_every_code_point_and_the_goose(self):
        text = "\n".join(banner.specimen())
        for g in GLYPHS:
            self.assertIn(f"U+{g.codepoint:04X}", text)
        self.assertIn("The quick brown goose honks over the lazy gremlin", text)

    def test_no_text_is_a_usage_error(self):
        p = subprocess.run([sys.executable, os.path.join(HERE, "banner.py")],
                           stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=10)
        self.assertEqual(p.returncode, 2)
        self.assertIn("Usage", p.stderr)


if __name__ == "__main__":
    unittest.main()

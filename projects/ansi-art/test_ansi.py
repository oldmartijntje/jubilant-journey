"""Tests for the BBS Art Scene: python3 -m unittest discover -s projects/ansi-art"""
import hashlib
import io
import os
import subprocess
import sys
import time
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build  # noqa: E402
import view  # noqa: E402

HERE = view.HERE


def screen(data, **kw):
    return view.Screen(**kw).feed(data)


def text(scr):
    return scr.lines(colour=False)


class CP437(unittest.TestCase):
    def test_table_has_256_glyphs(self):
        self.assertEqual(len(view.CP437), 256)
        self.assertEqual(len(set(view.CP437)), 255)    # 0x00 and 0x20 are both a blank
        self.assertEqual(view.CP437[0], " ")

    def test_blocks(self):
        for byte, ch in {0xB0: "░", 0xB1: "▒", 0xB2: "▓", 0xDB: "█", 0xDC: "▄", 0xDF: "▀",
                         0xDD: "▌", 0xDE: "▐", 0xC9: "╔", 0xCD: "═", 0xBA: "║", 0xEE: "ε",
                         0xF8: "°", 0xFA: "·", 0xFE: "■"}.items():
            self.assertEqual(view.decode_cp437(bytes([byte])), ch, hex(byte))

    def test_high_half_agrees_with_pythons_codec(self):
        high = bytes(range(0x80, 0x100))
        self.assertEqual(view.decode_cp437(high), high.decode("cp437"))

    def test_controls_are_pictures_not_noises(self):
        self.assertEqual(view.decode_cp437(b"\x01\x03\x07\x0e\x7f"), "☺♥•♫⌂")

    def test_round_trip(self):
        self.assertEqual(view.decode_cp437(view.encode_cp437("ε3 ░▒▓█ ╔═╗")), "ε3 ░▒▓█ ╔═╗")
        self.assertEqual(view.encode_cp437("█"), b"\xdb")

    def test_pieces_are_cp437_not_utf8(self):
        for name in view.PIECES:
            data = view.load(name)
            self.assertIn(b"\xdb", data, name)
            self.assertNotIn("█".encode("utf-8"), data, name)


class Sauce(unittest.TestCase):
    def test_round_trip(self):
        art = b"\x1b[0;1;33;40mHi\r\n"
        data = art + view.build_sauce("Lamp", "Flutter", "Moth Crew", "20261209", len(art), 1,
                                      comments=["one", "two"])
        got, s = view.parse_sauce(data)
        self.assertEqual(got, art)
        self.assertEqual((s["title"], s["author"], s["group"], s["date"]),
                         ("Lamp", "Flutter", "Moth Crew", "20261209"))
        self.assertEqual((s["width"], s["lines"], s["ice"], s["filesize"]), (80, 1, True, len(art)))
        self.assertEqual((s["datatype"], s["filetype"], s["font"]), (1, 1, "IBM VGA"))
        self.assertEqual(s["comments"], ["one", "two"])

    def test_record_is_128_bytes_after_eof(self):
        rec = view.build_sauce("T", "A", "G", "20261209", 0, 1)
        self.assertEqual(len(rec), 129)
        self.assertEqual(rec[:1], b"\x1a")
        self.assertEqual(rec[1:8], b"SAUCE00")

    def test_too_long_is_refused(self):
        with self.assertRaises(ValueError):
            view.build_sauce("x" * 36, "A", "G", "20261209", 0, 1)

    def test_no_sauce(self):
        self.assertEqual(view.parse_sauce(b"plain\x1ajunk"), (b"plain", None))

    def test_every_piece_is_signed(self):
        for name in view.PIECES:
            data = view.load(name)
            art, s = view.parse_sauce(data)
            self.assertEqual((s["author"], s["group"], s["width"], s["ice"]),
                             ("Flutter", "Moth Crew", 80, True), name)
            self.assertEqual(s["filesize"], len(art))
            self.assertTrue(s["title"], name)


class Escapes(unittest.TestCase):
    def test_cursor_moves(self):
        scr = screen(b"abc\x1b[2Dz\x1b[3;5HX\x1b[1AY\x1b[2BZ\x1b[10GQ")
        lines = text(scr)
        self.assertEqual(lines[0], "azc")
        self.assertEqual(lines[1], "     Y")
        self.assertEqual(lines[2], "    X")
        self.assertEqual(lines[3], "      Z  Q")

    def test_forward_jump_leaves_cells_blank(self):
        self.assertEqual(text(screen(b"a\x1b[5Cb")), ["a     b"])

    def test_save_and_restore(self):
        self.assertEqual(text(screen(b"ab\x1b[s\r\ncd\x1b[uE")), ["abE", "cd"])

    def test_colours_and_reset(self):
        scr = screen(b"\x1b[1;31;44mA\x1b[0mB\x1b[33mC\x1b[5;42mD\x1b[39;49mE")
        row = scr.rows[0]
        self.assertEqual(row[0], ("A", 9, 4))      # bold red is bright red
        self.assertEqual(row[1], ("B", 7, 0))      # reset: grey on black
        self.assertEqual(row[2], ("C", 3, 0))
        self.assertEqual(row[3], ("D", 3, 10))     # iCE: blink is a bright background
        self.assertEqual(row[4], ("E", 7, 8))      # 49 resets the colour, not the blink

    def test_blink_without_ice_stays_dark(self):
        self.assertEqual(screen(b"\x1b[5;42mD", ice=False).rows[0][0], ("D", 7, 2))

    def test_empty_sgr_is_a_reset(self):
        self.assertEqual(screen(b"\x1b[1;35m\x1b[mx").rows[0][0], ("x", 7, 0))

    def test_wrap_at_80(self):
        lines = text(screen(b"#" * 80 + b"next"))
        self.assertEqual(lines, ["#" * 80, "next"])

    def test_deferred_wrap_then_crlf_makes_no_blank_line(self):
        self.assertEqual(text(screen(b"#" * 80 + b"\r\nnext")), ["#" * 80, "next"])

    def test_eof_stops_reading(self):
        self.assertEqual(text(screen(b"art\x1aSAUCE00 junk")), ["art"])

    def test_colour_output_uses_bright_codes(self):
        out = screen(b"\x1b[1;5;33;46mX").lines(colour=True)[0]
        self.assertIn("\x1b[0;93;106m", out)
        self.assertTrue(out.endswith("\x1b[0m"))

    def test_clear_and_erase(self):
        self.assertEqual(text(screen(b"junk\x1b[2Jok")), ["ok"])
        self.assertEqual(text(screen(b"abcdef\x1b[3D\x1b[K")), ["abc"])


class Pieces(unittest.TestCase):
    STABLE = {  # sha256 prefixes of the plain and the colour rendering
        "porch-lamp.ans": ("337ea5298bdcbe75", "728dfd07f69e4d0f"),
        "moth-crew.ans": ("0a60df83a265727c", "95c9113cf2ba8cf9"),
        "porch-bbs.ans": ("717dce5c3efd17f5", "efdb20f58673d997"),
    }

    def test_committed_files_match_the_drawings(self):
        for name, data in build.pieces().items():
            self.assertEqual(view.load(name), data, name)

    def test_build_is_reproducible(self):
        self.assertEqual(build.pieces(), build.pieces())

    def test_stable_renderings(self):
        for name, (plain, colour) in self.STABLE.items():
            data = view.load(name)
            for want, c in ((plain, False), (colour, True)):
                got = hashlib.sha256("\n".join(view.render(data, c)).encode()).hexdigest()[:16]
                self.assertEqual(got, want, "%s colour=%s" % (name, c))

    def test_80_columns_and_sauce_line_count(self):
        for name in view.PIECES:
            data = view.load(name)
            lines = view.render(data, False)
            self.assertTrue(all(len(l) <= 80 for l in lines), name)
            self.assertGreaterEqual(view.parse_sauce(data)[1]["lines"], len(lines))

    def test_what_is_in_them(self):
        porch = view.render(view.load("porch-lamp.ans"), False)
        self.assertIn("▐███▌", porch[7])
        self.assertIn("ε3", "".join(porch))
        crew = "\n".join(view.render(view.load("moth-crew.ans"), False))
        self.assertIn("°\\    /°", crew)
        self.assertIn("a moth crew production", crew)
        bbs = view.render(view.load("porch-bbs.ans"), False)
        self.assertEqual(bbs[-2], "Enter your handle: FLUTTER")
        self.assertEqual(bbs[-1], "Password: ********")
        self.assertIn("▐██▀▄▄;▄▄▀███▌", "".join(bbs))


class Door(unittest.TestCase):
    def run_view(self, *args, env=None):
        e = dict(os.environ)
        e.pop("NO_COLOR", None)
        e.update(env or {})
        return subprocess.run([sys.executable, os.path.join(HERE, "view.py"), *args],
                              capture_output=True, text=True, env=e, stdin=subprocess.DEVNULL, timeout=20)

    def test_sample_is_quick_and_plain_when_piped(self):
        t = time.monotonic()
        r = self.run_view("--sample")
        self.assertLess(time.monotonic() - t, 10)
        self.assertEqual(r.returncode, 0)
        self.assertNotIn("\x1b", r.stdout)
        for name in view.PIECES:
            self.assertIn(name, r.stdout)

    def test_no_color_beats_color(self):
        r = self.run_view("porch-lamp.ans", "--color", env={"NO_COLOR": "1"})
        self.assertNotIn("\x1b", r.stdout)
        self.assertIn("\x1b[", self.run_view("porch-lamp.ans", "--color").stdout)

    def test_baud_is_instant_when_not_a_tty(self):
        t = time.monotonic()
        r = self.run_view("porch-bbs.ans", "--baud", "300", "--plain")
        self.assertLess(time.monotonic() - t, 5)
        self.assertIn("FLUTTER", r.stdout)

    def test_sauce_flag(self):
        r = self.run_view("moth-crew.ans", "--sauce")
        self.assertIn("Title    MOTH CREW", r.stdout)
        self.assertIn("Group    Moth Crew", r.stdout)

    def test_bad_args(self):
        self.assertEqual(self.run_view().returncode, 2)
        self.assertEqual(self.run_view("porch-lamp.ans", "--baud", "fast").returncode, 2)
        self.assertEqual(self.run_view("nope.ans").returncode, 1)

    def test_crawl_paces_and_keeps_escapes_whole(self):
        out = io.StringIO()
        t = time.monotonic()
        self.assertEqual(view.crawl("\x1b[0;93;40m" + "x" * 60, 2400, out), 0)
        self.assertGreater(time.monotonic() - t, 0.15)   # 61 tokens at 240 a second
        self.assertEqual(list(view.tokens("a\x1b[1;2Hb"))[1], "\x1b[1;2H")
        self.assertTrue(out.getvalue().endswith("\x1b[0m\x1b[?25h"))


if __name__ == "__main__":
    unittest.main()

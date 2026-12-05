#!/usr/bin/env python3
"""Tests for Mrs Quireworth's cross-stitch charts. Run: python3 test.py"""

import os
import tempfile
import unittest
import xml.etree.ElementTree as ET

import stitch

SVG = "{http://www.w3.org/2000/svg}"


class Patterns(unittest.TestCase):
    def setUp(self):
        self.patterns = stitch.load_all()

    def test_there_are_four(self):
        self.assertEqual(len(self.patterns), 4)

    def test_grids_are_rectangular(self):
        for p in self.patterns:
            widths = {len(r) for r in p.rows}
            self.assertEqual(len(widths), 1, f"{p.name} is ragged: {widths}")

    def test_every_stitch_has_a_thread(self):
        for p in self.patterns:
            used = set("".join(p.rows)) - {stitch.EMPTY}
            self.assertLessEqual(used, set(stitch.THREADS), p.name)

    def test_symbols_are_unique(self):
        symbols = [t.symbol for t in stitch.THREADS.values()]
        self.assertEqual(len(symbols), len(set(symbols)))
        numbers = [t.number for t in stitch.THREADS.values()]
        self.assertEqual(len(numbers), len(set(numbers)))

    def test_ragged_grid_is_refused(self):
        bad = stitch.Pattern("bad", "Bad", "", ["KK", "K"])
        with self.assertRaises(ValueError):
            stitch.check_pattern(bad)

    def test_unknown_thread_is_refused(self):
        bad = stitch.Pattern("kale", "Kale", "", ["KQ"])
        with self.assertRaises(ValueError):
            stitch.check_pattern(bad)


class Sums(unittest.TestCase):
    def test_counts_add_up(self):
        for p in stitch.load_all():
            counts = stitch.stitch_counts(p.rows)
            filled = sum(ch != stitch.EMPTY for row in p.rows for ch in row)
            self.assertEqual(sum(counts.values()), filled, p.name)
            self.assertNotIn(stitch.EMPTY, counts)

    def test_counts_small_example(self):
        self.assertEqual(stitch.stitch_counts(["KK.", ".WK"]), {"K": 3, "W": 1})

    def test_finished_size(self):
        (w_in, h_in), (w_cm, h_cm) = stitch.finished_size(28, 14)
        self.assertEqual((w_in, h_in), (2.0, 1.0))
        self.assertEqual((w_cm, h_cm), (5.1, 2.5))  # 5.08 and 2.54, rounded
        (w_in, _), (w_cm, _) = stitch.finished_size(24, 24)
        self.assertAlmostEqual(w_in, 24 / 14, places=2)
        self.assertAlmostEqual(w_cm, 24 / 14 * 2.54, places=1)

    def test_finished_size_other_counts(self):
        (w_in, _), _ = stitch.finished_size(36, 36, count=18)
        self.assertEqual(w_in, 2.0)


class Charts(unittest.TestCase):
    def test_svgs_are_well_formed(self):
        for p in stitch.load_all():
            root = ET.fromstring(stitch.render_svg(p).encode("utf-8"))
            self.assertEqual(root.tag, SVG + "svg", p.name)

    def test_legend_lists_every_thread_used(self):
        for p in stitch.load_all():
            svg = stitch.render_svg(p)
            for ch, n in stitch.stitch_counts(p.rows).items():
                t = stitch.THREADS[ch]
                self.assertIn(f"No. {t.number}, {t.name}", svg)
                self.assertIn(f"{n} stitches", svg)

    def test_one_square_per_stitch(self):
        for p in stitch.load_all():
            root = ET.fromstring(stitch.render_svg(p).encode("utf-8"))
            filled = sum(ch != stitch.EMPTY for row in p.rows for ch in row)
            used = len(stitch.stitch_counts(p.rows))
            rects = root.findall(f".//{SVG}rect")
            # background + one per stitch + one swatch per legend line
            self.assertEqual(len(rects), 1 + filled + used, p.name)

    def test_four_centre_arrows(self):
        root = ET.fromstring(stitch.render_svg(stitch.load_all()[0]).encode())
        self.assertEqual(len(root.findall(f".//{SVG}polygon")), 4)

    def test_builds_are_deterministic(self):
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            for pa, pb in zip(stitch.build_all(a), stitch.build_all(b)):
                with open(pa, "rb") as fa, open(pb, "rb") as fb:
                    self.assertEqual(fa.read(), fb.read())

    def test_committed_charts_are_fresh(self):
        for p in stitch.load_all():
            path = os.path.join(stitch.CHART_DIR, p.name + ".svg")
            with open(path, encoding="utf-8") as fh:
                self.assertEqual(fh.read(), stitch.render_svg(p),
                                 f"{p.name}.svg is stale: run python3 stitch.py")

    def test_preview(self):
        for p in stitch.load_all():
            plain = stitch.preview(p, colour=False)
            self.assertNotIn("\x1b", plain)
            self.assertIn(p.title, plain)
            self.assertIn("\x1b[48;2;", stitch.preview(p))


if __name__ == "__main__":
    unittest.main(verbosity=2)

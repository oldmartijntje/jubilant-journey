"""Inspections for Form HONK-One (Baron Gerald's tax return). Stdlib unittest, no TeX needed.

    python3 -m unittest projects/goose-tax-return/test_honk.py
"""
import io
import os
import re
import sys
import unittest
from contextlib import redirect_stdout

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import honk  # noqa: E402

with open(honk.TEX, encoding="utf-8") as _f:
    TEX = _f.read()


class NumbersInWords(unittest.TestCase):
    def test_words_to_number(self):
        for words, n in [("Nought", 0), ("One", 1), ("Forty-One", 41), ("Forty-Nine", 49),
                         ("Thirty-Eight", 38), ("Seventeen", 17), ("Twenty", 20),
                         ("One Hundred and Seventy", 170),
                         ("Two Thousand and Twenty-Six", 2026)]:
            self.assertEqual(honk.words_to_number(words), n, words)

    def test_round_trip(self):
        for n in list(range(0, 130)) + [170, 999, 1000, 2026, 4500, 12345]:
            self.assertEqual(honk.words_to_number(honk.number_to_words(n)), n)

    def test_nonsense_is_refused(self):
        for bad in ["HONK", "", "Forty-Honk"]:
            with self.assertRaises(ValueError):
                honk.words_to_number(bad)


class TheTwist(unittest.TestCase):
    def test_the_form_has_no_stray_digits(self):
        self.assertEqual(honk.stray_digits(TEX), [])

    def test_lengths_and_plumbing_are_allowed(self):
        for ok in [r"\usepackage[margin=22mm,headheight=14pt]{geometry}",
                   r"\renewcommand\headrulewidth{0.4pt}", r"\\[-1mm]", r"\vspace{.5em}",
                   r"\dimexpr\linewidth-2\fboxsep\relax",
                   r"\newcommand\honkbox[3]{#1 & #2 & #3}",
                   r"\newcommand{\gerald}[1]{#1}", r"\newenvironment{boxes}[2]{}{}"]:
            self.assertEqual(honk.stray_digits(ok), [], ok)

    def test_numerals_are_caught(self):
        for bad in [r"Bread received: 41 slices", r"\honkbox{1}{bread}{Forty-One}",
                    r"Dated 10 December", r"Box Twenty-1", r"\setcounter{page}{3}",
                    r"% a comment from 2026"]:
            self.assertTrue(honk.stray_digits(bad), bad)

    def test_no_numeral_printing_commands(self):
        self.assertEqual(honk.banned_commands(TEX), [])
        self.assertEqual(honk.banned_commands(r"Dated \today, page \arabic{page}"),
                         ["\\today", "\\arabic"])

    def test_page_numbers_are_words(self):
        self.assertIn(r"\renewcommand\thepage{\goosewords{\value{page}}}", TEX)
        self.assertIn(r"\renewcommand\thesection{Part \goosewords{\value{section}}}", TEX)
        cases = re.search(r"\\ifcase#1(.*?)\\else", TEX, re.S).group(1)
        names = [w.strip() for w in cases.split(r"\or")]
        self.assertEqual([honk.words_to_number(w) for w in names], list(range(0, 21)))
        # "Page Two of Three": the last page is a label, written in words by \thepage
        self.assertIn(r"\pageref{goose-last}", TEX)
        self.assertTrue(TEX.rstrip().endswith("\\label{goose-last}\n\\end{document}"))

    def test_no_numbered_lists_or_footnotes(self):
        # enumerate and footnote marks would print numerals of their own
        self.assertNotIn("\\begin{enumerate}", TEX)
        self.assertNotRegex(TEX, r"\\footnote(?![a-zA-Z])")


class TheBoxes(unittest.TestCase):
    def setUp(self):
        self.boxes = honk.boxes(TEX)

    def test_twenty_boxes_in_order(self):
        self.assertEqual([b["box"] for b in self.boxes], list(range(1, 21)))

    def test_the_famous_figures(self):
        by = {b["box"]: b for b in self.boxes}
        self.assertEqual(by[1]["amount"], 41)
        self.assertIn("tourists", by[1]["desc"])
        self.assertIn("pond, maintenance of", by[6]["desc"])
        self.assertIn("Glaring", by[11]["desc"])
        self.assertEqual(by[19]["amount"], 1)
        self.assertEqual(by[20]["amount"], 0)
        self.assertIn("HONK", by[20]["desc"])

    def test_the_return_is_arithmetically_correct(self):
        self.assertEqual(honk.problems(TEX), [])

    def test_tampering_is_caught(self):
        self.assertTrue(honk.problems(TEX.replace("{Forty-One}", "{Fifty}")))
        self.assertTrue(honk.problems(TEX.replace("\\honkbox{Two}", "\\honkbox{Three}")))
        self.assertTrue(honk.problems(TEX.replace("tourists, by hand", "tourists, 41 by hand")))
        taxable = TEX.replace("Seventeen)}{Five}", "Seventeen)}{Nine}")
        self.assertNotEqual(taxable, TEX)
        self.assertTrue(honk.problems(taxable))


class TheDocument(unittest.TestCase):
    def test_signed_with_a_footprint_and_witnessed(self):
        self.assertIn("\\footprint", honk.body(TEX))
        self.assertIn("Bloop", TEX)
        self.assertIn("the Tenth of December, Two Thousand and Twenty-Six", TEX)

    def test_the_revenue_queries_the_pond(self):
        out = io.StringIO()
        with redirect_stdout(out):
            honk.read_letter(TEX)
        letter = out.getvalue()
        self.assertIn("Box Six", letter)
        self.assertIn("pond", letter)
        self.assertIn("Sir Bartholomew Wigglesworth III", letter)
        self.assertIn("not deductible", letter)  # the slice of bread, secretly sent

    def test_read_aloud_and_check_speak_only_in_words(self):
        for args in ([], ["--check"], ["--letter"]):
            out = io.StringIO()
            with redirect_stdout(out):
                code = honk.main(args)
            self.assertEqual(code, 0)
            self.assertNotRegex(out.getvalue(), r"\d", args)

    def test_braces_balance(self):
        s = re.sub(r"\\[{}%]", "", "\n".join(re.sub(r"(?<!\\)%.*", "", l) for l in TEX.splitlines()))
        depth = 0
        for ch in s:
            depth += {"{": 1, "}": -1}.get(ch, 0)
            self.assertGreaterEqual(depth, 0)
        self.assertEqual(depth, 0)

    def test_environments_balance(self):
        begins = re.findall(r"\\begin\{(\w+)\}", TEX)
        ends = re.findall(r"\\end\{(\w+)\}", TEX)
        self.assertEqual(sorted(begins), sorted(ends))


if __name__ == "__main__":
    unittest.main()

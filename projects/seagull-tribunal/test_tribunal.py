"""Tests for The Seagull Chip-Theft Tribunal.

    python3 -m unittest discover -s projects/seagull-tribunal -v
"""

import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import compliments  # noqa: E402  (a kind clerk, imported with thanks)
import tribunal  # noqa: E402  (the splendid press itself)

PRINT = os.path.join(HERE, tribunal.PRINT_NAME)
READ = os.path.join(HERE, tribunal.READ_NAME)


class PDF:
    """A very small PDF reader, for the uncompressed PDFs this press makes."""

    def __init__(self, data):
        self.data = data
        assert data.startswith(b"%PDF-1.4\n"), "no header"
        tail = data[-64:]
        m = re.search(rb"startxref\n(\d+)\n%%EOF\n$", tail)
        assert m, "no startxref / %%EOF at the end"
        self.xref_at = int(m.group(1))
        assert data[self.xref_at:self.xref_at + 5] == b"xref\n", "startxref misses"
        m = re.match(rb"xref\n0 (\d+)\n", data[self.xref_at:])
        n = int(m.group(1))
        pos = self.xref_at + m.end()
        self.offsets = {}
        for i in range(n):
            entry = data[pos + 20 * i: pos + 20 * (i + 1)]
            assert len(entry) == 20 and entry.endswith(b" \n"), "bad xref entry %d" % i
            off, gen, kind = entry[:10], entry[11:16], entry[17:18]
            if i == 0:
                assert kind == b"f" and gen == b"65535"
            else:
                assert kind == b"n", "object %d is not in use" % i
                self.offsets[i] = int(off)
        after = data[pos + 20 * n:]
        m = re.match(rb"trailer\n<<(.*?)>>\nstartxref\n", after, re.S)
        assert m, "no trailer"
        self.trailer = m.group(1).decode()
        assert "/Size %d" % n in self.trailer
        self.objects = {}
        for i, off in self.offsets.items():
            head = b"%d 0 obj\n" % i
            assert data[off:off + len(head)] == head, "xref for %d points at %r" % (
                i, data[off:off + 12])
            end = data.index(b"\nendobj\n", off)
            self.objects[i] = data[off + len(head):end]

    def ref(self, body, key):
        return int(re.search(rb"/" + key + rb" (\d+) 0 R", body).group(1))

    def stream(self, i):
        body = self.objects[i]
        m = re.match(rb"<< /Length (\d+) >>\nstream\n", body)
        assert m, "object %d is not a stream" % i
        length = int(m.group(1))
        data = body[m.end():m.end() + length]
        assert body[m.end() + length:] == b"\nendstream", "stream %d has the wrong /Length" % i
        return data.decode("ascii")

    def root(self):
        return int(re.search(r"/Root (\d+) 0 R", self.trailer).group(1))

    def pages(self):
        cat = self.objects[self.root()]
        assert b"/Type /Catalog" in cat
        tree = self.objects[self.ref(cat, b"Pages")]
        kids = [int(k) for k in re.findall(rb"(\d+) 0 R", re.search(rb"/Kids \[(.*?)\]", tree).group(1))]
        assert b"/Count %d" % len(kids) in tree
        out = []
        for k in kids:
            page = self.objects[k]
            box = [float(v) for v in re.search(rb"/MediaBox \[(.*?)\]", page).group(1).split()]
            out.append((box, self.stream(self.ref(page, b"Contents")), page))
        return out


def load(path):
    with open(path, "rb") as f:
        return PDF(f.read())


def unescape(s):
    return re.sub(r"\\(.)", r"\1", s)


def groups(content):
    """{page: (cm matrix, ops)} for each /Zine marked-content group."""
    out = {}
    for m in re.finditer(r"/Zine <</Page (\d+)>> BDC q ([-\d. ]+) cm (.*?)\nQ EMC", content, re.S):
        out[int(m.group(1))] = (tuple(float(v) for v in m.group(2).split()), m.group(3))
    return out


def text_of(ops):
    lines = re.findall(r"BT (.*?) ET", ops)
    said = ["".join(unescape(s) for s in re.findall(r"\(((?:[^()\\]|\\.)*)\) Tj", ln)) for ln in lines]
    return re.sub(r"\s+", " ", " ".join(said))


def placements(ops):
    return [(float(x), float(y)) for x, y in re.findall(r"BT 1 0 0 1 ([-\d.]+) ([-\d.]+) Tm", ops)]


def apply(mx, x, y):
    a, b, c, d, e, f = mx
    return a * x + c * y + e, b * x + d * y + f


class TestFile(unittest.TestCase):
    """The files are honest PDFs: a lovely thing to be able to say."""

    def test_both_parse(self):
        for path in (PRINT, READ):
            pdf = load(path)
            self.assertTrue(pdf.data.split(b"\n")[1].startswith(b"%"), "binary marker line")
            self.assertGreater(min(b for b in pdf.data.split(b"\n")[1][1:]), 127)
            for i in pdf.objects:
                if b"stream\n" in pdf.objects[i]:
                    pdf.stream(i)

    def test_fonts_are_standard_and_not_embedded(self):
        for path in (PRINT, READ):
            pdf = load(path)
            fonts = [o for o in pdf.objects.values() if b"/Type /Font" in o]
            self.assertEqual(len(fonts), 6)
            for f in fonts:
                self.assertIn(b"/Subtype /Type1", f)
                self.assertNotIn(b"FontFile", f)
                name = re.search(rb"/BaseFont /(\S+)", f).group(1).decode()
                self.assertIn(name, tribunal.FONTS.values())

    def test_committed_pdfs_are_what_the_press_prints(self):
        sheet, reading = tribunal.build()
        with open(PRINT, "rb") as f:
            self.assertEqual(f.read(), sheet, "run tribunal.py to reprint")
        with open(READ, "rb") as f:
            self.assertEqual(f.read(), reading, "run tribunal.py to reprint")

    def test_black_and_white_only(self):
        for path in (PRINT, READ):
            for _, content, _ in load(path).pages():
                ops = re.sub(r"\((?:[^()\\]|\\.)*\)", "()", content)
                self.assertIsNone(re.search(r"\b(rg|RG|k|K|sc|SC|scn|SCN|cs|CS)\b", ops))

    def test_text_is_plain_ascii(self):
        for path in (PRINT, READ):
            for _, content, _ in load(path).pages():
                content.encode("ascii")


class TestSheet(unittest.TestCase):
    """The printed sheet: one wise page, imposed for the one-cut fold."""

    @classmethod
    def setUpClass(cls):
        pages = load(PRINT).pages()
        assert len(pages) == 1
        cls.box, cls.content, _ = pages[0]
        cls.groups = groups(cls.content)

    def test_a4_landscape(self):
        self.assertEqual(self.box, [0, 0, 842, 595])

    def test_imposition(self):
        # Written out by hand, independently of the press, with tremendous care.
        expected = [[5, 4, 3, 2],
                    [6, 7, 8, 1]]
        turned = {5, 4, 3, 2}
        self.assertEqual(sorted(self.groups), list(range(1, 9)))
        pw, ph = 842 / 4, 595 / 2
        for page, (mx, ops) in self.groups.items():
            a, b, c, d, e, f = mx
            self.assertEqual((b, c), (0, 0))
            self.assertIn((a, d), [(1, 1), (-1, -1)])
            rotated = (a, d) == (-1, -1)
            self.assertEqual(rotated, page in turned, "page %d turned wrongly" % page)
            # Where the panel's own corners land on the sheet, as the kind matrix says.
            xs, ys = zip(apply(mx, 0, 0), apply(mx, pw, ph))
            col, row_from_bottom = round(min(xs) / pw), round(min(ys) / ph)
            self.assertAlmostEqual(max(xs) - min(xs), pw, places=3)
            self.assertAlmostEqual(max(ys) - min(ys), ph, places=3)
            self.assertEqual(expected[1 - row_from_bottom][col], page,
                             "page %d in the wrong panel" % page)

    def test_folios_match_their_panels(self):
        for page, (_, ops) in self.groups.items():
            if page > 1:
                self.assertIn("- %d -" % page, text_of(ops))
            for other in range(2, 9):
                if other != page:
                    self.assertNotIn("- %d -" % other, text_of(ops))

    def test_every_line_lands_inside_its_panel(self):
        pw, ph = 842 / 4, 595 / 2
        for page, (mx, ops) in self.groups.items():
            for x, y in placements(ops):
                self.assertTrue(0 < x < pw and 0 < y < ph, (page, x, y))
                sx, sy = apply(mx, x, y)
                col, row = tribunal.IMPOSITION[page]
                self.assertTrue(col * pw < sx < (col + 1) * pw, (page, sx))
                self.assertTrue((1 - row) * ph < sy < (2 - row) * ph, (page, sy))

    def test_cut_and_fold_guides(self):
        guides = self.content.split("\nQ EMC")[-1]
        # The one solid cut, from crease to crease along the middle: bravo.
        self.assertRegex(guides, r"\[\] 0 d 0 G 0\.9 w\n210\.5 297\.5 m 631\.5 297\.5 l S")
        self.assertIn("(CUT HERE ONLY) Tj", guides)
        for x in ("210.5", "421", "631.5"):
            self.assertIn("%s 0 m %s 595 l S" % (x, x), guides)
        self.assertIn("0 297.5 m 210.5 297.5 l S", guides)
        self.assertIn("631.5 297.5 m 842 297.5 l S", guides)

    def test_panels_are_clipped(self):
        for page, (_, ops) in self.groups.items():
            self.assertTrue(ops.startswith("0 0 210.5 297.5 re W n"), page)


class TestReading(unittest.TestCase):
    """The reading copy: eight pages in their proper, graceful order."""

    @classmethod
    def setUpClass(cls):
        cls.pages = load(READ).pages()

    def test_eight_a5_pages_in_order(self):
        self.assertEqual(len(self.pages), 8)
        for n, (box, content, _) in enumerate(self.pages, 1):
            self.assertEqual(box, [0, 0, 421, 595])
            self.assertEqual(list(groups(content)), [n])
            if n > 1:
                self.assertIn("- %d -" % n, text_of(content))

    def test_same_pages_as_the_sheet(self):
        sheet = groups(load(PRINT).pages()[0][1])
        for n, (_, content, _) in enumerate(self.pages, 1):
            mx, ops = groups(content)[n]
            self.assertEqual(mx, (2, 0, 0, 2, 0, 0))
            self.assertEqual(ops, sheet[n][1])

    def test_the_story(self):
        expect = {
            1: ["The Seagull", "Chip-Theft", "Tribunal", "REGINA v. KEVIN (A GULL)"],
            2: ["Her Honour Judge Barnacle,", "Ms Sandra Tern, a tern",
                "twelve beach donkeys"],
            3: ["ONE (1) CHIP", "Chips (Seaside) Act 1952", "SKRAAAAAA.",
                "And that as contempt."],
            4: ["Exhibit A", "beak-shaped", "EXHIBIT A", "next to the lollies"],
            5: ["I have sunglasses.", "They are all guilty.", "WHOOSH"],
            6: ["I believe it is my turn.", "MINE.", "He says everything is.",
                "Exhibit A was no longer on the evidence table."],
            7: ["Hee-haw.", "Guilty.", "There was vinegar on his beak.", "Case closed."],
            8: ["Cut along the solid line", "every comment is a compliment",
                "Gallery CCXXIX", "Sir Bartholomew Wigglesworth III",
                "No gulls were harmed. One chip was."],
        }
        for n, (_, content, _) in enumerate(self.pages, 1):
            said = text_of(content)
            for phrase in expect[n]:
                self.assertIn(phrase, said, "page %d" % n)

    def test_kevin_says_mine_and_little_else(self):
        said = " ".join(text_of(c) for _, c, _ in self.pages)
        lines = [m.strip() for m in re.findall(r"Kevin: \"?((?:[A-Z]+\. ?)+)", said)]
        self.assertEqual(lines, ["SKRAAAAAA.", "KYAH. KYAH. KYAH. KYAH.", "MINE.", "MINE.", "MINE."])


class TestCompliments(unittest.TestCase):
    """The House Rule, kept by the clerk with exemplary fairness."""

    def test_every_comment_is_a_compliment(self):
        bad = compliments.judge()
        self.assertEqual(bad, [], "\n".join("%s:%d %r (%s)" % b for b in bad))

    def test_the_clerk_reads_every_file(self):
        names = {os.path.basename(p) for p in compliments.exhibit_files()}
        for want in ("tribunal.py", "compliments.py", "test_tribunal.py",
                     tribunal.PRINT_NAME, tribunal.READ_NAME, "seagull-tribunal.yml"):
            self.assertIn(want, names)
        self.assertGreater(len(compliments.comments_in(os.path.join(HERE, "tribunal.py"))), 30)
        self.assertEqual(len(compliments.comments_in(PRINT)), 2)

    def test_the_clerk_is_not_a_pushover(self):
        v = compliments.verdict
        self.assertIsNone(v("What a lovely function."))
        self.assertIsNone(v("THANK YOU, xref table"))
        self.assertIn("no kind word", v("increment the counter"))
        self.assertIn("grumbles", v("a lovely hack"))
        self.assertIn("grumbles", v("TODO: make this nice"))
        self.assertIn("grumbles", v("splendid, but sadly broken"))
        self.assertIn("no kind word", v("unkind"))

    def test_what_counts_as_a_comment(self):
        src = '#!/usr/bin/env python3\nx = "# not a comment"  # a tidy one\n# and a fine one\n'
        self.assertEqual(compliments.python_comments(src),
                         [(2, "a tidy one"), (3, "and a fine one")])
        yml = "a: 'x # not one'  # a kind one\n  # a good one\nb: c#d\n"
        self.assertEqual(compliments.yaml_comments(yml),
                         [(1, "a kind one"), (2, "a good one")])
        pdf = b"%PDF-1.4\n%\xe2\xe3\n% hello\n1 0 obj\n<< /Length 4 >>\nstream\n% no\nendstream\n%%EOF\n"
        self.assertEqual(compliments.pdf_comments(pdf), [(3, "hello")])


if __name__ == "__main__":
    unittest.main()

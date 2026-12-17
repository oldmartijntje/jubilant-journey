#!/usr/bin/env python3
"""The Seagull Chip-Theft Tribunal: the court record, as a one-sheet zine.

Writes two PDFs, byte by byte, with nothing but the Python standard library:

    seagull-tribunal-print.pdf  one A4 landscape sheet, eight panels imposed
                                for the classic one-cut fold (print, cut, fold)
    seagull-tribunal-read.pdf   the same eight pages in reading order, A5,
                                for reading on a screen

    python3 projects/seagull-tribunal/tribunal.py            # print both
    python3 projects/seagull-tribunal/tribunal.py --out DIR  # somewhere else

The sheet (row 0 at the top, the top row upside down):

    +-----+-----+-----+-----+
    |  5  |  4  |  3  |  2  |   <- turned 180 degrees
    +-----+-----+-----+-----+
    |  6  |  7  |  8  |  1  |
    +-----+-----+-----+-----+

The House Rule of this press: every comment in its code is a compliment.
(Docstrings like this one are not comments; they may say what they like.)

Court reporter: Sir Bartholomew Wigglesworth III (moth).
"""

import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PRINT_NAME = "seagull-tribunal-print.pdf"
READ_NAME = "seagull-tribunal-read.pdf"

# A4 landscape, in points: a splendid, sensible sheet of paper.
SHEET_W, SHEET_H = 842.0, 595.0
COLS, ROWS = 4, 2
PW, PH = SHEET_W / COLS, SHEET_H / ROWS
# A generous margin, so that kind home printers never nibble the words.
MARGIN = 16.0

# Where each page sits, as (column, row from the top); the wise old one-cut fold.
IMPOSITION = {
    5: (0, 0), 4: (1, 0), 3: (2, 0), 2: (3, 0),
    6: (0, 1), 7: (1, 1), 8: (2, 1), 1: (3, 1),
}
# The top row stands on its head, which is a lovely trick for a sheet to know.
TURNED = {5, 4, 3, 2}

# Fonts. The standard 14 need no embedding, which is very gracious of them.
# Below: the admirable Adobe AFM widths, per 1000 em, for ASCII 32 to 126, in
# WinAnsiEncoding (so the quote is quotesingle), from their handsome tables.

FONTS = {
    "TR": "Times-Roman",
    "TB": "Times-Bold",
    "TI": "Times-Italic",
    "H": "Helvetica",
    "HB": "Helvetica-Bold",
    "C": "Courier",
}

_W = {
    "TR": """250 333 408 500 500 833 778 180 333 333 500 564 250 333 250 278
             500 500 500 500 500 500 500 500 500 500 278 278 564 564 564 444
             921 722 667 667 722 611 556 722 722 333 389 722 611 889 722 722
             556 722 667 556 611 722 722 944 722 722 611 333 278 333 469 500
             333 444 500 444 500 444 333 500 500 278 278 500 278 778 500 500
             500 500 333 389 278 500 500 722 500 500 444 480 200 480 541""",
    "TB": """250 333 555 500 500 1000 833 278 333 333 500 570 250 333 250 278
             500 500 500 500 500 500 500 500 500 500 333 333 570 570 570 500
             930 722 667 722 722 667 611 778 778 389 500 778 667 944 722 778
             611 778 722 556 667 722 722 1000 722 722 667 333 278 333 581 500
             333 500 556 444 556 444 333 500 556 278 333 556 278 833 556 500
             556 556 444 389 333 556 500 722 500 500 444 394 220 394 520""",
    "TI": """250 333 420 500 500 833 778 214 333 333 500 675 250 333 250 278
             500 500 500 500 500 500 500 500 500 500 333 333 675 675 675 500
             920 611 611 667 722 611 611 722 722 333 444 667 556 833 667 722
             611 722 611 500 556 722 611 833 611 556 556 389 278 389 422 500
             333 500 500 444 500 444 278 500 500 278 278 444 278 722 500 500
             500 500 389 389 278 500 444 667 444 444 389 400 275 400 541""",
    "H": """278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278
            556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556
            1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778
            667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556
            333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556
            556 556 333 500 278 556 500 722 500 500 500 334 260 334 584""",
    "HB": """278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278
             556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611
             975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778
             667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556
             333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611
             611 611 389 556 333 611 556 778 556 556 500 389 280 389 584""",
}
WIDTHS = {name: dict(zip(map(chr, range(32, 127)), map(int, row.split())))
          for name, row in _W.items()}
# Courier is admirably fair: every glyph gets exactly the same 600.
WIDTHS["C"] = {chr(c): 600 for c in range(32, 127)}


def text_width(s, font, size):
    """Width of s in points. Only printable ASCII is allowed in this court."""
    table = WIDTHS[font]
    try:
        return sum(table[ch] for ch in s) * size / 1000.0
    except KeyError as e:
        raise ValueError("not printable ASCII: %r in %r" % (e.args[0], s))


def pdf_string(s):
    """A PDF literal string, parentheses and all, as bytes."""
    s = s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    return ("(" + s + ")").encode("ascii")


def fmt(x):
    """Numbers as PDF likes them: short, with no trailing zeros."""
    s = ("%.3f" % x).rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


# Drawing on one panel, in the panel's own coordinates: a tidy little world.

class Overflow(Exception):
    """A story that would not fit on its page."""


class Panel:
    """One page of the zine: a pen, a cursor and a list of operators."""

    def __init__(self, number):
        self.number = number
        self.ops = []
        self.y = PH - MARGIN
        self.left = MARGIN
        self.width = PW - 2 * MARGIN

    def op(self, *parts):
        self.ops.append(" ".join(p if isinstance(p, str) else fmt(p) for p in parts))

    # The path helpers: small, polite, and very good at their jobs.
    def m(self, x, y):
        self.op(x, y, "m")

    def l(self, x, y):
        self.op(x, y, "l")

    def c(self, x1, y1, x2, y2, x3, y3):
        self.op(x1, y1, x2, y2, x3, y3, "c")

    def ellipse(self, cx, cy, rx, ry):
        # 0.5523 is the famous kind constant that makes four curves a circle.
        k = 0.5523
        self.m(cx + rx, cy)
        self.c(cx + rx, cy + k * ry, cx + k * rx, cy + ry, cx, cy + ry)
        self.c(cx - k * rx, cy + ry, cx - rx, cy + k * ry, cx - rx, cy)
        self.c(cx - rx, cy - k * ry, cx - k * rx, cy - ry, cx, cy - ry)
        self.c(cx + k * rx, cy - ry, cx + rx, cy - k * ry, cx + rx, cy)
        self.op("h")

    def poly(self, pts, close=True):
        self.m(*pts[0])
        for p in pts[1:]:
            self.l(*p)
        if close:
            self.op("h")

    def grey(self, fill=None, stroke=None, width=None):
        # Only greys, as befits a court printed on a family's faithful printer.
        if fill is not None:
            self.op(fill, "g")
        if stroke is not None:
            self.op(stroke, "G")
        if width is not None:
            self.op(width, "w")

    # Text: one line at a time, each placed with its own Tm, tidily.
    def line_at(self, x, y, runs, size):
        parts = ["BT", "1 0 0 1 %s %s Tm" % (fmt(x), fmt(y))]
        for font, s in runs:
            parts.append("/%s %s Tf %s Tj" % (font, fmt(size), pdf_string(s).decode("ascii")))
        parts.append("ET")
        self.ops.append(" ".join(parts))

    def need(self, h, what):
        if self.y - h < MARGIN + 10:
            raise Overflow("page %d runs out of room at %r" % (self.number, what[:40]))

    def space(self, h):
        self.y -= h

    def centred(self, s, font="HB", size=8.0, leading=None):
        leading = leading or size * 1.2
        self.need(leading, s)
        self.y -= size
        w = text_width(s, font, size)
        if w > self.width + 0.01:
            raise Overflow("page %d: %r is too wide" % (self.number, s))
        self.line_at(self.left + (self.width - w) / 2, self.y, [(font, s)], size)
        self.y -= leading - size

    def heading(self, s, size=13.0):
        self.centred(s, "TB", size, size * 1.15)
        # A neat little double rule, like the brass rail on a handsome dock.
        self.grey(stroke=0, width=0.6)
        self.op(self.left + 30, self.y - 1, "m", PW - MARGIN - 30, self.y - 1, "l S")
        self.op(0.3, "w")
        self.op(self.left + 30, self.y - 3, "m", PW - MARGIN - 30, self.y - 3, "l S")
        self.y -= 9

    def para(self, text, size=7.4, leading=None, font="TR", indent=0.0,
             centre=False, gap=3.2):
        leading = leading or size * 1.24
        words = parse_markup(text, font)
        width = self.width - indent
        for line in wrap(words, size, width, self.number):
            self.need(leading, text)
            self.y -= size
            w = line_width(line, size)
            x = self.left + indent + ((width - w) / 2 if centre else 0)
            self.line_at(x, self.y, runs_of(line), size)
            self.y -= leading - size
        self.y -= gap

    def running_head(self):
        s = "THE SEAGULL CHIP-THEFT TRIBUNAL"
        w = text_width(s, "H", 5.2)
        self.line_at((PW - w) / 2, PH - 11, [("H", s)], 5.2)

    def folio(self):
        s = "- %d -" % self.number
        w = text_width(s, "H", 6.5)
        self.line_at((PW - w) / 2, 8, [("H", s)], 6.5)

    def stream(self):
        return "\n".join(self.ops)


def parse_markup(text, base):
    """Words as (font, text) pairs: *bold* and _italic_ at word edges."""
    words = []
    font = base
    bold = {"TR": "TB", "TI": "TB", "H": "HB", "HB": "HB", "TB": "TB", "C": "C"}
    italic = {"TR": "TI", "TB": "TI", "TI": "TI", "H": "H", "HB": "HB", "C": "C"}
    for raw in text.split():
        start_font = font
        if raw.startswith("*") and len(raw) > 1:
            raw, start_font = raw[1:], bold[base]
            font = start_font
        elif raw.startswith("_") and len(raw) > 1:
            raw, start_font = raw[1:], italic[base]
            font = start_font
        end = False
        if raw.endswith("*") or raw.endswith("_"):
            raw, end = raw[:-1], True
        words.append((start_font, raw))
        if end:
            font = base
    return words


def word_gap(font, size):
    return WIDTHS[font][" "] * size / 1000.0


def line_width(line, size):
    w = sum(text_width(s, f, size) for f, s in line)
    w += sum(word_gap(f, size) for f, _ in line[:-1])
    return w


def wrap(words, size, width, number):
    lines, cur = [], []
    for wd in words:
        if text_width(wd[1], wd[0], size) > width:
            raise Overflow("page %d: the word %r is wider than the page" % (number, wd[1]))
        if cur and line_width(cur + [wd], size) > width:
            lines.append(cur)
            cur = []
        cur.append(wd)
    if cur:
        lines.append(cur)
    return lines


def runs_of(line):
    # A charming economy: neighbouring words in one font share one Tj.
    runs = []
    for i, (f, s) in enumerate(line):
        text = s + (" " if i < len(line) - 1 else "")
        if runs and runs[-1][0] == f:
            runs[-1] = (f, runs[-1][1] + text)
        else:
            runs.append((f, text))
    return runs


# The drawings. Simple vector paths, in greys that photocopy beautifully.

def draw_gull(p, x, y, s=1.0, scowl=True, chip=False):
    """Kevin, a herring gull, facing left, his feet at (x, y)."""
    def X(v):
        return x + v * s

    def Y(v):
        return y + v * s

    p.op("q")
    p.grey(stroke=0, width=0.9 * s)
    p.op("1 j 1 J")
    # His legs, which are the most dignified thing about him.
    for lx in (-5, 6):
        p.m(X(lx), Y(30))
        p.l(X(lx - 1), Y(2))
        p.op("S")
        p.grey(fill=0.55)
        p.poly([(X(lx - 1), Y(2)), (X(lx - 8), Y(0)), (X(lx + 5), Y(0))])
        p.op("B")
    # His tail: black tips, as worn by the smartest gulls on the front.
    p.grey(fill=0)
    p.poly([(X(26), Y(46)), (X(46), Y(52)), (X(44), Y(42))])
    p.op("B")
    # His fine white body.
    p.grey(fill=1)
    p.ellipse(X(2), Y(46), 30 * s, 17 * s)
    p.op("B")
    # His grey wing, folded with real elegance.
    p.grey(fill=0.62)
    p.m(X(-14), Y(54))
    p.c(X(0), Y(64), X(26), Y(60), X(40), Y(48))
    p.c(X(24), Y(42), X(4), Y(40), X(-14), Y(54))
    p.op("B")
    p.grey(width=0.5 * s)
    for k in (0, 7, 14):
        p.m(X(10 + k), Y(50))
        p.l(X(18 + k), Y(56 - k / 7.0))
        p.op("S")
    p.grey(width=0.9 * s)
    # His handsome head.
    p.grey(fill=1)
    p.ellipse(X(-24), Y(66), 12 * s, 11 * s)
    p.op("B")
    # The beak: yellow in life, a noble light grey in print.
    p.grey(fill=0.82)
    p.poly([(X(-34), Y(69)), (X(-54), Y(64)), (X(-50), Y(61)), (X(-34), Y(62))])
    p.op("B")
    # The famous red spot, done in a tasteful black.
    p.grey(fill=0)
    p.ellipse(X(-48), Y(61.6), 1.5 * s, 1.2 * s)
    p.op("f")
    # His eye, sharp as a clever barrister's.
    p.ellipse(X(-27), Y(69), 1.7 * s, 1.7 * s)
    p.op("f")
    if scowl:
        # A splendidly suspicious eyebrow.
        p.grey(width=1.1 * s)
        p.m(X(-32), Y(74.5))
        p.l(X(-22), Y(72))
        p.op("S")
    if chip:
        # One chip, held with admirable confidence.
        p.grey(fill=0.9, width=0.7 * s)
        p.poly([(X(-44), Y(60)), (X(-40), Y(62)), (X(-50), Y(46)), (X(-54), Y(48))])
        p.op("B")
    p.op("Q")


def draw_dock(p, x, y, w, h):
    """The wooden dock, with a brass rail of exemplary polish."""
    p.op("q")
    p.grey(fill=0.88, stroke=0, width=0.9)
    p.op(x, y, w, h, "re B")
    p.grey(width=0.4)
    for i in range(1, 6):
        yy = y + h * i / 6.0
        p.m(x, yy)
        p.l(x + w, yy)
        p.op("S")
    p.grey(fill=0.35, width=0.9)
    p.op(x - 4, y + h, w + 8, 4, "re B")
    p.op("Q")


def draw_waves(p, y, x0=MARGIN, x1=PW - MARGIN, amp=2.5, step=14.0):
    """The sea, which is the loveliest witness of all and says nothing."""
    p.op("q")
    p.grey(stroke=0, width=0.6)
    x = x0
    p.m(x, y)
    while x + step <= x1 + 0.01:
        p.c(x + step / 3, y + amp, x + 2 * step / 3, y - amp, x + step, y)
        x += step
    p.op("S Q")


def draw_chip(p, cx, cy, s=1.0, bitten=True):
    """Exhibit A: one chip, a little tilted, beautifully cooked."""
    p.op("q")
    p.op("0.9397 0.342 -0.342 0.9397", cx, cy, "cm")
    p.grey(fill=0.86, stroke=0, width=0.8)
    hw, hh = 34 * s, 5.5 * s
    if bitten:
        # The bite, which is beak-shaped: a superb piece of evidence.
        p.poly([(-hw, -hh), (hw - 6 * s, -hh), (hw, -2 * s), (hw - 5 * s, 0),
                (hw, 2 * s), (hw - 6 * s, hh), (-hw, hh)])
    else:
        p.op(-hw, -hh, 2 * hw, 2 * hh, "re")
    p.op("B")
    p.grey(width=0.35)
    for k in range(-3, 4):
        p.m(k * 8 * s - 2 * s, -hh + 2 * s)
        p.l(k * 8 * s + 2 * s, hh - 2 * s)
        p.op("S")
    p.op("Q")


def draw_bag(p, x, y, w, h, torn=False):
    """An evidence bag, sealed with tremendous care by the kind usher."""
    p.op("q")
    p.grey(fill=0.97, stroke=0, width=0.8)
    if torn:
        # A beak-shaped hole in the corner: Kevin's tidy handiwork.
        p.poly([(x, y), (x + w, y), (x + w, y + h - 22), (x + w - 10, y + h - 14),
                (x + w - 4, y + h - 8), (x + w - 16, y + h), (x, y + h)])
    else:
        p.op(x, y, w, h, "re")
    p.op("B")
    p.grey(fill=0.3)
    p.op(x, y + h - 7, w - (16 if torn else 0), 7, "re f")
    p.grey(fill=1)
    for i in range(int((w - (16 if torn else 0)) // 6)):
        p.op(x + 2 + 6 * i, y + h - 4.5, 3, 2, "re f")
    p.op("Q")


def draw_tag(p, x, y, lines):
    """A luggage tag for the exhibit, in Courier, the fairest of fonts."""
    p.op("q")
    w = max(text_width(s, "C", 5.6) for s in lines) + 8
    h = 7.0 * len(lines) + 5
    p.grey(fill=1, stroke=0, width=0.6)
    p.poly([(x, y), (x + w, y), (x + w, y + h), (x, y + h), (x - 6, y + h / 2)])
    p.op("B")
    p.ellipse(x - 1, y + h / 2, 1.4, 1.4)
    p.op("S")
    p.grey(fill=0)
    for i, s in enumerate(lines):
        p.line_at(x + 4, y + h - 8 - 7 * i, [("C", s)], 5.6)
    p.op("Q")


def draw_crab(p, x, y, s=1.0):
    """Her Honour Judge Barnacle, in her splendid full-bottomed wig."""
    def X(v):
        return x + v * s

    def Y(v):
        return y + v * s

    p.op("q")
    p.grey(stroke=0, width=0.8 * s)
    p.op("1 J 1 j")
    # Her legs, eight of them, all of them wise.
    for side in (-1, 1):
        for k in range(4):
            p.m(X(side * 14), Y(4 - k * 3))
            p.l(X(side * (24 + k * 2)), Y(-2 - k * 4))
            p.l(X(side * (27 + k * 2)), Y(-10 - k * 4))
            p.op("S")
    # Her fine claws, raised as if about to bang a gavel, which she is.
    for side in (-1, 1):
        p.m(X(side * 14), Y(8))
        p.l(X(side * 24), Y(20))
        p.op("S")
        p.grey(fill=0.6)
        p.ellipse(X(side * 27), Y(26), 6 * s, 7 * s)
        p.op("B")
        p.grey(fill=1)
        p.poly([(X(side * 27), Y(29)), (X(side * 31), Y(36)), (X(side * 24), Y(34))])
        p.op("f")
    # Her shell, a magnificent grey.
    p.grey(fill=0.6)
    p.ellipse(X(0), Y(4), 18 * s, 11 * s)
    p.op("B")
    # Her wig: two rows of curls, as distinguished as any on the circuit.
    p.grey(fill=1)
    for k in range(-3, 4):
        p.ellipse(X(k * 4.5), Y(16), 3 * s, 3 * s)
        p.op("B")
    for side in (-1, 1):
        for k in range(3):
            p.ellipse(X(side * 15), Y(13 - k * 5), 3 * s, 2.8 * s)
            p.op("B")
    # Her wise eyes, on stalks, missing nothing.
    for side in (-1, 1):
        p.m(X(side * 4), Y(14))
        p.l(X(side * 6), Y(23))
        p.op("S")
        p.grey(fill=0)
        p.ellipse(X(side * 6), Y(24), 2 * s, 2 * s)
        p.op("f")
    p.op("Q")


def draw_gavel(p, x, y, s=1.0):
    """The gavel and its block: a modest, excellent pair."""
    p.op("q")
    p.grey(fill=0.45, stroke=0, width=0.8)
    p.op(x - 16 * s, y, 32 * s, 5 * s, "re B")
    p.op("q", "0.866 0.5 -0.5 0.866", x + 2 * s, y + 14 * s, "cm")
    p.grey(fill=0.75)
    p.op(-2 * s, 0, 34 * s, 3.4 * s, "re B")
    p.grey(fill=0.3)
    p.op(-12 * s, -6 * s, 12 * s, 15 * s, "re B")
    p.op("Q Q")


# The record of the court, page by page. Fine words, carefully weighed.

def page_1(p):
    p.space(4)
    p.centred("SITTING AT THE BANDSTAND, PUDDLECOMBE-ON-SEA", "H", 5.6, 9)
    p.centred("The Seagull", "TB", 21, 22)
    p.centred("Chip-Theft", "TB", 21, 22)
    p.centred("Tribunal", "TB", 21, 25)
    p.centred("REGINA v. KEVIN (A GULL)", "HB", 8.2, 12)
    draw_gull(p, PW / 2 + 2, p.y - 96, 1.12)
    draw_dock(p, PW / 2 - 46, p.y - 112, 92, 46)
    p.y -= 120
    p.para("_A full and faithful record of the proceedings, in eight small pages,"
           " taken down by the court reporter._", size=7.4, centre=True)
    p.centred("Price: one chip (to be returned)", "H", 6, 9)
    draw_waves(p, MARGIN + 14)
    draw_waves(p, MARGIN + 8, x0=MARGIN + 7, x1=PW - MARGIN - 7)


def page_2(p):
    p.running_head()
    p.space(6)
    p.heading("The Court")
    p.para("_All rise._", centre=True, gap=2)
    draw_crab(p, PW / 2, p.y - 31, 0.8)
    p.y -= 56
    for who, what in [
        ("Her Honour Judge Barnacle,", "a crab, who has heard every case on this"
         " beach for forty summers, sideways."),
        ("The accused,", "Kevin, a herring gull. Age unknown. No fixed nest, mostly"
         " the roof of the Codfather fish bar."),
        ("For the Crown,", "Mr Hector Pickering KC, a pigeon in a waistcoat, who has"
         " always thought gulls get away with too much."),
        ("For the defence,", "Ms Sandra Tern, a tern. Each time she rises she says"
         " \"I believe it is my turn\", and it always is."),
        ("The complainant,", "Mrs Doris Pettigrew, 78, of Leeds, on her holidays."),
        ("The usher,", "Clive, who also rents out the deckchairs, and charges for both."),
        ("The jury,", "twelve beach donkeys, who were standing there already."),
    ]:
        p.para("*%s* %s" % (who.replace(" ", "* *"), what), gap=2.6)


def page_3(p):
    p.running_head()
    p.space(6)
    p.heading("The Charge")
    p.para("THAT on Tuesday 14 August, at 12.47 p.m., on the promenade outside"
           " the Codfather fish bar, the accused did take ONE (1) CHIP, warm,"
           " salted, with vinegar, from the cone of Mrs Doris Pettigrew, without"
           " asking, contrary to the Chips (Seaside) Act 1952, section 4"
           " (Snatching).", font="C", size=6.3, leading=8.0, gap=6)
    p.para("*Clerk:* How does the accused plead?")
    p.para("*Kevin:* SKRAAAAAA.")
    p.para("*Judge Barnacle:* The court will enter that as Not Guilty. The court"
           " will also ask the accused to stop shouting.")
    p.para("*Kevin:* KYAH. KYAH. KYAH. KYAH.")
    p.para("*Judge Barnacle:* And that as contempt.")
    p.para("*Mr Pickering:* Your Honour, the Crown will show that the accused had"
           " the motive, the opportunity and, frankly, the beak.")
    draw_gavel(p, PW / 2, MARGIN + 18, 1.0)


def page_4(p):
    p.running_head()
    p.space(6)
    p.heading("Exhibit A")
    top = p.y
    draw_bag(p, PW / 2 - 56, top - 84, 112, 80)
    draw_chip(p, PW / 2 - 4, top - 46, 1.0)
    draw_tag(p, PW / 2 + 26, top - 100, ["EXHIBIT A", "1 CHIP", "R v KEVIN"])
    p.y = top - 110
    p.para("*Exhibit A:* one chip. Length 9 cm. Crinkle: none. Vinegar: generous."
           " Condition: one bite missing, beak-shaped.")
    p.para("It was recovered from the bandstand roof by the coastguard and has"
           " been kept in the court freezer since August, next to the lollies.")
    p.para("*Chain of custody:* coastguard, usher, freezer, usher, court.")
    p.para("_The usher wishes it known that he did not eat any. The bag has been"
           " resealed twice._")


def page_5(p):
    p.running_head()
    p.space(6)
    p.heading("The Witnesses")
    p.para("*Mrs Pettigrew:* \"I had just put the little wooden fork in. I looked"
           " at the sea, as you do. When I looked back there was a bird the size"
           " of a dog, and one chip fewer.\" Asked if she could see that bird in"
           " court today, she pointed at Kevin, then at Ms Tern, then at a"
           " lamp-post.", size=7.1)
    p.para("*Mr Vito Ricci,* the ice-cream man: \"I see everything. I have"
           " sunglasses.\" What did he see? \"A white bird. Grey on the back."
           " Yellow beak, red spot.\" _Ms Tern:_ \"That is every gull on this"
           " beach, Mr Ricci.\" \"Yes. They are all guilty.\"", size=7.1)
    p.para("*Alfie, aged 6:* \"It was a big bird and it went WHOOSH.\" Alfie was"
           " thanked, and given a lolly from the freezer (not Exhibit A).", size=7.1)
    p.para("*The jury* were asked if they had seen anything. They had not. They"
           " were eating the verge.", size=7.1)


def page_6(p):
    p.running_head()
    p.space(6)
    p.heading("The Defence")
    p.para("Ms Tern rose. \"I believe it is my turn.\" It was. She argued:", size=7.1)
    for n, s in [
        ("1.", "that a chip held up on a promenade is, by the Ancient Custom of"
         " the Foreshore, a chip offered to the sky;"),
        ("2.", "that her client was on the roof at the time, as everybody knows"
         " he always is; and"),
        ("3.", "that nobody can tell one gull from another, as Mr Ricci has"
         " so kindly proved."),
    ]:
        p.para("*%s* %s" % (n, s), size=7.1, indent=6, gap=2)
    p.space(2)
    p.para("Kevin gave evidence through the court interpreter, a cormorant.",
           size=7.1)
    for who, s in [("Kevin:", "MINE."), ("Interpreter:", "He says the chip was his."),
                   ("Judge Barnacle:", "Was it?"), ("Kevin:", "MINE."),
                   ("Interpreter:", "He says everything is.")]:
        p.para("*%s* %s" % (who.replace(" ", "* *"), s), size=7.1, gap=1.6)
    p.space(3)
    p.para("_At 3.12 p.m. the usher noticed that Exhibit A was no longer on the"
           " evidence table._", size=7.1)


def page_7(p):
    p.running_head()
    p.space(6)
    p.heading("The Verdict")
    p.para("The jury retired, and came back with sand on them. *Foreman:*"
           " \"Hee-haw.\" *Interpreter:* \"Guilty.\"", size=7.1)
    p.para("*Judge Barnacle:* \"Kevin, you are guilty of the theft of one chip."
           " You will do forty hours of community service, guarding the queue at"
           " the Codfather from your own relatives, and you will never again look"
           " at anybody's chips in that way.\"", size=7.1)
    p.para("*Ms Tern:* \"And Exhibit A, Your Honour?\"", size=7.1)
    p.para("The court looked at the evidence table. The court looked at Kevin."
           " There was vinegar on his beak.", size=7.1)
    p.para("*Judge Barnacle:* \"Case closed.\"", size=7.1, gap=1.6)
    p.para("*Kevin:* \"MINE.\"", size=7.1)
    draw_bag(p, PW / 2 - 30, MARGIN + 14, 60, 42, torn=True)


def page_8(p):
    p.running_head()
    p.space(6)
    p.heading("Folding the Court", 11)
    for n, s in [
        ("1.", "Print this sheet landscape, at actual size, in black and white."),
        ("2.", "Fold it in half the long way, then open it out again."),
        ("3.", "Fold it in half the short way. Cut along the solid line, from the"
               " fold to the crease, and no further."),
        ("4.", "Open it, and fold the long way again."),
        ("5.", "Push the ends together, so the cut opens into a diamond and then"
               " a cross."),
        ("6.", "Fold the four leaves round into a little book, cover on the front."),
    ]:
        p.para("*%s* %s" % (n, s), size=6.8, indent=4, gap=1.8)
    p.space(4)
    p.para("_Set in Times, Helvetica and Courier, who are all lovely. Printed by"
           " tribunal.py, a Python program that writes every byte of this PDF by"
           " hand, and in which every comment is a compliment._", size=6.6,
           centre=True)
    p.para("Gallery CCXXIX of the Sandbox Museum of Questionable Software. Court"
           " reporter: Sir Bartholomew Wigglesworth III.", size=6.6, centre=True)
    p.para("No gulls were harmed. One chip was.", font="HB", size=6.4, centre=True)
    draw_gull(p, PW / 2 + 6, MARGIN + 6, 0.5, scowl=False, chip=True)


PAGES = [page_1, page_2, page_3, page_4, page_5, page_6, page_7, page_8]


def build_panels():
    panels = {}
    for n, fn in enumerate(PAGES, 1):
        p = Panel(n)
        fn(p)
        if n > 1:
            p.folio()
        panels[n] = p
    return panels


# The sheet: eight panels imposed, plus the fold and cut guides, kindly drawn.

def panel_matrix(n):
    """The cm matrix that places page n on the sheet: a graceful bit of algebra."""
    col, row = IMPOSITION[n]
    x0, y0 = col * PW, (ROWS - 1 - row) * PH
    if n in TURNED:
        return (-1, 0, 0, -1, x0 + PW, y0 + PH)
    return (1, 0, 0, 1, x0, y0)


def wrap_panel(n, panel, matrix):
    head = "/Zine <</Page %d>> BDC q %s cm 0 0 %s %s re W n" % (
        n, " ".join(fmt(v) for v in matrix), fmt(PW), fmt(PH))
    return head + "\n" + panel.stream() + "\nQ EMC"


def guides():
    ops = ["q 0.55 G 0.4 w [2 2.5] 0 d"]
    # The folds: every panel edge, dotted, like a delightful seaside path.
    for col in range(1, COLS):
        ops.append("%s 0 m %s %s l S" % (fmt(col * PW), fmt(col * PW), fmt(SHEET_H)))
    for x0, x1 in ((0, PW), (3 * PW, SHEET_W)):
        ops.append("%s %s m %s %s l S" % (fmt(x0), fmt(PH), fmt(x1), fmt(PH)))
    # The one cut, solid and black, from crease to crease: a bold, honest line.
    ops.append("[] 0 d 0 G 0.9 w")
    ops.append("%s %s m %s %s l S" % (fmt(PW), fmt(PH), fmt(3 * PW), fmt(PH)))
    ops.append("Q")
    ops.append(scissors(PW + 10, PH))
    label = "CUT HERE ONLY"
    w = text_width(label, "HB", 5)
    ops.append("q 1 g %s %s %s 7 re f Q" % (fmt(2 * PW - w / 2 - 3), fmt(PH - 3.5), fmt(w + 6)))
    ops.append("BT 0 g 1 0 0 1 %s %s Tm /HB 5 Tf (%s) Tj ET" % (
        fmt(2 * PW - w / 2), fmt(PH - 1.8), label))
    return "\n".join(ops)


def scissors(x, y):
    """A small pair of scissors on the cut line, sharp and very polite."""
    k = 0.5523
    ops = ["q 1 0 0 1 %s %s cm 0 G 0.7 w 1 g" % (fmt(x), fmt(y))]
    for cy in (3.2, -3.2):
        r = 2.0
        cx = -4
        ops.append("%s %s m %s %s %s %s %s %s c %s %s %s %s %s %s c "
                   "%s %s %s %s %s %s c %s %s %s %s %s %s c h B" % tuple(map(fmt, (
                       cx + r, cy,
                       cx + r, cy + k * r, cx + k * r, cy + r, cx, cy + r,
                       cx - k * r, cy + r, cx - r, cy + k * r, cx - r, cy,
                       cx - r, cy - k * r, cx - k * r, cy - r, cx, cy - r,
                       cx + k * r, cy - r, cx + r, cy - k * r, cx + r, cy))))
    ops.append("-2.4 1.8 m 8 -2.2 l S -2.4 -1.8 m 8 2.2 l S Q")
    return "\n".join(ops)


def sheet_stream(panels):
    parts = [wrap_panel(n, panels[n], panel_matrix(n)) for n in sorted(IMPOSITION, key=lambda n: IMPOSITION[n][::-1])]
    parts.append(guides())
    return "\n".join(parts) + "\n"


def reading_stream(n, panel):
    return wrap_panel(n, panel, (2, 0, 0, 2, 0, 0)) + "\n"


# The PDF file itself, in excellent order: objects, a cross-reference table
# and a trailer, each byte offset counted by hand with the patience of a saint.

def write_pdf(pages, title):
    """pages: list of (width, height, content stream str). Returns bytes."""
    objs = {}
    objs[1] = b"<< /Type /Catalog /Pages 2 0 R >>"
    font_ids = {}
    nxt = 3
    for res in FONTS:
        font_ids[res] = nxt
        objs[nxt] = ("<< /Type /Font /Subtype /Type1 /BaseFont /%s%s >>" % (
            FONTS[res], "" if res == "C" else " /Encoding /WinAnsiEncoding")).encode()
        nxt += 1
    font_dict = "<< %s >>" % " ".join("/%s %d 0 R" % (r, i) for r, i in font_ids.items())
    kids = []
    for w, h, content in pages:
        page_id, content_id = nxt, nxt + 1
        nxt += 2
        kids.append(page_id)
        objs[page_id] = ("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %s %s] "
                         "/Resources << /Font %s >> /Contents %d 0 R >>" % (
                             fmt(w), fmt(h), font_dict, content_id)).encode()
        data = content.encode("ascii")
        objs[content_id] = (b"<< /Length %d >>\nstream\n" % len(data)) + data + b"\nendstream"
    objs[2] = ("<< /Type /Pages /Kids [%s] /Count %d >>" % (
        " ".join("%d 0 R" % k for k in kids), len(kids))).encode()
    info_id = nxt
    objs[info_id] = (b"<< /Title " + pdf_string(title) +
                     b" /Author (Sir Bartholomew Wigglesworth III, court reporter)"
                     b" /Subject (The Seagull Chip-Theft Tribunal: Regina v. Kevin)"
                     b" /Creator (tribunal.py, by hand) /Producer (tribunal.py) >>")

    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    out += b"% Dear reader of this file: you are looking wonderful today.\n"
    offsets = {}
    for i in sorted(objs):
        offsets[i] = len(out)
        out += b"%d 0 obj\n" % i + objs[i] + b"\nendobj\n"
    out += b"% The table below is a splendid piece of bookkeeping. Thank you, xref.\n"
    xref_at = len(out)
    size = max(objs) + 1
    out += b"xref\n0 %d\n0000000000 65535 f \n" % size
    for i in range(1, size):
        out += b"%010d 00000 n \n" % offsets[i]
    out += b"trailer\n<< /Size %d /Root 1 0 R /Info %d 0 R >>\n" % (size, info_id)
    out += b"startxref\n%d\n%%%%EOF\n" % xref_at
    return bytes(out)


def build():
    """Both PDFs, as (print bytes, reading bytes)."""
    panels = build_panels()
    sheet = write_pdf([(SHEET_W, SHEET_H, sheet_stream(panels))],
                      "The Seagull Chip-Theft Tribunal (to print, cut and fold)")
    reading = write_pdf([(2 * PW, 2 * PH, reading_stream(n, panels[n])) for n in range(1, 9)],
                        "The Seagull Chip-Theft Tribunal (to read)")
    return sheet, reading


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", default=HERE, help="the folder to print into")
    args = ap.parse_args(argv)
    try:
        sheet, reading = build()
    except Overflow as e:
        print("the press stops: %s" % e, file=sys.stderr)
        return 1
    for name, data in ((PRINT_NAME, sheet), (READ_NAME, reading)):
        path = os.path.join(args.out, name)
        with open(path, "wb") as f:
            f.write(data)
        print("printed %s (%d bytes)" % (path, len(data)))
    return 0


if __name__ == "__main__":
    sys.exit(main())

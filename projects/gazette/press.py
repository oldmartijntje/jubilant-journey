#!/usr/bin/env python3
"""The Wigglesworth Gazette printing press.

Writes an eight-page fold zine as a real PDF, one byte at a time, with nothing
but the Python standard library. No reportlab. No ghostscript. No nonsense.

    python3 projects/gazette/press.py                     # today's issue
    python3 projects/gazette/press.py --date 2026-12-05   # a particular issue
    python3 projects/gazette/press.py --out /tmp/g.pdf --no-compress

The sheet is A4 landscape with eight panels in the classic one-cut imposition:

    +-----+-----+-----+-----+
    |  5  |  4  |  3  |  2  |   <- printed upside down
    +-----+-----+-----+-----+
    |  6  |  7  |  8  |  1  |
    +-----+-----+-----+-----+

Editor-in-chief: Sir Bartholomew Wigglesworth III (moth).
"""

import argparse
import datetime
import os
import random
import sys
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_OUT = os.path.join(HERE, "wigglesworth-gazette.pdf")

SHEET_W, SHEET_H = 842.0, 595.0          # A4 landscape, in points
COLS, ROWS = 4, 2
PANEL_W, PANEL_H = SHEET_W / COLS, SHEET_H / ROWS
MARGIN = 12.0

# Which page of the zine sits in which (column, row) of the sheet, row 0 = top.
IMPOSITION = {
    5: (0, 0), 4: (1, 0), 3: (2, 0), 2: (3, 0),     # top row, upside down
    6: (0, 1), 7: (1, 1), 8: (2, 1), 1: (3, 1),     # bottom row, upright
}

# ---------------------------------------------------------------------------
# Fonts: the standard 14 need no embedding, but we must know their widths to
# wrap text. These are the Adobe AFM widths (per 1000 em) for the characters
# we use; anything unlisted falls back to a cautious default.
# ---------------------------------------------------------------------------

FONTS = {
    # resource name: base font
    "TR": "Times-Roman",
    "TB": "Times-Bold",
    "TI": "Times-Italic",
    "H": "Helvetica",
    "HB": "Helvetica-Bold",
    "C": "Courier",
}


def _table(lower, upper, digit, space, punct, default):
    t = {}
    for ch, w in zip("abcdefghijklmnopqrstuvwxyz", lower):
        t[ch] = w
    for ch, w in zip("ABCDEFGHIJKLMNOPQRSTUVWXYZ", upper):
        t[ch] = w
    for ch in "0123456789":
        t[ch] = digit
    t[" "] = space
    t.update(punct)
    t["_default"] = default
    return t


_TIMES_PUNCT = {".": 250, ",": 250, ":": 278, ";": 278, "!": 333, "?": 444,
                "'": 180, '"': 408, "-": 333, "(": 333, ")": 333, "&": 778,
                "/": 278, "*": 500, "#": 500, "$": 500, "%": 833, "+": 564,
                "=": 564, "[": 333, "]": 333, "—": 1000, "–": 500,
                "‘": 333, "’": 333, "“": 444, "”": 444,
                "•": 350, "·": 250, "…": 1000, "é": 444,
                "£": 500, "°": 400, "×": 564, "<": 564, ">": 564}
_HELV_PUNCT = {".": 278, ",": 278, ":": 278, ";": 278, "!": 278, "?": 556,
               "'": 191, '"': 355, "-": 333, "(": 333, ")": 333, "&": 667,
               "/": 278, "*": 389, "#": 556, "$": 556, "%": 889, "+": 584,
               "=": 584, "[": 278, "]": 278, "—": 1000, "–": 556,
               "‘": 222, "’": 222, "“": 333, "”": 333,
               "•": 350, "·": 278, "…": 1000, "é": 556,
               "£": 556, "°": 400, "×": 584, "<": 584, ">": 584}

WIDTHS = {
    "TR": _table([444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778,
                  500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444],
                 [722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889,
                  722, 722, 556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611],
                 500, 250, _TIMES_PUNCT, 500),
    "TB": _table([500, 556, 444, 556, 444, 333, 500, 556, 278, 333, 556, 278, 833,
                  556, 500, 556, 556, 444, 389, 333, 556, 500, 722, 500, 500, 444],
                 [722, 667, 722, 722, 667, 611, 778, 778, 389, 500, 778, 667, 944,
                  722, 778, 611, 778, 722, 556, 667, 722, 722, 1000, 722, 722, 667],
                 500, 250, dict(_TIMES_PUNCT, **{"!": 333, "?": 500, "'": 278,
                                                 "“": 500, "”": 500}), 556),
    "TI": _table([500, 500, 444, 500, 444, 278, 500, 500, 278, 278, 444, 278, 722,
                  500, 500, 500, 500, 389, 389, 278, 500, 444, 667, 444, 444, 389],
                 [611, 611, 667, 722, 611, 611, 722, 722, 333, 444, 667, 556, 833,
                  667, 722, 611, 722, 611, 500, 556, 722, 611, 833, 611, 556, 556],
                 500, 250, dict(_TIMES_PUNCT, **{"'": 214, "“": 556,
                                                 "”": 556}), 500),
    "H": _table([556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833,
                 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500],
                [667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833,
                 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611],
                556, 278, _HELV_PUNCT, 556),
    "HB": _table([556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889,
                  611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500],
                 [722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833,
                  722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611],
                 556, 278, dict(_HELV_PUNCT, **{"!": 333, "?": 611, "'": 238}), 611),
    "C": {"_default": 600},
}


def text_width(s, font, size, spacing=0.0):
    """Width of string s in points, using the AFM tables above."""
    table = WIDTHS[font]
    default = table["_default"]
    w = sum(table.get(ch, default) for ch in s) * size / 1000.0
    return w + spacing * len(s)


# ---------------------------------------------------------------------------
# PDF string escaping
# ---------------------------------------------------------------------------

def encode_text(s):
    """Encode a Python str to WinAnsiEncoding (cp1252) bytes."""
    return s.encode("cp1252", errors="replace")


def pdf_string(s):
    """Return a PDF literal string, parentheses included, as bytes.

    Backslash, ( and ) are escaped; control characters become octal escapes;
    everything else (including WinAnsi bytes >= 128) goes in as-is.
    """
    raw = encode_text(s) if isinstance(s, str) else bytes(s)
    out = bytearray(b"(")
    for b in raw:
        if b in (0x5C, 0x28, 0x29):          # \ ( )
            out += b"\\" + bytes([b])
        elif b < 32 or b == 127:
            out += b"\\%03o" % b
        else:
            out.append(b)
    out += b")"
    return bytes(out)


def fmt(x):
    """Compact number formatting for content streams."""
    if abs(x - round(x)) < 1e-6:
        return str(int(round(x)))
    return ("%.3f" % x).rstrip("0").rstrip(".")


# ---------------------------------------------------------------------------
# Drawing surface
# ---------------------------------------------------------------------------

INK = (0.13, 0.10, 0.09)
RED = (0.66, 0.13, 0.11)
GREY = (0.55, 0.52, 0.50)
PALE = (0.93, 0.91, 0.87)
KAPPA = 0.5523


class Canvas:
    """Collects PDF content-stream operators."""

    def __init__(self):
        self.ops = []

    # low level -----------------------------------------------------------
    def op(self, *parts):
        self.ops.append(" ".join(p if isinstance(p, str) else fmt(p) for p in parts))

    def stream(self):
        return ("\n".join(self.ops) + "\n").encode("latin-1")

    # state ---------------------------------------------------------------
    def save(self):
        self.op("q")

    def restore(self):
        self.op("Q")

    def fill_color(self, rgb):
        self.op(*rgb, "rg")

    def stroke_color(self, rgb):
        self.op(*rgb, "RG")

    def line_width(self, w):
        self.op(w, "w")

    def dash(self, on=None, off=None):
        if on is None:
            self.op("[] 0 d")
        else:
            self.op("[%s %s] 0 d" % (fmt(on), fmt(off)))

    def round_caps(self):
        self.op("1 J 1 j")

    # paths ---------------------------------------------------------------
    def move(self, x, y):
        self.op(x, y, "m")

    def line_to(self, x, y):
        self.op(x, y, "l")

    def curve(self, x1, y1, x2, y2, x3, y3):
        self.op(x1, y1, x2, y2, x3, y3, "c")

    def close(self):
        self.op("h")

    def rect(self, x, y, w, h):
        self.op(x, y, w, h, "re")

    def line(self, x1, y1, x2, y2):
        self.move(x1, y1)
        self.line_to(x2, y2)
        self.op("S")

    def ellipse(self, cx, cy, rx, ry):
        kx, ky = rx * KAPPA, ry * KAPPA
        self.move(cx + rx, cy)
        self.curve(cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry)
        self.curve(cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy)
        self.curve(cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry)
        self.curve(cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy)
        self.close()

    def circle(self, cx, cy, r):
        self.ellipse(cx, cy, r, r)

    def stroke(self):
        self.op("S")

    def fill(self):
        self.op("f")

    def fill_stroke(self):
        self.op("B")

    def path(self, cmds, ox=0.0, oy=0.0, s=1.0, sy=None, mirror_at=None):
        """Draw a path given in a little box of unit coordinates.

        cmds: list of tuples ('m', x, y) / ('l', x, y) / ('c', x1, y1, x2, y2, x3, y3) / ('h',)
        mirror_at: if set, x is reflected around this unit x first.
        """
        sy = s if sy is None else sy

        def tx(x):
            if mirror_at is not None:
                x = 2 * mirror_at - x
            return ox + x * s

        def ty(y):
            return oy + y * sy

        for c in cmds:
            k = c[0]
            if k == "m":
                self.move(tx(c[1]), ty(c[2]))
            elif k == "l":
                self.line_to(tx(c[1]), ty(c[2]))
            elif k == "c":
                self.curve(tx(c[1]), ty(c[2]), tx(c[3]), ty(c[4]), tx(c[5]), ty(c[6]))
            elif k == "h":
                self.close()

    # text ----------------------------------------------------------------
    def text(self, x, y, s, font="TR", size=8, rgb=INK, spacing=0.0):
        self.fill_color(rgb)
        sp = "%s Tc " % fmt(spacing) if spacing else ""
        self.ops.append("BT /%s %s Tf %s1 0 0 1 %s %s Tm %s Tj ET%s" % (
            font, fmt(size), sp, fmt(x), fmt(y),
            pdf_string(s).decode("latin-1"), " BT 0 Tc ET" if spacing else ""))


# ---------------------------------------------------------------------------
# A panel of the zine: a Canvas with a cursor and a typesetter.
# ---------------------------------------------------------------------------

class Panel(Canvas):
    def __init__(self, page):
        super().__init__()
        self.page = page
        self.w, self.h = PANEL_W, PANEL_H
        self.left = MARGIN
        self.right = PANEL_W - MARGIN
        self.y = PANEL_H - MARGIN       # cursor: top of the next thing
        self.bottom = MARGIN
        self.overflows = []

    @property
    def width(self):
        return self.right - self.left

    def check(self, what):
        if self.y < self.bottom - 0.5:
            self.overflows.append("page %d: %s runs %.1fpt past the bottom margin"
                                  % (self.page, what, self.bottom - self.y))

    def space(self, n):
        self.y -= n

    # headings & rules ----------------------------------------------------
    def centered(self, s, font, size, rgb=INK, spacing=0.0, leading=None):
        leading = leading or size * 1.15
        self.y -= size * 0.82
        w = text_width(s, font, size, spacing)
        if w > self.width + 0.5:
            self.overflows.append("page %d: %r is %.1fpt too wide" % (self.page, s, w - self.width))
        self.text(self.left + (self.width - w) / 2, self.y, s, font, size, rgb, spacing)
        self.y -= leading - size * 0.82
        self.check(s)

    def heading(self, s, size=9.5, font="TB", rgb=INK, kicker=None):
        if kicker:
            self.y -= 5.2
            self.text(self.left, self.y, kicker.upper(), "HB", 4.8, RED, spacing=0.6)
            self.y -= 2.2
        for line in wrap_words(s, font, size, self.width):
            self.y -= size * 0.85
            self.text(self.left, self.y, line, font, size, rgb)
            self.y -= size * 0.22
        self.y -= 2.0
        self.check(s)

    def rule(self, weight=0.5, gap=3.0, rgb=INK, double=False):
        self.y -= gap
        self.save()
        self.stroke_color(rgb)
        self.line_width(weight)
        self.line(self.left, self.y, self.right, self.y)
        if double:
            self.line_width(weight * 0.4)
            self.line(self.left, self.y - weight - 1.2, self.right, self.y - weight - 1.2)
            self.y -= weight + 1.2
        self.restore()
        self.y -= gap

    def ornament(self, gap=3.0):
        """A little fleuron: a diamond between two tapering rules and curls."""
        self.y -= gap + 2.5
        cx, cy = self.left + self.width / 2, self.y
        self.save()
        self.fill_color(RED)
        self.stroke_color(RED)
        self.line_width(0.45)
        self.move(cx, cy + 2.4)
        self.line_to(cx + 2.4, cy)
        self.line_to(cx, cy - 2.4)
        self.line_to(cx - 2.4, cy)
        self.close()
        self.fill()
        for sgn in (1, -1):
            self.move(cx + sgn * 4, cy)
            self.curve(cx + sgn * 7, cy + 3, cx + sgn * 10, cy + 3, cx + sgn * 11, cy)
            self.curve(cx + sgn * 12, cy - 2.5, cx + sgn * 9, cy - 2.5, cx + sgn * 9, cy - 0.5)
            self.stroke()
            self.line(cx + sgn * 14, cy, cx + sgn * 40, cy)
        self.restore()
        self.y -= gap + 2.5

    # paragraphs ----------------------------------------------------------
    def para(self, text, size=6.9, leading=None, font="TR", justify=True,
             indent=0.0, align="left", rgb=INK, inset=None, drop_cap=False,
             after=2.2, left=None, right=None):
        """Typeset a paragraph with simple inline markup:

        *bold words*, ~italic words~, `courier words`.

        inset=(until_y, left_reduce, right_reduce): lines whose top is above
        until_y are narrowed, to wrap around a picture.
        """
        leading = leading or size * 1.2
        x0 = self.left if left is None else left
        x1 = self.right if right is None else right
        words = parse_markup(text, font)
        cap = None
        if drop_cap:
            first_font, first_word = words[0]
            cap, rest = first_word[0], first_word[1:]
            words[0] = (first_font, rest)
            cap_size = leading * 2 + size * 0.7
            cap_w = text_width(cap, "TB", cap_size) + 2.0
            cap_until = self.y - leading * 2 + 0.1
        lines = []
        line, line_w = [], 0.0
        y = self.y

        def avail(top, first):
            a, b = x0, x1
            if inset and top > inset[0]:
                a += inset[1]
                b -= inset[2]
            if cap and top > cap_until:
                a += cap_w
            if first:
                a += indent
            return a, b

        top = y
        first = True
        a, b = avail(top, first)
        for f, word in words:
            ww = text_width(word, f, size)
            sp = text_width(" ", f, size) if line else 0.0
            if line and line_w + sp + ww > (b - a):
                lines.append((line, a, b, top, False))
                line, line_w = [], 0.0
                top -= leading
                first = False
                a, b = avail(top, first)
                sp = 0.0
            line.append((f, word, ww))
            line_w += sp + ww
        if line:
            lines.append((line, a, b, top, True))

        if cap:
            self.text(x0, self.y - cap_size * 0.72 - 0.4, cap, "TB", cap_size, RED)

        for line, a, b, top, last in lines:
            base = top - size * 0.85
            natural = sum(w for _, _, w in line)
            spaces = [text_width(" ", f, size) for f, _, _ in line[1:]]
            total = natural + sum(spaces)
            gaps = len(line) - 1
            extra = 0.0
            if justify and not last and gaps > 0 and align == "left":
                extra = ((b - a) - total) / gaps
                if extra > size * 0.9:      # don't stretch absurdly
                    extra = 0.0
            if align == "center":
                x = a + ((b - a) - total) / 2
            elif align == "right":
                x = b - total
            else:
                x = a
            if total > (b - a) + 0.5:
                self.overflows.append("page %d: word %r too wide" % (self.page, line[0][1]))
            for i, (f, word, w) in enumerate(line):
                self.text(x, base, word, f, size, rgb)
                x += w
                if i < gaps:
                    x += spaces[i] + extra
        used = max(len(lines), 2 if cap else 0)
        self.y -= used * leading + after
        self.check("paragraph %r" % text[:30])

    def finish(self):
        return self.overflows


def parse_markup(text, base_font):
    """Split text into (font, word) pairs. *bold*, ~italic~ and `code`."""
    bold = {"TR": "TB", "TI": "TB", "H": "HB", "HB": "HB", "TB": "TB", "C": "C"}
    ital = {"TR": "TI", "TB": "TI", "H": "H", "HB": "HB", "TI": "TR", "C": "C"}
    out = []
    state = None
    for raw in text.split():
        word = raw
        start_state = state
        for mark, name in (("*", "b"), ("~", "i"), ("`", "c")):
            if state is None and word.startswith(mark):
                state = name
                start_state = name
                word = word[1:]
        ends = False
        for mark, name in (("*", "b"), ("~", "i"), ("`", "c")):
            if state == name and (word.endswith(mark) or
                                  (len(word) > 1 and word[-2] == mark and word[-1] in ".,;:!?)")):
                if word.endswith(mark):
                    word = word[:-1]
                else:
                    word = word[:-2] + word[-1]
                ends = True
        cur = start_state or state
        font = {"b": bold[base_font], "i": ital[base_font], "c": "C", None: base_font}[cur]
        out.append((font, word))
        if ends:
            state = None
    return out


def wrap_words(s, font, size, width):
    lines, cur = [], ""
    for word in s.split():
        trial = (cur + " " + word).strip()
        if cur and text_width(trial, font, size) > width:
            lines.append(cur)
            cur = word
        else:
            cur = trial
    if cur:
        lines.append(cur)
    return lines


# ---------------------------------------------------------------------------
# Illustrations, all in a 100-unit box, drawn with paths.
# ---------------------------------------------------------------------------

GOOSE_BODY = [
    ("m", 6, 46),
    ("c", 14, 22, 56, 16, 72, 34),      # belly up to the chest
    ("c", 80, 44, 78, 60, 81, 71),      # front of the neck
    ("l", 96, 69), ("l", 97, 73.5), ("l", 84, 79.5),   # beak
    ("c", 81, 88, 69, 87, 70, 77),      # crown and back of the head
    ("c", 71, 64, 68, 53, 57, 50),      # back of the neck
    ("c", 40, 53, 22, 56, 6, 46),       # back, down to the tail
    ("h",),
]
GOOSE_WING = [("m", 24, 44), ("c", 36, 34, 52, 33, 63, 41)]
GOOSE_WING2 = [("m", 30, 40), ("c", 40, 33, 50, 33, 57, 37)]
GOOSE_LEGS = [("m", 42, 22), ("l", 40, 6), ("l", 47, 4),
              ("m", 52, 21), ("l", 54, 6), ("l", 61, 4)]


def draw_goose(c, x, y, s, honk=True):
    c.save()
    c.round_caps()
    c.line_width(1.6 / max(s * 100 / 60, 1) + 0.5)
    c.stroke_color(INK)
    c.fill_color((1, 1, 1))
    c.path(GOOSE_LEGS, x, y, s)
    c.stroke()
    c.path(GOOSE_BODY, x, y, s)
    c.fill_stroke()
    c.path(GOOSE_WING, x, y, s)
    c.stroke()
    c.path(GOOSE_WING2, x, y, s)
    c.stroke()
    c.fill_color(INK)
    c.circle(x + 78 * s, y + 79 * s, 1.6 * s)
    c.fill()
    if honk:
        c.stroke_color(RED)
        c.line_width(0.5)
        for i, r in enumerate((6, 10, 14)):
            c.move(x + (98 + r * 0.3) * s, y + (71 + r * 0.6) * s)
            c.curve(x + (100 + r * 0.6) * s, y + (71 + r * 0.2) * s,
                    x + (100 + r * 0.6) * s, y + (71 - r * 0.2) * s,
                    x + (98 + r * 0.3) * s, y + (71 - r * 0.6) * s)
            c.stroke()
    c.restore()


def draw_semicolon(c, x, y, s, bite=True):
    """A plump semicolon, with a bite taken out of the comma if bite."""
    c.save()
    c.fill_color(INK)
    c.circle(x + 50 * s, y + 72 * s, 13 * s)
    c.fill()
    c.path([("m", 37, 34), ("c", 37, 42, 43, 48, 50, 48),
            ("c", 58, 48, 64, 42, 64, 33),
            ("c", 64, 18, 55, 4, 40, -6),
            ("l", 37, -2),
            ("c", 45, 6, 49, 13, 50, 20),
            ("c", 42, 20, 37, 26, 37, 34), ("h",)], x, y, s)
    c.fill()
    if bite:
        c.fill_color((1, 1, 1))
        for bx, by, r in ((65, 40, 5), (64, 31, 4.5)):
            c.circle(x + bx * s, y + by * s, r * s)
            c.fill()
    c.restore()


def draw_teacup(c, x, y, s, steam=True):
    c.save()
    c.round_caps()
    c.stroke_color(INK)
    c.line_width(0.8)
    c.fill_color((1, 1, 1))
    c.ellipse(x + 50 * s, y + 16 * s, 44 * s, 9 * s)        # saucer
    c.fill_stroke()
    c.ellipse(x + 50 * s, y + 18 * s, 22 * s, 4 * s)
    c.stroke()
    # handle
    c.path([("m", 78, 54), ("c", 96, 56, 96, 32, 74, 30)], x, y, s)
    c.stroke()
    c.path([("m", 77, 49), ("c", 88, 49, 88, 37, 75, 36)], x, y, s)
    c.stroke()
    # bowl
    c.path([("m", 18, 60), ("l", 82, 60), ("c", 82, 34, 68, 19, 50, 19),
            ("c", 32, 19, 18, 34, 18, 60), ("h",)], x, y, s)
    c.fill_stroke()
    c.ellipse(x + 50 * s, y + 60 * s, 32 * s, 5 * s)
    c.fill_stroke()
    c.fill_color(PALE)
    c.ellipse(x + 50 * s, y + 59.5 * s, 28 * s, 3.2 * s)
    c.fill()
    # a little band of decoration on the cup
    c.stroke_color(RED)
    c.line_width(0.5)
    c.path([("m", 22, 46), ("c", 34, 41, 66, 41, 78, 46)], x, y, s)
    c.stroke()
    if steam:
        c.stroke_color(GREY)
        c.line_width(0.6)
        for dx in (38, 50, 62):
            c.path([("m", dx, 68), ("c", dx - 6, 76, dx + 6, 82, dx, 90),
                    ("c", dx - 5, 96, dx + 3, 100, dx, 104)], x, y, s)
            c.stroke()
    c.restore()


MOTH_UPPER = [("m", 50, 58), ("c", 40, 76, 18, 92, 4, 84),
              ("c", -2, 74, 12, 56, 48, 50), ("h",)]
MOTH_LOWER = [("m", 49, 50), ("c", 30, 46, 14, 36, 16, 26),
              ("c", 20, 16, 38, 22, 49, 42), ("h",)]
MOTH_SPOT = (22, 74, 5)
MOTH_ANTENNA = [("m", 48, 70), ("c", 44, 80, 38, 90, 30, 94),
                ("c", 27, 95, 26, 92, 29, 91)]


def draw_moth(c, x, y, s, monocle=False):
    c.save()
    c.round_caps()
    c.stroke_color(INK)
    c.line_width(0.8)
    for mirror in (None, 50):
        c.fill_color((1, 1, 1))
        c.path(MOTH_UPPER, x, y, s, mirror_at=mirror)
        c.fill_stroke()
        c.path(MOTH_LOWER, x, y, s, mirror_at=mirror)
        c.fill_stroke()
        c.path(MOTH_ANTENNA, x, y, s, mirror_at=mirror)
        c.stroke()
        # wing markings
        sx = MOTH_SPOT[0] if mirror is None else 100 - MOTH_SPOT[0]
        c.fill_color(RED)
        c.circle(x + sx * s, y + MOTH_SPOT[1] * s, MOTH_SPOT[2] * s)
        c.fill()
        c.path([("m", 44, 56), ("c", 34, 62, 24, 64, 14, 66)], x, y, s, mirror_at=mirror)
        c.stroke()
    c.fill_color(INK)
    c.ellipse(x + 50 * s, y + 46 * s, 4.5 * s, 18 * s)    # body
    c.fill()
    c.circle(x + 50 * s, y + 67 * s, 4.5 * s)             # head
    c.fill()
    if monocle:
        c.stroke_color(RED)
        c.line_width(0.5)
        c.circle(x + 52 * s, y + 68 * s, 2.6 * s)
        c.stroke()
        c.path([("m", 54, 66), ("c", 58, 60, 56, 52, 60, 46)], x, y, s)
        c.stroke()
    c.restore()


def draw_lamp(c, x, y, s):
    """A street lamp (for Flutter to bonk into)."""
    c.save()
    c.stroke_color(INK)
    c.line_width(0.8)
    c.line(x + 50 * s, y, x + 50 * s, y + 70 * s)
    c.line(x + 40 * s, y, x + 60 * s, y)
    c.fill_color((1, 0.93, 0.6))
    c.path([("m", 38, 70), ("l", 62, 70), ("l", 66, 90), ("l", 34, 90), ("h",)], x, y, s)
    c.fill_stroke()
    c.fill_color(INK)
    c.path([("m", 32, 90), ("l", 68, 90), ("l", 50, 98), ("h",)], x, y, s)
    c.fill()
    c.restore()


def draw_scissors(c, x, y, s):
    c.save()
    c.stroke_color(INK)
    c.line_width(0.6)
    c.circle(x + 2 * s, y + 3 * s, 2 * s)
    c.stroke()
    c.circle(x + 2 * s, y - 3 * s, 2 * s)
    c.stroke()
    c.line(x + 3.6 * s, y + 1.9 * s, x + 12 * s, y - 1.6 * s)
    c.line(x + 3.6 * s, y - 1.9 * s, x + 12 * s, y + 1.6 * s)
    c.restore()


# ---------------------------------------------------------------------------
# The crossword: a tiny grid, checked by the tests.
# ---------------------------------------------------------------------------

CROSSWORD = [
    "MITTENS",
    "O.E...O",
    "T.A...U",
    "HUSH..P",
    "...O...",
    "...N...",
    "...KALE",
]

CLUES = {
    "across": {
        "MITTENS": "Mayor whose soup ban is still in force",
        "HUSH": "What Mrs Quireworth demands, at length",
        "KALE": "The one thing Bloop will not eat",
    },
    "down": {
        "MOTH": "Your editor, by species",
        "TEAS": "Marjorie pours them; Flutter pushes them",
        "SOUP": "Banned by 1 Across",
        "HONK": "Gerald's entire vocabulary",
    },
}


def crossword_entries(grid=CROSSWORD):
    """Return [(number, direction, row, col, word)] in standard numbering."""
    rows, cols = len(grid), len(grid[0])

    def white(r, c):
        return 0 <= r < rows and 0 <= c < cols and grid[r][c] != "."

    entries = []
    n = 0
    for r in range(rows):
        for c in range(cols):
            if not white(r, c):
                continue
            starts = []
            if not white(r, c - 1) and white(r, c + 1):
                starts.append("across")
            if not white(r - 1, c) and white(r + 1, c):
                starts.append("down")
            if starts:
                n += 1
                for d in starts:
                    dr, dc = (0, 1) if d == "across" else (1, 0)
                    rr, cc, word = r, c, ""
                    while white(rr, cc):
                        word += grid[rr][cc]
                        rr, cc = rr + dr, cc + dc
                    entries.append((n, d, r, c, word))
    return entries


# ---------------------------------------------------------------------------
# The weather, seeded by the issue date so every issue is reproducible.
# ---------------------------------------------------------------------------

def weather_for(date):
    rng = random.Random(date.toordinal())
    morning = rng.choice([
        "Light drizzle of semicolons, heaviest over the Census",
        "Fog in the Reading Room; visibility one shh",
        "Bright and crisp; frost on the tea trolley's wheels",
        "Flurries of snow from Dusty's machine, settling on the dome",
        "Overcast, with a stiff breeze from the goose pond",
    ])
    afternoon = rng.choice([
        "Sunny spells; Mayor Mittens expected to occupy all of them",
        "Scattered honks, turning heavy near the café",
        "Steam rising from the urn; humidity 100% at the trolley",
        "A front of hold music moving in from the Switchboard",
        "Clearing, apart from a localised ghost (polite)",
    ])
    evening = rng.choice([
        "Lamps bright, with a 90% chance of moth",
        "Calm; the Music Box winds down at nine",
        "Porch light on: residents advised to start wrapping up",
        "Clear skies and a waxing biscuit moon",
    ])
    high = rng.randint(3, 9)
    low = high - rng.randint(4, 8)
    return morning, afternoon, evening, high, low


def issue_number(date):
    """Vol. I began on the museum's opening day; one issue a day thereafter."""
    founded = datetime.date(2026, 12, 3)
    return max(1, (date - founded).days + 1)


def long_date(date):
    return "%s %d %s %d" % (date.strftime("%A"), date.day, date.strftime("%B"), date.year)


# ---------------------------------------------------------------------------
# The eight pages
# ---------------------------------------------------------------------------

def page_front(p, date):
    p.y -= 1
    p.centered("VOL. I · NO. %d · ONE BISCUIT" % issue_number(date), "HB", 4.6,
               RED, spacing=0.7, leading=7)
    p.rule(1.2, gap=1.5, double=True)
    p.centered("The", "TI", 11, leading=9)
    p.centered("Wigglesworth", "TB", 28, leading=26)
    p.centered("GAZETTE", "HB", 13, spacing=5.2, leading=14)
    p.rule(0.4, gap=1.5)
    p.centered(long_date(date) + "  ·  Printed by moth-light", "TI", 6.3, leading=7.5)
    p.rule(1.2, gap=1.5, double=True)
    p.space(2)
    p.heading("MOTH FOUNDS NEWSPAPER; LAMPS PLACED ON ALERT", size=12.5)
    p.para("~The Museum, this morning.~ In a move described by observers as “inevitable” "
           "and by the editor as “visionary”, Sir Bartholomew Wigglesworth III today "
           "founded the Museum’s first printed newspaper, folded from a single sheet "
           "and written, he insists, entirely by hand, one byte at a time.", size=7.2)
    top = p.y
    draw_moth(p, p.left + (p.width - 60) / 2, top - 58, 0.6, monocle=True)
    p.y = top - 53
    p.centered("~ The editor, sketched from life ~", "TI", 6.3, leading=8)
    p.ornament(gap=0.5)
    p.centered("INSIDE THIS ISSUE", "HB", 5.2, RED, spacing=0.8, leading=7)
    for left, right in (("A letter from the editor", "2"),
                        ("Residents in the News", "3–4"),
                        ("This Week at the Museum", "5"),
                        ("The Prize Crossword", "6"),
                        ("Small Ads & the Weather", "7"),
                        ("Fold-and-cut guide", "8")):
        p.y -= 6.2
        p.text(p.left + 14, p.y, left, "TR", 6.6)
        wr = text_width(right, "TB", 6.6)
        p.text(p.right - 14 - wr, p.y, right, "TB", 6.6)
        lw = text_width(left, "TR", 6.6)
        dots = p.right - 18 - wr - (p.left + 16 + lw)
        p.text(p.left + 16 + lw, p.y, "." * max(0, int(dots / 1.75)), "TR", 6.6, GREY)
        p.y -= 1.0
    p.check("contents")


def page_letter(p, date):
    p.heading("A Letter from the Editor", size=12, kicker="From the editor’s desk")
    p.rule(0.4, gap=1)
    p.space(2)
    p.para("Dear Reader, it is with tremendous modesty, of which I have an abundance, "
           "that I present the first issue of the ~Gazette.~ For too long the news of this "
           "Museum has travelled by rumour, by goose, and by Flutter, who delivers every "
           "message to the nearest lamp. No more.", size=7.1, drop_cap=True)
    p.para("This sheet was set by a Python program that has never met a library it "
           "trusted. It wrote every object, every stream and every cross-reference "
           "offset itself, and I counted them twice. The goose on page three is made of "
           "Bézier curves. So, I am told, is the goose in real life.", size=7.1, indent=8)
    p.para("Our aims are simple: to report without fear, to fold without tearing, and to "
           "keep the Mayor’s name spelt correctly at all times. Our letters page is "
           "open; please slip your correspondence under the Switchboard door. Notes "
           "written on soup will be confiscated.", size=7.1, indent=8)
    p.para("Fold this paper carefully. Do not, under any circumstances, roll it up and "
           "use it on anything with wings.", size=7.1, indent=8)
    p.space(2)
    p.para("Yours, with antennae aloft,", font="TI", size=7.1, justify=False)
    p.space(1)
    p.para("Sir Bartholomew Wigglesworth III", font="TB", size=8, justify=False, after=0.5)
    p.para("Editor-in-Chief, Chief Exchange Moth, Bearer of the Monocle",
           font="TI", size=6.2, justify=False)
    top = p.y
    draw_moth(p, p.right - 46, top - 44, 0.42, monocle=True)
    p.save()
    p.stroke_color(INK)
    p.line_width(0.5)
    p.path([("m", 0, 0), ("c", 20, 12, 30, -10, 50, 4), ("c", 70, 16, 80, -6, 110, 6)],
           p.left + 2, top - 18, 1.0)
    p.stroke()
    p.restore()
    p.y = top - 44
    p.rule(0.4, gap=2)
    p.para("*CORRECTIONS.* In yesterday’s ~Gazette~ we reported nothing whatsoever, "
           "because there was no ~Gazette~ yesterday. We regret the error.",
           size=6.3, rgb=INK)
    p.check("letter")


def page_residents_1(p, date):
    p.heading("Residents in the News", size=12, kicker="Our correspondents report")
    p.rule(0.4, gap=1)
    # Gerald, with the goose beside the text
    p.space(1)
    top = p.y
    draw_goose(p, p.right - 64, top - 58, 0.58)
    p.heading("GOOSE HONKS", size=8.5)
    p.para("*Gerald* honked at 06:14, at 09:30 and continuously from noon. A "
           "spokesgoose declined to elaborate beyond “HONK”. The Ministry of "
           "Geese is said to be ~considering it.~", inset=(top - 60, 0, 72), size=6.8)
    p.y = min(p.y, top - 62)
    p.ornament(gap=1)
    top = p.y
    draw_semicolon(p, p.left + 2, top - 46, 0.36)
    p.heading("BLOOP DINES OUT", size=8.5)
    p.para("*Bloop* ate 412 semicolons this week, most of them fresh from the new Census, "
           "which now has trouble counting itself. Asked about kale, Bloop said nothing, "
           "turned pale green and left the room.", inset=(top - 46, 28, 0), size=6.8)
    p.ornament(gap=1)
    p.heading("SOUP BAN: DAY 41", size=8.5)
    p.para("*Mayor Mittens* has reaffirmed the ban on soup, extending it to chowder by "
           "decree and leaving gazpacho “under review”. A broth-smuggling ring "
           "was broken up behind the café. The Mayor then sat in a sunbeam for four hours, "
           "which aides called “policy work”.", size=6.8)
    p.ornament(gap=1)
    p.heading("RECORD SCONES AT THE CAFÉ", size=8.5)
    p.para("*Marjorie* reports her best week for scones and her strangest for teacups: "
           "one went missing on Tuesday and came back on Wednesday, washed, dried and "
           "with a note that said ~“so sorry”.~ See page four.", size=6.8)


def page_residents_2(p, date):
    p.heading("Residents, continued", size=11, kicker="More news from the halls")
    p.rule(0.4, gap=1)
    p.space(1)
    p.heading("LIBRARIAN SAYS SHH 1,204 TIMES", size=8.5)
    p.para("*Mrs Quireworth* of the Reading Room set a new personal record this week, "
           "including one ~shh~ to the fire alarm, which stopped at once and has been "
           "very quiet since. Gerald has been banned again.", size=6.8)
    p.ornament(gap=1)
    p.heading("GHOST APOLOGISES, AGAIN", size=8.5)
    p.para("*The Polite Ghost* has confessed to borrowing Marjorie’s teacup. "
           "“Terribly sorry. I only wanted to hold something warm. Do carry on.” "
           "It then rattled its chains very softly, so as not to disturb anyone.", size=6.8)
    p.ornament(gap=1)
    p.heading("MOTH NOTES", size=8.5)
    p.para("*Dusty* spent the week building a snow machine and is now covered in "
           "flakes and very content. *Flutter* pushed the tea trolley 3.2 miles and "
           "bonked into lamps as follows:", size=6.8)
    # A bar chart of lamp bonks, drawn with paths
    days = [("Mon", 3), ("Tue", 5), ("Wed", 2), ("Thu", 7), ("Fri", 11)]
    top = p.y - 2
    chart_h = 46
    base = top - chart_h
    x = p.left + 18
    bar_w, gap = 18, 11
    p.save()
    p.stroke_color(INK)
    p.line_width(0.5)
    p.line(p.left + 14, base, p.right - 8, base)
    p.line(p.left + 14, base, p.left + 14, top)
    for v in (5, 10):
        yy = base + v * 3.6
        p.dash(1, 1.5)
        p.stroke_color(GREY)
        p.line(p.left + 14, yy, p.right - 8, yy)
        p.dash()
        p.text(p.left + 3, yy - 1.8, str(v), "H", 5, GREY)
    for i, (d, v) in enumerate(days):
        bx = x + i * (bar_w + gap)
        p.fill_color(RED if v == max(n for _, n in days) else INK)
        p.rect(bx, base, bar_w, v * 3.6)
        p.fill()
        p.text(bx + (bar_w - text_width(d, "H", 5)) / 2, base - 6, d, "H", 5)
        p.text(bx + (bar_w - text_width(str(v), "HB", 5)) / 2, base + v * 3.6 + 1.5,
               str(v), "HB", 5, RED if v == 11 else INK)
    p.restore()
    p.y = base - 9
    p.centered("Fig. 1: Lamp bonks. Friday’s porch light was “very bright”.",
               "TI", 5.8, leading=8)
    p.check("chart")


EXHIBITS = [
    ("THE SWITCHBOARD", "Python", "by Sir B. Wigglesworth III",
     "A clickable curses telephone exchange. Plug brass cords between the residents. "
     "Put Gerald through to the Library and read about it in the papers. Your editor "
     "built it and is not at all biased: it is magnificent."),
    ("THE SNOW MACHINE", "Rust", "by Dusty",
     "A terminal screensaver with not a single crate. Snow heaps on the dome, slides "
     "off steep roofs, and Gerald waddles along the drift leaving footprints."),
    ("THE TEA TROLLEY", "Go", "by Flutter",
     "A tiny tea service you `curl` for a cup. It roams the halls with biscuits and "
     "lives in a container, read-only, like a well-behaved trolley."),
    ("THE SEMICOLON CENSUS", "C", "for Bloop",
     "Walks the whole repository counting every semicolon, so that Bloop knows exactly "
     "how many snacks remain. Forty thousand at last count."),
    ("THE MUSIC BOX", "Lua", "by Wick",
     "Composes a waltz from a seed and plays it, sample by sample, into a real `.wav` "
     "file on a pretend steel comb. Winds down at the end, with a clunk."),
]


def page_exhibits(p, date):
    p.heading("This Week at the Museum", size=12, kicker="New in the galleries")
    p.rule(0.4, gap=1)
    p.para("Five new exhibits opened this week, none of them a web page. Visitors are "
           "asked not to feed them.", font="TI", size=6.6, justify=False, after=1)
    for i, (name, lang, who, blurb) in enumerate(EXHIBITS):
        p.space(3)
        p.y -= 7
        p.text(p.left, p.y, name, "HB", 6.9)
        # a little language badge
        bw = text_width(lang, "C", 5.6) + 5
        bx = p.right - bw
        p.save()
        p.fill_color(RED)
        p.rect(bx, p.y - 1.8, bw, 7.2)
        p.fill()
        p.restore()
        p.text(bx + 2.5, p.y, lang, "C", 5.6, (1, 1, 1))
        p.y -= 1.2
        p.para(who, font="TI", size=6.0, justify=False, after=0.2)
        p.para(blurb, size=6.6, after=0.5)
        if i < len(EXHIBITS) - 1:
            p.save()
            p.stroke_color(GREY)
            p.line_width(0.3)
            p.dash(0.8, 1.2)
            p.line(p.left + 30, p.y - 0.5, p.right - 30, p.y - 0.5)
            p.restore()
    p.space(3)
    p.para("Open daily. Admission: one biscuit, or a semicolon for Bloop.",
           font="TI", size=6.2, align="center", justify=False)


def draw_crossword(p, x, top, cell, grid=CROSSWORD, answers=False):
    rows, cols = len(grid), len(grid[0])
    numbers = {}
    for n, d, r, c, w in crossword_entries(grid):
        numbers[(r, c)] = n
    p.save()
    p.line_width(0.6)
    p.stroke_color(INK)
    for r in range(rows):
        for c in range(cols):
            cx, cy = x + c * cell, top - (r + 1) * cell
            if grid[r][c] == ".":
                continue
            p.fill_color((1, 1, 1))
            p.rect(cx, cy, cell, cell)
            p.fill_stroke()
            if (r, c) in numbers:
                p.text(cx + 1.1, cy + cell - 4.6, str(numbers[(r, c)]), "H", 4.2)
            if answers:
                ch = grid[r][c]
                p.text(cx + (cell - text_width(ch, "HB", cell * 0.6)) / 2,
                       cy + cell * 0.25, ch, "HB", cell * 0.6)
    p.restore()


def page_crossword(p, date):
    p.heading("The Prize Crossword", size=12, kicker="No. %d · set by a moth" % issue_number(date))
    p.rule(0.4, gap=1)
    p.para("Fill in the grid. The first correct entry slipped under the Switchboard door "
           "wins a biscuit (lightly nibbled).", size=6.6, font="TI", justify=False, after=0)
    cell = 18
    gx = p.left + (p.width - cell * 7) / 2
    top = p.y - 6
    draw_crossword(p, gx, top, cell)
    # a small semicolon decorates the empty corner of the grid
    draw_semicolon(p, gx + 0.5 * cell, top - 7 * cell + 4, 0.32)
    draw_moth(p, gx + 4.1 * cell, top - 3.2 * cell, 0.3)
    p.y = top - 7 * cell - 6
    entries = crossword_entries()
    for d in ("across", "down"):
        p.y -= 6.5
        p.text(p.left, p.y, d.upper(), "HB", 6.2, RED, spacing=0.6)
        p.y -= 1.5
        for n, dd, r, c, word in entries:
            if dd != d:
                continue
            p.para("*%d* %s (%d)" % (n, CLUES[d][word], len(word)), size=6.7,
                   justify=False, after=0.6)
    p.check("crossword")


ADS = [
    ("LOST", "One antenna, left. Answers to “left”. Contact Flutter, "
             "c/o the nearest lamp."),
    ("FOR SALE", "Soup. Very discreetly. Ask at the back door for “not soup”. "
                 "(The Gazette does not endorse this advert.)"),
    ("WANTED", "Volunteer to eat kale on Bloop’s behalf. Must be brave."),
    ("PERSONAL", "Polite Ghost, GSOH, seeks someone to say sorry to. No rattling "
                 "after ten."),
]


def page_ads_weather(p, date):
    p.heading("Small Advertisements", size=11, kicker="Classified · 2p a word")
    p.rule(0.4, gap=1)
    # Marjorie's display ad in a box
    p.space(3)
    box_top = p.y
    box_h = 62
    p.save()
    p.stroke_color(INK)
    p.line_width(1.0)
    p.rect(p.left, box_top - box_h, p.width, box_h)
    p.stroke()
    p.line_width(0.35)
    p.rect(p.left + 2, box_top - box_h + 2, p.width - 4, box_h - 4)
    p.stroke()
    p.restore()
    draw_teacup(p, p.left + 7, box_top - box_h + 6, 0.46)
    tx = p.left + 60
    p.text(tx, box_top - 15, "MARJORIE’S", "HB", 9.5, RED)
    p.text(tx, box_top - 25, "Museum Café", "TB", 10)
    p.text(tx, box_top - 34, "Tea · Scones · Sympathy", "TI", 6.6)
    p.text(tx, box_top - 43, "Open till the porch light.", "TR", 6.2)
    p.text(tx, box_top - 53, "NO SOUP (by order)", "HB", 5.8)
    p.y = box_top - box_h - 2
    for kind, body in ADS:
        p.para("*%s.* %s" % (kind, body), size=6.5, after=1.2)
    p.rule(1.0, gap=2.5, double=True)
    morning, afternoon, evening, high, low = weather_for(date)
    p.heading("The Weather", size=10.5, kicker="Forecast for %s" % date.strftime("%-d %B"))
    for when, what in (("Morning", morning), ("Afternoon", afternoon), ("Evening", evening)):
        p.para("*%s:* %s." % (when, what), size=6.5, justify=False, after=0.8)
    p.para("High %d°, low %d°. Lamps: bright. Soup: banned." % (high, low),
           font="TI", size=6.3, justify=False)


def page_back(p, date):
    p.heading("How to Fold Your Gazette", size=11, kicker="Back page · instructions")
    p.rule(0.4, gap=1)
    # diagram of the sheet
    p.space(4)
    dw, dh = 112, 56
    dx = p.left + (p.width - dw) / 2
    dtop = p.y
    p.save()
    p.stroke_color(INK)
    p.line_width(0.6)
    p.fill_color((1, 1, 1))
    p.rect(dx, dtop - dh, dw, dh)
    p.fill_stroke()
    p.stroke_color(GREY)
    p.line_width(0.4)
    p.dash(1.5, 1.5)
    for i in (1, 2, 3):
        p.line(dx + i * dw / 4, dtop - dh, dx + i * dw / 4, dtop)
    p.line(dx, dtop - dh / 2, dx + dw / 4, dtop - dh / 2)
    p.line(dx + 3 * dw / 4, dtop - dh / 2, dx + dw, dtop - dh / 2)
    p.dash()
    p.stroke_color(RED)
    p.line_width(1.2)
    p.line(dx + dw / 4, dtop - dh / 2, dx + 3 * dw / 4, dtop - dh / 2)
    p.restore()
    for page, (col, row) in IMPOSITION.items():
        cx = dx + col * dw / 4 + dw / 8
        cy = dtop - row * dh / 2 - dh / 4
        if row == 0:
            # upside-down numbers, drawn rotated
            p.save()
            p.op(-1, 0, 0, -1, cx, cy + 2, "cm")
            p.text(-2, 0, str(page), "HB", 7, GREY)
            p.restore()
        else:
            p.text(cx - 2, cy - 4, str(page), "HB", 7, INK if page != 1 else RED)
    draw_scissors(p, dx + dw / 4 - 15, dtop - dh / 2, 1.0)
    p.y = dtop - dh - 3
    p.centered("Dashed: fold.  Red: cut.  Print at 100%, one side.", "TI", 5.8, leading=8)
    steps = [
        "Fold the sheet in half, short edge to short edge, then again, then once more. "
        "Unfold. You now have eight panels.",
        "Fold it in half the long way, printed side out, so the upside-down pages hide behind.",
        "From the folded edge, cut along the middle crease to the next fold "
        "(the red line), and no further.",
        "Unfold. Fold the long way again, and push the ends towards the middle: the slit "
        "opens into a diamond.",
        "Keep pushing until it collapses into a little book. Fold it so the front page is "
        "on top. Admire it.",
    ]
    for i, s in enumerate(steps, 1):
        p.para("*%d.* %s" % (i, s), size=6.4, after=1.1)
    p.ornament(gap=1)
    # crossword solution, upside down, as is traditional
    sol_top = p.y
    p.save()
    cx, cy = p.left + p.width / 2, sol_top - 22
    p.op(-1, 0, 0, -1, cx, cy, "cm")
    s = "SOLUTION: 1A Mittens, 4A Hush, 6A Kale; 1D Moth, 2D Teas, 3D Soup, 5D Honk."
    p.text(-text_width(s, "TI", 5.6) / 2, -3, s, "TI", 5.6, GREY)
    p.restore()
    p.y = sol_top - 30
    p.rule(0.4, gap=1)
    p.para("~The Wigglesworth Gazette~ is set by hand by `press.py`, in Times and "
           "Helvetica, on the Museum’s own presses (Python, standard library). "
           "No reportlab was harmed. Price one biscuit. Next issue: when the moths say so.",
           size=5.9, align="center", justify=False, rgb=INK)


PAGES = {1: page_front, 2: page_letter, 3: page_residents_1, 4: page_residents_2,
         5: page_exhibits, 6: page_crossword, 7: page_ads_weather, 8: page_back}


# ---------------------------------------------------------------------------
# Imposition: lay the eight panels on one sheet.
# ---------------------------------------------------------------------------

def compose_sheet(date):
    """Return (content stream bytes, overflow warnings)."""
    sheet = Canvas()
    warnings = []
    for page in range(1, 9):
        p = Panel(page)
        PAGES[page](p, date)
        warnings += p.finish()
        col, row = IMPOSITION[page]
        x0 = col * PANEL_W
        y0 = SHEET_H - (row + 1) * PANEL_H
        sheet.save()
        if row == 0:
            sheet.op(-1, 0, 0, -1, x0 + PANEL_W, y0 + PANEL_H, "cm")
        else:
            sheet.op(1, 0, 0, 1, x0, y0, "cm")
        sheet.ops.extend(p.ops)
        sheet.restore()
    # the cut line across the middle of the sheet, and tiny fold ticks at the edges
    sheet.save()
    sheet.stroke_color(GREY)
    sheet.line_width(0.4)
    sheet.dash(3, 2)
    sheet.line(PANEL_W, SHEET_H / 2, 3 * PANEL_W, SHEET_H / 2)
    sheet.dash()
    for i in (1, 2, 3):
        sheet.line(i * PANEL_W, 0, i * PANEL_W, 5)
        sheet.line(i * PANEL_W, SHEET_H, i * PANEL_W, SHEET_H - 5)
    sheet.line(0, SHEET_H / 2, 5, SHEET_H / 2)
    sheet.line(SHEET_W, SHEET_H / 2, SHEET_W - 5, SHEET_H / 2)
    sheet.restore()
    draw_scissors(sheet, PANEL_W + 3, SHEET_H / 2, 0.9)
    return sheet.stream(), warnings


# ---------------------------------------------------------------------------
# The PDF writer, by hand.
# ---------------------------------------------------------------------------

class PDFWriter:
    def __init__(self):
        self.objects = []     # bytes bodies, object number = index + 1

    def reserve(self):
        self.objects.append(None)
        return len(self.objects)

    def set(self, num, body):
        self.objects[num - 1] = body if isinstance(body, bytes) else body.encode("latin-1")

    def add(self, body):
        num = self.reserve()
        self.set(num, body)
        return num

    def add_stream(self, data, compress=True, extra=""):
        if compress:
            data = zlib.compress(data, 9)
            extra = "/Filter /FlateDecode " + extra
        head = ("<< %s/Length %d >>\nstream\n" % (extra, len(data))).encode("latin-1")
        return self.add(head + data + b"\nendstream")

    def build(self, root, info):
        out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
        offsets = []
        for i, body in enumerate(self.objects, 1):
            offsets.append(len(out))
            out += b"%d 0 obj\n" % i + body + b"\nendobj\n"
        xref_at = len(out)
        out += b"xref\n0 %d\n" % (len(self.objects) + 1)
        out += b"0000000000 65535 f \n"
        for off in offsets:
            out += b"%010d 00000 n \n" % off
        out += (b"trailer\n<< /Size %d /Root %d 0 R /Info %d 0 R >>\n"
                % (len(self.objects) + 1, root, info))
        out += b"startxref\n%d\n%%%%EOF\n" % xref_at
        return bytes(out)


def build_pdf(date, compress=True):
    """Return (pdf bytes, overflow warnings)."""
    content, warnings = compose_sheet(date)
    w = PDFWriter()
    catalog = w.reserve()
    pages = w.reserve()
    font_refs = {}
    for name, base in FONTS.items():
        font_refs[name] = w.add("<< /Type /Font /Subtype /Type1 /BaseFont /%s "
                                "/Encoding /WinAnsiEncoding >>" % base)
    stream = w.add_stream(content, compress)
    fonts = " ".join("/%s %d 0 R" % (n, r) for n, r in font_refs.items())
    page = w.add("<< /Type /Page /Parent %d 0 R /MediaBox [0 0 %s %s] "
                 "/Resources << /Font << %s >> /ProcSet [/PDF /Text] >> "
                 "/Contents %d 0 R >>" % (pages, fmt(SHEET_W), fmt(SHEET_H), fonts, stream))
    w.set(pages, "<< /Type /Pages /Kids [%d 0 R] /Count 1 >>" % page)
    w.set(catalog, "<< /Type /Catalog /Pages %d 0 R /PageLayout /SinglePage >>" % pages)
    stamp = date.strftime("D:%Y%m%d090000Z")
    info = w.add(b"<< /Title " + pdf_string("The Wigglesworth Gazette, " + long_date(date))
                 + b" /Author " + pdf_string("Sir Bartholomew Wigglesworth III")
                 + b" /Subject " + pdf_string("An eight-page fold zine from the Sandbox Museum")
                 + b" /Creator (press.py) /Producer "
                 + pdf_string("The Wigglesworth Press (Python standard library)")
                 + b" /CreationDate (" + stamp.encode() + b") >>")
    return w.build(catalog, info), warnings


def parse_date(s):
    try:
        return datetime.date.fromisoformat(s)
    except ValueError:
        raise argparse.ArgumentTypeError("dates look like YYYY-MM-DD, old bean")


def main(argv=None):
    ap = argparse.ArgumentParser(description="Print The Wigglesworth Gazette (a PDF fold zine).")
    ap.add_argument("--date", type=parse_date, default=datetime.date.today(),
                    help="issue date, YYYY-MM-DD (default: today)")
    ap.add_argument("--out", default=DEFAULT_OUT, help="where to write the PDF")
    ap.add_argument("--no-compress", action="store_true", help="leave the streams readable")
    args = ap.parse_args(argv)
    data, warnings = build_pdf(args.date, compress=not args.no_compress)
    with open(args.out, "wb") as f:
        f.write(data)
    for wmsg in warnings:
        print("press: warning: " + wmsg, file=sys.stderr)
    print("Stop the presses! %s (%d bytes, issue of %s)" % (
        os.path.relpath(args.out), len(data), args.date.isoformat()))
    return 1 if warnings else 0


if __name__ == "__main__":
    sys.exit(main())

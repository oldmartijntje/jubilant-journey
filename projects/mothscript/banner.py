#!/usr/bin/env python3
"""Mothscript, the banner: big letters in your terminal, drawn with the font.

    python3 projects/mothscript/banner.py "Honk!"        # half-blocks, 80 columns
    python3 projects/mothscript/banner.py --ascii "Hi"   # one '#' per pixel
    python3 projects/mothscript/banner.py --width 120 "A longer sentence"
    python3 projects/mothscript/banner.py --sample       # a banner of museum phrases
    python3 projects/mothscript/banner.py --specimen     # the type specimen sheet

The specials can be typed by name in braces: {moth} {bloop} {gerald} {lamp}
{bite} {nosoup}. Anything the font has never heard of comes out as a box.

Python standard library only. Reads no stdin, plays nothing, and wears colour
only on a real terminal with NO_COLOR unset.
"""

import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build  # noqa: E402

SPECIALS = {"moth": 0xE000, "bloop": 0xE001, "gerald": 0xE002,
            "lamp": 0xE003, "bite": 0xE004, "nosoup": 0xE005}
CELL = 8                       # a glyph is 8 terminal columns wide
TOP, BOTTOM = 1, 15            # rows 0 and 15 are always empty, so they're left out

SAMPLE = [
    ("The front door", "MOTHSCRIPT"),
    ("Baron Gerald, on everything", "{gerald} Honk!"),
    ("Mayor Mittens, by decree", "No soup.{nosoup}"),
    ("Bloop, at supper", "Bloop {bite}"),
    ("Wick, at the porch", "{moth}{lamp}{moth}"),
    ("Gallery 150, in its own font", "CL!"),
]

PANGRAM = "The quick brown goose honks over the lazy gremlin"


def glyph_map():
    return {g.codepoint: g for g in build.load()}


def codepoints(text):
    """Text to code points, with {name} for the specials."""
    out, pos = [], 0
    for m in re.finditer(r"\{(\w+)\}", text):
        out += [ord(c) for c in text[pos:m.start()]]
        out.append(SPECIALS.get(m.group(1), build.MISSING))
        pos = m.end()
    return out + [ord(c) for c in text[pos:]]


def wrap(cps, per_line):
    """Greedy word wrap on spaces; a word longer than a line is cut."""
    lines, line = [], []
    words = []
    for cp in cps:
        if cp == 0x20:
            words.append(None)
        elif words and words[-1] is not None:
            words[-1].append(cp)
        else:
            words.append([cp])
    for w in words:
        if w is None:
            continue
        while len(w) > per_line:
            if line:
                lines.append(line)
                line = []
            lines.append(w[:per_line])
            w = w[per_line:]
        need = len(w) + (1 if line else 0)
        if len(line) + need > per_line:
            lines.append(line)
            line = []
        line = line + ([0x20] if line else []) + w
    if line or not lines:
        lines.append(line)
    return lines


def pixels(cps, glyphs):
    """The rows (TOP..BOTTOM) of one band of text, as strings of '#' and '.'."""
    missing = glyphs[build.MISSING]
    rows = []
    for r in range(TOP, BOTTOM):
        rows.append("".join(glyphs.get(cp, missing).rows[r] for cp in cps))
    return rows


def ink(rows, ascii_art=False):
    if ascii_art:
        return [r.replace(".", " ").rstrip() for r in rows]
    half = {("#", "#"): "█", ("#", "."): "▀", (".", "#"): "▄", (".", "."): " "}
    if len(rows) % 2:
        rows = rows + ["." * len(rows[0])]
    return ["".join(half[a, b] for a, b in zip(rows[i], rows[i + 1])).rstrip()
            for i in range(0, len(rows), 2)]


def render(text, width=80, ascii_art=False, glyphs=None):
    """The whole banner as a list of lines (no colour)."""
    glyphs = glyphs or glyph_map()
    out = []
    for i, band in enumerate(wrap(codepoints(text), max(1, width // CELL))):
        if i:
            out.append("")
        out += ink(pixels(band, glyphs), ascii_art)
    return out


def use_colour(stream=sys.stdout):
    return "NO_COLOR" not in os.environ and stream.isatty() and os.environ.get("TERM") != "dumb"


def paint(lines, colour):
    return [f"\x1b[{colour}m{l}\x1b[0m" if colour and l else l for l in lines]


def sample(width=80, ascii_art=False):
    glyphs = glyph_map()
    out = ["Mothscript, Gallery CL: a font as an exhibit. Every capital is a moth.", ""]
    for caption, text in SAMPLE:
        out.append(f"-- {caption} --")
        out += render(text, width, ascii_art, glyphs)
        out.append("")
    out.append("Type your own: python3 projects/mothscript/banner.py \"Honk!\"")
    return out


def specimen(width=80, ascii_art=False):
    """Every glyph with its code point, then the pangram, big and small."""
    glyphs = glyph_map()
    order = sorted(glyphs.values(), key=lambda g: g.codepoint)
    per_row = max(1, width // 10)
    out = ["MOTHSCRIPT  type specimen  8x16, %d glyphs, PSF2 + BDF" % len(order), ""]
    for i in range(0, len(order), per_row):
        group = order[i:i + per_row]
        art = ink(pixels([g.codepoint for g in group], glyphs), ascii_art)
        # Spread the glyphs out: 8 columns of glyph, 2 of air.
        for line in art:
            cells = [line[j * CELL:(j + 1) * CELL].ljust(CELL) for j in range(len(group))]
            out.append("  ".join(cells).rstrip())
        out.append("  ".join(f"U+{g.codepoint:04X}"[:CELL].ljust(CELL) for g in group).rstrip())
        out.append("  ".join(g.name[:CELL].ljust(CELL) for g in group).rstrip())
        out.append("")
    out.append(PANGRAM)
    out.append("")
    out += render(PANGRAM, width, ascii_art, glyphs)
    return out


def main(argv):
    width, ascii_art, mode, words = 80, False, "banner", []
    it = iter(argv)
    for a in it:
        if a == "--width":
            width = int(next(it, "80"))
        elif a == "--ascii":
            ascii_art = True
        elif a in ("--sample", "--specimen"):
            mode = a[2:]
        elif a in ("-h", "--help"):
            print(__doc__.strip())
            return 0
        else:
            words.append(a)
    if mode == "banner" and not words:
        print("Usage: banner.py \"TEXT\" (or --sample, --specimen, --help)", file=sys.stderr)
        return 2
    if mode == "sample":
        lines = sample(width, ascii_art)
    elif mode == "specimen":
        lines = specimen(width, ascii_art)
    else:
        lines = render(" ".join(words), width, ascii_art)
    colour = "38;5;222" if use_colour() else ""
    sys.stdout.write("\n".join(paint(lines, colour)) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

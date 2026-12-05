#!/usr/bin/env python3
"""Mrs Quireworth's Cross-Stitch Patterns.

Turns the hand-drawn text grids in patterns/ into printable cross-stitch
charts (SVG), or shows them in the terminal.

    python3 stitch.py                 # build every chart into charts/
    python3 stitch.py --preview       # show every pattern in the terminal
    python3 stitch.py --preview bloop # just the one whose name contains "bloop"

One character per stitch. "." means bare Aida: leave it be.
Python 3, standard library only.
"""

import argparse
import os
import sys
from collections import namedtuple
from xml.sax.saxutils import escape

HERE = os.path.dirname(os.path.abspath(__file__))
PATTERN_DIR = os.path.join(HERE, "patterns")
CHART_DIR = os.path.join(HERE, "charts")

EMPTY = "."
AIDA_COUNT = 14  # stitches per inch
CM_PER_INCH = 2.54

Thread = namedtuple("Thread", "number name colour symbol")

# The thread drawer. Numbers and names are Mrs Quireworth's own.
THREADS = {
    "K": Thread(59, "Semicolon Black", "#22202a", "#"),
    "W": Thread(1, "Goose White", "#f4f0e6", "o"),
    "F": Thread(17, "Feather Fog", "#a7adb4", "/"),
    "S": Thread(3, "Beak Orange", "#e27b2f", ">"),
    "R": Thread(22, "Cranberry Band", "#b0364a", "X"),
    "g": Thread(312, "Pond Green", "#5d9455", "~"),
    "G": Thread(313, "Ivy Hedge", "#3f6e3c", "+"),
    "L": Thread(404, "Gremlin Lime", "#9cc94a", "="),
    "Y": Thread(7434, "Lamp Glow", "#fbe39b", "-"),
    "A": Thread(7433, "Porch Amber", "#f0a032", "O"),
    "M": Thread(98, "Moth Dust", "#b8a284", "^"),
    "C": Thread(61, "Cocoa Bracket", "#6a4a39", "%"),
    "N": Thread(11, "Night Navy", "#2b3a67", "*"),
}

Pattern = namedtuple("Pattern", "name title note rows")


# ---------------------------------------------------------------- loading

def load_pattern(path):
    """Read a pattern file: '# key: value' header lines, then the grid."""
    meta, rows = {}, []
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.rstrip("\n")
            if line.startswith("#"):
                key, _, value = line[1:].partition(":")
                meta[key.strip()] = value.strip()
            elif line.strip():
                rows.append(line)
    name = os.path.splitext(os.path.basename(path))[0]
    return Pattern(name, meta.get("title", name), meta.get("note", ""), rows)


def load_all(directory=PATTERN_DIR):
    files = sorted(f for f in os.listdir(directory) if f.endswith(".txt"))
    return [load_pattern(os.path.join(directory, f)) for f in files]


def check_pattern(p):
    """Raise ValueError if the grid is ragged or uses an unknown thread."""
    if not p.rows:
        raise ValueError(f"{p.name}: no stitches at all")
    width = len(p.rows[0])
    for i, row in enumerate(p.rows):
        if len(row) != width:
            raise ValueError(f"{p.name}: row {i} is {len(row)} wide, not {width}")
        for ch in row:
            if ch != EMPTY and ch not in THREADS:
                raise ValueError(f"{p.name}: row {i} uses unknown thread {ch!r}")


# ---------------------------------------------------------------- sums

def stitch_counts(rows):
    """{thread char: number of stitches}, in thread-drawer order."""
    counts = {}
    for row in rows:
        for ch in row:
            if ch != EMPTY:
                counts[ch] = counts.get(ch, 0) + 1
    order = list(THREADS)
    return {ch: counts[ch] for ch in sorted(counts, key=order.index)}


def finished_size(width, height, count=AIDA_COUNT):
    """Finished size of the whole chart: ((w_in, h_in), (w_cm, h_cm))."""
    w_in, h_in = width / count, height / count
    return (round(w_in, 2), round(h_in, 2)), (
        round(w_in * CM_PER_INCH, 1), round(h_in * CM_PER_INCH, 1))


def ink_for(hex_colour):
    """Dark or light symbol, whichever reads better on the swatch."""
    r, g, b = (int(hex_colour[i:i + 2], 16) for i in (1, 3, 5))
    return "#1a1a1a" if (0.299 * r + 0.587 * g + 0.114 * b) > 140 else "#ffffff"


# ---------------------------------------------------------------- SVG

CELL = 18
MARGIN = 44
LEGEND_ROW = 24


def render_svg(p):
    check_pattern(p)
    w, h = len(p.rows[0]), len(p.rows)
    counts = stitch_counts(p.rows)
    (w_in, h_in), (w_cm, h_cm) = finished_size(w, h)

    gx, gy = MARGIN, MARGIN + 40           # top-left corner of the grid
    gw, gh = w * CELL, h * CELL
    legend_y = gy + gh + MARGIN
    total_w = max(gx * 2 + gw, 520)
    total_h = legend_y + 40 + LEGEND_ROW * (len(counts) + 1) + 50

    out = []
    add = out.append
    add('<?xml version="1.0" encoding="UTF-8"?>')
    add(f'<svg xmlns="http://www.w3.org/2000/svg" width="{total_w}" '
        f'height="{total_h}" viewBox="0 0 {total_w} {total_h}" '
        'font-family="Georgia, serif">')
    add(f'<title>{escape(p.title)}</title>')
    add(f'<rect width="{total_w}" height="{total_h}" fill="#ffffff"/>')
    add(f'<text x="{gx}" y="30" font-size="20" fill="#3b2f2f">'
        f'{escape(p.title)}</text>')
    add(f'<text x="{gx}" y="50" font-size="12" font-style="italic" '
        f'fill="#6b5b53">{escape(p.note)}</text>')

    # stitches: a coloured square and its symbol
    add('<g font-family="DejaVu Sans Mono, Menlo, Consolas, monospace" '
        f'font-size="{CELL - 5}" text-anchor="middle" font-weight="bold">')
    for r, row in enumerate(p.rows):
        for c, ch in enumerate(row):
            if ch == EMPTY:
                continue
            t = THREADS[ch]
            x, y = gx + c * CELL, gy + r * CELL
            add(f'<rect x="{x}" y="{y}" width="{CELL}" height="{CELL}" '
                f'fill="{t.colour}"/>')
            add(f'<text x="{x + CELL / 2}" y="{y + CELL - 5}" '
                f'fill="{ink_for(t.colour)}">{escape(t.symbol)}</text>')
    add('</g>')

    # grid lines: thin every stitch, bold every ten
    for c in range(w + 1):
        bold = c % 10 == 0 or c == w
        x = gx + c * CELL
        add(f'<line x1="{x}" y1="{gy}" x2="{x}" y2="{gy + gh}" '
            f'stroke="#333" stroke-width="{1.6 if bold else 0.4}"/>')
    for r in range(h + 1):
        bold = r % 10 == 0 or r == h
        y = gy + r * CELL
        add(f'<line x1="{gx}" y1="{y}" x2="{gx + gw}" y2="{y}" '
            f'stroke="#333" stroke-width="{1.6 if bold else 0.4}"/>')

    # tens along the top and left
    add('<g font-size="10" fill="#6b5b53" text-anchor="middle">')
    for c in range(10, w + 1, 10):
        add(f'<text x="{gx + c * CELL}" y="{gy - 16}">{c}</text>')
    for r in range(10, h + 1, 10):
        add(f'<text x="{gx - 24}" y="{gy + r * CELL + 3}">{r}</text>')
    add('</g>')

    # centre arrows, pointing in from all four edges
    cx, cy, a = gx + gw / 2, gy + gh / 2, 7
    arrows = [
        (cx, gy - 2, cx - a, gy - 2 - a * 1.4, cx + a, gy - 2 - a * 1.4),
        (cx, gy + gh + 2, cx - a, gy + gh + 2 + a * 1.4, cx + a, gy + gh + 2 + a * 1.4),
        (gx - 2, cy, gx - 2 - a * 1.4, cy - a, gx - 2 - a * 1.4, cy + a),
        (gx + gw + 2, cy, gx + gw + 2 + a * 1.4, cy - a, gx + gw + 2 + a * 1.4, cy + a),
    ]
    for pts in arrows:
        coords = " ".join(f"{v:g}" for v in pts)
        add(f'<polygon points="{coords}" fill="#b0364a"/>')

    # legend
    y = legend_y
    add(f'<text x="{gx}" y="{y}" font-size="15" fill="#3b2f2f">Threads</text>')
    y += 12
    add('<g font-size="12" fill="#3b2f2f">')
    for ch, n in counts.items():
        t = THREADS[ch]
        add(f'<rect x="{gx}" y="{y}" width="{CELL}" height="{CELL}" '
            f'fill="{t.colour}" stroke="#333" stroke-width="0.6"/>')
        add(f'<text x="{gx + CELL / 2}" y="{y + CELL - 5}" text-anchor="middle" '
            'font-family="DejaVu Sans Mono, Menlo, Consolas, monospace" '
            f'font-weight="bold" font-size="{CELL - 5}" fill="{ink_for(t.colour)}">'
            f'{escape(t.symbol)}</text>')
        add(f'<text x="{gx + CELL + 12}" y="{y + 13}">No. {t.number}, '
            f'{escape(t.name)}</text>')
        add(f'<text x="{gx + 300}" y="{y + 13}" text-anchor="end">'
            f'{n} stitches</text>')
        y += LEGEND_ROW
    total = sum(counts.values())
    add(f'<text x="{gx + 300}" y="{y + 13}" text-anchor="end" '
        f'font-weight="bold">{total} in all</text>')
    add('</g>')
    y += LEGEND_ROW + 14
    add(f'<text x="{gx}" y="{y}" font-size="12" fill="#3b2f2f">'
        f'{w} x {h} stitches. Finished size on {AIDA_COUNT}-count Aida: '
        f'{w_cm} x {h_cm} cm ({w_in} x {h_in} in).</text>')
    add('</svg>')
    return "\n".join(out) + "\n"


def build_all(out_dir=CHART_DIR):
    os.makedirs(out_dir, exist_ok=True)
    written = []
    for p in load_all():
        path = os.path.join(out_dir, p.name + ".svg")
        with open(path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(render_svg(p))
        written.append(path)
    return written


# ---------------------------------------------------------------- terminal

def preview(p, colour=True):
    check_pattern(p)
    lines = [p.title, ""]
    for row in p.rows:
        cells = []
        for ch in row:
            if ch == EMPTY:
                cells.append("\x1b[48;2;236;230;216m  \x1b[0m" if colour else " .")
                continue
            t = THREADS[ch]
            if colour:
                r, g, b = (int(t.colour[i:i + 2], 16) for i in (1, 3, 5))
                fr, fg, fb = (int(ink_for(t.colour)[i:i + 2], 16) for i in (1, 3, 5))
                cells.append(f"\x1b[48;2;{r};{g};{b}m\x1b[38;2;{fr};{fg};{fb}m"
                             f"{t.symbol} \x1b[0m")
            else:
                cells.append(" " + t.symbol)
        lines.append("".join(cells))
    lines.append("")
    for ch, n in stitch_counts(p.rows).items():
        t = THREADS[ch]
        lines.append(f"  {t.symbol}  No. {t.number:<5} {t.name:<16} {n:>4} stitches")
    w, h = len(p.rows[0]), len(p.rows)
    (w_in, h_in), (w_cm, h_cm) = finished_size(w, h)
    lines.append(f"  {w} x {h} stitches: {w_cm} x {h_cm} cm "
                 f"({w_in} x {h_in} in) on {AIDA_COUNT}-count Aida")
    return "\n".join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Mrs Quireworth's cross-stitch charts.")
    ap.add_argument("--preview", nargs="?", const="", metavar="NAME",
                    help="show patterns in the terminal instead of building SVGs")
    ap.add_argument("--plain", action="store_true",
                    help="preview with symbols only, no colour")
    args = ap.parse_args(argv)

    if args.preview is not None:
        chosen = [p for p in load_all() if args.preview.lower() in p.name.lower()]
        if not chosen:
            print(f"No pattern matching {args.preview!r}. (She checked the basket.)")
            return 1
        print("\n\n".join(preview(p, colour=not args.plain) for p in chosen))
        return 0

    for path in build_all():
        print("stitched", os.path.relpath(path, HERE))
    return 0


if __name__ == "__main__":
    sys.exit(main())

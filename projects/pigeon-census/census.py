#!/usr/bin/env python3
"""The Annual Pigeon Census, printed in Royal Census Pica. 80 columns, always.

    python3 projects/pigeon-census/census.py             # this year's results
    python3 projects/pigeon-census/census.py --form      # a blank census form
    python3 projects/pigeon-census/census.py --banner "Coo!"   # big letters
    python3 projects/pigeon-census/census.py --specimen  # every glyph
    python3 projects/pigeon-census/census.py --png out.png     # needs magick
    add --ascii for plain # blocks instead of half-blocks

Every big letter is read back out of RoyalCensusPica.ttf (via ttfread.py),
so what you see is what the foundry cast. Nothing printed is ever wider
than 80 columns: the Census Act of 1884 is very clear on this point.
"""

import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from ttfread import Font  # noqa: E402

TTF = os.path.join(HERE, "RoyalCensusPica.ttf")
DATA = os.path.join(HERE, "census-2026.txt")
WIDTH = 80
YEAR = 2026
PER_GATE = 5
SPECIALS = {"{pigeon}": 0xE000, "{crown}": 0xE001}
SPECIALS.update({f"{{tally{n}}}": 0xE001 + n for n in range(1, 6)})
SIGNATURE = "Sir Bartholomew Wigglesworth III, Enumerator-in-Chief"


# ---------------------------------------------------------------- big type
def tokens(text):
    """Text to code points, with {pigeon}, {crown}, {tally1}.. as one each."""
    out, i = [], 0
    while i < len(text):
        for name, cp in SPECIALS.items():
            if text.startswith(name, i):
                out.append(cp)
                i += len(name)
                break
        else:
            out.append(ord(text[i]))
            i += 1
    return out


def big_line(font, cps, ascii_=False):
    """One line of big type: each pixel two columns wide."""
    grids = [font.pixels(cp) for cp in cps]
    rows = ["".join("." + g[r] for g in grids) for r in range(8)]
    if ascii_:
        return [r.replace("#", "##").replace(".", "  ").rstrip()
                for r in rows]
    blocks = {("#", "#"): "██", ("#", "."): "▀▀",
              (".", "#"): "▄▄", (".", "."): "  "}
    return ["".join(blocks[a, b] for a, b in zip(rows[r], rows[r + 1]))
            .rstrip() for r in range(0, 8, 2)]


def banner(font, text, ascii_=False, width=WIDTH):
    """Big type, word-wrapped to fit the width (6 letters a line at 80)."""
    per_line = width // 12
    lines, cur = [], []
    for word in text.split():
        cps = tokens(word)
        while len(cps) > per_line:
            if cur:
                lines.append(cur)
                cur = []
            lines.append(cps[:per_line])
            cps = cps[per_line:]
        if cur and len(cur) + 1 + len(cps) > per_line:
            lines.append(cur)
            cur = []
        cur = cur + [32] + cps if cur else cps
    if cur:
        lines.append(cur)
    out = []
    for cps in lines:
        pad = (width - 12 * len(cps)) // 2
        out += [" " * pad + row if row else "" for row in
                big_line(font, cps, ascii_)]
    return out


# ------------------------------------------------------------- the returns
def load_returns(path=DATA):
    """([(district, last year, this year, remark)], [rejections])."""
    rows, rejected = [], []
    with open(path, encoding="utf-8") as f:
        text = f.read().split("\n")
    for line in text:
        if not line.strip() or line.startswith("--"):
            continue
        parts = [p.strip() for p in line.split("|")]
        if parts[0] == "REJECTED":
            rejected.append(parts[1])
        else:
            rows.append((parts[0], int(parts[1]), int(parts[2]), parts[3]))
    return rows, rejected


def tally(n, font_glyphs=False):
    """Five-bar gates. In the terminal: ||||/ . In the font: {tally5}."""
    gates, rest = divmod(n, PER_GATE)
    if font_glyphs:
        s = chr(0xE006) * gates
        return s + (chr(0xE001 + rest) if rest else "")
    return "||||/" * gates + "|" * rest or "-"


def rule(ch="="):
    return ch * WIDTH


def centre(s):
    return s.center(WIDTH).rstrip()


def report(font, ascii_=False, font_glyphs=False, big=True):
    rows, rejected = load_returns()
    out = []
    if big:
        out += banner(font, "PIGEON CENSUS", ascii_)
        out += [""] + banner(font, str(YEAR), ascii_) + [""]
    out += [rule(),
            centre(f"THE ANNUAL PIGEON CENSUS OF {YEAR}"),
            centre("Taken by Royal Warrant on the museum grounds, "
                   "from the porch to the car park"),
            rule(), ""]
    head = f"    {'DISTRICT':<33}{YEAR - 1:>5}{YEAR:>6}{'+/-':>5}  TALLY"
    out += [head, rule("-")]
    for i, (name, last, now, _) in enumerate(rows, 1):
        mark = f"({i})"
        out.append(f"{mark:<4}{name:<33}{last:>5}{now:>6}{now - last:>+5}"
                   f"  {tally(now, font_glyphs)}")
    last_total = sum(r[1] for r in rows)
    total = sum(r[2] for r in rows)
    out += [rule("-"),
            f"    {'ALL DISTRICTS':<33}{last_total:>5}{total:>6}"
            f"{total - last_total:>+5}  pigeons",
            "", "REMARKS OF THE ENUMERATOR"]
    for i, (_, _, _, remark) in enumerate(rows, 1):
        out.append(f"  ({i}) {remark}")
    out += ["", "APPLICANTS FOUND NOT TO BE PIGEONS"]
    out += [f"  - {r}" for r in rejected]
    gates = total // PER_GATE
    out += ["", f"One gate (||||/) is {PER_GATE} pigeons. This year: "
            f"{gates} gates and {total % PER_GATE} over.",
            "", f"Signed, {SIGNATURE}", rule()]
    return out


# --------------------------------------------------------------- the form
def form():
    w = WIDTH - 4

    def box(s=""):
        return "| " + s.ljust(w) + " |"
    edge = "+" + "-" * (WIDTH - 2) + "+"
    grid = "  ".join(["[     ]"] * 8)
    lines = [
        edge,
        box(f"THE ANNUAL PIGEON CENSUS{'FORM APC-1':>{w - 24}}"),
        box("By Royal Warrant. Fill in BLOCK CAPITALS."
            f"{'80 COLUMNS':>{w - 41}}"),
        edge,
        box("1. DISTRICT ____________________________  "
            "2. DATE ______________________"),
        box("3. ENUMERATOR __________________________  "
            "4. WEATHER ___________________"),
        box(),
        box("5. IS THE SUBJECT A PIGEON?"),
        box("   [ ] YES   [ ] NO   [ ] GOOSE (stop: use Form G-7, "
            "and apologise)"),
        box("   [ ] MOTH (wrong census: see the Lamp Society)"),
        box(),
        box("6. TALLY. One stroke per pigeon. Strike the fifth across, "
            "like a gate: ||||/"),
        box(grid),
        box(grid),
        box(),
        box("7. A PIGEON COUNTED TWICE IS COUNTED ONCE. A PIGEON THAT LEAVES "
            "DURING THE"),
        box("   COUNT IS STILL COUNTED. A PIGEON THAT RETURNS IS NOT A NEW "
            "PIGEON."),
        box(),
        box("8. I declare these returns true, and that no bread was used "
            "to inflate them."),
        box(),
        box("   Signed ___________________________    "
            "Witness (not a goose) ___________"),
        edge,
    ]
    return lines


# ----------------------------------------------------------- the specimen
def specimen(font, ascii_=False):
    cps = sorted(cp for cp in font.cmap if not 0x61 <= cp <= 0x7A
                 and cp != 0x20)
    out = [centre("ROYAL CENSUS PICA: A SPECIMEN, READ FROM THE .TTF"), ""]
    per = 13
    for i in range(0, len(cps), per):
        chunk = cps[i:i + per]
        grids = [font.pixels(cp) for cp in chunk]
        for r in range(0, 8, 1 if ascii_ else 2):
            if ascii_:
                out.append("".join(g[r].replace(".", " ") + " "
                                   for g in grids).rstrip())
            else:
                out.append("".join(
                    "".join({("#", "#"): "█", ("#", "."): "▀",
                             (".", "#"): "▄", (".", "."): " "}[a, b]
                            for a, b in zip(g[r], g[r + 1])) + " "
                    for g in grids).rstrip())
        out.append("".join(("U+%04X" % cp if cp >= 0xE000 else
                            f"  {chr(cp)}   ")[:6] for cp in chunk).rstrip())
        out.append("")
    out += ["Specials: " + ", ".join(f"{n} U+{cp:04X}" for n, cp in
                                     sorted(SPECIALS.items(),
                                            key=lambda kv: kv[1])
                                     )[:WIDTH - 10]]
    return out


# ------------------------------------------------------------------- png
def png(font, path):
    """Render the report in the font itself, with real tally glyphs."""
    if not shutil.which("magick"):
        print("magick is not installed. The census remains on paper.")
        return 1
    title = f" THE ANNUAL PIGEON CENSUS {YEAR} "
    body = "\n".join(report(font, font_glyphs=True, big=False))
    body = body.replace("%", "%%").replace("\\", "\\\\")
    subprocess.run(
        ["magick", "-background", "#f3ead2", "-fill", "#2b1d0e",
         "-font", TTF,
         "(", "-pointsize", "48", "label:" + title, ")",
         "(", "-size", "1x24", "xc:#f3ead2", "+size", ")",
         "(", "-pointsize", "24", "-interline-spacing", "6",
         "label:" + body, ")",
         "-gravity", "center", "-append",
         "-bordercolor", "#f3ead2", "-border", "32", path],
        check=True)
    print(f"The census is printed: {path}")
    return 0


def main(argv):
    ascii_ = "--ascii" in argv
    argv = [a for a in argv if a != "--ascii"]
    font = Font.open(TTF)
    if "--png" in argv:
        i = argv.index("--png")
        out = argv[i + 1] if i + 1 < len(argv) else "census-2026.png"
        return png(font, out)
    if "--form" in argv:
        lines = form()
    elif "--banner" in argv:
        i = argv.index("--banner")
        lines = banner(font, " ".join(argv[i + 1:]) or "COO", ascii_)
    elif "--specimen" in argv:
        lines = specimen(font, ascii_)
    elif "--help" in argv or "-h" in argv:
        lines = __doc__.strip("\n").split("\n")
    else:
        lines = report(font, ascii_)
    print("\n".join(lines))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

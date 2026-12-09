#!/usr/bin/env python3
"""The Cloakroom Ticket Machine: a cloakroom ticket with a QR code on it.

    python3 projects/cloakroom-tickets/ticket.py                  # a fresh ticket, QR to the front door
    python3 projects/cloakroom-tickets/ticket.py --encode ticket  # the QR holds the ticket text instead
    python3 projects/cloakroom-tickets/ticket.py --text "Honk"    # the QR holds whatever you like
    python3 projects/cloakroom-tickets/ticket.py --coat 7 --item "1 scarf, long" --item "1 goose"
    python3 projects/cloakroom-tickets/ticket.py --sample         # the same ticket every time (the Basement's)
    python3 projects/cloakroom-tickets/ticket.py --invert         # for light terminals without colour
    python3 projects/cloakroom-tickets/ticket.py --svg [FILE] --pbm [FILE]   # default: work/ticket.svg, work/ticket.pbm
    python3 projects/cloakroom-tickets/ticket.py --ecc H --mask 3 --info

The QR is drawn two modules per character with half blocks, inside its full
four-module quiet zone. On a colour terminal the ticket paints it dark-on-light
itself, so it reads in any theme. Without colour (NO_COLOR, or a pipe) the
blocks are ink: by default the *light* modules are inked, which is right for a
dark terminal; --invert inks the dark modules instead, for a light terminal.

Python standard library only. Reads no stdin, plays nothing.
"""

import argparse
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import qr  # noqa: E402

FRONT_DOOR = "https://oldmartijntje.github.io/jubilant-journey/"
QUIET = 4

SAMPLE_COAT = 142
SAMPLE_ITEMS = ["1 umbrella, damp", "1 goose, protesting"]

WARDROBE = [
    "1 umbrella, damp", "1 goose, protesting", "1 scarf, alarmingly long", "1 duffel coat, toggles missing",
    "1 hat, feathered (not a goose)", "2 gloves, one of them left", "1 kazoo, confiscated", "1 lantern, still warm",
    "1 bowl of soup, contraband (Mayor Mittens has been told)", "1 cardigan, moth-nibbled, apologised for",
    "1 bag of semicolons, Bloop's", "1 raincoat, smells of the sea", "1 accordion, wheezing gently",
]
SMALL_PRINT = [
    "The management accepts no responsibility for honking.",
    "Geese are returned in the mood they were deposited in, or worse.",
    "Lost tickets are replaced only on presentation of the coat.",
    "Moths found in pockets are staff. Please return them.",
]


# ------------------------------------------------------------ the ticket text
def ticket_lines(coat, items):
    return ["Coat no. %04d" % coat] + items


def ticket_text(coat, items):
    return " · ".join(ticket_lines(coat, items))


# ------------------------------------------------------------ drawing
def padded(sym, quiet=QUIET):
    n = sym.size + 2 * quiet
    grid = [[False] * n for _ in range(n)]
    for r in range(sym.size):
        for c in range(sym.size):
            grid[r + quiet][c + quiet] = sym.modules[r][c]
    return grid


def half_blocks(sym, colour=False, invert=False):
    """Lines of text. Each character is two modules stacked: top and bottom."""
    grid = padded(sym)
    if len(grid) % 2:
        grid.append([False] * len(grid))                     # one more row of quiet zone
    lines = []
    for r in range(0, len(grid), 2):
        row = ""
        for top, bot in zip(grid[r], grid[r + 1]):
            if colour:
                # foreground = top-half colour (via ▀), background = bottom-half colour.
                ink_t, ink_b = (top, bot) if invert else (not top, not bot)
                # we paint "ink" = white so the light modules are white, dark are black.
                fg = "97" if ink_t else "30"
                bg = "107" if ink_b else "40"
                row += "\x1b[%s;%sm▀" % (fg, bg)
            else:
                t, b = (top, bot) if invert else (not top, not bot)
                row += {(True, True): "█", (True, False): "▀", (False, True): "▄", (False, False): " "}[(t, b)]
        lines.append(row + ("\x1b[0m" if colour else ""))
    return lines


def svg(sym, scale=8):
    grid = padded(sym)
    n = len(grid)
    path = []
    for r, row in enumerate(grid):
        for c, dark in enumerate(row):
            if dark:
                path.append("M%d %dh1v1h-1z" % (c, r))
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" '
            'shape-rendering="crispEdges">\n<title>Cloakroom ticket QR code</title>\n'
            '<rect width="%d" height="%d" fill="#fff"/>\n<path fill="#000" d="%s"/>\n</svg>\n'
            % (n * scale, n * scale, n, n, n, n, "".join(path)))


def pbm(sym, scale=4):
    """Plain PBM (P1): 1 = black. Scaled up so viewers don't blur it."""
    grid = padded(sym)
    n = len(grid) * scale
    rows = []
    for row in grid:
        line = " ".join("1" if v else "0" for v in row for _ in range(scale))
        rows += [line] * scale
    return "P1\n# Cloakroom ticket QR code\n%d %d\n%s\n" % (n, n, "\n".join(rows))


def write(path, default, content):
    path = path or os.path.join(HERE, "work", default)
    d = os.path.dirname(os.path.abspath(path))
    os.makedirs(d, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    return path


def frame(lines, width):
    out = ["╭" + "─" * (width + 2) + "╮"]
    for line, visible in lines:
        out.append("│ " + line + " " * (width - visible) + " │")
    out.append("╰" + "─" * (width + 2) + "╯")
    return out


def render(coat, items, payload, sym, colour, invert, small_print, show_info):
    qr_lines = half_blocks(sym, colour=colour, invert=invert)
    qr_width = sym.size + 2 * QUIET
    head = [("THE SANDBOX MUSEUM OF QUESTIONABLE SOFTWARE", None), ("Cloakroom, Gallery CLIII", None), ("", None)]
    head += [(l, None) for l in ticket_lines(coat, items)]
    tail = [("", None), (small_print, None)]
    if show_info:
        tail.append(("QR: version %d-%s, %s mode, mask %d, %d characters" %
                     (sym.version, sym.ecc, sym.mode, sym.mask, len(payload)), None))
    tail.append(("Scan for: " + (payload if len(payload) <= 60 else payload[:57] + "..."), None))
    width = max([qr_width] + [len(t) for t, _ in head + tail])
    body = [(t, len(t)) for t, _ in head] + [("", 0)]
    pad = (width - qr_width) // 2
    body += [(" " * pad + l, pad + qr_width) for l in qr_lines]
    body += [(t, len(t)) for t, _ in tail]
    return "\n".join(frame(body, width))


def main(argv=None):
    p = argparse.ArgumentParser(description="Print a cloakroom ticket with a QR code on it.")
    p.add_argument("--sample", action="store_true", help="the same ticket every time")
    p.add_argument("--coat", type=int, help="coat number (default: whichever hook is free)")
    p.add_argument("--item", action="append", help="something handed in (repeatable)")
    p.add_argument("--encode", choices=["url", "ticket"], default="url",
                   help="what the QR holds: the museum's front door (default) or the ticket text")
    p.add_argument("--text", help="put this in the QR instead")
    p.add_argument("--ecc", default="M", type=str.upper, choices=list("LMQH"), help="error correction (default M)")
    p.add_argument("--mask", type=int, choices=range(8), help="insist on a mask (default: lowest penalty)")
    p.add_argument("--invert", action="store_true", help="swap light and dark in the drawing (light terminals)")
    p.add_argument("--info", action="store_true", help="say which version, mode and mask the QR got")
    p.add_argument("--svg", nargs="?", const="", metavar="FILE", help="also write an SVG (default work/ticket.svg)")
    p.add_argument("--pbm", nargs="?", const="", metavar="FILE", help="also write a PBM (default work/ticket.pbm)")
    a = p.parse_args(argv)

    if a.sample:
        coat, items, small = SAMPLE_COAT, SAMPLE_ITEMS, SMALL_PRINT[0]
    else:
        rng = random.Random()
        coat = a.coat if a.coat is not None else rng.randint(1, 9999)
        items = a.item or rng.sample(WARDROBE, rng.randint(1, 3))
        small = rng.choice(SMALL_PRINT)
    if a.coat is not None:
        coat = a.coat
    if a.item:
        items = a.item
    payload = a.text if a.text is not None else (FRONT_DOOR if a.encode == "url" else ticket_text(coat, items))
    try:
        sym = qr.encode(payload, ecc=a.ecc, mask=a.mask)
    except ValueError as e:
        print("The cloakroom attendant shakes her head: %s" % e, file=sys.stderr)
        return 2
    colour = sys.stdout.isatty() and "NO_COLOR" not in os.environ and not os.environ.get("TERM") == "dumb"
    print(render(coat, items, payload, sym, colour, a.invert, small, a.info or a.sample))
    if not colour:
        print("(no colour: light modules are drawn as blocks, for a dark terminal. Light terminal? use --invert)"
              if not a.invert else "(no colour, inverted: dark modules are drawn as blocks, for a light terminal)")
    if a.svg is not None:
        print("SVG written to " + write(a.svg, "ticket.svg", svg(sym)))
    if a.pbm is not None:
        print("PBM written to " + write(a.pbm, "ticket.pbm", pbm(sym)))
    return 0


if __name__ == "__main__":
    sys.exit(main())

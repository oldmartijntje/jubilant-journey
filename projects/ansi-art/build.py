#!/usr/bin/env python3
"""Builds the Moth Crew's .ans files from the drawings below. Standard library only.

    python3 build.py           # writes porch-lamp.ans, moth-crew.ans, porch-bbs.ans
    python3 build.py --check   # are the committed files what these drawings make?

The drawings are Unicode in this file. They become real CP437 bytes, ANSI colour escapes
(ESC[nC cursor jumps over empty black, like the TheDraw files of old) and a SAUCE record.
Byte for byte the same every run.
"""
import math
import os
import sys

from view import HERE, WIDTH, build_sauce, encode_cp437, load

AUTHOR, GROUP, DATE = "Flutter", "Moth Crew", "20261209"


def pad(rows):
    for r in rows:
        assert len(r) <= WIDTH, (len(r), r)
    return [r.ljust(WIDTH) for r in rows]


# --- the encoder -------------------------------------------------------------------------
def sgr(fg, bg):
    parts = ["0"]
    if fg >= 8:
        parts.append("1")
    if bg >= 8:
        parts.append("5")                     # with iCE colours: bright background
    parts += ["3%d" % (fg % 8), "4%d" % (bg % 8)]
    return "\x1b[" + ";".join(parts) + "m"


def encode(cells, post=""):
    """cells: rows of (char, fg, bg). Returns CP437 bytes with ANSI escapes."""
    out, cur = [], None
    for row in cells:
        end = len(row)
        while end and row[end - 1][0] == " " and row[end - 1][2] == 0:
            end -= 1
        x = 0
        while x < end:
            ch, fg, bg = row[x]
            if ch == " " and bg == 0 and x > 0:
                run = x
                while run < end and row[run][0] == " " and row[run][2] == 0:
                    run += 1
                if run - x >= 4:
                    out.append("\x1b[%dC" % (run - x))
                    x = run
                    continue
            if (fg, bg) != cur and not (ch == " " and cur and bg == cur[1]):
                out.append(sgr(fg, bg))
                cur = (fg, bg)
            out.append(ch)
            x += 1
        if end < WIDTH:                       # a full row wraps by itself: no CRLF needed
            out.append("\r\n")
    out.append(post)
    out.append("\x1b[0m\r\n")
    return encode_cp437("".join(out))


def piece(cells, title, comments=(), post=""):
    art = encode(cells, post)
    return art + build_sauce(title, AUTHOR, GROUP, DATE, len(art), len(cells),
                             comments=comments)


# --- 1. the porch lamp at night ------------------------------------------------------------
PORCH = [
    "▐▓▒▓▓▒▓▓▒▓▓▒▌      ·              *                    .             ·       *",
    "▐▓▓▒▓▓▒▓▓▒▓▓▌  *          .                                    *",
    "▐▒▓▓▒▓▓▒▓▓▒▓▌                                                        .     ε3",
    "▐▓▒▓▓▒▓▓▒▓▓▒▌       .                         ε3           ·",
    "▐▓▓▒▓▓▒▓▓▒▓▓█▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄┐                              *",
    "▐▒▓▓▒▓▓▒▓▓▒▓▌                      │                    ·                  .",
    "▐▓▒╔═════╗▒▓▌                     ▄█▄    ε3",
    "▐▓▒║░░│░░║▒▓▌               ε3   ▐███▌                                   ·",
    "▐▓▒╟──┼──╢▒▓▌                    ▐███▌                  *",
    "▐▓▒║░░│░░║▒▓▌                     ▀▀▀  ε3                        .",
    "▐▓▒╚══╧══╝▒▓▌                                                               *",
    "▐▒▓▓▒▓▓▒▓▓▒▓▌   .                ε3                   .",
    "▐▓▒▓▓▒▓▓▒▓▓▒▌              *                                    ·",
    "▐▓▓▒▓▓▒▓▓▒▓▓▌      ·                               ·                 .",
    "═╤═══╤═══╤═══╤═══╤═══╤═══╤═══╤═══╤═══╤═══╤═══╤═══╤═══╤═══╤═══╤═══╤═══╤═══╤═══╤══",
    " │   │   │   │   │   │   │   │   │   │   │   │   │   │   │   │   │   │   │   │",
    " │   │   │   │   │   │   │   │   │   │   │   │   │   │   │   │   │   │   │   │",
    "▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀",
    "",
    "  the porch lamp, 11:47 pm.  every moth in town is here.           flutter/mc",
]
LAMP = (35.0, 7.5)                            # the middle of the bulb


def porch_cells():
    rows = pad(PORCH)
    cells = []
    for y, row in enumerate(rows):
        line = []
        for x, ch in enumerate(row):
            dx, dy = (x - LAMP[0]) / 2.2, y - LAMP[1]
            d = math.hypot(dx, dy)
            if y <= 13 and x <= 12:           # the house: brick, and a lit window
                if ch in "▓▒":
                    cell = (ch, 1 if ch == "▓" else 8, 0)
                elif ch == "░":
                    cell = (ch, 6, 14)
                elif ch in "│─┼":
                    cell = (ch, 6, 14)
                elif ch in "▐▌":
                    cell = (ch, 8, 0)
                else:
                    cell = (ch, 6, 0)
            elif y <= 13:                     # the sky, and the light in it
                if ch == " ":
                    if d < 2.4:
                        cell = ("▓", 14, 4)
                    elif d < 3.6:
                        cell = ("▒", 14, 4)
                    elif d < 5.0:
                        cell = ("░", 14, 4)
                    elif d < 6.6:
                        cell = ("░", 6, 4)
                    else:
                        cell = (" ", 7, 4)
                elif ch in "ε3":
                    cell = (ch, 15, 4)
                elif ch == "*":
                    cell = (ch, 15, 4)
                elif ch == "·":
                    cell = (ch, 7, 4)
                elif ch == ".":
                    cell = (ch, 8, 4)
                elif ch == "█" and y == 7 or y == 8 and ch == "█":
                    cell = (ch, 14, 4)        # the bulb
                elif ch in "▐▌▄█▀" and 5 <= y <= 9:
                    cell = (ch, 7, 4)         # the lamp's brass, gone grey at night
                else:
                    cell = (ch, 8, 4)         # the bracket and the chain
            elif y <= 16:                     # the railing catches the light under the lamp
                cell = (ch, 14 if abs(x - LAMP[0]) < 9 else 6, 0)
            elif y == 17:
                cell = (ch, 6, 0)
            else:
                cell = (ch, 13 if x >= 67 else 7, 0)
            line.append(cell)
        cells.append(line)
    return cells


# --- 2. the MOTH CREW logo ------------------------------------------------------------------
GLYPHS = {
    "M": ["##   ##", "### ###", "## # ##", "##   ##", "##   ##"],
    "O": [" ##### ", "##   ##", "##   ##", "##   ##", " ##### "],
    "T": ["#######", "  ###  ", "  ###  ", "  ###  ", "  ###  "],
    "H": ["##   ##", "##   ##", "#######", "##   ##", "##   ##"],
    "C": [" ######", "##     ", "##     ", "##     ", " ######"],
    "R": ["###### ", "##   ##", "###### ", "##  ## ", "##   ##"],
    "E": ["#######", "##     ", "#####  ", "##     ", "#######"],
    "W": ["##   ##", "##   ##", "## # ##", "### ###", "##   ##"],
}
CREDITS = [
    "",
    "        ε3                         ·                               ε3",
    "",
    "      ──────────═══════════[ a moth crew production ]═══════════──────────",
    "        flutter · 2026-12-09 · greets to dusty, sir bartholomew & wick",
    "                ε3            (bloop: give the semicolon back)        ·",
]


def moth_crew_cells():
    grid = [[(" ", 7, 0)] * WIDTH for _ in range(19)]

    def word(text, x0, y0, shades):
        for i, letter in enumerate(text):
            lx = x0 + i * 16
            grid[y0 - 1][lx + 3] = ("°", 7, 0)       # every capital wears antennae
            grid[y0 - 1][lx + 4] = ("\\", 8, 0)
            grid[y0 - 1][lx + 9] = ("/", 8, 0)
            grid[y0 - 1][lx + 10] = ("°", 7, 0)
            for gy, line in enumerate(GLYPHS[letter]):
                ch, fg = shades[gy]
                for gx, g in enumerate(line):
                    if g == "#":
                        for k in (0, 1):
                            x, y = lx + gx * 2 + k, y0 + gy
                            grid[y][x] = (ch, fg, 0)
                            sx, sy = x + 2, y + 1    # the drop shadow
                            if grid[sy][sx][0] == " ":
                                grid[sy][sx] = ("░", 8, 0)
        # a shadow cell that a later letter drew over is simply covered, as on paper

    word("MOTH", 7, 2, [("█", 15), ("█", 14), ("█", 14), ("█", 6), ("▓", 6)])
    word("CREW", 11, 10, [("█", 13), ("█", 13), ("█", 5), ("█", 5), ("▓", 1)])
    for i, line in enumerate(CREDITS):
        y = 16 + i
        if y >= len(grid):
            grid.append([(" ", 7, 0)] * WIDTH)
        for x, ch in enumerate(line.ljust(WIDTH)):
            if ch == " " and grid[y][x][0] != " ":
                continue
            if ch in "ε3":
                fg = 15
            elif ch in "─═[]":
                fg = 8 if ch == "─" else 5
            elif ch == "·":
                fg = 8
            else:
                fg = 7
            grid[y][x] = (ch, fg, 0)
    return grid


# --- 3. The Porch BBS -----------------------------------------------------------------------
SMALL = {
    "T": ["▀█▀", " █ ", " ▀ "], "H": ["█ █", "█▀█", "▀ ▀"], "E": ["█▀▀", "█▀▀", "▀▀▀"],
    "P": ["█▀█", "█▀▀", "▀  "], "O": ["█▀█", "█ █", "▀▀▀"], "R": ["█▀█", "█▀▄", "▀ ▀"],
    "C": ["█▀▀", "█  ", "▀▀▀"], "B": ["█▀▄", "█▀▄", "▀▀ "], "S": ["█▀▀", "▀▀█", "▀▀▀"],
    " ": ["  ", "  ", "  "],
}
BLOOP = [  # Bloop, Co-SysOp, with a semicolon he has not given back
    ("  ▄▀▄      ▄▀▄  ", "  GGG      GGG  "),
    (" ▐████████████▌ ", " GGGGGGGGGGGGGG "),
    (" ██ ■ ████ ■ ██ ", " GGEEEGGGGEEEGG "),
    (" ██████████████ ", " GGGGGGGGGGGGGG "),
    (" ▐██▀▄▄;▄▄▀███▌ ", " GGGMMMYMMMGGGG "),
    ("  ▀██████████▀  ", "  GGGGGGGGGGGG  "),
    ("    ▀▀    ▀▀    ", "    GG    GG    "),
]
PAINT = {"G": (10, 0), "E": (0, 15), "M": (0, 10), "Y": (14, 10)}
MENU = [
    "  [M] Message bases       (412 posts about the lamp)",
    "  [F] File areas          (MOTHSCRP.ZIP is NEW!)",
    "  [D] Doors               (Legend of the Red Dragonfly)",
    "  [G] Guestbook",
    "  [S] Semicolon exchange  (closed: see Co-SysOp)",
    "  [W] Who's online        (you, and 41 moths)",
    "  [L] Log off",
]


def logo_rows(text):
    rows = ["", "", ""]
    for ch in text:
        for i in range(3):
            rows[i] += SMALL[ch][i] + " "
    return rows


def boxed(inner):
    return "║" + inner.ljust(WIDTH - 2) + "║"


def bbs_rows():
    bar = "═" * (WIDTH - 2)
    rule = "╟" + "─" * (WIDTH - 2) + "╢"
    logo = logo_rows("THE PORCH BBS")
    rows = ["╔" + bar + "╗"]
    rows += [boxed("  " + r) for r in logo]
    rows += [rule, boxed("  Node 1 of 1      2400 baud, 8N1      est. 1993, in moth years"), rule]
    body = MENU + [""] * (len(BLOOP) - len(MENU))
    for i, line in enumerate(body):
        art = BLOOP[i][0] if i < len(BLOOP) else ""
        rows.append(boxed(line.ljust(58) + art))
    rows.append(boxed(" " * 58 + "  Bloop, Co-SysOp"))
    rows += [rule,
             boxed("  Last caller: Dusty (14 min ago)    Callers today: 3    Total calls: 1993"),
             boxed("  SysOp: Wick    Co-SysOp: Bloop (please hide your semicolons)"),
             "╚" + bar + "╝", "",
             "Enter your handle: ",
             "Password: "]
    return rows


def text_colours(line):
    fgs, paren = [], False
    for i, ch in enumerate(line):
        if ch == "(":
            paren = True
        if paren:
            fg = 8
        elif ch in "[]":
            fg = 1
        elif i > 0 and line[i - 1] == "[":
            fg = 15
        elif ch.isdigit():
            fg = 11
        else:
            fg = 7
        if ch == ")":
            paren = False
        fgs.append(fg)
    return fgs


def bbs_cells():
    rows = pad(bbs_rows())
    cells = []
    for y, row in enumerate(rows):
        fgs = text_colours(row)
        line = []
        for x, ch in enumerate(row):
            if ch in "╔╗╚╝═║╟╢─":
                cell = (ch, 3 if ch in "─╟╢" else 11, 0)
            elif 1 <= y <= 3 and ch != " ":
                cell = (ch, (15, 14, 6)[y - 1], 0)
            elif 7 <= y < 7 + len(BLOOP) and 59 <= x < 59 + 16:
                i, j = y - 7, x - 59
                p = BLOOP[i][1][j]
                fg, bg = PAINT.get(p, (7, 0))
                cell = (ch, fg, bg)
            elif row.startswith("Enter") or row.startswith("Password"):
                cell = (ch, 14, 0)
            elif "Bloop, Co-SysOp" in row and ch != " ":
                cell = (ch, 2, 0)
            else:
                cell = (ch, fgs[x], 0)
            line.append(cell)
        cells.append(line)
    return cells


# The caller types their handle: the cursor goes back up to the prompt and fills it in.
BBS_TYPING = "\x1b[2A\x1b[20G\x1b[0;1;37;40mFLUTTER\x1b[1B\x1b[11G\x1b[0;36;40m********\x1b[0;1;5;37;47m "


def pieces():
    return {
        "porch-lamp.ans": piece(porch_cells(), "The Porch Lamp at 11:47 pm",
                                comments=["Every moth in town is here. Drawn by hand, glow by math."]),
        "moth-crew.ans": piece(moth_crew_cells(), "MOTH CREW"),
        "porch-bbs.ans": piece(bbs_cells(), "The Porch BBS, 2400 baud", post=BBS_TYPING),
    }


def main(argv):
    built = pieces()
    if "--check" in argv:
        bad = []
        for name, data in built.items():
            path = os.path.join(HERE, name)
            if not os.path.exists(path) or load(path) != data:
                bad.append(name)
        print("stale: " + ", ".join(bad) if bad else "all %d pieces match their drawings" % len(built))
        return 1 if bad else 0
    for name, data in built.items():
        with open(os.path.join(HERE, name), "wb") as fh:
            fh.write(data)
        print("%-15s %5d bytes" % (name, len(data)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

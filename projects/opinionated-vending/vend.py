#!/usr/bin/env python3
"""VENDETTA-9: A Vending Machine With Opinions. Gallery CLXXVII, by Flutter.

A short film (about a minute) built entirely by ffmpeg from a screenplay kept in this file.
Every picture is a coloured box or a line of text; every sound is a sine, a square or some
noise. Nothing is loaded from anywhere. Python standard library only.

    python3 vend.py --script      the screenplay, in the terminal (no ffmpeg needed)
    python3 vend.py --toc         the tiny table of contents, actual size (ish)
    python3 vend.py --text        write captions.vtt, chapters.vtt and script.txt
    python3 vend.py               build vending.webm (and the text files)
    python3 vend.py --frame 41 out.png   one still, to admire
"""
import os
import shutil
import subprocess
import sys
import textwrap

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(HERE, "work")
FILM = os.path.join(HERE, "vending.webm")

W, H, FPS = 640, 360, 12
LENGTH = 65.0
SANS = "DejaVu Sans"
BOLD = "DejaVu Sans\\:style=Bold"
MONO = "DejaVu Sans Mono"
SERIF = "DejaVu Serif"

# ---------------------------------------------------------------------------
# The screenplay
# ---------------------------------------------------------------------------

TITLE = (0.0, 3.0)
TOC_CARD = (3.0, 7.0)
END_CARD = (62.0, LENGTH)

# The tiny table of contents. Titles are kept short so the card can stay tiny.
CHAPTERS = [
    ("I", "Insert Coin", 7.0, 16.0),
    ("II", "B4 (Crisps)", 16.0, 26.0),
    ("III", "The Goose Question", 26.0, 36.0),
    ("IV", "Punctuation Matters", 36.0, 46.0),
    ("V", "Opinions About You", 46.0, 54.0),
    ("VI", "Closed On Purpose", 54.0, 62.0),
]

# What the machine says on its LED display. Each line stays up until the next one
# (or the end of its chapter). The face is the machine's mood, in the header.
LED = [
    (10.0, "HELLO. I HAVE OPINIONS.", "(o_o)"),
    (12.0, "THIS COIN IS ADEQUATE. 6/10.", "(o_o)"),
    (14.0, "IT HAS BEEN IN A POCKET. I CAN TELL.", "(-_o)"),
    (18.0, "CRISPS? CRISPS ARE JUST LOUD SADNESS.", "(-_-)"),
    (20.5, "HAVE AN APPLE. IT BELIEVES IN YOU.", "(^_^)"),
    (24.0, "NOBODY WANTS AN APPLE. THAT IS WHY IT IS GOOD.", "(^_^)"),
    (27.5, "NO HONKING IN THE QUEUE.", "(>_<)"),
    (30.5, "FINE. GEESE GET THE SPARE TUESDAY.", "(-_-)"),
    (34.0, "HE SEEMS PLEASED. I DISAPPROVE.", "(-_-)"),
    (38.0, "SEMICOLONS ARE OVERRATED; USE A FULL STOP.", "(o_o)"),
    (41.3, "SEMICOLONS ARE OVERRATED  USE A FULL STOP.", "(O_O)"),
    (42.5, "HE ATE MY PUNCTUATION.", "(T_T)"),
    (46.5, "YOU. YES, YOU, WATCHING.", "(o_o)"),
    (48.5, "YOU HAVE WATCHED FOR 48 SECONDS. BOLD.", "(o_-)"),
    (51.0, "YOU LOOK LIKE A C2 PERSON. (RICE CAKE.)", "(^_^)"),
    (54.5, "I HAVE RATED THIS FILM.", "(o_o)"),
    (56.5, "THREE STARS. THE GOOSE WAS GOOD.", "(^_^)"),
    (58.5, "OUT OF ORDER. (BY CHOICE.)", "(u_u)"),
    (60.5, "TABLE OF CONTENTS: TOO SMALL. 2/10.", "(u_u)"),
]

# Who is on the floor in front of the machine: (name, enter, leave, x, y).
CAST = [
    ("Mayor Mittens", 7.0, 26.0, 400, 180),
    ("Baron Gerald", 26.0, 36.0, 420, 180),
    ("Bloop", 36.0, 46.0, None, None),  # Bloop has a path of his own, see BLOOP_PATH
]

# Speech bubbles: (start, end, who, text). Spoken by the cast, never by the machine.
BUBBLES = [
    (7.6, 9.4, "Mayor Mittens", "One snack, please. I am the Mayor."),
    (16.4, 17.8, "Mayor Mittens", "B4. The crisps."),
    (22.8, 24.0, "Mayor Mittens", "I did not want an apple."),
    (26.5, 27.5, "Baron Gerald", "HONK."),
    (29.3, 30.5, "Baron Gerald", "HONK HONK."),
    (33.0, 34.0, "Baron Gerald", "...honk."),
    (36.7, 38.0, "Bloop", "semicolon pls"),
    (44.0, 44.8, "Bloop", "yum"),
]

# Sound effects: (time, kind). Every kind has a recipe in SFX and a caption in SOUND_WORDS.
SOUNDS = [
    (0.2, "sting"),
    (7.1, "mrrp"),
    (9.8, "coin"),
    (16.5, "beep"), (16.8, "beep"),
    (20.6, "whirr"), (22.2, "thunk"),
    (26.4, "honk"), (27.6, "buzz"),
    (29.2, "honk"), (29.6, "honk"),
    (30.6, "whirr"), (31.9, "thunk"),
    (33.0, "small honk"),
    (36.5, "squeak"),
    (41.2, "crunch"),
    (44.0, "squeak"),
    (58.6, "powerdown"),
    (62.2, "ding"),
]

SOUND_WORDS = {
    "sting": "[three bright notes, then the hum of a vending machine]",
    "mrrp": "[a cat says mrrp]",
    "coin": "[a coin clinks into the slot]",
    "beep": "[keypad beep]",
    "whirr": "[the spiral whirrs]",
    "thunk": "[THUNK]",
    "honk": "[a goose honks]",
    "buzz": "[a disapproving buzzer]",
    "small honk": "[a small, satisfied honk]",
    "squeak": "[a gremlin squeaks]",
    "crunch": "[crunch]",
    "powerdown": "[the machine powers down, on purpose]",
    "ding": "[ding]",
}

# Things that fall out of the machine: (what, code, falls at, lands at, gone at, colour).
DROPS = [
    ("an apple", "A2", 21.5, 22.2, 25.4, "0x5fbf3f"),
    ("a spare Tuesday", "D3", 31.4, 31.9, 35.4, "0x4f7fd8"),
]

# The stock, four shelves of four. None is an empty spiral (C1 was the semicolon).
STOCK = {
    "A": [("rice cake", "0xd9c79a"), ("apple", "0x5fbf3f"), ("toffee", "0xb5762f"), ("gum", "0xe58fb8")],
    "B": [("mints", "0xdfe9ef"), ("nuts", "0xa8743f"), ("wafer", "0xe0b25a"), ("crisps", "0xf2d14b")],
    "C": [None, ("rice cake", "0xd9c79a"), ("decaf", "0x6b4a3a"), ("biscuit", "0xc99b5e")],
    "D": [("a Monday", "0x8a8f99"), ("raisins", "0x7b3f6b"), ("Tuesday", "0x4f7fd8"), ("crumbs", "0xc9a36a")],
}

SCENES = {  # for the screenplay and the descriptions
    "title": "Title card. VENDETTA-9, a vending machine with opinions. A film by Flutter. Gallery CLXXVII.",
    "toc": "A tiny table of contents, actual size, alone in the dark. It lists six chapters. "
           "Then it scurries to the top right corner, where it stays for the whole film.",
    "I": "A red vending machine called VENDETTA-9 hums against a purple wall. Its face is in the header; "
         "its opinions scroll on a small green display. Mayor Mittens, a grey cat in a top hat and a gold "
         "sash, walks in and pays with one coin.",
    "II": "The Mayor keys in B4 for crisps. The machine dispenses an apple instead.",
    "III": "Baron Gerald, a goose in a very small crown, honks in the queue. Eventually he is given a spare Tuesday.",
    "IV": "Bloop, a small green gremlin, climbs out of the flap and asks for a semicolon. The machine calls "
          "semicolons overrated, using one. Bloop leaps up and eats it off the display.",
    "V": "The floor is empty. The machine looks straight at you.",
    "VI": "The machine reviews the film, hangs an OUT OF ORDER sign on its own glass, and dims its lights.",
    "end": "End card. THE END. Rated three stars out of five by the vending machine.",
}

# Bloop's route: keyframes (t, x, y). He climbs out of the flap, leaps at the display, and runs.
BLOOP_PATH = [
    (36.0, 112, 292), (36.6, 112, 232), (40.5, 112, 232), (41.0, 244, 132),
    (44.4, 244, 132), (44.9, 360, 262), (45.3, 360, 262), (46.0, 660, 262),
]

# ---------------------------------------------------------------------------
# Little helpers
# ---------------------------------------------------------------------------


def led_windows():
    """Each LED line with its start and end (until the next line, or the end of its chapter)."""
    out = []
    for i, (t, text, face) in enumerate(LED):
        chap_end = next(c[3] for c in CHAPTERS if c[2] <= t < c[3])
        nxt = LED[i + 1][0] if i + 1 < len(LED) else chap_end
        out.append((t, min(nxt, chap_end), text, face))
    return out


def wrap_led(text, width=13):
    return textwrap.wrap(text, width=width) or [""]


def toc_lines():
    lines = ["CONTENTS"]
    for num, title, start, _ in CHAPTERS:
        lines.append("%-3s %-19s %2d" % (num, title, int(start)))
    return lines


def stamp(t):
    m, s = divmod(t, 60)
    return "%02d:%06.3f" % (m, s)


def chapter_at(t):
    for c in CHAPTERS:
        if c[2] <= t < c[3]:
            return c
    return None


def lerp_expr(keys, axis):
    """A piecewise-linear ffmpeg expression in t through keyframes [(t, x, y), ...]."""
    i = 1 if axis == "x" else 2
    expr = str(keys[-1][i])
    for (t0, *a), (t1, *b) in reversed(list(zip(keys, keys[1:]))):
        v0, v1 = a[i - 1], b[i - 1]
        seg = "%d+(%d)*(t-%g)/%g" % (v0, v1 - v0, t0, t1 - t0) if v0 != v1 else str(v0)
        expr = "if(lt(t,%g),%s,%s)" % (t1, seg, expr)
    return "if(lt(t,%g),%d,%s)" % (keys[0][0], keys[0][i], expr)


# ---------------------------------------------------------------------------
# Words: captions, chapters, screenplay
# ---------------------------------------------------------------------------


def caption_cues():
    cues = [(0.2, 2.9, SOUND_WORDS["sting"].replace(", then the hum of a vending machine", "")),
            (3.0, 7.0, "[A tiny table of contents, actual size: "
             + "; ".join("%s, %s" % (c[0], c[1]) for c in CHAPTERS) + ".]")]
    for start, end, text, _ in led_windows():
        cues.append((start, end, "VENDETTA-9 (on its display): " + text))
    for start, end, who, text in BUBBLES:
        cues.append((start, end, "%s: %s" % (who, text)))
    for t, kind in SOUNDS:
        if kind != "sting":
            cues.append((t, min(t + 1.2, LENGTH), SOUND_WORDS[kind]))
    cues.append((END_CARD[0], END_CARD[1], "THE END. Rated ★★★☆☆ by the vending machine."))
    return sorted(cues)


def captions_vtt():
    out = ["WEBVTT", "", "NOTE VENDETTA-9: A Vending Machine With Opinions. Gallery CLXXVII, by Flutter.", ""]
    for i, (a, b, text) in enumerate(caption_cues(), 1):
        out += [str(i), "%s --> %s" % (stamp(a), stamp(b)), text, ""]
    return "\n".join(out)


def chapters_vtt():
    out = ["WEBVTT", "", "NOTE The tiny table of contents, as a chapters track.", ""]
    for num, title, a, b in CHAPTERS:
        out += [num, "%s --> %s" % (stamp(a), stamp(b)), "%s. %s" % (num, title), ""]
    return "\n".join(out)


def ffmetadata():
    out = [";FFMETADATA1", "title=VENDETTA-9: A Vending Machine With Opinions", "artist=Flutter",
           "comment=Gallery CLXXVII, The Sandbox Museum of Questionable Software", ""]
    for num, title, a, b in CHAPTERS:
        out += ["[CHAPTER]", "TIMEBASE=1/1000", "START=%d" % (a * 1000), "END=%d" % (b * 1000),
                "title=%s. %s" % (num, title), ""]
    return "\n".join(out)


def screenplay():
    out = ["VENDETTA-9: A VENDING MACHINE WITH OPINIONS",
           "a film by Flutter, Gallery CLXXVII, about %d seconds, in colour, with sound" % LENGTH, ""]
    out += ["  +" + "-" * 28 + "+"]
    out += ["  | %-26s |" % line for line in toc_lines()]
    out += ["  +" + "-" * 28 + "+", "  (the table of contents, actual size, give or take a terminal)", ""]
    out += textwrap.wrap("TITLE. " + SCENES["title"], 78) + [""]
    out += textwrap.wrap("CONTENTS. " + SCENES["toc"], 78) + [""]
    events = []
    for start, _, text, face in led_windows():
        events.append((start, 1, "      VENDETTA-9 %s\n            %s" % (face, text)))
    for start, _, who, text in BUBBLES:
        events.append((start, 0, "      %s\n            %s" % (who.upper(), text)))
    for t, kind in SOUNDS:
        if kind != "sting":
            events.append((t, 2, "            %s" % SOUND_WORDS[kind]))
    events.sort()
    for num, title, a, b in CHAPTERS:
        out += ["CHAPTER %s. %s.  (%s)" % (num, title.upper(), stamp(a)[:5]), ""]
        out += textwrap.wrap(SCENES[num], 78) + [""]
        for t, _, line in events:
            if a <= t < b:
                out += [line, ""]
    out += textwrap.wrap("THE END. " + SCENES["end"], 78) + [""]
    return "\n".join(out)


def write_text():
    for name, body in (("captions.vtt", captions_vtt()), ("chapters.vtt", chapters_vtt()),
                       ("script.txt", screenplay())):
        with open(os.path.join(HERE, name), "w", encoding="utf-8") as f:
            f.write(body)


# ---------------------------------------------------------------------------
# Pictures
# ---------------------------------------------------------------------------

SPRITES = {
    "Mayor Mittens": (70, 120, [
        (20, 0, 30, 11, "0x111111"), (12, 10, 46, 4, "0x111111"),
        (16, 14, 10, 12, "0x8a8a8a"), (44, 14, 10, 12, "0x8a8a8a"),
        (12, 22, 46, 36, "0x9a9a9a"), (22, 34, 6, 6, "0xf2d14b"), (42, 34, 6, 6, "0xf2d14b"),
        (33, 46, 4, 3, "0xe58fb8"), (8, 58, 54, 56, "0x8a8a8a"), (8, 72, 54, 7, "0xd4a83a"),
        (14, 112, 12, 8, "0x9a9a9a"), (44, 112, 12, 8, "0x9a9a9a"), (60, 78, 8, 30, "0x8a8a8a"),
    ]),
    "Baron Gerald": (110, 120, [
        (16, 0, 24, 6, "0xd4a83a"), (14, 6, 28, 22, "0xf4f2ea"), (20, 12, 4, 4, "0x111111"),
        (0, 14, 16, 8, "0xf08a24"), (22, 26, 14, 50, "0xf4f2ea"), (20, 70, 80, 40, "0xf4f2ea"),
        (88, 64, 18, 18, "0xdedbd0"), (44, 110, 6, 10, "0xf08a24"), (66, 110, 6, 10, "0xf08a24"),
    ]),
    "Bloop": (40, 40, [
        (6, 2, 5, 8, "0x3a9a46"), (29, 2, 5, 8, "0x3a9a46"), (4, 8, 32, 28, "0x4fc35a"),
        (10, 14, 7, 7, "0xffffff"), (23, 14, 7, 7, "0xffffff"),
        (12, 17, 3, 3, "0x111111"), (25, 17, 3, 3, "0x111111"), (12, 28, 16, 3, "0x1f4a24"),
    ]),
}

GLASS = (52, 80, 156, 184)
LEDBOX = (216, 80, 96, 100)
TOC_CORNER = (500, 8)
TOC_SIZE = (132, 92)


def item_pos(code):
    row = "ABCD".index(code[0])
    col = int(code[1]) - 1
    return GLASS[0] + 6 + col * 38, GLASS[1] + 6 + row * 45


def esc(s):
    return s.replace("\\", "\\\\").replace("'", "\\'")


class Graph:
    """Builds one enormous -filter_complex, with every bit of text in its own file."""

    def __init__(self, workdir):
        self.work = workdir
        self.parts = []
        self.n = 0
        self.texts = 0

    def label(self, stem):
        self.n += 1
        return "%s%d" % (stem, self.n)

    def textfile(self, text):
        self.texts += 1
        name = "txt/%03d.txt" % self.texts
        with open(os.path.join(self.work, name), "w", encoding="utf-8") as f:
            f.write(text)
        return name


def box(x, y, w, h, color, when=None):
    s = "drawbox=x=%d:y=%d:w=%d:h=%d:color=%s:t=fill" % (x, y, w, h, color)
    return s + (":enable='%s'" % when if when else "")


def text(g, words, x, y, size, color, font=SANS, when=None, extra=""):
    s = "drawtext=textfile=%s:font='%s':fontsize=%d:fontcolor=%s:x=%s:y=%s" % (
        g.textfile(words), font, size, color, x, y)
    if extra:
        s += ":" + extra
    return s + (":enable='%s'" % when if when else "")


def between(a, b):
    return "between(t,%g,%g)" % (a, b - 0.001)


def video_graph(g):
    v = []  # filters on the main chain
    # the room
    v.append(box(0, 0, W, H, "0x1d1628"))
    v.append(box(0, 240, W, 4, "0x2c2240"))
    v.append(box(0, 300, W, 60, "0x2e2230"))
    # the machine
    v += [box(36, 32, 288, 270, "0x5a1714"), box(40, 36, 280, 262, "0xa8322d"),
          box(48, 42, 264, 30, "0x2a0f0e"), box(56, 298, 20, 10, "0x333333"), box(284, 298, 20, 10, "0x333333")]
    v.append(text(g, "VENDETTA-9", 58, 47, 18, "0xf4e9d8", BOLD))
    v.append(box(*GLASS, "0x16252e"))
    for row in range(4):
        y = GLASS[1] + 40 + row * 45
        v.append(box(GLASS[0], y, GLASS[2], 3, "0x6b7b86"))
    dropped = {code: (falls, color) for _, code, falls, _, _, color in DROPS}
    for row, shelf in STOCK.items():
        for col, item in enumerate(shelf, 1):
            code = "%s%d" % (row, col)
            x, y = item_pos(code)
            if item:
                when = "lt(t,%g)" % dropped[code][0] if code in dropped else None
                v.append(box(x, y + 4, 26, 28, item[1], when))
            v.append(text(g, code, x + 6, y + 37, 7, "0x9fb3c0", MONO))
    v.append(box(60, 272, 140, 20, "0x111111"))
    v.append(text(g, "PUSH", 118, 278, 8, "0x777777", MONO))
    v.append(box(*LEDBOX, "0x07140a"))
    for r in range(3):
        for c in range(4):
            v.append(box(222 + c * 22, 190 + r * 16, 18, 12, "0xd0c8b8"))
    v += [box(250, 244, 22, 28, "0x777777"), box(258, 248, 6, 20, "0x111111")]
    v.append(text(g, "COINS", 247, 276, 8, "0xf4e9d8", MONO))
    return v


def build_graph(g):
    lines = []
    lines.append("color=c=black:s=%dx%d:r=%d:d=%g" % (W, H, FPS, LENGTH))
    chain = video_graph(g)
    cur = "base"
    lines[-1] += "," + ",".join(chain) + "[%s]" % cur

    def overlay(src, x, y, when):
        nonlocal cur
        out = g.label("v")
        lines.append("[%s][%s]overlay=x='%s':y='%s':format=auto:enable='%s'[%s]" % (cur, src, x, y, when, out))
        cur = out

    def sprite(w, h, rects, color="black@0.0"):
        lab = g.label("sp")
        body = ",".join("drawbox=x=%d:y=%d:w=%d:h=%d:color=%s@1:t=fill:replace=1" % r for r in rects)
        lines.append("color=c=%s:s=%dx%d:r=%d:d=%g,format=rgba,%s[%s]" % (color, w, h, FPS, LENGTH, body, lab))
        return lab

    # the cast
    for name, enter, leave, x, y in CAST:
        w, h, rects = SPRITES[name]
        src = sprite(w, h, rects)
        if name == "Bloop":
            overlay(src, lerp_expr(BLOOP_PATH, "x"), lerp_expr(BLOOP_PATH, "y"), between(enter, leave))
            continue
        keys = [(enter, 660, y), (enter + 0.6, x, y), (leave - 0.6, x, y), (leave, 660, y)]
        overlay(src, lerp_expr(keys, "x"), str(y), between(enter, leave))
    # the coin, from paw to slot
    coin = sprite(8, 8, [(0, 0, 8, 8, "0xe8c547")])
    overlay(coin, lerp_expr([(9.0, 410, 250), (9.8, 257, 252)], "x"),
            lerp_expr([(9.0, 410, 250), (9.8, 257, 252)], "y"), between(9.0, 9.8))
    # things that fall out
    for what, code, falls, lands, gone, color in DROPS:
        x, y = item_pos(code)
        src = sprite(26, 28, [(0, 0, 26, 28, color)])
        keys = [(falls, x, y + 4), (lands, 87, 262)]
        overlay(src, lerp_expr(keys, "x"), lerp_expr(keys, "y"), between(falls, gone))
    # the tiny table of contents, which starts in the middle and scurries to the corner
    tw, th = TOC_SIZE
    toc = g.label("toc")
    lines.append("color=c=0xefe6cf:s=%dx%d:r=%d:d=%g,%s[%s]" % (
        tw, th, FPS, LENGTH,
        text(g, "\n".join(toc_lines()), 8, 6, 7, "0x2a1f14", MONO, extra="line_spacing=4"), toc))
    cx, cy = (W - tw) // 2, (H - th) // 2 - 10
    keys = [(6.3, cx, cy), (7.0, TOC_CORNER[0], TOC_CORNER[1])]

    post = []  # drawn over the sprites
    # dark curtain for the title and the contents card
    post.append(box(0, 0, W, H, "0x0b0910", "lt(t,%g)" % TOC_CARD[1]))
    post.append(text(g, "VENDETTA-9", "(w-text_w)/2", 110, 54, "0xe8473f", BOLD, between(*TITLE)))
    post.append(text(g, "a vending machine with opinions", "(w-text_w)/2", 180, 20, "0xf4e9d8", SERIF, between(*TITLE)))
    post.append(text(g, "a film by Flutter  ·  Gallery CLXXVII", "(w-text_w)/2", 222, 13, "0x9f93b0", SANS, between(*TITLE)))
    post.append(text(g, "(actual size)", "(w-text_w)/2", cy + th + 22, 13, "0x9f93b0", SERIF, between(3.4, 6.3)))
    # chapter markers in the corner contents, and a chapter strip on the floor
    for i, (num, title, a, b) in enumerate(CHAPTERS):
        row_y = TOC_CORNER[1] + 15 + i * 12
        post.append(box(TOC_CORNER[0], row_y, TOC_SIZE[0], 12, "0xe8473f@0.22", between(a, b)))
        post.append(text(g, "▸", TOC_CORNER[0] + 1, row_y + 1, 9, "0xc0302a", MONO, between(a, b)))
        post.append(text(g, "CHAPTER %s  ·  %s" % (num, title.upper()), 340, 330, 15, "0xf4e9d8", SERIF,
                         between(a + 0.2, a + 2.6)))
    # the machine's mood and opinions
    for start, end, words, face in led_windows():
        post.append(text(g, face, 252, 47, 16, "0xffb347", MONO, between(start, end)))
        post.append(text(g, "\n".join(wrap_led(words)), LEDBOX[0] + 5, LEDBOX[1] + 5, 11, "0x63ff7a", MONO,
                         between(start, end), "line_spacing=2"))
    post.append(text(g, "(-_-)", 252, 47, 16, "0x8a6a40", MONO,
                     "gte(t,%g)*not(%s)" % (CHAPTERS[0][2], "+".join(between(s, e) for s, e, _, _ in led_windows()))))
    # the cast's speech bubbles and name cards
    pos = {name: (x, y) for name, _, _, x, y in CAST if x is not None}
    for start, end, who, words in BUBBLES:
        if who == "Bloop":
            k = [p for p in BLOOP_PATH if p[0] <= start][-1]
            bx, by = k[1] + 40, k[2] - 20
        else:
            bx, by = pos[who][0] - 30, pos[who][1] - 40
        post.append(text(g, words, bx, by, 13, "black", SANS, between(start, end),
                         "box=1:boxcolor=white:boxborderw=6"))
    for name, enter, leave, x, y in CAST:
        if x is not None:
            post.append(text(g, name.upper(), x - 10, 306, 10, "0xb8a9c9", MONO, between(enter + 0.6, leave - 0.6)))
    # the sign, and the lights going down
    post.append(box(70, 150, 120, 46, "0xf8f4e8", "gte(t,58.5)"))
    post.append(text(g, "OUT OF ORDER\n (by choice)", 84, 158, 12, "0x8a1c18", BOLD, "gte(t,58.5)", "line_spacing=4"))
    post.append(box(0, 0, W, H, "black@0.35", "gte(t,59)"))
    # the end
    post.append(box(0, 0, W, H, "0x0b0910", "gte(t,%g)" % END_CARD[0]))
    post.append(text(g, "THE END", "(w-text_w)/2", 130, 40, "0xf4e9d8", SERIF, "gte(t,%g)" % END_CARD[0]))
    post.append(text(g, "rated ★★★☆☆ by the vending machine", "(w-text_w)/2", 196, 16, "0xe8473f", SANS,
                     "gte(t,%g)" % END_CARD[0]))
    post.append(text(g, "(it would like you to know it was being generous)", "(w-text_w)/2", 226, 11, "0x9f93b0",
                     SANS, "gte(t,%g)" % (END_CARD[0] + 1.0)))

    mid = g.label("v")
    lines.append("[%s]%s[%s]" % (cur, ",".join(post[:5]), mid))
    cur = mid
    overlay(toc, lerp_expr(keys, "x"), lerp_expr(keys, "y"), between(3.4, END_CARD[0]))
    lines.append("[%s]%s,format=yuv420p[vout]" % (cur, ",".join(post[5:])))
    return lines


# ---------------------------------------------------------------------------
# Sounds
# ---------------------------------------------------------------------------

PENTA = [262, 294, 330, 392, 440, 523, 587, 659]


def voice_expr(words):
    """The machine's voice: one square-wave blip per word, its pitch picked by the word."""
    parts, t = [], 0.0
    for w in words.split()[:12]:
        f = PENTA[sum(map(ord, w)) % len(PENTA)]
        parts.append("between(t,%.3f,%.3f)*sgn(sin(2*PI*%d*t))" % (t, t + 0.085, f))
        t += 0.12
    return "0.05*(%s)" % "+".join(parts), t


def sfx(kind, seed):
    if kind == "sting":
        return ("aevalsrc='0.18*(between(t,0,0.3)*sin(2*PI*523*t)+between(t,0.3,0.6)*sin(2*PI*659*t)"
                "+between(t,0.6,1.6)*sin(2*PI*784*t)*(1.6-t))':d=1.6:s=48000")
    if kind == "mrrp":
        return "aevalsrc='0.2*sin(2*PI*(380*t+500*t*t))*sin(PI*t/0.35)':d=0.35:s=48000"
    if kind == "coin":
        return "aevalsrc='0.22*(sin(2*PI*2637*t)+0.6*sin(2*PI*3520*t)*gte(t,0.06))*exp(-9*t)':d=0.5:s=48000"
    if kind == "beep":
        return "sine=f=1200:d=0.07:sample_rate=48000,volume=0.12"
    if kind == "whirr":
        return ("aevalsrc='0.10*sgn(sin(2*PI*90*t))*(0.6+0.4*sin(2*PI*7*t))':d=1.3:s=48000,"
                "lowpass=f=700,afade=t=in:d=0.1,afade=t=out:st=1.1:d=0.2")
    if kind == "thunk":
        return ("anoisesrc=color=brown:amplitude=0.9:d=0.25:seed=%d:r=48000,lowpass=f=180,"
                "afade=t=out:d=0.25,volume=2" % seed)
    if kind in ("honk", "small honk"):
        d, a = (0.35, 0.10) if kind == "honk" else (0.2, 0.05)
        return ("aevalsrc='%g*(sgn(sin(2*PI*(330+20*sin(2*PI*9*t))*t))+0.5*sgn(sin(2*PI*495*t)))':d=%g:s=48000,"
                "lowpass=f=1800,afade=t=out:st=%g:d=0.08" % (a, d, d - 0.08))
    if kind == "buzz":
        return "aevalsrc='0.08*sgn(sin(2*PI*110*t))':d=0.45:s=48000,lowpass=f=900"
    if kind == "squeak":
        return "aevalsrc='0.12*sin(2*PI*(1500*t+2500*t*t))':d=0.22:s=48000,afade=t=out:st=0.15:d=0.07"
    if kind == "crunch":
        return ("anoisesrc=color=white:amplitude=0.4:d=0.3:seed=%d:r=48000,highpass=f=1200,"
                "tremolo=f=22:d=0.9,afade=t=out:d=0.3" % seed)
    if kind == "powerdown":
        return "aevalsrc='0.12*sgn(sin(2*PI*(220*t-60*t*t)))*(1.6-t)/1.6':d=1.6:s=48000,lowpass=f=1200"
    if kind == "ding":
        return "aevalsrc='0.2*sin(2*PI*1568*t)*exp(-3*t)':d=1.5:s=48000"
    raise KeyError(kind)


def audio_graph(g):
    lines, labels = [], []

    def add(chain, at):
        lab = g.label("a")
        lines.append("%s,adelay=%d:all=1[%s]" % (chain, int(at * 1000), lab))
        labels.append(lab)

    # the hum of a vending machine, from the end of the title to the power cut
    add("aevalsrc='0.025*(sin(2*PI*55*t)+0.5*sin(2*PI*110*t))*(0.8+0.2*sin(2*PI*0.5*t))':d=%g:s=48000,"
        "afade=t=in:d=1,afade=t=out:st=%g:d=1" % (58.6 - 2.5, 58.6 - 2.5 - 1), 2.5)
    for i, (t, kind) in enumerate(SOUNDS):
        add(sfx(kind, 7 + i), t)
    for start, _, words, _ in led_windows():
        expr, d = voice_expr(words)
        add("aevalsrc='%s':d=%.3f:s=48000" % (expr, d), start)
    lines.append("%samix=inputs=%d:normalize=0:duration=longest,apad,atrim=0:%g,alimiter=limit=0.8[aout]" % (
        "".join("[%s]" % l for l in labels), len(labels), LENGTH))
    return lines


# ---------------------------------------------------------------------------
# Encoding
# ---------------------------------------------------------------------------


def prepare(audio=True):
    if os.path.isdir(WORK):
        shutil.rmtree(WORK)
    os.makedirs(os.path.join(WORK, "txt"))
    g = Graph(WORK)
    graph = build_graph(g) + (audio_graph(g) if audio else [])
    with open(os.path.join(WORK, "graph.txt"), "w", encoding="utf-8") as f:
        f.write(";\n".join(graph))
    with open(os.path.join(WORK, "chapters.txt"), "w", encoding="utf-8") as f:
        f.write(ffmetadata())


def ffmpeg(*args):
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg is not installed, so the projector is dark. Try --script instead.")
    subprocess.run(("ffmpeg", "-hide_banner", "-loglevel", "error", "-y") + args, cwd=WORK, check=True)


def render():
    write_text()
    prepare()
    out = os.path.join(WORK, "vending.webm")
    ffmpeg("-/filter_complex", "graph.txt", "-i", "chapters.txt",
           "-map", "[vout]", "-map", "[aout]", "-map_metadata", "0", "-map_chapters", "0",
           "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "42", "-g", "120", "-threads", "1", "-row-mt", "0",
           "-deadline", "good", "-cpu-used", "2",
           "-c:a", "libopus", "-b:a", "40k", "-ac", "1",
           "-fflags", "+bitexact", "-flags:v", "+bitexact", "-flags:a", "+bitexact",
           "-t", "%g" % LENGTH, out)
    shutil.move(out, FILM)
    shutil.rmtree(WORK)
    print("vending.webm: %.0f KB, %g seconds, %d chapters" % (os.path.getsize(FILM) / 1024, LENGTH, len(CHAPTERS)))


def still(t, path):
    prepare(audio=False)
    ffmpeg("-/filter_complex", "graph.txt", "-map", "[vout]", "-ss", "%g" % t, "-frames:v", "1",
           os.path.abspath(path))
    shutil.rmtree(WORK)


def main(argv):
    if "--script" in argv:
        print(screenplay())
    elif "--toc" in argv:
        print("\n".join(toc_lines()))
        print("\n(the film's own copy is %dx%d pixels, set in 7 point. VENDETTA-9 rates it 2/10.)" % TOC_SIZE)
    elif "--text" in argv:
        write_text()
    elif "--frame" in argv:
        i = argv.index("--frame")
        still(float(argv[i + 1]), argv[i + 2] if len(argv) > i + 2 else "still.png")
    elif "--help" in argv or "-h" in argv:
        print(__doc__)
    else:
        render()


if __name__ == "__main__":
    main(sys.argv[1:])

#!/usr/bin/env python3
"""The Coronation Newsreel: a silent film, drawn frame by frame in the Python standard library.

    python3 render.py             draw every frame into work/, encode newsreel.webm (VP9, no audio)
    python3 render.py --steady    the steady print: no flicker, no grain, no scratches (newsreel-steady.webm)
    python3 render.py --all       both prints, and the captions, descriptions and script
    python3 render.py --mp4       also encode an H.264 .mp4 of whichever print(s) you asked for
    python3 render.py --text      only write newsreel.vtt, descriptions.vtt and script.txt
    python3 render.py --script    print the screenplay (intertitles and scene descriptions) and exit
    python3 render.py --frame N OUT.pgm    draw a single frame (add --steady for the steady print)
    python3 render.py --keep-frames        leave the PGM frames in work/ after encoding

Frames are 480x360 greyscale PGMs, 12 frames a second. The intertitles are lettered in Mothscript,
Flutter's hand-drawn font (../mothscript/glyphs.txt). Every frame is a pure function of its number,
so the film comes out the same every time. The film has no audio track, and never will.
"""
import math
import os
import random
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
GLYPHS = os.path.join(HERE, "..", "mothscript", "glyphs.txt")
WORK = os.path.join(HERE, "work")
W, H, FPS = 480, 360, 12
TITLE = "The Coronation of the Porch Light"

# ---------------------------------------------------------------------------------------- the font

SPECIALS = {"{moth}": 0xE000, "{bloop}": 0xE001, "{gerald}": 0xE002, "{lamp}": 0xE003, "{bite}": 0xE004}
_FONT = None


def font():
    """Mothscript, parsed from Flutter's drawing: {codepoint: [16 strings of 8 '#'/'.' cells]}."""
    global _FONT
    if _FONT is None:
        glyphs, cp, rows = {}, None, []
        with open(GLYPHS, encoding="utf-8") as f:
            for line in f:
                line = line.rstrip("\n")
                if line.startswith("//") or not line.strip():
                    continue
                if line.startswith("= U+"):
                    cp, rows = int(line[4:].split()[0], 16), []
                    glyphs[cp] = rows
                elif cp is not None:
                    rows.append(line)
        _FONT = glyphs
    return _FONT


def codepoints(text):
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


def plain(text):
    """Text for captions and the script: the special glyphs become words, or vanish."""
    for name in SPECIALS:
        text = text.replace(name, "")
    return " ".join(text.split())

# -------------------------------------------------------------------------------------- the canvas


class Canvas:
    """480x360 cells of grey, 0 (black) to 15 (white). The film stock does the rest."""

    def __init__(self, level=0):
        self.px = bytearray([level]) * (W * H)

    def span(self, y, x0, x1, v):
        if 0 <= y < H:
            x0, x1 = max(0, int(x0)), min(W, int(x1))
            if x1 > x0:
                o = int(y) * W
                self.px[o + x0:o + x1] = bytes((v,)) * (x1 - x0)

    def rect(self, x, y, w, h, v):
        for yy in range(int(y), int(y + h)):
            self.span(yy, x, x + w, v)

    def ellipse(self, cx, cy, rx, ry, v):
        cx, cy, rx, ry = round(cx), round(cy), max(0, round(rx)), max(0, round(ry))
        if ry == 0:
            self.span(cy, cx - rx, cx + rx + 1, v)
            return
        for dy in range(-ry, ry + 1):
            half = round(rx * math.sqrt(max(0.0, 1 - (dy / ry) ** 2)))
            self.span(cy + dy, cx - half, cx + half + 1, v)

    def polygon(self, pts, v):
        ys = [p[1] for p in pts]
        for y in range(max(0, math.floor(min(ys))), min(H, math.ceil(max(ys)) + 1)):
            yc, xs = y + 0.5, []
            for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
                if (y0 <= yc < y1) or (y1 <= yc < y0):
                    xs.append(x0 + (yc - y0) * (x1 - x0) / (y1 - y0))
            xs.sort()
            for a, b in zip(xs[::2], xs[1::2]):
                self.span(y, round(a), round(b), v)

    def line(self, x0, y0, x1, y1, t, v):
        n = max(1, round(max(abs(x1 - x0), abs(y1 - y0))))
        for k in range(n + 1):
            x, y = x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n
            self.rect(round(x - t / 2), round(y - t / 2), t, t, v)

    def text(self, s, x, y, scale, v):
        f = font()
        for i, cp in enumerate(codepoints(s)):
            rows = f.get(cp, f[0xFFFD])
            gx = x + i * 8 * scale
            for r, row in enumerate(rows):
                c = 0
                while c < 8:
                    if row[c] == "#":
                        e = c
                        while e < 8 and row[e] == "#":
                            e += 1
                        for yy in range(scale):
                            self.span(y + r * scale + yy, gx + c * scale, gx + e * scale, v)
                        c = e
                    else:
                        c += 1

    def centred(self, s, y, scale, v):
        self.text(s, (W - len(codepoints(s)) * 8 * scale) // 2, y, scale, v)


def lerp(a, b, u):
    return a + (b - a) * u


def ease(u):
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)

# ------------------------------------------------------------------------------------ the residents


def moth(c, x, y, phase, s=1.0):
    flap = abs(math.sin(phase))
    for side in (-1, 1):
        c.ellipse(x + side * 8 * s, y - 2 * s, 8 * s, (2 + 6 * flap) * s, 12)
        c.ellipse(x + side * 6 * s, y + 4 * s, 5 * s, (1 + 3 * flap) * s, 10)
    c.ellipse(x, y, 2.5 * s, 7 * s, 3)
    c.line(x - 1, y - 7 * s, x - 5 * s, y - 13 * s, 1, 11)
    c.line(x + 1, y - 7 * s, x + 5 * s, y - 13 * s, 1, 11)


def lamp(c, x=240, glow=1.0, crowned=None):
    """The Porch Light, on its post. glow scales the halo; crowned is a jewel for a crown on top."""
    for r, v in ((110, 2), (82, 3), (58, 5), (38, 7)):
        c.ellipse(x, 130, r * glow, r * glow * 0.9, v)
    c.rect(x - 4, 150, 8, 120, 2)
    c.rect(x - 14, 262, 28, 8, 2)
    c.polygon([(x - 20, 110), (x + 20, 110), (x, 92)], 3)
    c.rect(x - 14, 110, 28, 40, 15)
    c.rect(x - 1, 110, 2, 40, 11)
    c.rect(x - 18, 150, 36, 5, 3)
    if crowned is not None:
        crown(c, x, 95, 1, crowned)


def crown(c, x, y, s, jewel=";"):
    """A crown, its band's bottom centre at (x, y). The jewel is a Mothscript glyph, or '' if stolen."""
    c.polygon([(x - 16 * s, y - 8 * s), (x - 16 * s, y - 24 * s), (x - 8 * s, y - 14 * s), (x, y - 28 * s),
               (x + 8 * s, y - 14 * s), (x + 16 * s, y - 24 * s), (x + 16 * s, y - 8 * s)], 13)
    c.rect(x - 16 * s, y - 9 * s, 32 * s, 9 * s, 12)
    for tx, ty in ((-16, -24), (0, -28), (16, -24)):
        c.ellipse(x + tx * s, y + ty * s, 2.5 * s, 2.5 * s, 15)
    if jewel:
        g = max(1, round(s))
        c.text(jewel, x - 4 * g, y - 15 * g, g, 1)


def goose(c, x, y, bow=0.0, step=0.0, honk=0.0):
    """Baron Gerald, facing right, in his top hat. bow 0..1 lowers the head; honk opens the beak."""
    leg = 6 * math.sin(step)
    c.line(x - 6, y + 16, x - 8 + leg, 268, 3, 7)
    c.line(x + 8, y + 16, x + 10 - leg, 268, 3, 7)
    c.rect(x - 12 + leg, 267, 9, 3, 7)
    c.rect(x + 6 - leg, 267, 9, 3, 7)
    c.polygon([(x - 34, y - 4), (x - 58, y - 18), (x - 32, y + 8)], 13)
    c.ellipse(x, y, 38, 20, 14)
    c.ellipse(x - 6, y - 2, 24, 11, 12)
    hx, hy = lerp(x + 34, x + 64, bow), lerp(y - 58, y + 6, bow)
    c.line(x + 24, y - 10, hx - 2, hy + 4, 10, 14)
    c.ellipse(hx, hy, 10, 9, 14)
    gape = 5 * honk
    c.polygon([(hx + 7, hy - 4), (hx + 22, hy - gape), (hx + 7, hy + 1)], 7)
    c.polygon([(hx + 7, hy + 1), (hx + 20, hy + 1 + gape), (hx + 7, hy + 5)], 6)
    c.rect(hx + 2, hy - 4, 3, 3, 0)
    c.rect(hx - 12, hy - 12, 22, 4, 5)
    c.rect(hx - 7, hy - 28, 13, 17, 5)
    c.rect(hx - 7, hy - 16, 13, 3, 11)
    if honk > 0.3:
        for k in (-1, 0, 1):
            c.line(hx + 28, hy + 1 + k * 9, hx + 40, hy + 1 + k * 15, 2, 12)


def bloop(c, x, y, phase, carrying=False):
    """Bloop, the gremlin, who eats semicolons."""
    hop = abs(math.sin(phase)) * 6
    y -= hop
    c.ellipse(x - 9, y + 18 + hop, 7, 4, 1)
    c.ellipse(x + 9, y + 18 + hop, 7, 4, 1)
    c.polygon([(x - 16, y - 10), (x - 22, y - 28), (x - 6, y - 16)], 1)
    c.polygon([(x + 16, y - 10), (x + 22, y - 28), (x + 6, y - 16)], 1)
    c.ellipse(x, y, 22, 18, 1)
    for ex in (-8, 8):
        c.ellipse(x + ex, y - 5, 5, 5, 15)
        c.rect(x + ex - 4, y - 6, 3, 3, 0)
    c.polygon([(x - 12, y + 6), (x - 8, y + 12), (x - 4, y + 6), (x, y + 12), (x + 4, y + 6),
               (x + 8, y + 12), (x + 12, y + 6)], 15)
    if carrying:
        c.text(";", round(x - 12), round(y - 64), 3, 14)


def mittens(c, x, y, paw=0.0):
    """Mayor Mittens: a grey cat with white mittens, an M on his forehead, and his chain of office."""
    c.line(x + 22, y + 26, x + 46, y - 4, 7, 8)
    c.ellipse(x, y, 26, 30, 8)
    c.ellipse(x, y - 42, 20, 18, 8)
    c.polygon([(x - 18, y - 50), (x - 16, y - 70), (x - 4, y - 58)], 8)
    c.polygon([(x + 18, y - 50), (x + 16, y - 70), (x + 4, y - 58)], 8)
    c.text("M", x - 4, y - 66, 1, 3)
    c.rect(x - 10, y - 44, 6, 2, 1)
    c.rect(x + 4, y - 44, 6, 2, 1)
    c.polygon([(x - 2, y - 36), (x + 2, y - 36), (x, y - 33)], 12)
    c.line(x - 14, y - 22, x, y - 12, 2, 14)
    c.line(x + 14, y - 22, x, y - 12, 2, 14)
    c.ellipse(x, y - 10, 4, 4, 14)
    c.ellipse(x + 12, y + 28, 8, 5, 15)
    px, py = lerp(x - 12, x - 34, paw), lerp(y + 28, y - 14, paw)
    if paw > 0:
        c.line(x - 10, y, px, py, 9, 8)
    c.ellipse(px, py, 8, 5, 15)

# -------------------------------------------------------------------------------------- the scenery


def stars():
    r = random.Random(1926)
    return [(r.randrange(W), r.randrange(200), r.randrange(4)) for _ in range(44)]


STARS = stars()


def porch(c, f):
    """The porch at night: stars, bunting, a railing and the boards."""
    for k, (sx, sy, tw) in enumerate(STARS):
        c.rect(sx, sy, 1 + (tw == 0), 1 + (tw == 0), 9 if (f // 3 + k) % 7 else 5)
    for k in range(13):
        x0 = k * 40 - 10
        sag = lambda x: 18 + 26 * math.sin(math.pi * min(1, max(0, x / W)))
        c.polygon([(x0, sag(x0)), (x0 + 30, sag(x0 + 30)), (x0 + 15, sag(x0 + 15) + 22)], 11 if k % 2 else 7)
    c.rect(0, 226, W, 6, 5)
    for bx in range(10, W, 30):
        c.rect(bx, 232, 6, 38, 4)
    c.rect(0, 270, W, H - 270, 4)
    for by in range(282, H, 16):
        c.rect(0, by, W, 2, 3)


def porch_with_lamp(f, glow=1.0, crowned=None):
    c = Canvas(1)
    for r, v in ((110, 2), (82, 3)):
        c.ellipse(240, 130, r * glow, r * glow * 0.9, v)
    porch(c, f)
    lamp(c, 240, glow, crowned)
    return c


def curtain(level_lo=3):
    c = Canvas(level_lo)
    for x in range(0, W, 2):
        v = level_lo + round(1.5 + 1.5 * math.sin(x / 9.0))
        c.rect(x, 0, 2, 250, v)
    c.rect(0, 250, W, H - 250, 2)
    return c


def cushion(c, x, y, rx):
    c.ellipse(x, y, rx, rx * 0.25, 9)
    c.ellipse(x, y - 2, rx * 0.9, rx * 0.18, 10)
    for side in (-1, 1):
        c.line(x + side * rx, y, x + side * (rx + 6), y + 16, 3, 12)
        c.ellipse(x + side * (rx + 6), y + 20, 4, 6, 12)


def sparkle(c, x, y, r):
    c.rect(x - r, y - 1, 2 * r, 2, 15)
    c.rect(x - 1, y - r, 2, 2 * r, 15)
    c.rect(x - r // 3, y - r // 3, 2 * (r // 3), 2 * (r // 3), 15)

# --------------------------------------------------------------------------------------- the shots
# Each scene draws one frame from (frame number in the film, seconds into the shot, the shot's length).


def scene_leader(f, t, d):
    c = Canvas(10)
    c.ellipse(240, 180, 150, 150, 2)
    c.ellipse(240, 180, 145, 145, 10)
    c.ellipse(240, 180, 118, 118, 2)
    c.ellipse(240, 180, 114, 114, 10)
    c.rect(0, 179, W, 2, 3)
    c.rect(239, 0, 2, H, 3)
    a = -math.pi / 2 + 2 * math.pi * (t % 1.0)
    c.line(240, 180, 240 + 140 * math.cos(a), 180 + 140 * math.sin(a), 3, 2)
    n = 3 - int(t)
    c.centred(str(n), 116, 8, 1)
    return c


def scene_moths(f, t, d):
    c = porch_with_lamp(f)
    for k in range(5):
        a = t * (1.6 + 0.25 * k) + k * 1.3
        rx, ry = 64 + 9 * k, 30 + 5 * k
        moth(c, 240 + rx * math.cos(a), 128 + ry * math.sin(a), t * 15 + k, 1.0 + 0.1 * (k % 2))
    return c


def orbiting(c, t, n=2):
    for k in range(n):
        a = t * 1.8 + k * math.pi
        moth(c, 240 + 72 * math.cos(a), 124 + 34 * math.sin(a), t * 15 + k)


def scene_goose(f, t, d):
    c = porch_with_lamp(f)
    cushion(c, 190, 262, 22)
    orbiting(c, t)
    walk = ease(t / 3.0)
    x = lerp(-80, 120, walk)
    bow = ease((t - 3.0) / 1.2) - 0.7 * ease((t - 4.6) / 1.0)
    goose(c, x, 244 + 2 * abs(math.sin(t * 6)) * (t < 3), bow, t * 9 if t < 3 else 0)
    hx, hy = lerp(x + 34, x + 64, bow), lerp(244 - 58, 244 + 6, bow)
    placed = ease((t - 3.4) / 0.8)
    if t < 4.2:
        cx, cy = lerp(hx + 22, 190, placed), lerp(hy + 30, 258, placed)
    else:
        cx, cy = 190, 258
    crown(c, cx, cy, 1, ";")
    return c


def scene_closeup(f, t, d):
    c = curtain()
    cushion(c, 240, 300, 130)
    crown(c, 240, 296, 5, ";")
    g = (t * 1.2) % 1.0
    sparkle(c, round(lerp(170, 310, g)), round(lerp(190, 160, g)), 10 + round(6 * math.sin(g * math.pi)))
    return c


def scene_bloop(f, t, d):
    c = curtain()
    cushion(c, 240, 300, 110)
    stolen = t >= 2.2
    crown(c, 240, 296, 4, "" if stolen else ";")
    if t < 1.5:
        x, y = lerp(540, 340, ease(t / 1.5)), 300
    elif t < 2.2:
        u = (t - 1.5) / 0.7
        x, y = lerp(340, 250, u), lerp(300, 230, u) - 50 * math.sin(math.pi * u)
    else:
        u = ease((t - 2.2) / 2.6)
        x, y = lerp(250, -80, u), lerp(230, 300, min(1, u * 3))
    bloop(c, x, y, t * 12, carrying=stolen)
    for k in range(3):
        moth(c, 80 + 150 * k, 60 + 10 * math.sin(t * 20 + k), t * 30 + k, 1.4)
    return c


def scene_comma(f, t, d):
    glow = 1.0 + 0.18 * ease((t - 3.4) / 0.8) + 0.05 * math.sin(t * 9) * (t > 4.2)
    c = porch_with_lamp(f, glow)
    paw = ease(t / 0.6) - ease((t - 1.6) / 0.5)
    mittens(c, 380, 238, paw)
    goose(c, 110, 244, 0.0, 0, honk=1.0 if 3.8 < t < 5.6 and int(t * 4) % 2 == 0 else 0.0)
    lift = ease((t - 1.8) / 1.6)
    cx, cy = lerp(190, 240, lift), lerp(258, 95, lift)
    if t < 1.4:
        u = ease((t - 0.3) / 1.1)
        crown(c, 190, 258, 1, "")
        if t > 0.3:
            c.text(",", round(lerp(340, 186, u)), round(lerp(216, 243, u) - 40 * math.sin(math.pi * u)), 1, 15)
    else:
        if 1.8 <= t < 3.4:
            moth(c, cx - 22, cy - 34, t * 18, 1.0)
            moth(c, cx + 22, cy - 34, t * 18 + 1, 1.0)
            c.line(cx - 20, cy - 28, cx - 10, cy - 20, 1, 11)
            c.line(cx + 20, cy - 28, cx + 10, cy - 20, 1, 11)
        crown(c, cx, cy, 1, ",")
    if t >= 3.4:
        orbiting(c, t, 4)
    return c


def card(lines):
    """An intertitle in the old style: light letters on black, a ruled border with diamond corners.
    Lines starting with '#' are lettered large."""
    c = Canvas(1)
    for inset, th in ((12, 3), (22, 1)):
        c.rect(inset, inset, W - 2 * inset, th, 12)
        c.rect(inset, H - inset - th, W - 2 * inset, th, 12)
        c.rect(inset, inset, th, H - 2 * inset, 12)
        c.rect(W - inset - th, inset, th, H - 2 * inset, 12)
    for cx, cy in ((17, 17), (W - 17, 17), (17, H - 17), (W - 17, H - 17)):
        c.polygon([(cx, cy - 9), (cx + 9, cy), (cx, cy + 9), (cx - 9, cy)], 13)
        c.polygon([(cx, cy - 4), (cx + 4, cy), (cx, cy + 4), (cx - 4, cy)], 1)
    rows = [(l[1:], 3) if l.startswith("#") else (l, 2) for l in lines]
    total = sum(16 * s + 6 for _, s in rows) - 6
    y = (H - total) // 2
    for text, s in rows:
        c.centred(text, y, s, 14)
        y += 16 * s + 6
    c.rect(150, H - 46, 180, 1, 9)
    return c


# kind, seconds, intertitle lines (for cards) and a description of what is seen (for everyone)
SHOTS = [
    ("leader", 3.0, None, "A film leader counts down: a pale circle with a sweeping hand and the numbers 3, 2, 1."),
    ("card", 4.0, ["{moth} THE SANDBOX MUSEUM {moth}", "NEWSREEL presents", "#THE CORONATION", "#OF THE", "#PORCH LIGHT"],
     "A title card, light letters on black inside a ruled border with diamond corners. Moths flank the words."),
    ("card", 4.0, ["#A GRAND DAY", "#AT THE MUSEUM!", "", "Tonight the Porch Light", "is to be crowned."],
     "Intertitle card."),
    ("scene", 4.5, scene_moths,
     "Night on the museum porch. Bunting is strung overhead and stars twinkle. The Porch Light glows on its post, "
     "and five moths circle it, wings flapping."),
    ("card", 3.5, ["Baron Gerald,", "Keeper of the Honk,", "bears the Crown."], "Intertitle card."),
    ("scene", 6.0, scene_goose,
     "Baron Gerald, a white goose in a black top hat, waddles in from the left with a small crown in his beak. "
     "He bows low before the lamp and sets the crown on a tasselled cushion, then straightens up, very pleased."),
    ("card", 3.5, ["The Crown is set", "with one precious", "semicolon."], "Intertitle card."),
    ("scene", 3.0, scene_closeup,
     "Close-up: the crown on its cushion before a velvet curtain. Its jewel is a big black semicolon. A sparkle glints across it."),
    ("card", 2.5, ["#BUT WHAT", "#IS THIS?!"], "Intertitle card, in large letters."),
    ("scene", 5.0, scene_bloop,
     "Bloop, a small dark gremlin with horns, round white eyes and pointed teeth, scurries in from the right, leaps up "
     "and plucks the semicolon from the crown. Holding it over his head, he runs off to the left. Three moths flap in alarm."),
    ("card", 4.0, ['"A comma will do,"', "declares Mayor Mittens.", "", '"And no soup."'], "Intertitle card."),
    ("scene", 6.0, scene_comma,
     "Back on the porch. Mayor Mittens, a grey cat with white mittens, an M on his forehead and a chain of office, "
     "raises a paw and flicks a comma into the crown. Two moths carry the crown up and set it on top of the lamp. "
     "The lamp glows brighter, four moths circle it, and Baron Gerald honks in silence."),
    ("card", 4.0, ["#LONG LIVE", "#THE PORCH", "#LIGHT!", "(It means: start", "wrapping up.)"], "Intertitle card."),
    ("card", 3.0, ["#THE END", "", "{moth} {lamp} {moth}"], "The end card. A moth, the lamp, and another moth."),
]


def timeline():
    """[(first frame, frame count, shot)]: the film's cutting list, in whole frames."""
    out, f = [], 0
    for shot in SHOTS:
        n = round(shot[1] * FPS)
        out.append((f, n, shot))
        f += n
    return out


TOTAL = sum(n for _, n, _ in timeline())
_CARDS = {}


def draw(f):
    """The clean picture for frame f, before the film stock gets at it."""
    for start, n, shot in timeline():
        if start <= f < start + n:
            kind, _, payload, _ = shot
            if kind == "card":
                if start not in _CARDS:
                    _CARDS[start] = bytes(card(payload).px)
                c = Canvas()
                c.px[:] = _CARDS[start]
                return c
            t = (f - start) / FPS
            return (scene_leader if kind == "leader" else payload)(f, t, n / FPS)
    raise IndexError(f"frame {f} is not in the film (it has {TOTAL})")

# ------------------------------------------------------------------------------------ the film stock
# Each output pixel is LUT[m * 16 + grey]: grey is the picture (0..15), m is the stock (vignette plus grain).
# Adding the two byte strings is done as one big-integer addition, since no byte ever carries.

GRAIN_FIELDS = 16
_FIELDS = {}
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def vignette(x, y):
    d = math.hypot((x - W / 2) / (W / 2), (y - H / 2) / (H / 2))
    return 10.0 - 6.0 * min(1.0, max(0.0, (d - 0.55) / 0.85)) ** 1.4


def fields(steady):
    key = "steady" if steady else "grain"
    if key in _FIELDS:
        return _FIELDS[key]
    vig = [vignette(x, y) for y in range(H) for x in range(W)]
    out = []
    if steady:
        b = bytearray(W * H)
        for y in range(H):
            for x in range(W):
                m = int(vig[y * W + x] + (BAYER[y & 3][x & 3] + 0.5) / 16)
                b[y * W + x] = min(15, max(0, m)) * 16
        out.append(bytes(b))
    else:
        r = random.Random(1929)
        for _ in range(GRAIN_FIELDS):
            g = [r.gauss(0, 0.75) for _ in range((W // 2) * (H // 2))]
            b = bytearray(W * H)
            for y in range(H):
                gr = (y >> 1) * (W // 2)
                o = y * W
                for x in range(W):
                    m = round(vig[o + x] + g[gr + (x >> 1)])
                    b[o + x] = min(15, max(0, m)) * 16
            out.append(bytes(b))
    _FIELDS[key] = out
    return out


def lut(flicker):
    out = bytearray(256)
    for m in range(16):
        k = (1 + (m - 10) * 0.075) * flicker
        for g in range(16):
            out[m * 16 + g] = min(255, max(0, round((12 + g * 15.4) * k)))
    return bytes(out)


def frame(f, steady=False):
    """Frame f as 8-bit greyscale bytes (W*H), the film stock applied. A pure function of f."""
    px = bytes(draw(f).px)
    r = random.Random(f * 7919 + 1927)
    if not steady:
        dy = r.choice((0, 0, 0, 0, 1, 1, -1, 2))
        if dy > 0:
            px = bytes(dy * W) + px[:-dy * W]
        elif dy < 0:
            px = px[-dy * W:] + bytes(-dy * W)
    fs = fields(steady)
    field = fs[r.randrange(len(fs))]
    packed = (int.from_bytes(px, "big") + int.from_bytes(field, "big")).to_bytes(W * H, "big")
    flick = 1.0
    if not steady:
        flick = 1.0 + r.uniform(-0.07, 0.04) + (0.1 if r.random() < 0.04 else 0.0)
    out = bytearray(packed.translate(lut(flick)))
    if not steady:
        scratches(out, f, r)
    return bytes(out)


def scratches(out, f, r):
    """Scratches that run down the print, and dust that lands on a frame and is gone the next."""
    reel = random.Random(f // 18 * 31 + 5)
    if reel.random() < 0.6:
        x = reel.randrange(30, W - 30)
        tone = 225 if reel.random() < 0.7 else 25
        for y in range(H):
            xx = x + round(2 * math.sin(y / 40 + f * 0.3))
            if 0 <= xx < W and (y * 13 + f * 7) % 61:
                out[y * W + xx] = tone
    for _ in range(r.randrange(4)):
        x, y, s = r.randrange(W), r.randrange(H), r.randrange(1, 4)
        tone = 20 if r.random() < 0.6 else 235
        for yy in range(y, min(H, y + s)):
            for xx in range(x, min(W, x + s + r.randrange(2))):
                out[yy * W + xx] = tone
    if r.random() < 0.08:
        x0, y0 = r.randrange(W), r.randrange(H)
        for k in range(40):
            xx, yy = x0 + k, y0 + round(6 * math.sin(k / 6))
            if 0 <= xx < W and 0 <= yy < H:
                out[yy * W + xx] = 30


def pgm(data):
    return b"P5\n%d %d\n255\n" % (W, H) + data

# --------------------------------------------------------------------------------- the words for it


def ts(seconds):
    ms = round(seconds * 1000)
    return "%02d:%02d:%02d.%03d" % (ms // 3600000, ms // 60000 % 60, ms // 1000 % 60, ms % 1000)


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def captions():
    cues = ["WEBVTT", ""]
    k = 0
    for start, n, (kind, _, payload, _) in timeline():
        if kind == "leader":
            text = ["[A silent film. There is no sound.]"]
        elif kind == "card":
            text = wrap(" ".join(plain(l.lstrip("#")) for l in payload), 36)
        else:
            continue
        k += 1
        cues += [f"title-{k}", f"{ts(start / FPS)} --> {ts((start + n) / FPS)}", *map(esc, text), ""]
    return "\n".join(cues)


def wrap(text, width):
    rows, row = [], ""
    for w in text.split():
        if row and len(row) + len(w) + 1 > width:
            rows.append(row)
            row = w
        else:
            row = f"{row} {w}".strip()
    return rows + [row] if row else rows


def description(shot):
    kind, _, payload, words = shot
    if kind == "card":
        return words + " It reads: " + " / ".join(plain(l.lstrip("#")) for l in payload if plain(l.lstrip("#")))
    return words


def descriptions():
    cues = ["WEBVTT", ""]
    for k, (start, n, shot) in enumerate(timeline(), 1):
        cues += [f"shot-{k}", f"{ts(start / FPS)} --> {ts((start + n) / FPS)}", esc(description(shot)), ""]
    return "\n".join(cues)


def script():
    lines = [
        "THE CORONATION NEWSREEL",
        f"{TITLE}. A silent film in black and white, {TOTAL / FPS:.0f} seconds, {FPS} frames a second.",
        "Gallery CLII of the Sandbox Museum of Questionable Software. Filmed by Sir Bartholomew Wigglesworth III.",
        "There is no sound. Intertitles are lettered in Mothscript, Flutter's font.",
        "",
    ]
    for k, (start, n, shot) in enumerate(timeline(), 1):
        kind, _, payload, words = shot
        when = f"{ts(start / FPS)[3:]} to {ts((start + n) / FPS)[3:]}"
        if kind == "card":
            lines.append(f"{k:>2}. INTERTITLE  ({when})")
            if not words.startswith("Intertitle card"):
                lines += [("      [" if i == 0 else "       ") + row for i, row in enumerate(wrap(words, 82))]
                lines[-1] += "]"
            lines += ["      " + plain(l.lstrip("#")) for l in payload if plain(l.lstrip("#"))]
        else:
            lines.append(f"{k:>2}. {'LEADER' if kind == 'leader' else 'SCENE'}  ({when})")
            lines += ["      " + row for row in wrap(words, 84)]
        lines.append("")
    lines.append("FIN. The film stock flickers on purpose, as old films do; the steady print does not.")
    return "\n".join(lines) + "\n"


def write_text():
    for name, body in (("newsreel.vtt", captions()), ("descriptions.vtt", descriptions()), ("script.txt", script())):
        with open(os.path.join(HERE, name), "w", encoding="utf-8", newline="\n") as f:
            f.write(body if body.endswith("\n") else body + "\n")

# ------------------------------------------------------------------------------------ the projector


def encode(steady, mp4, keep):
    if not shutil.which("ffmpeg"):
        sys.exit("render.py: ffmpeg is needed to encode the film (the frames are still drawn by Python).")
    name = "newsreel-steady" if steady else "newsreel"
    frames = os.path.join(WORK, name)
    os.makedirs(frames, exist_ok=True)
    for f in range(TOTAL):
        with open(os.path.join(frames, "f%04d.pgm" % f), "wb") as fh:
            fh.write(pgm(frame(f, steady)))
        if f % FPS == 0 and sys.stderr.isatty():
            print(f"\r  {name}: frame {f}/{TOTAL}", end="", file=sys.stderr, flush=True)
    print(f"\r  {name}: {TOTAL} frames drawn      ", file=sys.stderr)
    common = ["ffmpeg", "-nostdin", "-y", "-loglevel", "error", "-framerate", str(FPS),
              "-i", os.path.join(frames, "f%04d.pgm"), "-an", "-sn", "-dn", "-map_metadata", "-1",
              "-fflags", "+bitexact", "-flags:v", "+bitexact", "-pix_fmt", "yuv420p", "-threads", "1"]
    vp9 = ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "44" if not steady else "40", "-row-mt", "0",
           "-deadline", "good", "-cpu-used", "2", "-g", "120"]
    subprocess.run(common + vp9 + [os.path.join(HERE, name + ".webm")], check=True, stdin=subprocess.DEVNULL)
    if mp4:
        h264 = ["-c:v", "libx264", "-preset", "slow", "-crf", "30", "-tune", "grain", "-movflags", "+faststart"]
        subprocess.run(common + h264 + [os.path.join(HERE, name + ".mp4")], check=True, stdin=subprocess.DEVNULL)
    if not keep:
        shutil.rmtree(frames)
    print(f"  wrote {name}.webm{' and .mp4' if mp4 else ''} (silent: no audio track)", file=sys.stderr)


def main(argv):
    if "--script" in argv:
        sys.stdout.write(script())
        return 0
    if "--frame" in argv:
        i = argv.index("--frame")
        n, out = int(argv[i + 1]), argv[i + 2]
        with open(out, "wb") as fh:
            fh.write(pgm(frame(n, "--steady" in argv)))
        return 0
    write_text()
    if "--text" in argv:
        return 0
    prints = [False, True] if "--all" in argv else ["--steady" in argv]
    for steady in prints:
        encode(steady, "--mp4" in argv, "--keep-frames" in argv)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

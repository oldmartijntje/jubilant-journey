#!/usr/bin/env python3
"""The National Potato Anthem Committee: an animated GIF89a written byte by byte.

Standard library only. No image library is harmed (or imported). This file
draws every frame with its own little pixel routines (rectangles, ellipses, a
5x7 bitmap font), then writes the GIF itself: the header, the logical screen
descriptor, a 16-colour global colour table, the NETSCAPE2.0 looping
extension, a Graphic Control Extension per frame (delay in hundredths of a
second, disposal method), an image descriptor per frame and an LZW encoder of
its own (variable code sizes, clear and end codes, sub-blocks of at most 255
bytes).

The hidden room: the frame delays add up, and only once ten seconds of the
meeting have gone by (1000 hundredths, exactly) does the door behind the
committee open on the cellar. The GIF loops, and the door is shut again at the
start of every meeting.

    python3 anthem.py               # writes potato-anthem.gif beside this file
    python3 anthem.py --out DIR     # writes it into DIR instead
    python3 anthem.py --timeline    # prints the meeting, frame by frame
"""

import argparse
import os
import struct
import sys

W, H = 320, 200
ROOM_AFTER = 1000  # hundredths of a second: ten seconds of patience

# The colour table, 16 entries (so 4 bits a pixel). Index 14, lantern orange,
# is used by the cellar alone: if it is on the screen, so is the hidden room.
PALETTE = [
    (0x2B, 0x1D, 0x2E),  # 0  cellar dark (and the caption bar)
    (0xF3, 0xE9, 0xD2),  # 1  cream: paper, captions
    (0xC9, 0xA6, 0x6B),  # 2  potato
    (0x8A, 0x6A, 0x3D),  # 3  potato shade, spots
    (0x6B, 0x3F, 0x2A),  # 4  table wood
    (0x4A, 0x2C, 0x1E),  # 5  dark wood: door, floor
    (0xC8, 0x5A, 0x6A),  # 6  King Edward's pink patches, blushes
    (0xE8, 0xC5, 0x47),  # 7  gold: the crown, door knob
    (0x7A, 0x9E, 0x7E),  # 8  wallpaper green, sprouts
    (0x5B, 0x7D, 0x61),  # 9  wallpaper stripe
    (0xC0, 0xC4, 0xCC),  # 10 foil
    (0x8D, 0x93, 0xA0),  # 11 foil crease
    (0x1A, 0x1A, 0x1A),  # 12 ink
    (0xFF, 0xFF, 0xFF),  # 13 white: eyes, quill
    (0xF2, 0xA6, 0x5A),  # 14 lantern orange (the cellar only)
    (0x3F, 0x5A, 0x8A),  # 15 Charlotte's ribbon
]
DARK, CREAM, POTATO, SHADE, WOOD, DARKWOOD, PINK, GOLD = range(8)
WALL, STRIPE, FOIL, CREASE, INK, WHITE, LANTERN, RIBBON = range(8, 16)

# ---------------------------------------------------------------- the font
# 5x7, capitals, digits and the punctuation the minutes need. '#' is ink.
GLYPHS = {
    'A': ".###.|#...#|#...#|#####|#...#|#...#|#...#",
    'B': "####.|#...#|#...#|####.|#...#|#...#|####.",
    'C': ".###.|#...#|#....|#....|#....|#...#|.###.",
    'D': "####.|#...#|#...#|#...#|#...#|#...#|####.",
    'E': "#####|#....|#....|####.|#....|#....|#####",
    'F': "#####|#....|#....|####.|#....|#....|#....",
    'G': ".###.|#...#|#....|#.###|#...#|#...#|.####",
    'H': "#...#|#...#|#...#|#####|#...#|#...#|#...#",
    'I': ".###.|..#..|..#..|..#..|..#..|..#..|.###.",
    'J': "..###|...#.|...#.|...#.|...#.|#..#.|.##..",
    'K': "#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#",
    'L': "#....|#....|#....|#....|#....|#....|#####",
    'M': "#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#",
    'N': "#...#|##..#|#.#.#|#..##|#...#|#...#|#...#",
    'O': ".###.|#...#|#...#|#...#|#...#|#...#|.###.",
    'P': "####.|#...#|#...#|####.|#....|#....|#....",
    'Q': ".###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#",
    'R': "####.|#...#|#...#|####.|#.#..|#..#.|#...#",
    'S': ".####|#....|#....|.###.|....#|....#|####.",
    'T': "#####|..#..|..#..|..#..|..#..|..#..|..#..",
    'U': "#...#|#...#|#...#|#...#|#...#|#...#|.###.",
    'V': "#...#|#...#|#...#|#...#|#...#|.#.#.|..#..",
    'W': "#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.",
    'X': "#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#",
    'Y': "#...#|#...#|.#.#.|..#..|..#..|..#..|..#..",
    'Z': "#####|....#|...#.|..#..|.#...|#....|#####",
    '0': ".###.|#...#|#..##|#.#.#|##..#|#...#|.###.",
    '1': "..#..|.##..|..#..|..#..|..#..|..#..|.###.",
    '2': ".###.|#...#|....#|...#.|..#..|.#...|#####",
    '3': "####.|....#|....#|.###.|....#|....#|####.",
    '4': "...#.|..##.|.#.#.|#..#.|#####|...#.|...#.",
    '5': "#####|#....|####.|....#|....#|#...#|.###.",
    '6': ".###.|#....|#....|####.|#...#|#...#|.###.",
    '7': "#####|....#|...#.|..#..|.#...|.#...|.#...",
    '8': ".###.|#...#|#...#|.###.|#...#|#...#|.###.",
    '9': ".###.|#...#|#...#|.####|....#|....#|.###.",
    '.': ".....|.....|.....|.....|.....|.##..|.##..",
    ',': ".....|.....|.....|.....|.##..|..#..|.#...",
    ':': ".....|.##..|.##..|.....|.##..|.##..|.....",
    '!': "..#..|..#..|..#..|..#..|..#..|.....|..#..",
    '?': ".###.|#...#|....#|...#.|..#..|.....|..#..",
    "'": "..#..|..#..|.#...|.....|.....|.....|.....",
    '"': ".#.#.|.#.#.|#.#..|.....|.....|.....|.....",
    '(': "...#.|..#..|.#...|.#...|.#...|..#..|...#.",
    ')': ".#...|..#..|...#.|...#.|...#.|..#..|.#...",
    '-': ".....|.....|.....|.###.|.....|.....|.....",
    '/': "....#|....#|...#.|..#..|.#...|#....|#....",
    ' ': ".....|.....|.....|.....|.....|.....|.....",
}
FONT = {ch: [row for row in rows.split('|')] for ch, rows in GLYPHS.items()}
ADVANCE = 6  # five columns of glyph and one of air


class Canvas:
    """A W x H grid of palette indices, and the few brushes the committee needs."""

    def __init__(self, fill=0):
        self.px = bytearray([fill]) * (W * H)

    def put(self, x, y, c):
        if 0 <= x < W and 0 <= y < H:
            self.px[y * W + x] = c

    def rect(self, x, y, w, h, c):
        for yy in range(max(0, y), min(H, y + h)):
            row = yy * W
            for xx in range(max(0, x), min(W, x + w)):
                self.px[row + xx] = c

    def ellipse(self, cx, cy, rx, ry, c):
        """Every pixel whose centre lies inside the ellipse (integer arithmetic only)."""
        for yy in range(cy - ry, cy + ry + 1):
            for xx in range(cx - rx, cx + rx + 1):
                dx, dy = xx - cx, yy - cy
                if dx * dx * ry * ry + dy * dy * rx * rx <= rx * rx * ry * ry:
                    self.put(xx, yy, c)

    def text(self, x, y, s, c):
        for i, ch in enumerate(s):
            glyph = FONT[ch]
            for gy, row in enumerate(glyph):
                for gx, bit in enumerate(row):
                    if bit == '#':
                        self.put(x + i * ADVANCE + gx, y + gy, c)

    def centred(self, y, s, c):
        self.text((W - len(s) * ADVANCE + 1) // 2, y, s, c)


def text_width(s):
    return len(s) * ADVANCE - 1


# ---------------------------------------------------------------- the meeting
# Each frame: its delay (hundredths of a second), its two caption lines, and
# what the committee is doing. The room is NOT a flag here: it follows from the
# clock alone (see frames()).
MEETING = [
    (150, "EXTRAORDINARY MEETING. THE PANTRY, 7 PM.",
          "PRESENT: KING EDWARD (CHAIR), MARIS PIPER, CHARLOTTE", {}),
    (50, "KING EDWARD: ORDER!", "", {'gavel': 'up'}),
    (50, "KING EDWARD: ORDER! ORDER!", "", {'gavel': 'down'}),
    (50, "KING EDWARD: ORDER! ORDER! ORDER!", "", {'gavel': 'up'}),
    (50, "KING EDWARD: ORDER! ORDER! ORDER! (THANK YOU.)", "", {'gavel': 'down'}),
    (150, "MARIS PIPER, SECRETARY, READS THE MINUTES:",
          "1. WE STILL HAVE NO ANTHEM. 2. SEE ITEM 1.", {'reading': True}),
    (100, "CHARLOTTE PROPOSES A FIRST LINE:",
          "\"OH MASH, OH MASH, OUR GOLDEN MASH...\"", {'sing': 'charlotte', 'note': 0}),
    (100, "CHARLOTTE PROPOSES A FIRST LINE:",
          "\"...WE STAND TOGETHER, IN A BOWL.\"", {'sing': 'charlotte', 'note': 1}),
    (100, "KING EDWARD: TOO LUMPY.", "OBJECTION SUSTAINED.", {'gavel': 'down', 'sad': True}),
    (100, "A JACKET POTATO SHUFFLES IN, STILL IN FOIL.",
          "HE IS LATE. HE IS ALWAYS LATE.", {'jacket': 'walking', 'sad': True}),
    (100, "JACKET POTATO: SORRY. I WAS IN THE OVEN.",
          "MINUTES: JACKET POTATO, LATE (AGAIN).", {'jacket': 'seated'}),
    # ---- ten seconds have passed: everything below starts at 10.00 s or later
    (150, "TEN SECONDS. A DOOR CREAKS OPEN BEHIND THE CHAIR.",
          "NOBODY HAS EVER OPENED THAT DOOR.", {'jacket': 'seated', 'look': True}),
    (150, "DOWN IN THE CELLAR: THE SEED POTATO CHOIR,",
          "REHEARSING IN THE DARK SINCE 1846.", {'jacket': 'seated', 'look': True}),
    (50, "THE CHOIR: \"WE ARE ALL ONE BIG MASH,\"", "",
     {'jacket': 'seated', 'look': True, 'choir': 'open'}),
    (50, "THE CHOIR: \"WE ARE ALL ONE BIG MASH,\"",
     "\"WE SPROUT IN THE DARK AND WE SHINE.\"", {'jacket': 'seated', 'look': True, 'choir': 'shut'}),
    (50, "THE CHOIR: \"WE ARE ALL ONE BIG MASH,\"",
     "\"WE SPROUT IN THE DARK AND WE SHINE.\"", {'jacket': 'seated', 'look': True, 'choir': 'open'}),
    (50, "THE CHOIR: \"FOR THE PEELED AND THE UNPEELED,\"",
     "\"AND THE LATE (HELLO, JACKET), WE SHINE.\"",
     {'jacket': 'seated', 'look': True, 'choir': 'shut'}),
    (200, "MINUTES: ANTHEM FOUND. IT WAS IN THE CELLAR.",
          "MOTION CARRIED. ALL IN FAVOUR SAY \"SPUD\".", {'jacket': 'seated', 'gavel': 'down'}),
    (200, "MEETING ADJOURNED FOR CHIPS.",
          "(THE CHOIR STAYS. THE CHOIR ALWAYS STAYS.)", {'jacket': 'seated', 'gavel': 'down'}),
]


def timeline():
    """(start, delay) for each frame, in hundredths of a second from the gavel."""
    out, t = [], 0
    for delay, *_ in MEETING:
        out.append((t, delay))
        t += delay
    return out


def room_open(start):
    """The rule of the house: the door is open from 10.00 s on, and not one hundredth before."""
    return start >= ROOM_AFTER


# ---------------------------------------------------------------- the painting
def potato(cv, cx, cy, rx, ry, *, look=0, sad=False, mouth='smile', blush=False):
    cv.ellipse(cx, cy, rx, ry, SHADE)
    cv.ellipse(cx, cy, rx - 1, ry - 1, POTATO)
    # a few eyes of the potato kind (the spots), as every potato has
    for dx, dy in ((-rx // 2, ry // 2), (rx // 2 + 1, -ry // 3), (rx // 3, ry // 2 + 2)):
        cv.rect(cx + dx, cy + dy, 2, 1, SHADE)
    ey = cy - ry // 4
    for ex in (cx - 6, cx + 4):
        cv.rect(ex, ey, 4, 4, WHITE)
        cv.rect(ex + 1 + look, ey + 1 + (1 if sad else 0), 2, 2, INK)
    if blush:
        cv.rect(cx - 10, ey + 6, 3, 2, PINK)
        cv.rect(cx + 8, ey + 6, 3, 2, PINK)
    my = cy + ry // 4
    if mouth == 'open':
        cv.ellipse(cx, my + 1, 3, 3, INK)
    elif sad:
        cv.rect(cx - 3, my + 1, 6, 1, INK)
        cv.put(cx - 4, my + 2, INK)
        cv.put(cx + 3, my + 2, INK)
    else:
        cv.rect(cx - 3, my + 1, 6, 1, INK)
        cv.put(cx - 4, my, INK)
        cv.put(cx + 3, my, INK)


def chair(cv, cx):
    cv.rect(cx - 16, 66, 32, 6, DARKWOOD)
    cv.rect(cx - 16, 66, 4, 52, DARKWOOD)
    cv.rect(cx + 12, 66, 4, 52, DARKWOOD)


def note(cv, x, y):
    cv.ellipse(x, y + 7, 2, 2, INK)
    cv.rect(x + 2, y, 1, 8, INK)
    cv.rect(x + 2, y, 3, 1, INK)


def draw(start, line1, line2, state):
    cv = Canvas(WALL)
    # the wallpaper, a stripe every sixteen pixels
    for x in range(4, W, 16):
        cv.rect(x, 0, 3, 150, STRIPE)
    # the banner over the committee
    title = "NATIONAL POTATO ANTHEM COMMITTEE"
    bw = text_width(title) + 16
    cv.rect((W - bw) // 2, 5, bw, 15, CREAM)
    cv.rect((W - bw) // 2, 19, bw, 1, SHADE)
    cv.centred(9, title, INK)

    # the door at the back (shut, unless the clock says otherwise)
    dx, dy, dw, dh = 206, 34, 40, 86
    cv.rect(dx - 3, dy - 3, dw + 6, dh + 3, WOOD)
    if room_open(start):
        cellar(cv, dx, dy, dw, dh, state.get('choir'))
        # the door itself, swung open against the wall, seen edge-on
        cv.rect(dx + dw + 3, dy - 2, 5, dh + 2, DARKWOOD)
        cv.rect(dx + dw + 4, dy + 40, 2, 4, GOLD)
    else:
        cv.rect(dx, dy, dw, dh, DARKWOOD)
        cv.rect(dx + 5, dy + 6, dw - 10, 30, WOOD)
        cv.rect(dx + 5, dy + 44, dw - 10, 34, WOOD)
        cv.rect(dx + dw - 8, dy + 42, 4, 4, GOLD)

    look = 2 if state.get('look') else 0
    sad = bool(state.get('sad'))

    # chairs, then the committee
    for cx in (40, 98, 160, 280):
        chair(cv, cx)
    # Charlotte: small, long, a blue ribbon
    sing = state.get('sing') == 'charlotte'
    potato(cv, 40, 100, 14, 22, look=look, sad=sad, mouth='open' if sing else 'smile', blush=sing)
    cv.rect(30, 76, 20, 3, RIBBON)
    cv.rect(37, 73, 6, 9, RIBBON)
    if sing:
        n = state.get('note', 0)
        note(cv, 58 + 6 * n, 62 - 4 * n)
        note(cv, 66 + 6 * n, 54 - 4 * n)
    # King Edward: the chair of the committee, pink patches, a crown
    potato(cv, 98, 96, 22, 24, look=look, sad=False)
    cv.rect(84, 102, 5, 4, PINK)
    cv.rect(108, 86, 4, 5, PINK)
    cv.rect(86, 62, 24, 7, GOLD)
    for px in (86, 95, 104):
        cv.rect(px, 57, 6, 5, GOLD)
    cv.rect(97, 64, 2, 2, PINK)
    # Maris Piper: secretary, spectacles, a quill
    potato(cv, 160, 98, 20, 22, look=look, sad=sad)
    for ex in (153, 163):
        cv.rect(ex, 90, 6, 1, INK)
        cv.rect(ex, 95, 6, 1, INK)
        cv.rect(ex, 90, 1, 6, INK)
        cv.rect(ex + 5, 90, 1, 6, INK)
    cv.rect(159, 92, 4, 1, INK)
    # the Jacket Potato, when he finally turns up
    j = state.get('jacket')
    if j:
        jx = 280 if j == 'seated' else 306
        cv.ellipse(jx, 98, 21, 23, CREASE)
        cv.ellipse(jx, 98, 20, 22, FOIL)
        for k in range(-14, 15, 7):
            cv.rect(jx + k, 80 + abs(k), 1, 10, CREASE)
        # the foil is open at the top, and there he is
        cv.ellipse(jx, 88, 12, 10, POTATO)
        cv.rect(jx - 6, 85, 3, 3, WHITE)
        cv.rect(jx + 3, 85, 3, 3, WHITE)
        cv.rect(jx - 5 + look // 2, 86, 2, 2, INK)
        cv.rect(jx + 4 + look // 2, 86, 2, 2, INK)
        cv.rect(jx - 2, 92, 4, 1, INK)

    # the table, the floor
    cv.rect(0, 118, W, 4, DARKWOOD)
    cv.rect(0, 122, W, 28, WOOD)
    cv.rect(0, 150, W, 26, DARKWOOD)
    for x in range(0, W, 40):
        cv.rect(x, 150, 1, 26, WOOD)
    # on the table: the hymn sheet, the minutes, the gavel's block
    cv.rect(26, 110, 30, 10, CREAM)
    for k in range(3):
        cv.rect(29, 112 + 3 * k, 24, 1, SHADE)
    cv.rect(140, 108, 40, 12, CREAM)
    for k in range(3):
        cv.rect(143, 110 + 3 * k, 30 - 8 * (k == 2), 1, INK)
    quill_y = 92 if state.get('reading') else 98
    cv.rect(180, quill_y, 2, 16, WHITE)
    cv.rect(181, quill_y + 16, 1, 4, INK)
    cv.rect(118, 114, 14, 4, DARKWOOD)
    if state.get('gavel') == 'up':
        cv.rect(120, 84, 3, 20, WOOD)
        cv.rect(115, 80, 13, 7, DARKWOOD)
    else:
        cv.rect(110, 106, 14, 3, WOOD)
        cv.rect(120, 105, 8, 9, DARKWOOD)

    # the caption bar: the minutes, as they are taken
    cv.rect(0, 176, W, 24, DARK)
    cv.text(6, 179, line1, CREAM)
    cv.text(6, 190, line2, CREAM)
    return cv


def cellar(cv, x, y, w, h, choir):
    """The hidden room: steps down, a lantern, and the seed potato choir."""
    cv.rect(x, y, w, h, DARK)
    for k in range(5):
        cv.rect(x + 2 + 6 * k, y + h - 8 - 8 * k, w - 4 - 6 * k, 3, DARKWOOD)
    cv.ellipse(x + 8, y + 10, 5, 5, LANTERN)
    cv.rect(x + 7, y + 4, 3, 2, GOLD)
    cv.rect(x + 7, y + 9, 3, 3, CREAM)
    for k, (sx, sy) in enumerate(((x + 10, y + 44), (x + 21, y + 40), (x + 31, y + 46))):
        cv.ellipse(sx, sy, 5, 6, SHADE)
        cv.ellipse(sx, sy, 4, 5, POTATO)
        cv.rect(sx - 1, sy - 9, 1, 4, WALL)
        cv.rect(sx, sy - 10, 2, 1, WALL)
        cv.put(sx - 2, sy - 2, INK)
        cv.put(sx + 1, sy - 2, INK)
        if choir == 'open':
            cv.rect(sx - 1, sy + 1, 2, 2, INK)
        else:
            cv.rect(sx - 1, sy + 2, 3, 1, INK)
        cv.rect(sx - 3, sy + 3, 6, 3, LANTERN if k == 1 else CREAM)
    cv.text(x + 4, y + 60, "1846", LANTERN)


def frames():
    """[(start, delay, Canvas)] for the whole meeting."""
    out = []
    for (start, delay), (_, line1, line2, state) in zip(timeline(), MEETING):
        out.append((start, delay, draw(start, line1, line2, state)))
    return out


# ---------------------------------------------------------------- the writing
def lzw_encode(pixels, min_code_size):
    """GIF-flavoured LZW: codes packed least significant bit first."""
    clear, end = 1 << min_code_size, (1 << min_code_size) + 1
    out = bytearray()
    acc = nbits = 0

    def emit(code, size):
        nonlocal acc, nbits
        acc |= code << nbits
        nbits += size
        while nbits >= 8:
            out.append(acc & 0xFF)
            acc >>= 8
            nbits -= 8

    size = min_code_size + 1
    table = {}
    nxt = end + 1
    emit(clear, size)
    w = pixels[0]
    for k in pixels[1:]:
        if (w, k) in table:
            w = table[(w, k)]
            continue
        emit(w, size)
        if nxt < 4096:
            table[(w, k)] = nxt
            nxt += 1
            if nxt > (1 << size) and size < 12:
                size += 1
        else:  # the dictionary is full: start a fresh page
            emit(clear, size)
            table = {}
            nxt = end + 1
            size = min_code_size + 1
        w = k
    emit(w, size)
    emit(end, size)
    if nbits:
        out.append(acc & 0xFF)
    return bytes(out)


def sub_blocks(data):
    out = bytearray()
    for i in range(0, len(data), 255):
        chunk = data[i:i + 255]
        out.append(len(chunk))
        out += chunk
    out.append(0)  # the block terminator
    return bytes(out)


def changed_box(prev, cur):
    """The smallest rectangle holding every pixel that differs (None if none do)."""
    xs, ys = [], []
    for y in range(H):
        row = y * W
        if prev[row:row + W] == cur[row:row + W]:
            continue
        ys.append(y)
        for x in range(W):
            if prev[row + x] != cur[row + x]:
                xs.append(x)
                break
        for x in range(W - 1, -1, -1):
            if prev[row + x] != cur[row + x]:
                xs.append(x)
                break
    if not ys:
        return None
    return min(xs), ys[0], max(xs) - min(xs) + 1, ys[-1] - ys[0] + 1


def build_gif(frame_list):
    out = bytearray(b'GIF89a')
    # logical screen: global colour table present (0x80), 8 bits of colour
    # resolution (0x70), not sorted, table of 2^(3+1) = 16 entries (0x03)
    out += struct.pack('<HHBBB', W, H, 0x80 | 0x70 | 0x03, DARK, 0)
    for r, g, b in PALETTE:
        out += bytes((r, g, b))
    # NETSCAPE2.0: loop forever (the meeting never truly ends)
    out += b'\x21\xFF\x0BNETSCAPE2.0\x03\x01' + struct.pack('<H', 0) + b'\x00'
    # a comment extension, for anyone reading the bytes
    out += b'\x21\xFE' + sub_blocks(b'The National Potato Anthem Committee. '
                                    b'Wait ten seconds. By Sir Bartholomew Wigglesworth III.')
    prev = None
    for start, delay, cv in frame_list:
        box = (0, 0, W, H) if prev is None else changed_box(prev, cv.px)
        if box is None:  # nothing moved: one pixel, unchanged, to carry the delay
            box = (0, 0, 1, 1)
        x, y, w, h = box
        # Graphic Control Extension: disposal method 1 (leave the frame in place,
        # the next one is drawn on top), no transparency, the delay
        out += b'\x21\xF9\x04' + bytes((1 << 2,)) + struct.pack('<H', delay) + b'\x00\x00'
        out += b'\x2C' + struct.pack('<HHHHB', x, y, w, h, 0)
        pixels = bytearray()
        for yy in range(y, y + h):
            pixels += cv.px[yy * W + x: yy * W + x + w]
        out.append(4)  # LZW minimum code size: 4 bits a pixel
        out += sub_blocks(lzw_encode(pixels, 4))
        prev = cv.px
    out += b'\x3B'  # the trailer
    return bytes(out)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--out', default=os.path.dirname(os.path.abspath(__file__)))
    ap.add_argument('--timeline', action='store_true')
    args = ap.parse_args(argv)
    if args.timeline:
        for (start, delay), (_, l1, l2, _) in zip(timeline(), MEETING):
            room = 'ROOM' if room_open(start) else '    '
            print(f'{start / 100:6.2f}s +{delay / 100:4.2f}s {room} {l1} {l2}'.rstrip())
        return 0
    data = build_gif(frames())
    path = os.path.join(args.out, 'potato-anthem.gif')
    with open(path, 'wb') as fh:
        fh.write(data)
    print(f'{path}: {len(data)} bytes, {len(MEETING)} frames, '
          f'{sum(d for d, *_ in MEETING) / 100:.2f} s a meeting')
    return 0


if __name__ == '__main__':
    sys.exit(main())

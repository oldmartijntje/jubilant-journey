#!/usr/bin/env python3
"""Royal Census Pica, the type foundry: glyphs.txt in, a TrueType font out.

    python3 projects/pigeon-census/build.py           # writes the .ttf
    python3 projects/pigeon-census/build.py --check   # exit 1 if it is stale

By Appointment to the Annual Pigeon Census. Every byte of the font is set
by hand, here, with struct.pack: ten tables (head, hhea, maxp, OS/2, hmtx,
cmap, loca, glyf, name, post), checksummed and padded, as the Office of
Weights, Measures and Pigeons requires. No dates, so it is reproducible.

Each pixel is 128 font units, the em is 8 pixels (1024 units), every glyph
advances 6 pixels (768 units), so the face is monospaced: 80 columns of it
make one census form, exactly.
"""

import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(HERE, "glyphs.txt")
TTF_OUT = os.path.join(HERE, "RoyalCensusPica.ttf")

COLS, ROWS = 5, 8          # the drawing grid
ABOVE = 7                  # rows 0-6 stand on the baseline, row 7 hangs
PX = 128                   # font units per pixel
EM = PX * ROWS             # 1024
ADVANCE = PX * (COLS + 1)  # 768: half a pixel of air on each side
LSB_PAD = PX // 2

FAMILY = "Royal Census Pica"
PS_NAME = "RoyalCensusPica-Regular"
VERSION = "Version 1.000"
COPYRIGHT = ("By Appointment to the Annual Pigeon Census. Drawn by "
             "Sir Bartholomew Wigglesworth III, 2026.")


# -------------------------------------------------------------- the drawings
def load_glyphs(path=SOURCE):
    """[(name, codepoint or None, [8 strings of 5 '#'/'.'])], in file order."""
    with open(path, encoding="utf-8") as f:
        lines = f.read().split("\n")
    glyphs = []
    i = 0
    while i < len(lines):
        line = lines[i]
        if not line.strip() or line.startswith("--"):
            i += 1
            continue
        parts = line.split()
        name = parts[0]
        cp = int(parts[1], 16) if len(parts) > 1 else None
        rows = lines[i + 1:i + 1 + ROWS]
        if len(rows) != ROWS or any(len(r) != COLS or set(r) - set("#.")
                                    for r in rows):
            raise ValueError(f"glyph {name!r} (line {i + 1}) is not 5x8")
        glyphs.append((name, cp, rows))
        i += 1 + ROWS
    if glyphs[0][0] != ".notdef":
        raise ValueError("the first glyph must be .notdef")
    return glyphs


def char_map(glyphs):
    """{codepoint: glyph index}. Lowercase borrows the capitals."""
    cmap = {cp: gid for gid, (_, cp, _) in enumerate(glyphs) if cp is not None}
    for c in range(ord("a"), ord("z") + 1):
        cmap.setdefault(c, cmap[c - 32])
    return cmap


def outline(rows):
    """Trace the pixels into proper outlines: walk the edge of every inked
    region so that the ink is always on the right. Outer edges come out
    clockwise and holes (the inside of an O) anticlockwise, as TrueType
    likes. Diagonal neighbours stay separate (we turn right at a corner).
    Returns contours in font units, lists of on-curve points."""
    def ink(c, r):
        return 0 <= c < COLS and 0 <= r < ROWS and rows[r][c] == "#"
    edges = {}                       # start point -> [end points]
    for r in range(ROWS):
        for c in range(COLS):
            if not ink(c, r):
                continue
            top, bot = ABOVE - r, ABOVE - r - 1   # pixel units, y up
            if not ink(c - 1, r):
                edges.setdefault((c, bot), []).append((c, top))
            if not ink(c, r - 1):
                edges.setdefault((c, top), []).append((c + 1, top))
            if not ink(c + 1, r):
                edges.setdefault((c + 1, top), []).append((c + 1, bot))
            if not ink(c, r + 1):
                edges.setdefault((c + 1, bot), []).append((c, bot))
    contours = []
    while edges:
        start = min(edges)
        pts, here, heading = [start], start, None
        while True:
            outs = edges[here]
            if len(outs) > 1 and heading:
                # turn right: (dx, dy) -> (dy, -dx)
                right = (here[0] + heading[1], here[1] - heading[0])
                nxt = right if right in outs else outs[0]
            else:
                nxt = outs[0]
            outs.remove(nxt)
            if not outs:
                del edges[here]
            heading = (nxt[0] - here[0], nxt[1] - here[1])
            here = nxt
            if here == start:
                break
            pts.append(here)
        # drop the points in the middle of straight lines
        keep = []
        for i, p in enumerate(pts):
            a, b = pts[i - 1], pts[(i + 1) % len(pts)]
            if (p[0] - a[0]) * (b[1] - p[1]) != (p[1] - a[1]) * (b[0] - p[0]):
                keep.append(p)
        contours.append([(LSB_PAD + x * PX, y * PX) for x, y in keep])
    return contours


# ------------------------------------------------------------------- tables
def glyf_entry(contours):
    """One simple glyph. Empty glyphs take no bytes at all."""
    if not contours:
        return b"", (0, 0, 0, 0)
    pts = [p for c in contours for p in c]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    box = (min(xs), min(ys), max(xs), max(ys))
    out = struct.pack(">hhhhh", len(contours), *box)
    ends, n = [], 0
    for c in contours:
        n += len(c)
        ends.append(n - 1)
    out += struct.pack(f">{len(ends)}H", *ends)
    out += struct.pack(">H", 0)                    # no instructions
    out += bytes([0x01]) * len(pts)                # every point on-curve
    px = py = 0
    xd, yd = [], []
    for x, y in pts:
        xd.append(x - px)
        yd.append(y - py)
        px, py = x, y
    out += struct.pack(f">{len(xd)}h", *xd) + struct.pack(f">{len(yd)}h", *yd)
    return out, box


def pad4(b):
    return b + b"\0" * (-len(b) % 4)


def checksum(b):
    b = pad4(b)
    return sum(struct.unpack(f">{len(b) // 4}I", b)) & 0xFFFFFFFF


def cmap_table(cmap):
    """A format 4 subtable for Windows Unicode BMP (3, 1)."""
    segs = []                                     # [start, end, delta]
    for cp in sorted(cmap):
        delta = (cmap[cp] - cp) % 0x10000
        if segs and segs[-1][1] == cp - 1 and segs[-1][2] == delta:
            segs[-1][1] = cp
        else:
            segs.append([cp, cp, delta])
    segs.append([0xFFFF, 0xFFFF, 1])
    n = len(segs)
    search = 2 * (1 << (n.bit_length() - 1))
    sub = struct.pack(">HHHH", n * 2, search,
                      (search // 2).bit_length() - 1, n * 2 - search)
    sub += struct.pack(f">{n}H", *[s[1] for s in segs]) + b"\0\0"
    sub += struct.pack(f">{n}H", *[s[0] for s in segs])
    sub += struct.pack(f">{n}H", *[s[2] for s in segs])
    sub += struct.pack(f">{n}H", *[0] * n)
    sub = struct.pack(">HHH", 4, 6 + len(sub), 0) + sub
    return struct.pack(">HHHHI", 0, 1, 3, 1, 12) + sub


def name_table():
    names = {0: COPYRIGHT, 1: FAMILY, 2: "Regular",
             3: f"{PS_NAME};{VERSION}", 4: FAMILY, 5: VERSION, 6: PS_NAME,
             9: "Sir Bartholomew Wigglesworth III",
             10: "The official typeface of the Annual Pigeon Census."}
    records, blob = b"", b""
    for nid, text in names.items():
        data = text.encode("utf-16-be")
        records += struct.pack(">HHHHHH", 3, 1, 0x409, nid,
                               len(data), len(blob))
        blob += data
    return struct.pack(">HHH", 0, len(names), 6 + len(records)) \
        + records + blob


def build_ttf(glyphs):
    cmap = char_map(glyphs)
    glyf, loca, boxes = b"", [0], []
    max_pts = max_contours = 0
    for _, _, rows in glyphs:
        contours = outline(rows)
        data, box = glyf_entry(contours)
        glyf += pad4(data)
        loca.append(len(glyf))
        boxes.append(box if contours else None)
        max_pts = max(max_pts, sum(len(c) for c in contours))
        max_contours = max(max_contours, len(contours))
    inked = [b for b in boxes if b]
    x_min = min(b[0] for b in inked)
    y_min = min(b[1] for b in inked)
    x_max = max(b[2] for b in inked)
    y_max = max(b[3] for b in inked)
    n = len(glyphs)
    ascent, descent = ABOVE * PX, (ROWS - ABOVE) * PX

    head = struct.pack(">IIIIHHqqhhhhHHhhh",
                       0x00010000, 0x00010000, 0, 0x5F0F3CF5,
                       0b1011, EM, 0, 0, x_min, y_min, x_max, y_max,
                       0, 8, 2, 1, 0)
    hhea = struct.pack(">IhhhHhhhhhh4hhH",
                       0x00010000, ascent, -descent, PX, ADVANCE,
                       x_min, ADVANCE - x_max, x_max, 1, 0, 0,
                       0, 0, 0, 0, 0, n)
    maxp = struct.pack(">IHHHHHHHHHHHHHH", 0x00010000, n, max_pts,
                       max_contours, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)
    hmtx = b"".join(struct.pack(">Hh", ADVANCE, b[0] if b else 0)
                    for b in boxes)
    panose = bytes([2, 0, 5, 9, 0, 0, 0, 0, 0, 0])   # 9: monospaced
    os2 = struct.pack(">HhHHHhhhhhhhhhhh", 4, ADVANCE, 400, 5, 0,
                      EM // 2, EM // 2, 0, PX, EM // 2, EM // 2, 0, 3 * PX,
                      PX // 2, 3 * PX, 0)
    os2 += panose
    os2 += struct.pack(">IIII", 1, 0x10000000, 0, 0)  # Latin, PUA
    os2 += b"PIGN"
    os2 += struct.pack(">HHHhhhHHII", 0x40, min(cmap), max(cmap),
                       ascent, -descent, PX, ascent, descent, 1, 0)
    os2 += struct.pack(">hhHHH", 5 * PX, ABOVE * PX, 0, 32, 1)
    post = struct.pack(">IIhhIIIII", 0x00030000, 0, -PX, PX // 2, 1,
                       0, 0, 0, 0)
    tables = {
        b"OS/2": os2, b"cmap": cmap_table(cmap), b"glyf": glyf,
        b"head": head, b"hhea": hhea, b"hmtx": hmtx,
        b"loca": struct.pack(f">{len(loca)}I", *loca),
        b"maxp": maxp, b"name": name_table(), b"post": post,
    }
    tags = sorted(tables)
    num = len(tags)
    search = 16 * (1 << (num.bit_length() - 1))
    out = struct.pack(">IHHHH", 0x00010000, num, search,
                      (search // 16).bit_length() - 1, num * 16 - search)
    offset = 12 + 16 * num
    directory, body = b"", b""
    for tag in tags:
        data = tables[tag]
        directory += struct.pack(">4sIII", tag, checksum(data),
                                 offset + len(body), len(data))
        body += pad4(data)
    font = bytearray(out + directory + body)
    # The Census Office's seal: head.checkSumAdjustment makes it all add up.
    head_at = offset + sum(len(pad4(tables[t])) for t in tags[:tags.index(
        b"head")])
    adjust = (0xB1B0AFBA - checksum(bytes(font))) & 0xFFFFFFFF
    font[head_at + 8:head_at + 12] = struct.pack(">I", adjust)
    return bytes(font)


def main(argv):
    font = build_ttf(load_glyphs())
    if "--check" in argv:
        current = open(TTF_OUT, "rb").read() if os.path.exists(TTF_OUT) \
            else b""
        if current != font:
            print("RoyalCensusPica.ttf is stale. Run build.py, then curtsey.")
            return 1
        print("RoyalCensusPica.ttf is up to date. The Census may proceed.")
        return 0
    with open(TTF_OUT, "wb") as f:
        f.write(font)
    print(f"Cast {len(load_glyphs())} glyphs into {os.path.basename(TTF_OUT)}"
          f" ({len(font)} bytes). God save the pigeons.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

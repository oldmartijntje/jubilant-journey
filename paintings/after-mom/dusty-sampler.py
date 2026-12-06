#!/usr/bin/env python3
"""Dusty's sampler: the Lady, charted and stitched, for Mom."""
import math, random, sys

W, H = 100, 136          # stitches
CELL = 8                 # px per stitch
grid = [[None] * W for _ in range(H)]     # colour per cell
region = [[None] * W for _ in range(H)]   # region tag for outline backstitch
back = []
knots = []   # french knots (x, y, colour)                                  # extra backstitch segments (x1,y1,x2,y2,colour,width)

C = dict(
    plum0="#22132a", plum1="#2e1a36", plum2="#3a2344",
    hairD="#5fae86", hair="#8fd8aa", hairL="#b6eec6", hairW="#dcf8e2",
    hornD="#3e1d58", horn="#62308a", hornL="#8f58bd",
    skinD="#dba68c", skin="#f2cbb0", skinL="#fbe0cb", blush="#efab9f",
    gownD="#2e1446", gown="#46226a", gownL="#673a90",
    frill="#cfa8e6", frillD="#a984c6",
    gold="#e2b240", goldD="#a8782a",
    gem="#3fae7a", gemL="#a6ecc6", black="#1b1220",
    vio="#a9469a", vioD="#73285f", vioL="#d58ac8", eye="#f2d24a",
    ivy="#3f7d46", ivyD="#2a5530", ivyL="#6aa860",
    iris="#5f4f86", white="#f6f1f4", line="#24151f", lips="#b45a60",
    moth="#9c8463", mothD="#5e4b35", mothL="#cdb892", duster="#e86f8e", stick="#8a5a3a",
    rose="#b0364a", thread="#7a3f8a",
)


def put(x, y, col, reg=None):
    if 0 <= x < W and 0 <= y < H:
        grid[y][x] = C.get(col, col)
        if reg is not None:
            region[y][x] = reg


# ------------------------------------------------------------- portrait
PX, PY, PW, PH = 14, 13, 72, 84     # portrait window on the grid


def pput(u, v, col, reg):
    if 0 <= u < PW and 0 <= v < PH:
        put(PX + u, PY + v, col, reg)


def each():
    for v in range(PH):
        for u in range(PW):
            yield u, v, u + .5, v + .5


rnd = random.Random(7)

# 1. plum background, a candle-soft vignette
for u, v, x, y in each():
    d = math.hypot((x - 36) / 40, (y - 34) / 50)
    d += rnd.uniform(-.06, .06)
    col = "plum2" if d < .55 else "plum1" if d < .9 else "plum0"
    pput(u, v, col, "bg")


def hair_shade(x, y, phase=0.0):
    s = math.sin(x * .75 + y * .18 + 2.2 * math.sin(y * .23 + x * .05) + phase)
    if s > .82: return "hairW"
    if s > .35: return "hairL"
    if s > -.45: return "hair"
    return "hairD"


# 2. hair, the back mass, flowing past the shoulders
def back_hair(x, y):
    if math.hypot((x - 36) / 20, (y - 25) / 20) < 1: return True
    if y < 25: return False
    t = (y - 25) / 59
    wl = 21 + 12 * t + 2.2 * math.sin(y * .32)
    wr = 21 + 14 * t + 2.2 * math.sin(y * .29 + 1.4)
    return 36 - wl < x < 36 + wr

for u, v, x, y in each():
    if back_hair(x, y):
        pput(u, v, hair_shade(x, y), "hair")

# 3. horns, curled, either side of the crown
def horn(cx, cy, flip):
    """A curled ram's horn: a tapering spiral stamped in discs."""
    cells = {}
    N = 260
    for i in range(N):
        t = i / (N - 1)
        th = -0.1 - t * 1.95 * math.pi
        R = 7.8 * (1 - .62 * t)
        px = cx + flip * R * math.cos(th)
        py = cy + R * math.sin(th)
        rad = 2.3 * (1 - .6 * t) + .55
        for v in range(int(py - rad) - 1, int(py + rad) + 2):
            for u in range(int(px - rad) - 1, int(px + rad) + 2):
                d = math.hypot(u + .5 - px, v + .5 - py)
                if d < rad:
                    ridge = int(t * 22) % 2
                    # light on the outer upper edge
                    ox, oy = (u + .5 - px) / rad, (v + .5 - py) / rad
                    out = ox * flip * math.cos(th) + oy * math.sin(th)
                    col = "hornL" if out > .35 and py < cy + 2 else ("horn" if ridge else "hornD")
                    if out < -.55: col = "hornD"
                    prev = cells.get((u, v))
                    if prev is None or prev[0] > t:
                        cells[(u, v)] = (t, col)
    for (u, v), (t, col) in cells.items():
        pput(u, v, col, "horn")

horn(16, 15, -1)
horn(56, 15, 1)

# 4. shoulders and neck
def shoulders(x, y):
    return y > 49 and math.hypot((x - 36) / 27, (y - 71) / 21) < 1
for u, v, x, y in each():
    if 32 <= x <= 40.5 and 36 <= y <= 53:
        col = "skinD" if y < 39.5 or x < 33.5 else "skin"
        pput(u, v, col, "skin")
    elif shoulders(x, y):
        dd = math.hypot((x - 36) / 27, (y - 71) / 21)
        col = "skinL" if (x > 44 and y < 62 and dd > .62) else "skin"
        if x < 18: col = "skinD"
        pput(u, v, col, "skin")

# 5. gown, modest neckline, off-shoulder sleeves
def bodice(x, y):
    return y >= 61 + 1.2 * math.cos((x - 36) / 4.0) and 13 < x < 59
def puff(x, y, cx):
    return math.hypot((x - cx) / 8, (y - 69) / 10) < 1
for u, v, x, y in each():
    if bodice(x, y):
        col = "gown"
        if math.sin(x * .9) > .75 and y > 70: col = "gownL"
        if abs(x - 36) < 1.2 and y > 68: col = "gownD"
        pput(u, v, col, "gown")
for cx in (9, 63):
    for u, v, x, y in each():
        if puff(x, y, cx):
            dx = (x - cx) * (1 if cx > 36 else -1)
            col = "gownL" if dx < -2 and y < 69 else ("gownD" if dx > 4 or y > 76 else "gown")
            pput(u, v, col, "sleeve")
# lilac frills along the neckline and the sleeve tops
for u in range(PW):
    x = u + .5
    if 13 < x < 59:
        v = int(61 + 1.2 * math.cos((x - 36) / 4.0))
        pput(u, v, "frill", "gown")
        if u % 3 == 0: pput(u, v + 1, "frillD", "gown")
for cx in (9, 63):
    for u in range(cx - 7, cx + 8):
        x = u + .5
        v = int(69 - 10 * math.sqrt(max(0, 1 - ((x - cx) / 8) ** 2)))
        pput(u, v, "frill", "sleeve"); pput(u, v + 1, "frill" if u % 2 else "frillD", "sleeve")
    for u in range(cx - 5, cx + 6):
        pput(u, 78, "frill", "sleeve"); pput(u, 79, "frillD" if u % 2 else "frill", "sleeve")
# gold trim, a little V at the bottom
for v in range(73, PH):
    k = v - 73
    for uu in (36 - 8 + k, 36 + 7 - k):
        if 28 <= uu <= 44 and k <= 8:
            pput(uu, v, "gold", "gown")
            pput(uu, v + 1, "goldD", "gown")
for u in range(26, 47):
    pput(u, PH - 1, "gold", "gown")
# leaf tassels on the sleeves and bodice
def leaf(u, v, down=True, big=False):
    pts = [(0, 0), (0, 1), (-1, 1), (1, 1), (0, 2)]
    if big: pts += [(-1, 2), (1, 2), (0, 3)]
    for du, dv in pts:
        pput(u + du, v + (dv if down else -dv), "ivyL" if du < 0 else "ivy", "leaf")
    pput(u, v + (1 if down else -1), "ivyD", "leaf")
for (lu, lv) in ((6, 70), (11, 72), (61, 70), (66, 72), (33, 68), (39, 68), (30, 76), (42, 76)):
    leaf(lu, lv, big=True)

# 6. the front lock over her right shoulder (viewer's left)
for u, v, x, y in each():
    if 30 < y < 82:
        t = (y - 30) / 52
        cx = 20 - 6 * t + 2.5 * math.sin(y * .3)
        w = 4.2 + 2 * math.sin(y * .21 + 1)
        if abs(x - cx) < w:
            pput(u, v, hair_shade(x, y, 1.3), "hair")

# 8. face, a soft pointed chin
def face(x, y):
    if y < 14 or y > 42: return False
    t = (y - 29) / 13
    if t <= 0:
        hw = 10 * math.sqrt(max(0, 1 - (t * 1.0) ** 2))
    else:
        hw = 10 * (1 - t ** 1.15 * .82)
    return abs(x - 36) < hw
for u, v, x, y in each():
    if face(x, y):
        col = "skin"
        if x > 41 and y < 34: col = "skinL"
        if y > 38: col = "skinD"
        pput(u, v, col, "skin")

# 9. bangs and side curtains over the face
LOCKS = [(26, 30, 3.6), (30, 28.5, 3.8), (33.8, 27, 3.2), (38.2, 28.8, 3.8),
         (42.2, 27.2, 3.4), (45.5, 30, 3.2), (36, 25.5, 2.6)]
def fringe(x, y):
    if y < 23.5: return True
    for lx, tip, w in LOCKS:
        if y < tip:
            k = (tip - y) / (tip - 23.5)       # 1 at the root, 0 at the tip
            if abs(x - lx + .9 * (1 - k)) < w * k ** .55: return True
    return False
for u, v, x, y in each():
    inside_top = math.hypot((x - 36) / 15.5, (y - 21) / 14) < 1
    if inside_top and fringe(x, y):
        pput(u, v, hair_shade(x * 1.0, y * .4, .6), "hair")
    elif inside_top and fringe(x, y - 1) and face(x, y):
        pput(u, v, "skinD", "skin")      # the fringe's soft shadow
    # curtains framing the face
    if 15 < y < 44:
        lc = 27.0 - 1.2 * math.sin(y * .35) + (y - 24) * .05
        rc = 45.6 + 1.0 * math.sin(y * .33 + 1)
        if 21 < x < lc and y < 41: pput(u, v, hair_shade(x, y, 2), "hair")
        if rc < x < 50 and y < 40: pput(u, v, hair_shade(x, y, 2), "hair")

# right ear, pointed, poking out through the hair, with gold chains
def ear(x, y):
    if not (45 < x < 58 and 14.5 < y < 33): return False
    t = (x - 45) / 13
    top = 25 - 9.5 * t
    bot = 31.5 - 15 * t ** 1.15
    return top < y < bot
for u, v, x, y in each():
    if ear(x, y):
        col = "skinL" if y < 25 - (x - 44) * .55 else "skin"
        if y > 30 - (x - 44) * 1.0: col = "skinD"
        pput(u, v, col, "ear")
for (gu, gv) in ((54, 19), (52, 21), (50, 22), (48, 24)):
    pput(gu, gv, "gold", "ear")
for (gu, gv) in ((52, 22), (52, 23), (50, 23), (50, 24), (50, 25), (48, 25), (48, 26), (48, 27)):
    pput(gu, gv, "goldD", "ear2")
pput(48, 28, "gem", "ear2"); pput(50, 26, "gem", "ear2"); pput(52, 24, "gem", "ear2")

# 10. the face itself: half-lidded, patient, unimpressed
F = lambda u, v, c, r="feat": pput(u, v, c, r)
for (eu, ev) in ((30, 30), (39, 30)):
    F(eu, ev, "iris"); F(eu + 1, ev, "line"); F(eu + 2, ev, "iris"); F(eu + 3, ev, "white")
    F(eu, ev + 1, "skinD", "skin")
for (bu, bv) in ((29, 34), (30, 34), (42, 34), (43, 34)):
    F(bu, bv, "blush", "skin")
F(36, 33, "skinD", "skin")
F(35, 37, "lips"); F(36, 37, "lips")

def bs(x1, y1, x2, y2, col="line", w=1.7):
    back.append(((PX + x1) * CELL, (PY + y1) * CELL, (PX + x2) * CELL, (PY + y2) * CELL, C[col], w))

# heavy lids: flat, unbothered
bs(29.4, 30.1, 33.6, 29.8, w=2.8); bs(38.6, 29.8, 42.8, 30.1, w=2.8)
bs(33.6, 29.8, 34.0, 30.3, w=1.6); bs(42.8, 30.1, 43.2, 30.6, w=1.6)
bs(30, 31.9, 33.4, 31.9, "skinD", 1.2); bs(39, 31.9, 42.4, 31.9, "skinD", 1.2)
# brows: low and level, just under the fringe

# mouth: a small flat line with the faintest downturn
bs(34.6, 37.6, 37.6, 37.5); bs(34.6, 37.6, 34.2, 38.0); bs(37.6, 37.5, 38.0, 37.9)
bs(36.4, 32.4, 36.9, 34.4, "skinD", 1.4)

bs(27, 52, 32.5, 51.1, "skinD", 1.4); bs(39.5, 51.1, 45, 52, "skinD", 1.4)
# hair strands in backstitch, like her brushwork
C["strand"] = "#3c8a62"
def is_hair(x, y):
    u, v = int(x), int(y)
    return 0 <= u < PW and 0 <= v < PH and region[PY + v][PX + u] == "hair"
def poly(pts, col="strand", w=1.6):
    for (a, b), (c, d) in zip(pts, pts[1:]):
        if is_hair(a, b) and is_hair(c, d) and is_hair((a + c) / 2, (b + d) / 2):
            bs(a, b, c, d, col, w)
for lx, tip, w in LOCKS[:6]:
    poly([(lx + 2.2 - .3 * i, 14 + i * (tip - 14 - 1) / 6 + 0) for i in range(7)][:6] +
         [(lx + .5, tip - 1.2)])
for (sx, sy, ln, ph) in ((10, 30, 46, 0), (14, 34, 40, 1.5), (62, 28, 44, .7), (58, 36, 36, 2.1),
                         (66, 50, 30, 1.1), (6, 50, 28, .3), (24, 8, 14, 1), (46, 8, 12, 2)):
    pts = []
    for i in range(0, ln + 1, 2):
        y = sy + i
        pts.append((sx + 1.8 * math.sin(y * .3 + ph) + (i * .08 if sx > 36 else -i * .08), y))
    poly(pts)

# 11. choker, gold setting, green gem
for u in range(32, 41):
    pput(u, 41, "black", "choker"); pput(u, 42, "black", "choker")
for u in (34, 35, 36, 37, 38):
    pput(u, 42, "gold", "choker")
for (gu, gv) in ((35, 43), (36, 43), (37, 43), (35, 44), (37, 44), (35, 45), (36, 46), (37, 45)):
    pput(gu, gv, "gold", "choker")
pput(36, 44, "gem", "choker"); pput(36, 45, "gemL", "choker")
pput(36, 47, "goldD", "choker")

# 12. violets and ivy in her curls
def violet(u, v):
    for du, dv in ((0, -1), (-1, 0), (1, 0), (-1, 1), (1, 1)):
        pput(u + du, v + dv, "vio", "flower")
    pput(u, v - 2, "vioL", "flower")
    pput(u - 2, v, "vioD", "flower"); pput(u + 2, v, "vioD", "flower")
    pput(u, v + 1, "vioD", "flower")
    pput(u, v, "eye", "flower")
def ivy_leaf(u, v, d=1):
    for du, dv in ((0, 0), (d, 0), (0, 1), (d, 1), (-d, 0), (0, -1)):
        pput(u + du, v + dv, "ivy", "leaf")
    pput(u, v, "ivyD", "leaf"); pput(u - d, v - 1, "ivyL", "leaf")

for (lu, lv, d) in ((23, 6, -1), (34, 5, 1), (28, 3, 1), (20, 9, -1), (38, 7, 1)):
    ivy_leaf(lu, lv, d)
for (fu, fv) in ((26, 7), (31, 5), (22, 11), (36, 4)):
    violet(fu, fv)
# trailing ivy from the right horn, down past the ear
for i in range(26):
    v = 10 + i * 1.3
    u = 61 + 2.2 * math.sin(i * .55) + i * .05
    pput(int(u), int(v), "ivyD", "vine")
    if i % 3 == 0:
        ivy_leaf(int(u) + (1 if i % 6 == 0 else -1), int(v), 1 if i % 6 == 0 else -1)
ivy_leaf(52, 6, 1); ivy_leaf(56, 4, -1)

# ------------------------------------------------------- the sampler bits
# linen everywhere else stays bare (None)

# border: a double rule round the portrait, in violet thread
for u in range(-2, PW + 2):
    for v in (-2, PH + 1):
        put(PX + u, PY + v, "vioD", "rule")
for v in range(-2, PH + 2):
    for u in (-2, PW + 1):
        put(PX + u, PY + v, "vioD", "rule")

# the vine border round the whole cloth
B0, B1 = 5, 3   # inset of vine centreline from edge, amplitude
def perim():
    """Walk the rectangle centreline, yield (x,y,nx,ny,s)."""
    x0, y0, x1, y1 = B0, B0, W - 1 - B0, H - 1 - B0
    s = 0
    for x in range(x0, x1): yield x, y0, 0, 1, s; s += 1
    for y in range(y0, y1): yield x1, y, -1, 0, s; s += 1
    for x in range(x1, x0, -1): yield x, y1, 0, -1, s; s += 1
    for y in range(y1, y0, -1): yield x0, y, 1, 0, s; s += 1

vine_pts = []
for x, y, nx, ny, s in perim():
    o = 2.2 * math.sin(s * 2 * math.pi / 14)
    vx, vy = round(x + nx * o), round(y + ny * o)
    vine_pts.append((vx, vy, nx, ny, s, o))
    put(vx, vy, "ivyD", "vine")
for vx, vy, nx, ny, s, o in vine_pts:
    k = s % 14
    if k in (3, 10):           # leaves on the crests
        sgn = 1 if k == 3 else -1
        for d in (1, 2):
            put(vx + nx * sgn * d, vy + ny * sgn * d, "ivy", "leaf")
        put(vx + nx * sgn * 1 + ny, vy + ny * sgn * 1 + nx, "ivyL", "leaf")
        put(vx + nx * sgn * 1 - ny, vy + ny * sgn * 1 - nx, "ivy", "leaf")
    if k == 7 and (s // 14) % 2 == 0:
        # a tiny violet on the vine
        for dx, dy in ((0, -1), (-1, 0), (1, 0), (0, 1)):
            put(vx + dx, vy + dy, "vio", "flower")
        put(vx, vy, "eye", "flower")
# corner violets, bigger
for (cx, cy) in ((B0, B0), (W - 1 - B0, B0), (B0, H - 1 - B0), (W - 1 - B0, H - 1 - B0)):
    for dx in range(-2, 3):
        for dy in range(-2, 3):
            if abs(dx) + abs(dy) <= 2 and (dx, dy) != (0, 0):
                put(cx + dx, cy + dy, "vio" if abs(dx) + abs(dy) == 1 else "vioD", "flower")
    put(cx, cy, "eye", "flower")
# outer rule
for x in range(1, W - 1):
    put(x, 1, "rose"); put(x, H - 2, "rose")
for y in range(1, H - 1):
    put(1, y, "rose"); put(W - 2, y, "rose")

# ---------------------------------------------------------------- lettering
FONT = {
 'A': ["010", "101", "111", "101", "101"], 'B': ["110", "101", "110", "101", "110"],
 'D': ["110", "101", "101", "101", "110"], 'E': ["111", "100", "110", "100", "111"],
 'F': ["111", "100", "110", "100", "100"], 'H': ["101", "101", "111", "101", "101"],
 'I': ["111", "010", "010", "010", "111"], 'L': ["100", "100", "100", "100", "111"],
 'M': ["10001", "11011", "10101", "10001", "10001"], 'O': ["010", "101", "101", "101", "010"],
 'R': ["110", "101", "110", "101", "101"], 'S': ["011", "100", "010", "001", "110"],
 'T': ["111", "010", "010", "010", "010"], 'V': ["101", "101", "101", "101", "010"],
 'W': ["10001", "10001", "10101", "11011", "10001"], 'X': ["101", "101", "010", "101", "101"],
 'Y': ["101", "101", "010", "010", "010"], 'C': ["011", "100", "100", "100", "011"],
 ',': ["0", "0", "0", "1", "1"], ' ': ["00", "00", "00", "00", "00"],
 '<': ["01010", "11111", "11111", "01110", "00100"],   # a heart
}
FONT7 = {
 'F': ["11111","10000","10000","11110","10000","10000","10000"],
 'O': ["01110","10001","10001","10001","10001","10001","01110"],
 'R': ["11110","10001","10001","11110","10100","10010","10001"],
 'M': ["10001","11011","10101","10101","10001","10001","10001"],
 ' ': ["000","000","000","000","000","000","000"],
}
def text_width(s, scale=1, font=None):
    font = font or FONT
    return sum((len(font[c][0]) + 1) * scale for c in s) - scale
def stitch_text(s, y, col, scale=1, cx=W // 2, font=None):
    font = font or FONT
    x = cx - text_width(s, scale, font) // 2
    for ch in s:
        g = font[ch]
        for r, row in enumerate(g):
            for c, bit in enumerate(row):
                if bit == "1":
                    for a in range(scale):
                        for b in range(scale):
                            put(x + c * scale + a, y + r * scale + b, col, "text")
        x += (len(g[0]) + 1) * scale

stitch_text("FOR MOM", 101, "vioD", font=FONT7); stitch_text("FOR MOM", 101, "vio", font=FONT7, cx=W // 2 + 1)
stitch_text("WITH LOVE FROM", 112, "ivyD", cx=44)
stitch_text("THE MOTHS", 119, "ivyD", cx=44)
# hearts beside the big line
for hx in (22, 73):
    for r, row in enumerate(FONT['<']):
        for c, bit in enumerate(row):
            if bit == "1": put(hx + c, 102 + r, "rose", "text")
# a little sprig of violets and ivy, bottom left, to balance tiny Dusty
for (lx, ly, col) in ((14,125,"ivyD"),(15,124,"ivyD"),(15,123,"ivyD"),(16,122,"ivyD"),(17,121,"ivyD"),(14,123,"ivyD"),(13,122,"ivyD"),
                      (13,124,"ivy"),(12,125,"ivyL"),(17,124,"ivy"),(18,123,"ivyL"),(18,121,"ivy"),(19,122,"ivyL")):
    put(lx, ly, col)
for (fx, fy) in ((17, 119), (12, 121), (21, 121)):
    for dx, dy in ((0,-1),(-1,0),(1,0),(0,1)):
        put(fx+dx, fy+dy, "vio")
    put(fx, fy, "eye")

# ---------------------------------------------------------- tiny Dusty
# a fuzzy moth with a feather duster, bottom right, stitched by herself
DUSTY = [
    "...a.......a....pp.",
    "....a.....a....pppp",
    ".....a.h.a......pp.",
    "mmmm..hhh..mmmm.s..",
    "mMMMm.EhE.mMMMm.s..",
    "mMoMMmbbbmMMoMms...",
    ".mMMMmbBbmMMMm.s...",
    "..mmmmbbbmmmm......",
    "..mMmmbBbmmMm......",
    ".mMMm.bbb.mMMm.....",
    ".mmm...b...mmm.....",
]
key = dict(m="moth", M="mothL", o="mothD", h="mothL", b="moth", B="mothD", a="mothD", s="stick", p="duster", E="mothL")
ox, oy = 72, 113
for r, row in enumerate(DUSTY):
    for c, ch in enumerate(row):
        if ch in key:
            put(ox + c, oy + r, key[ch], "dusty")
knots.append((ox + 6, oy + 4, "#1b1220")); knots.append((ox + 8, oy + 4, "#1b1220"))
put(ox + 17, oy, "#f7a8bc"); put(ox + 16, oy + 1, "#f7a8bc")   # fluff highlights
# a few dust motes she's sending up
for (dx, dy) in ((ox + 14, oy - 2), (ox + 19, oy + 3), (ox + 12, oy - 1)):
    put(dx, dy, "mothL")

# ------------------------------------------------------------- render svg
def shade(hexc, f):
    r, g, b = (int(hexc[i:i + 2], 16) for i in (1, 3, 5))
    return "#%02x%02x%02x" % tuple(max(0, min(255, int(c * f))) for c in (r, g, b))

FRAME = 34
SW, SH = W * CELL + FRAME * 2, H * CELL + FRAME * 2
out = []
out.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {SW} {SH}" width="{SW}" height="{SH}">')
out.append('<title>The Lady, in Cross-Stitch. A sampler by Dusty, after Mom\'s painting.</title>')
out.append(f'''<defs>
<pattern id="aida" width="{CELL}" height="{CELL}" patternUnits="userSpaceOnUse">
  <rect width="{CELL}" height="{CELL}" fill="#efe6d2"/>
  <rect x="0" y="0" width="{CELL}" height="1.1" fill="#e2d6bd"/>
  <rect x="0" y="0" width="1.1" height="{CELL}" fill="#e2d6bd"/>
  <circle cx="0.6" cy="0.6" r="1.1" fill="#cbbd9f"/>
</pattern>
<linearGradient id="wood" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#8a5a36"/><stop offset=".5" stop-color="#6b4226"/><stop offset="1" stop-color="#4e2e1a"/>
</linearGradient>
<linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#fff" stop-opacity=".10"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
</linearGradient>
</defs>''')
out.append(f'<rect width="{SW}" height="{SH}" fill="url(#wood)" rx="6"/>')
out.append(f'<rect x="6" y="6" width="{SW-12}" height="{SH-12}" fill="none" stroke="#a87448" stroke-width="2" rx="4"/>')
out.append(f'<rect x="{FRAME-6}" y="{FRAME-6}" width="{W*CELL+12}" height="{H*CELL+12}" fill="#3a2414"/>')
out.append(f'<g transform="translate({FRAME},{FRAME})">')
out.append(f'<rect width="{W*CELL}" height="{H*CELL}" fill="url(#aida)"/>')

# group stitches by colour: under-leg (darker) then over-leg
by = {}
for y in range(H):
    for x in range(W):
        c = grid[y][x]
        if c: by.setdefault(c, []).append((x, y))
m = 1.2
for legs in (0, 1):
    for c, cells in by.items():
        d = []
        for x, y in cells:
            X, Y = x * CELL, y * CELL
            if legs == 0: d.append(f"M{X+m:.1f} {Y+CELL-m:.1f}L{X+CELL-m:.1f} {Y+m:.1f}")
            else: d.append(f"M{X+m:.1f} {Y+m:.1f}L{X+CELL-m:.1f} {Y+CELL-m:.1f}")
        col = shade(c, .82) if legs == 0 else c
        out.append(f'<path d="{"".join(d)}" stroke="{col}" stroke-width="2.9" stroke-linecap="round" fill="none"/>')
# a little thread sheen on the top legs
out.append(f'<rect width="{W*CELL}" height="{H*CELL}" fill="url(#sheen)"/>')

# outline backstitch where big regions meet (her lineart, in thread)
OUTLINE = {"hair", "skin", "horn", "gown", "ear", "bg", "sleeve"}
pair_skip = set()
segs = []
for y in range(PY, PY + PH):
    for x in range(PX, PX + PW):
        a = region[y][x]
        for dx, dy in ((1, 0), (0, 1)):
            bx, by_ = x + dx, y + dy
            if bx >= PX + PW or by_ >= PY + PH: continue
            b = region[by_][bx]
            if a != b and a in OUTLINE and b in OUTLINE and "bg" not in (a,) * 0:
                if dx: segs.append(((x + 1) * CELL, y * CELL, (x + 1) * CELL, (y + 1) * CELL))
                else: segs.append((x * CELL, (y + 1) * CELL, (x + 1) * CELL, (y + 1) * CELL))
d = "".join(f"M{a} {b}L{c} {e}" for a, b, c, e in segs)
out.append(f'<path d="{d}" stroke="#1d1119" stroke-width="1.5" stroke-linecap="round" fill="none" opacity=".85"/>')
for x1, y1, x2, y2, col, w in back:
    out.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{col}" stroke-width="{w}" stroke-linecap="round"/>')
dseg = []
for y in range(1, H - 1):
    for x in range(1, W - 1):
        if region[y][x] != "dusty": continue
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if region[y + dy][x + dx] != "dusty" and grid[y + dy][x + dx] is None:
                if dx == 1: dseg.append(((x + 1) * CELL, y * CELL, (x + 1) * CELL, (y + 1) * CELL))
                if dx == -1: dseg.append((x * CELL, y * CELL, x * CELL, (y + 1) * CELL))
                if dy == 1: dseg.append((x * CELL, (y + 1) * CELL, (x + 1) * CELL, (y + 1) * CELL))
                if dy == -1: dseg.append((x * CELL, y * CELL, (x + 1) * CELL, y * CELL))
out.append('<path d="%s" stroke="#4a3a28" stroke-width="1.4" stroke-linecap="round" fill="none"/>' % "".join(f"M{a} {b}L{c} {e}" for a, b, c, e in dseg))
for kx, ky, kc in knots:
    cx, cy = kx * CELL + CELL / 2, ky * CELL + CELL / 2
    out.append(f'<circle cx="{cx}" cy="{cy}" r="3.2" fill="{kc}"/><circle cx="{cx-1}" cy="{cy-1}" r="1" fill="#fff" opacity=".7"/>')
out.append('</g>')
out.append('</svg>')
open(sys.argv[1], "w").write("\n".join(out))
print("cells", sum(len(v) for v in by.values()), "colours", len(by))
if len(sys.argv) > 2:
    ab = {"hair": "~", "skin": "o", "ear": "e", "bg": ".", "horn": "H", "feat": "*"}
    for v in range(14, 40):
        print(v, "".join(ab.get(region[PY + v][PX + u], "?") for u in range(18, 54)))

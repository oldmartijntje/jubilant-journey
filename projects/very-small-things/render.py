#!/usr/bin/env python3
"""The Museum of Very Small Things (Gallery CCV): a silent film in black and white, made with ffmpeg.

    python3 render.py            # draw every frame and encode tour.webm (and tour.vtt) with ffmpeg
    python3 render.py --cards    # print the tour's title cards and captions (no ffmpeg needed)
    python3 render.py --vtt      # write only tour.vtt, the captions

Python 3 standard library only, plus ffmpeg (and fc-match, to find an installed serif font) for the
encoding. Every frame is drawn here in grayscale, one byte a pixel, at 320x180. ffmpeg doubles it, letters
the captions in an installed serif, and encodes it as VP9 with every chroma sample neutral: there is no
colour in it anywhere. Nothing is played. Kept by Sir Bartholomew Wigglesworth III, Curator of Very Small
Things (honorary, and very small).
"""

import math
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
W, H = 320, 180            # drawn here
OUT_W, OUT_H = 640, 360    # as shown
FPS = 15
FILM = os.path.join(HERE, "tour.webm")
VTT = os.path.join(HERE, "tour.vtt")

OBJ_X, OBJ_Y, OBJ_R = 160, 93, 2.0     # where the exhibit sits on its plinth, and how big it is (pixels)
LENS_R = 54                            # the magnifying glass
MAGNIFY = 16.0                         # at its strongest


# ------------------------------------------------------------------------------------------ the script

TITLE_S, EXHIBIT_S, END_S = 5.0, 8.0, 7.0

EXHIBITS = [
    ("crumb", "Exhibit No. 1. A crumb from the Royal Banquet",
     "It fell from the Baron's plate and was never missed."),
    ("semicolon", "Exhibit No. 2. One of Bloop's semicolons",
     "The only one Bloop did not eat. We are keeping very still."),
    ("eyelash", "Exhibit No. 3. A moth's eyelash",
     "Moths do not have eyelashes. The curators are looking into it."),
    ("dot", "Exhibit No. 4. The dot on the i of Wick's name",
     "From the first letter to next time. Read more than anything here."),
]

TITLE = ("THE MUSEUM OF VERY SMALL THINGS", "a guided tour, conducted in a whisper")
ENDING = ("Exhibit No. 5. The full stop at the end of this tour",
          "Mind the step on your way out. It is very small too.")


def shots():
    """[(kind, start seconds, length seconds, exhibit or None)]"""
    out, t = [("title", 0.0, TITLE_S, None)], TITLE_S
    for ex in EXHIBITS:
        out.append(("exhibit", t, EXHIBIT_S, ex))
        t += EXHIBIT_S
    out.append(("end", t, END_S, None))
    return out


def duration():
    return sum(s[2] for s in shots())


def frames():
    return int(round(duration() * FPS))


def captions():
    """[(start, end, style, text)] in seconds. style is 'title', 'plaque' or 'whisper'."""
    out = [(0.6, TITLE_S - 0.3, "title", TITLE[0]), (1.6, TITLE_S - 0.3, "whisper", TITLE[1])]
    for kind, start, length, ex in shots():
        if kind == "exhibit":
            out.append((start + 0.4, start + length - 0.4, "plaque", ex[1]))
            out.append((start + 1.2, start + length - 0.4, "whisper", ex[2]))
        elif kind == "end":
            out.append((start + 0.4, start + 3.2, "plaque", ENDING[0]))
            out.append((start + 4.6, start + length - 0.2, "whisper", ENDING[1]))
    return out


# ------------------------------------------------------------------------------------------ drawing

def ease(u):
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)


def noise(x, y, seed=0):
    """A deterministic speckle in 0..1 for integer-ish coordinates."""
    h = (int(x) * 374761393 + int(y) * 668265263 + seed * 2147483647) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0


def smooth_noise(x, y, seed=0):
    x0, y0 = math.floor(x), math.floor(y)
    fx, fy = x - x0, y - y0
    a, b = noise(x0, y0, seed), noise(x0 + 1, y0, seed)
    c, d = noise(x0, y0 + 1, seed), noise(x0 + 1, y0 + 1, seed)
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def specimen(kind, u, v):
    """The exhibit at (u, v), in its own units (it fits inside radius 1). A brightness, or None for 'not here'."""
    r, a = math.hypot(u, v), math.atan2(v, u)
    if kind == "crumb":
        edge = 0.78 + 0.12 * math.sin(5 * a) + 0.07 * math.sin(9 * a + 1.3)
        if r > edge:
            return None
        pores = smooth_noise(u * 9 + 20, v * 9 + 20, 3)
        shade = 205 - 70 * r - (60 if pores > 0.72 else 0) + 25 * smooth_noise(u * 3, v * 3, 4)
        return max(40, min(235, shade))
    if kind == "semicolon":
        if math.hypot(u, v + 0.5) < 0.26:
            return 25
        if math.hypot(u, v - 0.12) < 0.26:
            return 25
        # the tail: a curved stroke from the lower dot down and to the left
        for i in range(12):
            s = i / 11
            tx, ty = 0.18 - 0.42 * s * s, 0.12 + 0.75 * s
            if math.hypot(u - tx, v - ty) < 0.2 * (1 - 0.8 * s):
                return 25
        return None
    if kind == "eyelash":
        # a long thin curl: distance from a circular arc, tapering at both ends
        cr, cx, cy = 1.15, 0.0, 1.05
        d = abs(math.hypot(u - cx, v - cy) - cr)
        ang = math.atan2(v - cy, u - cx)
        span = (ang + math.pi / 2) / 0.8          # 0 at the top of the arc
        if abs(span) > 1:
            return None
        width = 0.07 * (1 - span * span)
        return 30 if d < width else None
    if kind == "snowflake":
        if r > 0.95:
            return None
        k = (a % (math.pi / 3)) - math.pi / 6       # fold into one of six arms
        x, y = r * math.cos(k), r * math.sin(k)
        if abs(y) < 0.05 or r < 0.14:
            return 250
        for b in (0.35, 0.6, 0.8):                  # the side branches, at 60 degrees
            bx, by = x - b, abs(y)
            if 0 <= bx < 0.22 * (1.1 - b) and abs(by - bx * math.tan(math.pi / 3)) < 0.05:
                return 250
        return None
    if kind == "dot":
        edge = 0.8 + 0.06 * math.sin(7 * a) + 0.05 * smooth_noise(math.cos(a) * 4 + 9, math.sin(a) * 4 + 9, 7)
        if r > edge:
            return None
        return 18 + 30 * smooth_noise(u * 6 + 3, v * 6 + 3, 8) * (r / edge)
    raise ValueError(kind)


def gallery():
    """The hall: dark, with a spotlight on a plinth. Drawn once."""
    px = bytearray(W * H)
    for y in range(H):
        for x in range(W):
            dx, dy = (x - OBJ_X) / 95.0, (y - 120) / 70.0
            light = max(0.0, 1 - math.hypot(dx, dy))
            v = 14 + 55 * light * light + 6 * noise(x, y, 1)
            if y > 150:                                        # the floor
                v += 8
            if 138 <= x <= 182 and 97 <= y <= 150:             # the plinth
                v = 120 + 40 * (1 - abs(x - 160) / 22) + 4 * noise(x, y, 2)
            if 134 <= x <= 186 and 92 <= y <= 96:              # its top, and a velvet cushion
                v = 92 if y < 95 else 150
            px[y * W + x] = int(max(0, min(255, v)))
    return bytes(px)


def page():
    """The last page of the tour: paper, faintly ruled."""
    px = bytearray(W * H)
    for y in range(H):
        for x in range(W):
            v = 222 - 30 * (math.hypot((x - 160) / 200, (y - 90) / 120)) + 6 * noise(x, y, 5)
            if y % 18 == 9:
                v -= 14
            px[y * W + x] = int(max(0, min(255, v)))
    return bytes(px)


def sample_world(bg, kind, wx, wy):
    """What is at world point (wx, wy): the exhibit if it is there, else the background."""
    u, v = (wx - OBJ_X) / OBJ_R, (wy - OBJ_Y) / OBJ_R
    if u * u + v * v < 1.6:
        s = specimen(kind, u, v)
        if s is not None:
            return s
    ix, iy = min(W - 1, max(0, int(wx))), min(H - 1, max(0, int(wy)))
    return bg[iy * W + ix]


def put_exhibit(px, bg, kind):
    """The exhibit as you would see it without a glass: a speck, supersampled."""
    for y in range(int(OBJ_Y - OBJ_R) - 1, int(OBJ_Y + OBJ_R) + 2):
        for x in range(int(OBJ_X - OBJ_R) - 1, int(OBJ_X + OBJ_R) + 2):
            total = 0
            for sy in range(4):
                for sx in range(4):
                    total += sample_world(bg, kind, x + (sx + 0.5) / 4, y + (sy + 0.5) / 4)
            px[y * W + x] = int(total / 16)


def through_glass(cx, cy, m, x, y):
    """The world point seen at pixel (x, y) through a glass at (cx, cy) magnifying m times."""
    return cx + (x + 0.5 - cx) / m, cy + (y + 0.5 - cy) / m


def lens(px, bg, kind, cx, cy, m):
    """The magnifying glass at (cx, cy), magnifying m times what is under its middle."""
    r2 = LENS_R * LENS_R
    for y in range(max(0, int(cy - LENS_R - 4)), min(H, int(cy + LENS_R + 5))):
        for x in range(max(0, int(cx - LENS_R - 4)), min(W, int(cx + LENS_R + 5))):
            d2 = (x - cx) ** 2 + (y - cy) ** 2
            if d2 < r2:
                # inside: look at the world through the glass; the glass is very clean, and a little bright
                wx, wy = through_glass(cx, cy, m, x, y)
                v = sample_world(bg, kind, wx, wy) * 1.06 + 8
                if d2 > r2 * 0.86:                          # the bevel near the rim
                    v *= 0.85
                px[y * W + x] = int(min(255, v))
            elif d2 < (LENS_R + 4) ** 2:                    # the brass rim (in black and white: gray)
                ang = math.atan2(y - cy, x - cx)
                px[y * W + x] = int(110 + 60 * max(0.0, math.cos(ang + 2.3)))
    # the handle, down and to the right
    for i in range(46):
        hx = cx + (LENS_R + 4 + i) * 0.72
        hy = cy + (LENS_R + 4 + i) * 0.69
        for w in range(-3, 4):
            x, y = int(hx - w * 0.69), int(hy + w * 0.72)
            if 0 <= x < W and 0 <= y < H:
                px[y * W + x] = 45 + 10 * (w == -2)


def lens_path(t):
    """(cx, cy, magnification) at t seconds into an exhibit, or None when the glass is away."""
    if t < 1.5 or t > EXHIBIT_S - 0.2:
        return None
    if t < 3.0:                                             # it comes in from the right
        u = ease((t - 1.5) / 1.5)
        return OBJ_X + 220 * (1 - u), OBJ_Y + 30 * (1 - u), 1.0
    if t < 6.4:                                             # and leans in, closer and closer
        return OBJ_X, OBJ_Y, 1.0 + (MAGNIFY - 1) * ease((t - 3.0) / 2.6)
    u = ease((t - 6.4) / 1.4)                               # and away, to the left, still magnifying
    return OBJ_X - 240 * u, OBJ_Y + 20 * u, MAGNIFY - (MAGNIFY - 1) * u


_CACHE = {}


def background(name):
    if name not in _CACHE:
        _CACHE[name] = gallery() if name == "gallery" else page()
    return _CACHE[name]


def frame(n):
    """Frame n of the film, as W*H bytes of gray. A pure function of n."""
    t = n / FPS
    for kind, start, length, ex in shots():
        if start <= t < start + length or kind == "end" and t >= start:
            local = t - start
            break
    if kind == "title":
        bg = background("gallery")
        fade = ease(local / 1.0) * (1 - ease((local - (TITLE_S - 1.0)) / 1.0))
        return bytes(int(p * 0.35 * fade) for p in bg)
    if kind == "exhibit":
        bg = background("gallery")
        px = bytearray(bg)
        put_exhibit(px, bg, ex[0])
        path = lens_path(local)
        if path:
            lens(px, bg, ex[0], *path)
        fade = min(ease(local / 0.5), 1 - ease((local - (EXHIBIT_S - 0.4)) / 0.4))
        return bytes(int(p * fade) for p in px) if fade < 1 else bytes(px)
    # the end: a page with a full stop on it, and an iris closing on the full stop
    bg = background("page")
    px = bytearray(bg)
    for y in range(int(OBJ_Y) - 3, int(OBJ_Y) + 4):
        for x in range(OBJ_X - 3, OBJ_X + 4):
            if (x - OBJ_X) ** 2 + (y - OBJ_Y) ** 2 <= 5:
                px[y * W + x] = 20
    fade_in = ease(local / 0.5)
    iris = 200 * (1 - ease((local - 3.2) / 1.4)) if local > 3.2 else 200.0
    out = bytearray(W * H)
    if iris > 0.5:
        for y in range(H):
            for x in range(W):
                d = math.hypot(x - OBJ_X, y - OBJ_Y)
                if d < iris:
                    edge = min(1.0, (iris - d) / 2.0)
                    out[y * W + x] = int(px[y * W + x] * edge * fade_in)
    return bytes(out)


# ------------------------------------------------------------------------------------------ the captions

def stamp(t):
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d}.{ms % 1000:03d}"


def vtt():
    lines = ["WEBVTT", "", "NOTE The Museum of Very Small Things. A silent film; these are its captions.", ""]
    for i, (a, b, style, text) in enumerate(captions(), 1):
        lines += [str(i), f"{stamp(a)} --> {stamp(b)}", f"<i>{text}</i>" if style == "whisper" else text, ""]
    return "\n".join(lines)


def cards():
    out = [TITLE[0], TITLE[1], "Gallery CCV. A silent film in black and white.", ""]
    for kind, start, length, ex in shots():
        if kind == "exhibit":
            out += [f"[{stamp(start)[3:8]}]  {ex[1]}", f"          ({ex[2]})", ""]
        elif kind == "end":
            out += [f"[{stamp(start)[3:8]}]  {ENDING[0]}", f"          ({ENDING[1]})", ""]
    out.append(f"{duration():.0f} seconds. Nothing is played here: the film is tour.webm, for a browser.")
    return "\n".join(out)


# ------------------------------------------------------------------------------------------ encoding

def font(style):
    want = "DejaVu Serif:italic" if style == "whisper" else "DejaVu Serif"
    if shutil.which("fc-match"):
        f = subprocess.run(["fc-match", "-f", "%{file}", want], capture_output=True, text=True).stdout.strip()
        if f and os.path.exists(f):
            return f
    sys.exit("render.py: no serif font found (fc-match 'DejaVu Serif'); the captions need one.")


def filters(tmp):
    """The filter script: double the size, letter the captions, and keep every pixel gray."""
    parts = ["[0:v]scale=%d:%d:flags=bicubic" % (OUT_W, OUT_H)]
    sizes = {"title": 30, "plaque": 19, "whisper": 17}
    for i, (a, b, style, text) in enumerate(captions()):
        path = os.path.join(tmp, f"cap{i:02d}.txt")
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
        y = {"title": "(h-text_h)/2-14", "plaque": "h-62", "whisper": "h-34"}[style]
        if style == "whisper" and a < TITLE_S:
            y = "(h-text_h)/2+26"
        shade = {"title": "0xEEEEEE", "plaque": "0xDDDDDD", "whisper": "0xB8B8B8"}[style]
        alpha = f"if(lt(t,{a}+0.4),(t-{a})/0.4,if(gt(t,{b}-0.4),({b}-t)/0.4,1))"
        parts.append(f"drawtext=fontfile={font(style)}:textfile={path}:fontsize={sizes[style]}:"
                     f"fontcolor={shade}:x=(w-text_w)/2:y={y}:alpha='{alpha}':enable='between(t,{a},{b})'")
    parts.append("format=gray,format=yuv420p[v]")   # gray first, so every chroma sample is neutral
    return ",".join(parts)


def render(out=FILM):
    if not shutil.which("ffmpeg"):
        sys.exit("render.py: ffmpeg is not installed, so the film cannot be encoded here.")
    with tempfile.TemporaryDirectory() as tmp:
        script = os.path.join(tmp, "filters.txt")
        with open(script, "w", encoding="utf-8") as f:
            f.write(filters(tmp))
        cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
               "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
               "-/filter_complex", script, "-map", "[v]", "-an",
               "-c:v", "libvpx-vp9", "-crf", "38", "-b:v", "0", "-row-mt", "1", "-deadline", "good", "-auto-alt-ref", "0",
               "-metadata", "title=The Museum of Very Small Things", out]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        for n in range(frames()):
            proc.stdin.write(frame(n))
        proc.stdin.close()
        if proc.wait() != 0:
            sys.exit("render.py: ffmpeg did not finish the film.")
    with open(VTT, "w", encoding="utf-8") as f:
        f.write(vtt())
    return out


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    if "--cards" in args:
        print(cards())
        return 0
    if "--vtt" in args:
        with open(VTT, "w", encoding="utf-8") as f:
            f.write(vtt())
        return 0
    out = render()
    print(f"{os.path.relpath(out)}: {frames()} frames, {duration():.0f} s, {os.path.getsize(out) / 1e6:.2f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())

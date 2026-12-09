#!/usr/bin/env python3
"""The Shy Lighthouse: a foghorn that is too embarrassed to honk.

Synthesised from scratch with the standard library only (wave, struct, math, array).
No audio libraries, no samples, no soundfonts. It writes a file; it never plays one.

    python3 shy.py                    # writes shy-lighthouse.wav (courage 10)
    python3 shy.py --courage 3 -o timid.wav
    python3 shy.py --describe         # the score in words, makes no sound at all
    python3 shy.py --joke             # reads the one soup joke out of the wav's INFO chunk

By Flutter (who bonked into the lamp twice while writing it).
"""
import argparse
import math
import os
import struct
import sys
from array import array

RATE = 22050          # mono, 16-bit: small enough to hang on the wall
SECONDS = 30
N = RATE * SECONDS
PEAK = 0.89           # never louder than this: no clipping, the lighthouse would die of shame
HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_OUT = os.path.join(HERE, "shy-lighthouse.wav")

# The one joke about soup. There is exactly one. It lives inside the wav (ICMT), like a note in a bottle.
JOKE = ("What is a shy lighthouse's favourite weather? A pea-souper: "
        "then nobody can see it blush.")

# The score. (start s, length s, kind, loudness 0..1, courage needed, words)
SCORE = (
    (2.0, 0.55, "hoo?", 0.030, 0, "a tiny 'hoo?', rising at the end like a question nobody asked"),
    (3.4, 0.50, "sorry", 0.020, 0, "two little blips going down: sorry, sorry"),
    (5.5, 0.65, "hoo?", 0.050, 1, "'hoo?' again, slightly braver, still a question"),
    (8.5, 0.75, "hoo?", 0.080, 3, "'hoo?' (a seagull looks round; the lighthouse pretends it was the wind)"),
    (11.5, 0.45, "gulp", 0.100, 4, "a 'hoo' that stops halfway, swallowed in embarrassment"),
    (14.0, 0.90, "hoo!", 0.160, 6, "'hoo!' - not a question this time"),
    (16.6, 1.20, "HOO", 0.260, 8, "'HOO', with its chest out"),
    (19.0, 3.00, "breath", 0.060, 9, "one enormous breath, in through the lamp room windows"),
    (22.3, 5.60, "FOGHORN", 1.000, 10, "THE FOGHORN: full diaphone, G2, five and a half seconds, "
                                       "ending in the proper grunt, then an echo off the water"),
    (29.0, 0.40, "hoo.", 0.018, 10, "and, mortified at what it just did, one very small 'hoo.'"),
)


class Lcg:
    """A tiny deterministic noise source (the sea is the same every night)."""
    def __init__(self, seed=1858):        # 1858: the year the lamp was lit, probably
        self.s = seed

    def __call__(self):
        self.s = (self.s * 1103515245 + 12345) & 0x7FFFFFFF
        return self.s / 0x3FFFFFFF - 1.0


def window(i, n, attack, release):
    """Smooth raised-cosine edges so nothing clicks (clicks are rude)."""
    if i < attack:
        return 0.5 - 0.5 * math.cos(math.pi * i / attack)
    if i > n - release:
        return 0.5 - 0.5 * math.cos(math.pi * max(0, n - i) / release)
    return 1.0


def voice(buf, start, length, amp, f_start, f_end, harmonics, glide_at=0.0, cut=1.0):
    """A breathy horn voice: additive harmonics, gliding pitch (phase-accumulated)."""
    s0, n = int(start * RATE), int(length * RATE)
    n_cut = int(n * cut)
    norm = sum(harmonics)
    phase = 0.0
    att, rel = max(1, int(0.06 * RATE)), max(1, int(0.12 * RATE))
    if cut < 1.0:
        rel = max(1, int(0.03 * RATE))           # swallowed: it stops abruptly (but politely)
    for i in range(n_cut):
        t = i / n
        if t < glide_at:
            f = f_start
        else:
            u = (t - glide_at) / max(1e-9, 1 - glide_at)
            f = f_start + (f_end - f_start) * u * u
        phase += 2 * math.pi * f / RATE
        x = 0.0
        for k, h in enumerate(harmonics, 1):
            x += h * math.sin(k * phase)
        buf[s0 + i] += amp * window(i, n_cut, att, rel) * x / norm


def foghorn(buf, start, length, amp):
    """A diaphone: a low reedy G2 that swells, holds, and ends with the grunt (a drop in pitch)."""
    s0, n = int(start * RATE), int(length * RATE)
    harm = [1.0, 0.85, 0.7, 0.55, 0.45, 0.32, 0.22, 0.15, 0.1, 0.06]
    norm = sum(harm)
    phase = 0.0
    grunt = 0.82
    for i in range(n):
        t = i / RATE
        u = i / n
        f = 98.0 * (1 + 0.004 * math.sin(2 * math.pi * 5.2 * t))     # a slight, brave wobble
        if u > grunt:
            g = (u - grunt) / (1 - grunt)
            f *= 1 - 0.32 * g * g                                       # the grunt
        phase += 2 * math.pi * f / RATE
        x = 0.0
        for k, h in enumerate(harm, 1):
            x += h * math.sin(k * phase)
        if t < 0.35:
            env = (t / 0.35) ** 1.5
        elif u > grunt:
            env = (1 - (u - grunt) / (1 - grunt)) ** 1.4
        else:
            env = 1.0
        buf[s0 + i] += amp * env * x / norm


def breath(buf, start, length, amp, rnd):
    """Noise, low-passed, swelling then catching: the lighthouse filling its lungs."""
    s0, n = int(start * RATE), int(length * RATE)
    lp = 0.0
    for i in range(n):
        u = i / n
        lp += 0.08 * (rnd() - lp)
        env = math.sin(math.pi * min(1.0, u * 1.15)) ** 2 if u < 1 / 1.15 else 0.0
        buf[s0 + i] += amp * env * lp * 3.0


def sea(buf, rnd):
    """Waves the whole way through, quiet enough that the hoos can hide in them."""
    lp = 0.0
    for i in range(N):
        t = i / RATE
        lp += 0.03 * (rnd() - lp)
        swell = 0.55 + 0.45 * math.sin(2 * math.pi * 0.11 * t - 1.2)
        buf[i] += 0.012 * swell * lp * 6.0


def render(courage=10):
    """Return the piece as a list of floats in [-PEAK, PEAK]. Same courage, same samples, always."""
    if not 0 <= courage <= 10:
        raise ValueError("courage goes from 0 (mortified) to 10 (FOGHORN)")
    rnd = Lcg()
    sea_buf = [0.0] * N
    sea(sea_buf, rnd)
    horn = [0.0] * N
    for start, length, kind, amp, needs, _ in SCORE:
        if courage < needs:
            continue
        if kind in ("hoo?",):
            voice(horn, start, length, amp, 196.0, 247.0, [1, 0.35, 0.12], glide_at=0.6)
        elif kind == "sorry":
            voice(horn, start, length * 0.4, amp, 262.0, 247.0, [1, 0.2])
            voice(horn, start + length * 0.5, length * 0.5, amp * 0.8, 220.0, 175.0, [1, 0.2])
        elif kind == "gulp":
            voice(horn, start, length * 2, amp, 196.0, 160.0, [1, 0.4, 0.15], glide_at=0.3, cut=0.5)
        elif kind == "hoo!":
            voice(horn, start, length, amp, 196.0, 185.0, [1, 0.5, 0.25, 0.1])
        elif kind == "HOO":
            voice(horn, start, length, amp, 130.8, 123.5, [1, 0.7, 0.45, 0.25, 0.12])
        elif kind == "breath":
            breath(horn, start, length, amp, rnd)
        elif kind == "FOGHORN":
            foghorn(horn, start, length, amp)
        elif kind == "hoo.":
            voice(horn, start, length, amp, 196.0, 175.0, [1, 0.2])
    # One echo off the water, 0.42 s behind (the rocks heard it too).
    d, g = int(0.42 * RATE), 0.22
    out = [sea_buf[i] + horn[i] + (g * horn[i - d] if i >= d else 0.0) for i in range(N)]
    peak = max(abs(x) for x in out) or 1.0
    if peak > PEAK:                       # a safety net; at courage 10 it barely touches
        out = [x * PEAK / peak for x in out]
    return out


def info_chunk():
    """A RIFF LIST/INFO chunk: title, artist, and the joke (as a comment)."""
    def sub(tag, text):
        data = text.encode("ascii") + b"\0"
        if len(data) % 2:
            data += b"\0"
        return tag + struct.pack("<I", len(data)) + data
    body = b"INFO" + sub(b"INAM", "The Shy Lighthouse") + sub(b"IART", "Flutter") \
        + sub(b"ICMT", JOKE)
    return b"LIST" + struct.pack("<I", len(body)) + body


def wav_bytes(samples):
    """A plain PCM wav, written by hand so the INFO chunk can ride along."""
    pcm = array("h", (int(round(x * 32767)) for x in samples))
    if sys.byteorder != "little":
        pcm.byteswap()
    data = pcm.tobytes()
    fmt = struct.pack("<HHIIHH", 1, 1, RATE, RATE * 2, 2, 16)
    info = info_chunk()
    body = b"WAVE" + b"fmt " + struct.pack("<I", len(fmt)) + fmt \
        + info + b"data" + struct.pack("<I", len(data)) + data
    return b"RIFF" + struct.pack("<I", len(body)) + body


def read_joke(path):
    with open(path, "rb") as fh:
        blob = fh.read()
    i = blob.find(b"ICMT")
    if i < 0:
        return None
    size = struct.unpack("<I", blob[i + 4:i + 8])[0]
    return blob[i + 8:i + 8 + size].rstrip(b"\0").decode("ascii")


def describe(courage=10):
    lines = ["THE SHY LIGHTHOUSE, a score in words (courage %d/10)" % courage,
             "Gallery CLIX, by Flutter. Nothing is played here; this is only the programme.",
             "",
             "       *",
             "      /#\\     ~ the lamp turns, the horn clears its throat ~",
             "      |#|",
             "     /###\\",
             "  ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
             "",
             " 0:00  the sea, quietly, the whole way through"]
    for start, length, kind, amp, needs, words in SCORE:
        stamp = "%d:%02d" % (int(start) // 60, int(start) % 60)
        if courage < needs:
            lines.append(" %s  (silence: needs courage %d)" % (stamp, needs))
            continue
        bar = "#" * max(1, round(amp * 40))
        lines.append(" %s  %-8s %-28s %s" % (stamp, kind, bar, words))
    lines += [" 0:30  the end. The keeper never mentions it.", ""]
    return "\n".join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Synthesise the Shy Lighthouse (stdlib only).")
    ap.add_argument("--courage", type=int, default=10, choices=range(0, 11), metavar="0..10")
    ap.add_argument("-o", "--out", default=DEFAULT_OUT)
    ap.add_argument("--describe", action="store_true", help="print the score in words; write nothing")
    ap.add_argument("--joke", action="store_true", help="read the soup joke out of the wav")
    a = ap.parse_args(argv)
    if a.describe:
        print(describe(a.courage))
        return 0
    if a.joke:
        print(read_joke(a.out) or "No joke found. The lighthouse is too shy to tell it twice.")
        return 0
    blob = wav_bytes(render(a.courage))
    with open(a.out, "wb") as fh:
        fh.write(blob)
    print("wrote %s (%d bytes, %d s, courage %d). It has not been played. Use headphones, gently."
          % (a.out, len(blob), SECONDS, a.courage))
    return 0


if __name__ == "__main__":
    sys.exit(main())

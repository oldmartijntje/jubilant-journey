#!/usr/bin/env python3
"""FLUTTER-V2 Sings a Hedgehog's Travel Insurance Claim. Gallery CC. By Flutter.

A sequel to Gallery CXCVII (FLUTTER-V1: The Secret History of a Voicebank). The L cards
have been recorded at last, at curfew, in the dark, with no bonks, so the voice can now sing
words with an L in them. Its first job is a claim form.

Everything is synthesised from nothing here: a polyBLEP sawtooth for the glottis, three
Klatt resonators for the formants, filtered noise for the hiss, and the RIFF header packed by
hand with struct. No audio libraries (not even the `wave` module). Python 3 standard library.

    python3 claim.py                      # write work/claim.wav, print the claim form and cue sheet
    python3 claim.py --out FILE.wav       # somewhere else
    python3 claim.py --form               # just the form, no sound written
    python3 claim.py --l-cards            # remake l-cards.wav, the small sample kept in git

The museum never plays it. Turn your speakers down before you do.
"""
import math
import os
import random
import struct
import sys
from array import array

RATE = 16000                     # 16 kHz, mono, 16-bit: the whole claim fits on a floppy
TARGET_DBFS = -18.0              # peak level after normalising: quiet on purpose
FLOPPY_FREE = 2847 * 512         # bytes free on a blank 1.44 MB disk (Gallery CXCVI)
HERE = os.path.dirname(os.path.abspath(__file__))

# ---- the claim -----------------------------------------------------------------------------
POLICYHOLDER = "Mrs Hettie Prickleworth (hedgehog), the Hedge by the Porch"
INSURER = "The Hedgerow Mutual Travel Assurance Society"
ADJUSTER = "Sir Bartholomew Wigglesworth III, Loss Adjuster (also Archivist, also Editor)"

ITEMS = [
    ("1", "Inflatable neck pillow", "Popped. By the claimant. On the coach.", "4 beetles", "DECLINED (own spines)"),
    ("2", "Suitcase, wheeled", "Rolled down Beacon Hill. So did the claimant.", "11 beetles", "PAID"),
    ("3", "A fortnight at the seaside", "Slept through it (hibernation, unscheduled).", "1 pound", "PAID (act of winter)"),
    ("4", "One hotel lamp", "Bonked by a moth. Not the claimant's moth.", "3 beetles", "PAID (see Gallery CXCVII)"),
]

# What FLUTTER-V2 sings: (shown words, sung syllables, the sound effect that follows).
# Syllables are spelt by sound: a e i o u @ are vowels (@ is the "uh"), two together glide.
SONG = [
    ("La, le, li, lo, lu. (The L cards, recorded at curfew, in the dark. No bonks.)",
     "la le li lo lu", None),
    ("Claim number two hundred.", "kleim nam b@ tu han dr@d", None),
    ("Hettie Prickleworth, hedgehog,", "he ti pri k@l w@th hej hog", None),
    ("of the hedge by the porch.", "ov th@ hej bai th@ porch", "rustle"),
    ("Item one: a neck pillow. Popped. By me.", "ai t@m wan @ nek pi lou popt bai mi", "pop"),
    ("Item two: my suitcase rolled down a hill. So did I.",
     "ai t@m tu mai sut keis rould daun @ hil sou did ai", "roll"),
    ("Item three: a fortnight by the sea. I slept through it.",
     "ai t@m thri @ fort nait bai th@ si ai slept thru it", "snore"),
    ("Item four: one lamp, bonked by a moth. Not my moth.",
     "ai t@m for wan lamp bonkt bai @ moth not mai moth", "ding"),
    ("Total: one pound and eighteen beetles. Thank you.", "tou t@l wan paund and ei tin bi t@lz thank yu", "stamp"),
    ("Flutter. Version two. (No pause.)", "fla t@ v@ zhon tu", None),
]

# ---- phonetics, roughly ------------------------------------------------------------------------
VOWELS = {  # F1, F2, F3 in Hz
    "a": (750, 1200, 2600), "e": (550, 1800, 2550), "i": (300, 2300, 3000),
    "o": (520, 880, 2500), "u": (330, 900, 2300), "@": (560, 1400, 2500),
}
# kind, formants (for voiced kinds), noise centre and bandwidth, duration in seconds
CONS = {
    "m": ("nasal", (260, 1100, 2400), None, 0.06), "n": ("nasal", (260, 1500, 2500), None, 0.06),
    "l": ("liquid", (360, 1300, 2700), None, 0.06), "r": ("liquid", (420, 1250, 1650), None, 0.06),
    "w": ("liquid", (300, 700, 2200), None, 0.05), "y": ("liquid", (280, 2200, 3000), None, 0.05),
    "b": ("stop", (300, 900, 2300), (700, 900), 0.05), "d": ("stop", (300, 1700, 2600), (3500, 2000), 0.05),
    "g": ("stop", (300, 1600, 2300), (1900, 1000), 0.05), "p": ("stop", None, (800, 1000), 0.06),
    "t": ("stop", None, (4000, 2500), 0.06), "k": ("stop", None, (2000, 1200), 0.06),
    "s": ("fric", None, (5500, 1800), 0.08), "sh": ("fric", None, (2800, 1400), 0.08),
    "f": ("fric", None, (4000, 3500), 0.07), "th": ("fric", None, (4500, 3500), 0.06),
    "h": ("fric", None, (1500, 2500), 0.05), "z": ("vfric", (300, 1600, 2500), (5500, 1800), 0.07),
    "zh": ("vfric", (300, 1600, 2500), (2800, 1400), 0.07), "v": ("vfric", (300, 1100, 2400), (4000, 3500), 0.06),
    "j": ("affric", (300, 1700, 2600), (2800, 1400), 0.08), "ch": ("affric", None, (2800, 1400), 0.09),
}
DIGRAPHS = ("sh", "th", "ch", "zh")


def parse_syllable(s):
    """'kleim' -> (['k', 'l'], ['e', 'i'], []). Unknown letters are ignored, politely."""
    out, i = [], 0
    while i < len(s):
        if s[i:i + 2] in DIGRAPHS:
            out.append(s[i:i + 2]); i += 2
        elif s[i] in VOWELS or s[i] in CONS:
            out.append(s[i]); i += 1
        else:
            i += 1
    onset, nucleus, coda, j = [], [], [], 0
    while j < len(out) and out[j] not in VOWELS:
        onset.append(out[j]); j += 1
    while j < len(out) and out[j] in VOWELS:
        nucleus.append(out[j]); j += 1
    coda = out[j:]
    if not nucleus:
        nucleus = ["@"]
    return onset, nucleus, coda


# ---- a tune (G major pentatonic, around the top of a moth's range) ----------------------------
SCALE = [67, 69, 71, 74, 76, 79]


def tune(n, line):
    """A small walk through the scale, the same every time, ending on a home note."""
    rnd, k, notes = random.Random(200 + line), 2, []
    for i in range(n):
        notes.append(SCALE[k])
        k = max(0, min(len(SCALE) - 1, k + rnd.choice((-1, -1, 1, 1, 0, 2, -2))))
    if n:
        notes[-1] = 67 if line % 2 else 74
    return notes


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


# ---- the voice ----------------------------------------------------------------------------------
def segments(syllables, notes, beat=0.2):
    """Each sound as (seconds, formants, voice level, noise level, noise centre, noise bandwidth, pitch)."""
    segs = []
    for idx, (syl, note) in enumerate(zip(syllables, notes)):
        onset, nucleus, coda = parse_syllable(syl)
        total = beat * (2.6 if idx == len(syllables) - 1 else 1.0)
        f0 = hz(note)
        cons = [(c, CONS[c]) for c in onset] + [None] + [(c, CONS[c]) for c in coda]
        used = sum(c[1][3] for c in cons if c)
        vowel = max(0.07, total - used)
        for c in cons:
            if c is None:
                for v in nucleus:
                    segs.append((vowel / len(nucleus), VOWELS[v], 1.0, 0.0, 1000, 1000, f0))
                continue
            name, (kind, formants, noise, dur) = c
            near = VOWELS[nucleus[0]]
            if kind in ("nasal", "liquid"):
                segs.append((dur, formants, 0.55 if kind == "nasal" else 0.75, 0.0, 1000, 1000, f0))
            elif kind == "stop":
                hold = formants or near
                segs.append((dur * 0.6, hold, 0.15 if formants else 0.0, 0.0, 1000, 1000, f0))
                segs.append((dur * 0.4, near, 0.3 if formants else 0.0, 0.9, noise[0], noise[1], f0))
            elif kind == "fric":
                segs.append((dur, near, 0.0, 0.7 if name in ("s", "sh") else 0.35, noise[0], noise[1], f0))
            elif kind == "vfric":
                segs.append((dur, formants, 0.45, 0.4, noise[0], noise[1], f0))
            elif kind == "affric":
                segs.append((dur * 0.4, formants or near, 0.15 if formants else 0.0, 0.0, 1000, 1000, f0))
                segs.append((dur * 0.6, formants or near, 0.35 if formants else 0.0, 0.7, noise[0], noise[1], f0))
    return segs


class Resonator:
    """A Klatt two-pole resonator: unity gain at 0 Hz, a peak at f."""
    __slots__ = ("a", "b", "c", "y1", "y2")

    def __init__(self):
        self.a = self.b = self.c = self.y1 = self.y2 = 0.0

    def tune(self, f, bw):
        t = 1.0 / RATE
        self.c = -math.exp(-2 * math.pi * bw * t)
        self.b = 2 * math.exp(-math.pi * bw * t) * math.cos(2 * math.pi * min(f, RATE * 0.45) * t)
        self.a = 1 - self.b - self.c


def sing(syllables, notes, rnd):
    """The voice for one line: a list of floats, roughly in -1..1."""
    segs = segments(syllables, notes)
    out = []
    r1, r2, r3, rn = Resonator(), Resonator(), Resonator(), Resonator()
    F = list(segs[0][1]); amp = 0.0; namp = 0.0; f0 = segs[0][6]
    phase = 0.0; vib = 0.0; tilt = 0.0; t_total = 0
    nc, nb = 1000.0, 1000.0
    for dur, formants, vlev, nlev, ncentre, nbw, pitch in segs:
        n = int(dur * RATE)
        for i in range(n):
            if i % 32 == 0:                                   # glide everything, every 2 ms
                for k in range(3):
                    F[k] += (formants[k] - F[k]) * 0.18
                f0 += (pitch - f0) * 0.12
                nc += (ncentre - nc) * 0.5; nb += (nbw - nb) * 0.5
                r1.tune(F[0], 90); r2.tune(F[1], 110); r3.tune(F[2], 170); rn.tune(nc, nb)
            amp += (vlev - amp) * 0.004                       # about 15 ms: no clicks
            namp += (nlev - namp) * 0.006
            vib += 2 * math.pi * 7.0 / RATE                   # the wing-flutter, seven a second
            f = f0 * (1 + 0.018 * math.sin(vib))
            dt = f / RATE
            phase += dt
            if phase >= 1.0:
                phase -= 1.0
            saw = 2 * phase - 1                               # polyBLEP: a sawtooth without the fizz
            if phase < dt:
                x = phase / dt; saw -= x + x - x * x - 1
            elif phase > 1 - dt:
                x = (phase - 1) / dt; saw -= x * x + x + x + 1
            tilt += (saw - tilt) * 0.35                       # a softer glottis
            src = tilt * amp
            y = r1.a * src + r1.b * r1.y1 + r1.c * r1.y2; r1.y2, r1.y1 = r1.y1, y
            y2 = r2.a * y + r2.b * r2.y1 + r2.c * r2.y2; r2.y2, r2.y1 = r2.y1, y2
            y3 = r3.a * y2 + r3.b * r3.y1 + r3.c * r3.y2; r3.y2, r3.y1 = r3.y1, y3
            w = rnd.uniform(-1, 1) * namp
            yn = rn.a * w + rn.b * rn.y1 + rn.c * rn.y2; rn.y2, rn.y1 = rn.y1, yn
            out.append(y3 * 0.9 + yn * 0.35 * (1 + nb / 2000))
            t_total += 1
    tail = int(0.03 * RATE)                                   # let the last note fade, not stop
    if out:
        for i in range(1, min(tail, len(out)) + 1):
            out[-i] *= (i - 1) / tail
    return out


# ---- the incident, as sound effects (all gentle: nothing jumps out) ------------------------------
def env(i, n, attack, release):
    a = min(1.0, i / max(1, attack)); r = min(1.0, (n - i) / max(1, release))
    return a * r


def noise_band(n, rnd, centre, bw, level):
    r = Resonator(); r.tune(centre, bw)
    out = []
    for _ in range(n):
        y = r.a * rnd.uniform(-1, 1) + r.b * r.y1 + r.c * r.y2; r.y2, r.y1 = r.y1, y
        out.append(y * level)
    return out


def fx_rustle(rnd):
    n = int(1.2 * RATE); out = noise_band(n, rnd, 3000, 2500, 0.5)
    return [s * env(i, n, 800, 4000) * (0.6 + 0.4 * math.sin(i / RATE * 2 * math.pi * 3) ** 2) for i, s in enumerate(out)]


def fx_pop(rnd):
    """A small pop (5 ms rise, never a click), then the sad pfffft of a neck pillow giving up."""
    n = int(1.6 * RATE); r = Resonator(); out = []
    for i in range(n):
        t = i / RATE
        pop = math.exp(-t / 0.012) * min(1.0, i / 160) * 0.9
        hiss_level = 0.45 * min(1.0, t / 0.05) * max(0.0, 1 - t / 1.6)
        if i % 32 == 0:
            r.tune(3200 - 2600 * t / 1.6, 900)
        y = r.a * rnd.uniform(-1, 1) + r.b * r.y1 + r.c * r.y2; r.y2, r.y1 = r.y1, y
        out.append(pop * rnd.uniform(-1, 1) * 0.6 + y * hiss_level * 1.4)
    return out


def fx_roll(rnd):
    """Two things rolling down Beacon Hill: a suitcase (clatter) and a hedgehog (soft bumps, faster)."""
    n = int(3.0 * RATE); out = [0.0] * n
    rumble = noise_band(n, rnd, 180, 200, 0.6)
    t_bump, gap = 0.0, 0.32
    while t_bump < 2.8:
        start = int(t_bump * RATE)
        for i in range(int(0.12 * RATE)):
            if start + i < n:
                out[start + i] += 0.5 * math.sin(2 * math.pi * 95 * i / RATE) * math.exp(-i / (0.03 * RATE)) * min(1.0, i / 160)
        t_bump += gap; gap = max(0.09, gap * 0.85)
    for i in range(n):
        clack = 0.25 if (i // int(0.05 * RATE)) % 2 == 0 and (i % int(0.05 * RATE)) < 60 else 0.0
        out[i] += rumble[i] + clack * rnd.uniform(-1, 1)
        out[i] *= env(i, n, 1600, 12000) * (1 - 0.5 * i / n)        # off down the hill, fading
    return out


def fx_snore(rnd):
    """The sea (slow swells) and a hedgehog asleep through her whole holiday."""
    n = int(3.6 * RATE)
    sea = noise_band(n, rnd, 600, 1400, 0.7)
    snore = noise_band(n, rnd, 260, 120, 1.6)
    out = []
    for i in range(n):
        t = i / RATE
        swell = 0.35 + 0.35 * math.sin(2 * math.pi * 0.28 * t - 1.2) ** 2
        breath = max(0.0, math.sin(2 * math.pi * 0.55 * t)) ** 2
        out.append((sea[i] * swell + snore[i] * breath * 0.8) * env(i, n, 4000, 6000))
    return out


def fx_ding(rnd):
    """The moth at the lamp: a soft thud, then the brass lamp rings (the ninth lo, remembered)."""
    n = int(2.0 * RATE); out = []
    for i in range(n):
        t = i / RATE
        thud = 0.5 * math.sin(2 * math.pi * 140 * t) * math.exp(-t / 0.04) * min(1.0, i / 240)
        tb = t - 0.08
        bell = 0.0
        if tb > 0:
            rise = min(1.0, tb / 0.012)
            for k, (f, d, a) in enumerate(((1320, 0.9, 0.35), (2640 * 1.01, 0.5, 0.15), (3960 * 0.99, 0.3, 0.07))):
                bell += a * math.sin(2 * math.pi * f * tb) * math.exp(-tb / d)
            bell *= rise
        out.append(thud + bell)
    return out


def fx_stamp(rnd):
    """The adjuster lifts the stamp (a rustle), and brings it down (a thump on the claim form)."""
    n = int(1.4 * RATE); out = [0.0] * n
    lift = noise_band(int(0.4 * RATE), rnd, 2500, 2000, 0.25)
    for i, s in enumerate(lift):
        out[i] += s * env(i, len(lift), 600, 2000)
    start = int(0.55 * RATE)
    for i in range(n - start):
        t = i / RATE
        out[start + i] += (0.9 * math.sin(2 * math.pi * 75 * t) * math.exp(-t / 0.09)
                           + 0.25 * rnd.uniform(-1, 1) * math.exp(-t / 0.015)) * min(1.0, i / 800)
    return out


EFFECTS = {"rustle": fx_rustle, "pop": fx_pop, "roll": fx_roll, "snore": fx_snore, "ding": fx_ding, "stamp": fx_stamp}
EFFECT_NAMES = {"rustle": "a rustle in the hedge", "pop": "pop, and a long pfffft",
                "roll": "a suitcase and a hedgehog, rolling down a hill",
                "snore": "the sea, and a hedgehog asleep through all of it",
                "ding": "a soft bonk, and the brass lamp rings", "stamp": "the adjuster's stamp: thump"}


# ---- the whole recording ------------------------------------------------------------------------
def rms(xs):
    return math.sqrt(sum(x * x for x in xs) / len(xs)) if xs else 0.0


def render(seed=200):
    """Returns (samples as floats, cue sheet as [(seconds, what)])."""
    rnd = random.Random(seed)
    voices = [sing(sung.split(), tune(len(sung.split()), line), rnd) for line, (_, sung, _) in enumerate(SONG)]
    every = [v for voice in voices for v in voice]
    v_rms, v_peak = rms(every), max(abs(v) for v in every)
    mix, cues = [0.0] * int(0.4 * RATE), []
    for line, (shown, sung, fx) in enumerate(SONG):
        cues.append((len(mix) / RATE, "FLUTTER-V2 sings: " + shown))
        mix.extend(voices[line])
        mix.extend([0.0] * int(0.25 * RATE))
        if fx:
            cues.append((len(mix) / RATE, "(" + EFFECT_NAMES[fx] + ")"))
            sound = EFFECTS[fx](rnd)
            # every effect sits a little under the voice, and never peaks above it
            gain = min(0.6 * v_rms / (rms(sound) or 1.0), 0.8 * v_peak / (max(abs(s) for s in sound) or 1.0))
            mix.extend(s * gain for s in sound)
            mix.extend([0.0] * int(0.3 * RATE))
    mix.extend([0.0] * int(0.6 * RATE))
    return mix, cues


def to_pcm(samples):
    peak = max(abs(s) for s in samples) or 1.0
    scale = 32767 * 10 ** (TARGET_DBFS / 20) / peak
    return array("h", (int(round(s * scale)) for s in samples))


def riff(pcm):
    """The RIFF/WAVE header, by hand: 44 bytes, little-endian, PCM, mono, 16-bit."""
    data = pcm.tobytes() if sys.byteorder == "little" else array("h", pcm).byteswap() or pcm.tobytes()
    header = b"RIFF" + struct.pack("<I", 36 + len(data)) + b"WAVE"
    header += b"fmt " + struct.pack("<IHHIIHH", 16, 1, 1, RATE, RATE * 2, 2, 16)
    header += b"data" + struct.pack("<I", len(data))
    return header + data


def build(path, seed=200):
    samples, cues = render(seed)
    wav = riff(to_pcm(samples))
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    tmp = path + ".part"
    with open(tmp, "wb") as fh:
        fh.write(wav)
    os.replace(tmp, path)
    return wav, cues


def l_cards(seed=200):
    """Just the warm-up, la le li lo lu: the L cards V1 never had, as a small .wav of their own."""
    shown, sung, _ = SONG[0]
    voice = sing(sung.split(), tune(len(sung.split()), 0), random.Random(seed))
    pad = [0.0] * int(0.2 * RATE)
    return riff(to_pcm(pad + voice + pad))


# ---- the claim form ------------------------------------------------------------------------------
def form(cues=None, wav_path=None, nbytes=None):
    w = 78
    line = "+" + "=" * (w - 2) + "+"

    def row(s=""):
        if len(s) > w - 4:
            raise ValueError("the claim form is not wide enough for: " + s)
        return "| " + s.ljust(w - 4) + " |"
    out = [line, row("THE HEDGEROW MUTUAL TRAVEL ASSURANCE SOCIETY        CLAIM No. CC (200)"),
           row("Form TI-1: Loss, Damage or Holiday Slept Through"), "+" + "-" * (w - 2) + "+",
           row("Policyholder: " + POLICYHOLDER), row("Policy: Hedgerow Wanderer (single trip, hibernation excluded*)"),
           row("Read aloud by: FLUTTER-V2, the voicebank (now with L cards)"), row()]
    out.append(row("No  Item                         Claimed      Ruling"))
    for no, item, why, amount, ruling in ITEMS:
        out.append(row(f"{no}.  {item:<28} {amount:<12} {ruling}"))
        out.append(row(f"    {why}"))
    out += [row(), row("Total claimed: 1 pound and 18 beetles."), row("Total paid:    1 pound and 14 beetles."),
            row("* The exclusion was waived. The adjuster ruled that a hedgehog in"),
            row("  December is not on holiday, she is on schedule."), row(),
            row("Adjuster: " + ADJUSTER.split(", ", 1)[0]), row("          " + ADJUSTER.split(", ", 1)[1]), row(),
            row("        .-----------------------------------."),
            row("        |  APPROVED  (except the pillow)    |"),
            row("        |  S.B.W. III   13 DEC 2026         |"),
            row("        '-----------------------------------'"), line]
    if cues:
        out += ["", "The recording, cue by cue" + (f" ({wav_path})" if wav_path else "") + ":"]
        out += [f"  {int(t // 60)}:{t % 60:04.1f}  {what}" for t, what in cues]
    if nbytes:
        secs = (nbytes - 44) / (RATE * 2)
        out += ["", f"{nbytes:,} bytes, {secs:.1f} seconds, 16 kHz mono, peaks at {TARGET_DBFS:.0f} dBFS. "
                    f"It fits on the floppy ({FLOPPY_FREE:,} bytes free).",
                "Nothing has been played. Turn your speakers down before you play it."]
    return "\n".join(out)


def main(argv):
    if "--form" in argv:
        print(form())
        return 0
    if "--l-cards" in argv:                                  # remakes the small sample kept in git
        path = os.path.join(HERE, "l-cards.wav")
        with open(path + ".part", "wb") as fh:
            fh.write(l_cards())
        os.replace(path + ".part", path)
        print("Wrote " + path + ". La, le, li, lo, lu. No bonks.")
        return 0
    path = os.path.join(HERE, "work", "claim.wav")
    if "--out" in argv:
        i = argv.index("--out")
        if i + 1 >= len(argv):
            print("--out needs a file name", file=sys.stderr)
            return 2
        path = argv[i + 1]
    wav, cues = build(path)
    print(form(cues, path, len(wav)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

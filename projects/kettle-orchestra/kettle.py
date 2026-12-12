#!/usr/bin/env python3
"""The Kettle Philharmonic (Gallery CLXXVI, by Flutter).

Each kettle plays its own part, and in CI each kettle is its own matrix job.
The conductor waits for the slowest one, gathers the parts and writes the
concert programme. Every number it says is written out in words, and there
is not one digit in anything it prints or writes.

    python3 kettle.py --concert                   # the whole concert, printed (rehearsal)
    python3 kettle.py --kettle copper             # one kettle's part, printed
    python3 kettle.py --kettle copper --out parts --boil --wav
                                                  # what a matrix job does: really waits,
                                                  # writes the part and a little .wav
    python3 kettle.py --conductor parts --summary programme.md --wav
                                                  # what the conductor job does
    python3 kettle.py --list                      # the kettle keys, one per line

Standard library only. The .wav files are synthesised from scratch (sines,
noise and clicks) and written to disk. Nothing here ever plays them.
"""

import argparse
import math
import os
import random
import struct
import sys
import textwrap
import time
import wave
from dataclasses import dataclass

# --------------------------------------------------------------------------
# Numbers, in words (and back again, because the conductor reads the parts)
# --------------------------------------------------------------------------

ONES = ["nought", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
        "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
        "seventeen", "eighteen", "nineteen"]
TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]
SCALES = [(1_000_000, "million"), (1_000, "thousand"), (100, "hundred")]


def words(n):
    """A whole number in British words: 212 -> 'two hundred and twelve'."""
    n = int(n)
    if n < 0:
        return "minus " + words(-n)
    if n < 20:
        return ONES[n]
    if n < 100:
        t, o = divmod(n, 10)
        return TENS[t] + ("-" + ONES[o] if o else "")
    for size, name in SCALES:
        if n >= size:
            big, rest = divmod(n, size)
            head = words(big) + " " + name
            if not rest:
                return head
            joiner = " and " if rest < 100 else (", " if size > 100 else " and ")
            return head + joiner + words(rest)
    raise AssertionError("unreachable")


def Words(n):
    w = words(n)
    return w[0].upper() + w[1:]


def number(text):
    """Words back to a number: 'two hundred and twelve' -> 212. Raises ValueError."""
    t = text.lower().replace("-", " ").replace(",", " ").replace(" and ", " ").split()
    if not t:
        raise ValueError("no number in %r" % text)
    small = {w: i for i, w in enumerate(ONES)}
    small.update({w: i * 10 for i, w in enumerate(TENS) if w})
    small["zero"] = 0
    total, current = 0, 0
    for w in t:
        if w in small:
            current += small[w]
        elif w == "hundred":
            current *= 100
        elif w in ("thousand", "million"):
            total += current * (1000 if w == "thousand" else 1_000_000)
            current = 0
        else:
            raise ValueError("not a number word: %r" % w)
    return total + current


def seconds(n):
    return words(n) + (" second" if n == 1 else " seconds")


ORDINALS = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth"]


# --------------------------------------------------------------------------
# The orchestra
# --------------------------------------------------------------------------

MOVEMENTS = (
    "Cold Tap (Adagio)",
    "The Rumble (Andante Grumbloso)",
    "Rolling Boil (Allegro Bollente)",
    "Finale (Fortissimo, then Tea)",
)

PIECE = "Symphony in Steam Minor, Opus Two Hundred and Twelve"   # the boiling point, in Fahrenheit
CONDUCTOR = "Maestro Ladislav Ladle"
CRITIC = "Mrs Philippa Steam, of The Hob and Saucepan Review"


@dataclass(frozen=True)
class Kettle:
    key: str
    title: str
    section: str
    seat: str
    boil: int            # seconds to come to the boil (in CI it really waits this long)
    bars: tuple          # one bar per movement
    remark: str
    sound: str           # what the synthesiser does, for the README and the .wav


KETTLES = (
    Kettle("electric", "The Electric Kettle", "Percussion (the click)",
           "on the end, by the plug socket", 2,
           ("click (on)",
            "rrrrrrmmmmmmmmmm",
            "RRRRRRRRRR-blub-blub-RRRR",
            "CLICK. (It switches itself off three bars early, as it does every night.)"),
           "Plays the finale before the finale. Calls this 'getting ahead'.",
           "a low rumble of filtered noise that swells, then one sharp click and silence"),
    Kettle("whistling", "The Whistling Kettle", "First Whistle (soprano)",
           "front row, left of the hob", 4,
           ("tink (cold water on enamel)",
            "hssssssss",
            "hsss-hooo-hooOOO",
            "WHEEEEEEEEEEEEEEEEEE (held until somebody gets up)"),
           "Refuses to stop until someone takes it off the heat. The audience always does.",
           "a hiss that rises into a whistle, sweeping up with a wobble of vibrato"),
    Kettle("teasmade", "The Teasmade", "Alarm Clock and Continuo",
           "on the bedside table, at the back", 5,
           ("brrrrring (it is also an alarm clock)",
            "gurgle ... gurgle ...",
            "GLUG-GLUG-hiss (it pours itself into a teapot)",
            "a small ping, and the radio comes on (the Shipping Forecast)"),
           "Has played every concert in its pyjamas.",
           "an alarm bell that rings and fades, then bubbling gurgles"),
    Kettle("copper", "The Copper Kettle", "Basso Profondo",
           "centre stage, on a doily", 6,
           ("dong (a ladle touched it, by accident)",
            "mmmmmmmm (a low, rich hum; very expensive)",
            "mmmMMMMMMMMmmm",
            "a polished silence, gleaming"),
           "Has not been allowed near the gas since the Incident of the Kitchen Ceiling.",
           "a low hum with warm overtones that swells and settles"),
    Kettle("very-old", "The Very Old Kettle", "Rattle (emeritus)",
           "in the draught by the back door", 9,
           ("clank",
            "rattle-rattle-tick",
            "RATTLE-RATTLE-CLONK-rattle",
            "cough, limescale, pssshhh (it was the best kettle of nineteen sixty-two)"),
           "Always last. The conductor waits for it, as conductors do.",
           "a rattle of random clicks over a tired, breathy hiss"),
)

BY_KEY = {k.key: k for k in KETTLES}


# --------------------------------------------------------------------------
# A kettle's part
# --------------------------------------------------------------------------

def part_name(kettle):
    return kettle.title.lower().replace(" ", "-") + ".part"


def write_part(kettle, boiled_in=None):
    """The part as text: KEY: value lines. No digits anywhere."""
    boiled = kettle.boil if boiled_in is None else boiled_in
    lines = [
        "KETTLE: " + kettle.title,
        "KEY: " + kettle.key,
        "SECTION: " + kettle.section,
        "SEAT: " + kettle.seat,
        "BOILED IN: " + seconds(boiled),
    ]
    for i, bar in enumerate(kettle.bars):
        lines.append("BAR %s: %s" % (ONES[i + 1].upper(), bar))
    lines.append("REMARK: " + kettle.remark)
    return "\n".join(lines) + "\n"


def read_part(text):
    """Parse a part back. Returns a dict with key, title, section, seat, boiled (int), bars."""
    fields, bars = {}, []
    for line in text.splitlines():
        if ":" not in line:
            continue
        k, v = line.split(":", 1)
        k, v = k.strip(), v.strip()
        if k.startswith("BAR "):
            bars.append(v)
        else:
            fields[k] = v
    for need in ("KETTLE", "KEY", "SECTION", "SEAT", "BOILED IN"):
        if need not in fields:
            raise ValueError("the part has no %s line" % need)
    boiled = fields["BOILED IN"].replace("seconds", "").replace("second", "").strip()
    return {"title": fields["KETTLE"], "key": fields["KEY"], "section": fields["SECTION"],
            "seat": fields["SEAT"], "boiled": number(boiled), "bars": bars,
            "remark": fields.get("REMARK", "")}


def show_part(kettle, boiled_in=None):
    head = "%s, %s" % (kettle.title, kettle.section)
    out = [head, "=" * len(head)]
    out.append("Seated %s. Came to the boil in %s." % (kettle.seat, seconds(
        kettle.boil if boiled_in is None else boiled_in)))
    for i, bar in enumerate(kettle.bars):
        out.append("  %-4s %-14s %s" % (("I", "II", "III", "IV")[i], MOVEMENTS[i].split(" (")[0], bar))
    out.append("  (" + kettle.remark + ")")
    return "\n".join(out)


# --------------------------------------------------------------------------
# The conductor
# --------------------------------------------------------------------------

def gather(folder):
    """Read every .part in a folder (searched recursively, artifacts nest)."""
    parts = {}
    for root, _dirs, files in os.walk(folder):
        for f in sorted(files):
            if f.endswith(".part"):
                with open(os.path.join(root, f), encoding="utf-8") as fh:
                    p = read_part(fh.read())
                parts[p["key"]] = p
    return parts


def stars(parts):
    """The critic's rating, out of five."""
    s = 5 - (len(KETTLES) - len(parts))
    if "electric" in parts:
        s -= 1                     # it always switches itself off before the finale
    return max(s, 1)


def review(parts):
    present = [k for k in KETTLES if k.key in parts]
    missing = [k for k in KETTLES if k.key not in parts]
    s = stars(parts)
    lines = ["%s stars out of five." % Words(s)]
    if not present:
        return ["One star out of five. Nobody came. I sat in an empty kitchen for an hour "
                "and made my own tea."]
    slowest = max(present, key=lambda k: parts[k.key]["boiled"])
    lines.append(
        "The %s opened with a %s, and by the Rolling Boil the whole kitchen was trembling. "
        "%s waited %s for %s, as conductors do, and it was worth it."
        % (PIECE, present[0].bars[0].split(" (")[0], CONDUCTOR,
           seconds(parts[slowest.key]["boiled"]), "the" + slowest.title[3:]))
    if "electric" in parts:
        lines.append("One star off: the Electric Kettle switched itself off before the finale "
                     "again, and then sat there looking pleased with itself.")
    if "whistling" in parts:
        lines.append("The Whistling Kettle held its top note until I got up. I always get up.")
    for k in missing:
        lines.append("%s did not come to the boil. Its bars were played as rests. I could "
                     "hear the gap." % k.title)
    lines.append("Bring a mug.")
    return lines


def running_order(parts):
    """Quickest to the boil first; the slowest closes the concert."""
    return sorted(parts.values(), key=lambda p: (p["boiled"], p["title"]))


def score_text(parts):
    out = ["THE KETTLE PHILHARMONIC", PIECE, "Conducted by " + CONDUCTOR, ""]
    for i, mv in enumerate(MOVEMENTS):
        out.append("%s Movement: %s" % (ORDINALS[i], mv))
        for k in KETTLES:
            p = parts.get(k.key)
            bar = p["bars"][i] if p and i < len(p["bars"]) else "(a rest: it did not come to the boil)"
            out.append("  %-22s %s" % (k.title, bar))
        out.append("")
    out.append("RUNNING ORDER (quickest to the boil first; the conductor waits for the last)")
    for i, p in enumerate(running_order(parts)):
        out.append("  %s. %s, after %s" % (Words(i + 1), p["title"], seconds(p["boiled"])))
    out.append("")
    out.append("THE REVIEW, by " + CRITIC)
    for line in review(parts):
        out.append(textwrap.fill(line, 96, initial_indent="  ", subsequent_indent="  "))
    return "\n".join(out) + "\n"


def programme_markdown(parts):
    """The concert programme, for $GITHUB_STEP_SUMMARY."""
    md = ["# The Kettle Philharmonic (Gallery CLXXVI)", "",
          "**%s**, conducted by %s. Nothing was played aloud; the .wav files are in the "
          "artifacts, for anyone who wants to put a kettle on." % (PIECE, CONDUCTOR), "",
          "## The orchestra", "",
          "| Kettle | Section | Seat | Came to the boil in |", "|---|---|---|---|"]
    for k in KETTLES:
        p = parts.get(k.key)
        md.append("| %s | %s | %s | %s |" % (
            k.title, k.section, k.seat, seconds(p["boiled"]) if p else "did not boil"))
    md += ["", "## Running order", ""]
    for i, p in enumerate(running_order(parts)):
        md.append("%s. **%s**, after %s" % (Words(i + 1), p["title"], seconds(p["boiled"])))
    md += ["", "## The score", ""]
    for i, mv in enumerate(MOVEMENTS):
        md += ["### %s Movement: %s" % (ORDINALS[i], mv), ""]
        for k in KETTLES:
            p = parts.get(k.key)
            bar = p["bars"][i] if p and i < len(p["bars"]) else "*(a rest)*"
            md.append("- **%s**: %s" % (k.title, bar))
        md.append("")
    md += ["## The review", "", "*by %s*" % CRITIC, ""]
    md += ["> " + line for line in review(parts)]
    return "\n".join(md) + "\n"


# --------------------------------------------------------------------------
# The sound (synthesised from scratch, written to disk, never played)
# --------------------------------------------------------------------------

RATE = 8000           # samples a second
LENGTH = 3            # seconds a part lasts


def synth(key):
    """A kettle's part as floats in [-1, one]. Deterministic."""
    rng = random.Random(key)
    n = RATE * LENGTH
    out = [0.0] * n
    if key == "whistling":
        phase = 0.0
        for i in range(n):
            t = i / n
            hiss = (rng.random() * 2 - 1) * (0.3 * (1 - t) + 0.05)
            f = 1200 + 1300 * min(1.0, t * 1.6) + 30 * math.sin(2 * math.pi * 6 * i / RATE)
            phase += 2 * math.pi * f / RATE
            out[i] = hiss + 0.6 * max(0.0, t * 1.5 - 0.3) * math.sin(phase)
    elif key == "electric":
        lp = 0.0
        click = int(n * 0.8)
        for i in range(click):
            lp += 0.05 * ((rng.random() * 2 - 1) - lp)
            out[i] = lp * 4 * (i / click)
        for i in range(click, min(n, click + 40)):
            out[i] = 0.9 * (1 - (i - click) / 40) * (1 if (i - click) % 6 < 3 else -1)
    elif key == "copper":
        for i in range(n):
            t = i / n
            env = math.sin(math.pi * t) ** 0.5
            s = sum(math.sin(2 * math.pi * 110 * h * i / RATE) / h for h in (1, 2, 3, 5))
            out[i] = 0.35 * env * s
    elif key == "very-old":
        lp = 0.0
        for i in range(n):
            lp += 0.2 * ((rng.random() * 2 - 1) - lp)
            out[i] = 0.25 * lp
        for _ in range(60):
            at = rng.randrange(n - 200)
            amp = rng.uniform(0.3, 0.8)
            for j in range(120):
                out[at + j] += amp * math.exp(-j / 18) * math.sin(2 * math.pi * 900 * j / RATE)
    elif key == "teasmade":
        ring_end = n // 3
        for i in range(ring_end):
            env = math.exp(-((i % (RATE // 4)) / 600))
            out[i] = 0.5 * env * math.sin(2 * math.pi * 2000 * i / RATE)
        i = ring_end
        while i < n - 800:
            f = rng.uniform(200, 500)
            dur = rng.randrange(300, 800)
            for j in range(dur):
                env = math.sin(math.pi * j / dur)
                out[i + j] += 0.5 * env * math.sin(2 * math.pi * (f + j * 0.5) * j / RATE)
            i += dur + rng.randrange(100, 900)
    else:
        raise KeyError(key)
    return out


def write_wav(path, samples):
    peak = max(1e-9, max(abs(s) for s in samples))
    scale = 0.9 / peak if peak > 0.9 else 1.0
    frames = b"".join(struct.pack("<h", int(max(-1.0, min(1.0, s * scale)) * 32767))
                      for s in samples)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(frames)


def mix(keys):
    tracks = [synth(k) for k in keys]
    if not tracks:
        return [0.0] * (RATE * LENGTH)
    return [sum(col) / len(tracks) for col in zip(*tracks)]


# --------------------------------------------------------------------------
# Command line
# --------------------------------------------------------------------------

def concert():
    parts = {k.key: read_part(write_part(k)) for k in KETTLES}
    out = ["The Kettle Philharmonic tunes up. (A rehearsal: nobody really waits, "
           "and nothing is played aloud.)", ""]
    for k in KETTLES:
        out += [show_part(k), ""]
    out.append(score_text(parts))
    return "\n".join(out)


def main(argv=None):
    ap = argparse.ArgumentParser(description="The Kettle Philharmonic.")
    ap.add_argument("--concert", action="store_true", help="every part and the score, printed")
    ap.add_argument("--list", action="store_true", help="the kettle keys")
    ap.add_argument("--kettle", choices=[k.key for k in KETTLES], help="play one part")
    ap.add_argument("--conductor", metavar="FOLDER", help="gather the parts in FOLDER")
    ap.add_argument("--out", metavar="FOLDER", help="where a kettle writes its part")
    ap.add_argument("--boil", action="store_true", help="really wait for the kettle to boil")
    ap.add_argument("--wav", action="store_true", help="also write a .wav (never played)")
    ap.add_argument("--summary", metavar="FILE", help="append the programme (Markdown) here")
    a = ap.parse_args(argv)

    if a.list:
        print("\n".join(k.key for k in KETTLES))
        return 0
    if a.kettle:
        k = BY_KEY[a.kettle]
        boiled = None
        if a.boil:
            start = time.monotonic()
            time.sleep(k.boil)
            boiled = max(1, round(time.monotonic() - start))
        print(show_part(k, boiled))
        if a.out:
            os.makedirs(a.out, exist_ok=True)
            with open(os.path.join(a.out, part_name(k)), "w", encoding="utf-8") as fh:
                fh.write(write_part(k, boiled))
            if a.wav:
                write_wav(os.path.join(a.out, part_name(k)[:-len(".part")] + ".wav"), synth(k.key))
        return 0
    if a.conductor:
        parts = gather(a.conductor)
        print(score_text(parts))
        if a.summary:
            with open(a.summary, "a", encoding="utf-8") as fh:
                fh.write(programme_markdown(parts))
        if a.wav:
            write_wav(os.path.join(a.conductor, "the-full-orchestra.wav"),
                      mix([k.key for k in KETTLES if k.key in parts]))
        missing = [k.title for k in KETTLES if k.key not in parts]
        if missing:
            print("The conductor lowers the baton: %s did not come to the boil."
                  % ", ".join(missing), file=sys.stderr)
            return 1
        return 0
    print(concert())
    return 0


if __name__ == "__main__":
    sys.exit(main())

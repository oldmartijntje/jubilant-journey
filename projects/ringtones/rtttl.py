#!/usr/bin/env python3
"""The Residents' Ringtone Pack: an RTTTL parser, a 2005-phone synth and a flip phone.

RTTTL ("Ring Tone Text Transfer Language", Nokia, late 1990s) looks like this:

    Gerald:d=8,o=5,b=160:c,c,p,c,4g,p,4.c6,2c

    name     : up to 10 characters
    defaults : d = default duration (1 2 4 8 16 32), o = default octave (4-7),
               b = beats per minute (a beat is a quarter note), 25-900
    notes    : [duration] note [#] [.] [octave] [.]
               note is c d e f g a b (h is German for b) or p for a pause

Standard library only. This file never plays sound: it only writes files and
prints things. Usage:

    python3 rtttl.py                         check every tone in tones/
    python3 rtttl.py gerald                  show one tone (name, path or RTTTL text)
    python3 rtttl.py gerald --wav out.wav    render a crunchy square-wave .wav
    python3 rtttl.py --render-all            every tone -> recordings/<name>.ogg (ffmpeg)
    python3 rtttl.py gerald --phone          ASCII flip phone, notes scroll by, silent
"""

import argparse
import math
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import time
import wave
from dataclasses import dataclass, field

HERE = os.path.dirname(os.path.abspath(__file__))
TONES_DIR = os.path.join(HERE, "tones")
RECORDINGS_DIR = os.path.join(HERE, "recordings")

VALID_DURATIONS = (1, 2, 4, 8, 16, 32)
MIN_OCTAVE, MAX_OCTAVE = 4, 7
MIN_BPM, MAX_BPM = 25, 900
MAX_NAME = 10
SPEC_DEFAULTS = {"d": 4, "o": 6, "b": 63}  # what the spec says when a key is left out

SEMITONES = {"c": 0, "d": 2, "e": 4, "f": 5, "g": 7, "a": 9, "b": 11, "h": 11}
NOTE_RE = re.compile(r"^(\d*)([a-hp])(#?)(\.?)(\d*)(\.?)$")


class RTTTLError(ValueError):
    """Something is wrong with a ringtone. The message says what and where."""


@dataclass(frozen=True)
class Note:
    pitch: str | None      # "c", "c#", ... or None for a pause
    octave: int | None     # 4..7, None for a pause
    duration: int          # 1, 2, 4, 8, 16, 32
    dotted: bool
    ms: float              # how long it lasts at the tone's BPM
    text: str              # the token as written

    @property
    def is_pause(self):
        return self.pitch is None

    @property
    def midi(self):
        if self.is_pause:
            return None
        base = SEMITONES[self.pitch[0]] + (1 if self.pitch.endswith("#") else 0)
        return 12 * (self.octave + 1) + base

    @property
    def freq(self):
        """Hz, equal temperament with a5 = 880 (so a4 = 440)."""
        if self.is_pause:
            return 0.0
        return 440.0 * 2 ** ((self.midi - 69) / 12)


@dataclass
class Ringtone:
    name: str
    duration: int
    octave: int
    bpm: int
    notes: list = field(default_factory=list)
    title: str = ""
    caller: str = ""
    missed: str = ""
    source: str = ""       # the bare RTTTL line, ready to copy into a phone

    @property
    def total_ms(self):
        return sum(n.ms for n in self.notes)


def note_ms(duration, bpm, dotted=False):
    """A whole note is four beats, so a 1/d note lasts 240000 / (bpm * d) ms."""
    ms = 240000.0 / (bpm * duration)
    return ms * 1.5 if dotted else ms


def _parse_int(text, what, where):
    if not text.isdigit():
        raise RTTTLError(f"{where}: {what} must be a whole number, got {text!r}")
    return int(text)


def _check_duration(d, where):
    if d not in VALID_DURATIONS:
        raise RTTTLError(f"{where}: duration {d} is not allowed; use one of "
                         f"{', '.join(map(str, VALID_DURATIONS))}")


def _check_octave(o, where):
    if not MIN_OCTAVE <= o <= MAX_OCTAVE:
        raise RTTTLError(f"{where}: octave {o} is out of range; Nokia phones only "
                         f"know octaves {MIN_OCTAVE} to {MAX_OCTAVE}")


def parse_defaults(text):
    values = dict(SPEC_DEFAULTS)
    seen = set()
    for raw in text.split(","):
        item = raw.strip().lower()
        if not item:
            continue
        if "=" not in item:
            raise RTTTLError(f"defaults: {raw.strip()!r} should look like key=value "
                             "(for example d=4, o=5 or b=125)")
        key, _, value = (s.strip() for s in item.partition("="))
        if key not in SPEC_DEFAULTS:
            raise RTTTLError(f"defaults: unknown key {key!r}; only d (duration), "
                             "o (octave) and b (beats per minute) exist")
        if key in seen:
            raise RTTTLError(f"defaults: {key}= is given twice")
        seen.add(key)
        values[key] = _parse_int(value, f"{key}=", "defaults")
    _check_duration(values["d"], "defaults d=")
    _check_octave(values["o"], "defaults o=")
    if not MIN_BPM <= values["b"] <= MAX_BPM:
        raise RTTTLError(f"defaults b=: {values['b']} bpm is out of range "
                         f"({MIN_BPM} to {MAX_BPM})")
    return values


def parse_note(token, index, defaults):
    where = f"note {index} ({token!r})"
    t = token.strip().lower()
    if not t:
        raise RTTTLError(f"note {index}: empty note (two commas in a row, "
                         "or a trailing comma?)")
    m = NOTE_RE.match(t)
    if not m:
        early = re.match(r"^(\d*)\.([a-hp]#?\d*)$", t)
        if early:
            raise RTTTLError(f"{where}: the dot goes after the note, not before it: "
                             f"write {early.group(1)}{early.group(2)}.")
        letter = re.search(r"[a-z]", t)
        if letter and letter.group() not in "abcdefghp":
            raise RTTTLError(f"{where}: unknown note {letter.group()!r}; notes are "
                             "c d e f g a b (or h), and p is a pause")
        raise RTTTLError(f"{where}: can't read this; a note looks like "
                         "[duration]note[#][.][octave], for example 8c#6 or 4.g")
    dur_s, letter, sharp, dot1, oct_s, dot2 = m.groups()
    if dot1 and dot2:
        raise RTTTLError(f"{where}: one dot is plenty (double-dotted notes "
                         "aren't part of RTTTL)")
    duration = _parse_int(dur_s, "duration", where) if dur_s else defaults["d"]
    _check_duration(duration, where)
    dotted = bool(dot1 or dot2)
    ms = note_ms(duration, defaults["b"], dotted)
    if letter == "p":
        if sharp:
            raise RTTTLError(f"{where}: a pause can't be sharp, it's silence")
        if oct_s:
            _check_octave(_parse_int(oct_s, "octave", where), where)
        return Note(None, None, duration, dotted, ms, token.strip())
    if sharp and letter in "ebh":
        nxt = {"e": "f", "b": "c (an octave up)", "h": "c (an octave up)"}[letter]
        raise RTTTLError(f"{where}: there is no {letter}# on a Nokia; "
                         f"did you mean {nxt}?")
    octave = _parse_int(oct_s, "octave", where) if oct_s else defaults["o"]
    _check_octave(octave, where)
    pitch = ("b" if letter == "h" else letter) + sharp
    return Note(pitch, octave, duration, dotted, ms, token.strip())


def parse(text, title="", caller="", missed=""):
    """Parse RTTTL text into a Ringtone. Lines starting with # are comments and
    may carry 'title:', 'caller:' and 'missed:' fields."""
    meta = {"title": title, "caller": caller, "missed": missed}
    body = []
    for line in text.splitlines():
        s = line.strip()
        if s.startswith("#"):
            key, sep, value = s[1:].partition(":")
            if sep and key.strip().lower() in meta and not meta[key.strip().lower()]:
                meta[key.strip().lower()] = value.strip()
        elif s:
            body.append(s)
    line = "".join(body)
    if not line:
        raise RTTTLError("empty ringtone: there's no RTTTL text in here")
    parts = line.split(":")
    if len(parts) != 3:
        raise RTTTLError(f"an RTTTL ringtone has three parts separated by colons "
                         f"(name:defaults:notes), this one has {len(parts)}")
    name, defaults_text, notes_text = parts
    name = name.strip()
    if not name:
        raise RTTTLError("the ringtone needs a name before the first colon")
    if len(name) > MAX_NAME:
        raise RTTTLError(f"name {name!r} is {len(name)} characters; old phones only "
                         f"keep {MAX_NAME}")
    defaults = parse_defaults(defaults_text)
    if not notes_text.strip():
        raise RTTTLError("there are no notes after the second colon")
    notes = [parse_note(tok, i, defaults)
             for i, tok in enumerate(notes_text.split(","), start=1)]
    return Ringtone(name, defaults["d"], defaults["o"], defaults["b"], notes,
                    meta["title"] or name, (meta["caller"] or name).upper(),
                    meta["missed"] or f"Missed call: {(meta['caller'] or name).upper()}",
                    line)


def load(path):
    with open(path, encoding="utf-8") as f:
        try:
            return parse(f.read())
        except RTTTLError as e:
            raise RTTTLError(f"{os.path.basename(path)}: {e}") from None


def shipped_tones():
    return sorted(os.path.join(TONES_DIR, f) for f in os.listdir(TONES_DIR)
                  if f.endswith((".rtttl", ".txt")))


def resolve(arg):
    """A tone argument can be RTTTL text, a file path, or a name from tones/."""
    if os.path.isfile(arg):
        return load(arg)
    for ext in (".rtttl", ".txt"):
        p = os.path.join(TONES_DIR, arg + ext)
        if os.path.isfile(p):
            return load(p)
    if ":" in arg:
        return parse(arg)
    raise RTTTLError(f"can't find a tone called {arg!r}; try one of: " +
                     ", ".join(os.path.splitext(os.path.basename(p))[0]
                               for p in shipped_tones()))


# ---------------------------------------------------------------- the synth

SAMPLE_RATE = 16000   # low, so the square wave aliases a bit: that's the crunch
VOLUME = 0.30         # of full scale; the phone speaker was tiny anyway
GAP_MS = 12           # notes are separated by a tiny silence, like a real buzzer


def render_samples(tone, sample_rate=SAMPLE_RATE):
    """Return 8-bit unsigned PCM bytes. A naive (non-band-limited) square wave,
    quantised to 8 bits, with a hard gap at the end of each note. Deterministic."""
    out = bytearray()
    hi = 128 + int(127 * VOLUME)
    lo = 128 - int(127 * VOLUME)
    elapsed = 0.0
    written = 0
    for note in tone.notes:
        elapsed += note.ms
        end = round(elapsed * sample_rate / 1000)   # no rounding drift across notes
        count = end - written
        written = end
        if note.is_pause:
            out.extend(b"\x80" * count)
            continue
        gap = min(round(GAP_MS * sample_rate / 1000), count // 4)
        step = note.freq / sample_rate
        phase = 0.0
        for _ in range(count - gap):
            out.append(hi if phase < 0.5 else lo)
            phase += step
            phase -= math.floor(phase)
        out.extend(b"\x80" * gap)
    return bytes(out)


def write_wav(tone, path, sample_rate=SAMPLE_RATE):
    data = render_samples(tone, sample_rate)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(1)
        w.setframerate(sample_rate)
        w.writeframes(data)
    return len(data)


def write_ogg(tone, path):
    if not shutil.which("ffmpeg"):
        raise RuntimeError("ffmpeg isn't installed, so no .ogg (the .wav still works)")
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, "tone.wav")
        write_wav(tone, wav)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav,
                        "-ac", "1", "-c:a", "libvorbis", "-q:a", "0",
                        "-map_metadata", "-1", "-fflags", "+bitexact",
                        "-metadata", f"title={tone.title}", path], check=True)


# ---------------------------------------------------------------- the flip phone

SCREEN = 17  # characters across the little screen


def ticker_text(tone):
    return "  ".join(n.text for n in tone.notes) + "  "


def phone_frame(tone, offset, buzz=False):
    """One frame of the flip phone. offset scrolls the note ticker."""
    tick = ticker_text(tone)
    loop = tick + " " * SCREEN
    start = offset % len(loop)
    window = (loop + loop)[start:start + SCREEN]
    caller = tone.caller[:SCREEN]
    bz = "*bzzt*" if buzz else "      "
    half = (SCREEN + 1) // 2           # lid width works out around the hinge
    rest = SCREEN + 1 - half
    pad = " " * SCREEN
    rows = [
        " " * (half + 3) + " _",
        " " * (half + 3) + "| |",
        "  ." + "-" * half + "| |" + "-" * rest + ".",
        " /  ." + "-" * SCREEN + ".  \\",
        " |  |" + pad + "|  |",
        " |  |" + "Incoming call:".ljust(SCREEN) + "|  |",
        " |  |" + caller.center(SCREEN) + "|  |",
        " |  |" + ("((( " + bz + " )))").center(SCREEN) + "|  |",
        " |  |" + "-" * SCREEN + "|  |",
        " |  |" + window + "|  |",
        " |  |" + f"{tone.bpm} bpm".rjust(SCREEN) + "|  |",
        " \\  '" + "-" * SCREEN + "'  /",
        "  '" + "-" * half + "(o)" + "-" * rest + "'",
        "   ." + "-" * (SCREEN + 2) + ".",
        "   |" + "[Answer]   [Later]".center(SCREEN + 2) + "|",
        "   |" + "1     2     3".center(SCREEN + 2) + "|",
        "   |" + "4     5     6".center(SCREEN + 2) + "|",
        "   |" + "7     8     9".center(SCREEN + 2) + "|",
        "   |" + "*     0     #".center(SCREEN + 2) + "|",
        "    '" + "-" * SCREEN + "'",
    ]
    return "\n".join(rows)


def run_phone(tone, speed=1.0, out=sys.stdout, animate=None, sleep=time.sleep):
    """Ring silently. On a terminal the screen animates in time with the tune;
    otherwise each scroll step is printed as one screen line."""
    if animate is None:
        animate = out.isatty()
    first = phone_frame(tone, 0, buzz=True)
    height = first.count("\n") + 1
    if not animate:
        print(first, file=out)
        pos = 0
        for i, n in enumerate(tone.notes):
            window = phone_frame(tone, pos).splitlines()[9]
            print(f"{window}   {n.text}", file=out)
            pos += len(n.text) + 2
        print(f"\n{tone.missed}", file=out)
        return
    out.write(first + "\n")
    pos = 0
    try:
        for i, n in enumerate(tone.notes):
            frame = phone_frame(tone, pos, buzz=(i // 2) % 2 == 0)
            out.write(f"\x1b[{height}F" + frame + "\n")
            out.flush()
            sleep(n.ms / 1000 / speed)
            pos += len(n.text) + 2
    except KeyboardInterrupt:
        pass
    out.write(f"\n{tone.missed}\n")


# ---------------------------------------------------------------- the command line

def describe(tone):
    secs = tone.total_ms / 1000
    lines = [f"{tone.title}  [{tone.name}]",
             f"  d={tone.duration} o={tone.octave} b={tone.bpm}, "
             f"{len(tone.notes)} notes, {secs:.2f} s",
             f"  {tone.source}"]
    return "\n".join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser(description="The Residents' Ringtone Pack (RTTTL). "
                                 "Writes files and prints things; never plays sound.")
    ap.add_argument("tones", nargs="*",
                    help="tone name from tones/, a file path, or RTTTL text in quotes")
    ap.add_argument("--wav", metavar="OUT", help="render the (single) tone to a .wav")
    ap.add_argument("--ogg", metavar="OUT", help="render the (single) tone to an .ogg")
    ap.add_argument("--render-all", action="store_true",
                    help="render every shipped tone to recordings/<name>.ogg")
    ap.add_argument("--phone", action="store_true",
                    help="silent ASCII flip phone with the notes scrolling by")
    ap.add_argument("--speed", type=float, default=1.0, help="phone animation speed")
    ap.add_argument("--notes", action="store_true", help="list every note with timing")
    args = ap.parse_args(argv)

    try:
        if args.render_all:
            os.makedirs(RECORDINGS_DIR, exist_ok=True)
            for path in shipped_tones():
                tone = load(path)
                stem = os.path.splitext(os.path.basename(path))[0]
                dest = os.path.join(RECORDINGS_DIR, stem + ".ogg")
                write_ogg(tone, dest)
                print(f"  {stem + '.ogg':18} {os.path.getsize(dest):6} bytes  "
                      f"{tone.total_ms / 1000:5.2f} s  {tone.title}")
            return 0

        tones = [resolve(t) for t in args.tones] if args.tones else \
            [load(p) for p in shipped_tones()]
        if (args.wav or args.ogg or args.phone) and len(tones) != 1:
            ap.error("--wav, --ogg and --phone want exactly one tone")
        if args.phone:
            run_phone(tones[0], args.speed)
            return 0
        if args.wav:
            n = write_wav(tones[0], args.wav)
            print(f"wrote {args.wav} ({n} samples at {SAMPLE_RATE} Hz, 8-bit, mono)")
            return 0
        if args.ogg:
            write_ogg(tones[0], args.ogg)
            print(f"wrote {args.ogg} ({os.path.getsize(args.ogg)} bytes)")
            return 0
        for tone in tones:
            print(describe(tone))
            if args.notes:
                t = 0.0
                for i, n in enumerate(tone.notes, 1):
                    what = "pause" if n.is_pause else f"{n.pitch}{n.octave} {n.freq:7.1f} Hz"
                    print(f"    {i:3} {n.text:6} {what:16} {n.ms:7.1f} ms  @ {t:8.1f}")
                    t += n.ms
        if not args.tones:
            print(f"\nall {len(tones)} ringtones parse. Gerald is satisfied.")
        return 0
    except RTTTLError as e:
        print(f"bad ringtone: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())

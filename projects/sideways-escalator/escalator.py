#!/usr/bin/env python3
"""The Escalator That Wanted to Go Sideways. Gallery CLXXXVII. By Flutter.

A Standard MIDI File written byte by byte (python3 stdlib only, no MIDI
libraries). An escalator in the museum goes up, as escalators do. It would
rather go sideways. Up is pitch. Sideways is pan (CC10, 0 = left, 127 = right).
In the fourth movement it finally manages it: the same note, over and over,
while the pan sweeps from hard left to hard right.

    python3 escalator.py            # (re)write sideways-escalator.mid
    python3 escalator.py --check    # rebuild and compare with the committed file
    python3 escalator.py --ride     # the score in words, with a little picture
    python3 escalator.py --time     # build it and say how long that took

The generator must finish in under a second. The tests time it.
Nothing here plays sound, and nothing ever will.
"""
import os
import struct
import sys
import textwrap
import time

HERE = os.path.dirname(os.path.abspath(__file__))
MID = os.path.join(HERE, "sideways-escalator.mid")

PPQ = 480
BAR = PPQ * 4
EIGHTH = PPQ // 2

# channels
ESC, RAIL, LIFT, RES = 0, 1, 2, 3
# General MIDI programs (0-based)
MARIMBA, SLOW_STRINGS, TUBULAR_BELLS, TUBA, BASSOON = 12, 49, 14, 58, 70

C_MAJOR = [0, 2, 4, 5, 7, 9, 11]


def scale(start, count):
    """`count` notes of C major going up from MIDI note `start` (a C)."""
    return [start + 12 * (i // 7) + C_MAJOR[i % 7] for i in range(count)]


MOVEMENTS = [
    # (bar it starts on, 1-based; title; what happens)
    (1, "I. Please Stand on the Right",
     "Up a C major scale, two octaves, panned hard right, then round underneath "
     "and up again. Model behaviour."),
    (5, "II. The Urge",
     "Still going up, but every step leans: a little pitch bend down and back, "
     "and the pan drifts left a few notches each beat."),
    (9, "III. The Lift Is Jealous",
     "The lift goes ding at every floor. It goes UP, properly, vertically. "
     "The escalator goes up too, quietly, and sulks."),
    (13, "IV. Sideways",
     "One note, C5, sixty-four times. The pitch never moves. The pan sweeps from "
     "hard left to hard right. Baron Gerald rides it, honking. Mayor Mittens is "
     "asleep on the handrail. Bloop eats the semicolon off the sign."),
    (19, "V. Temporarily Stairs",
     "A held chord in the middle. The escalator has stopped. It is stairs now."),
]
END_BAR = 21  # the piece ends at the start of bar 21 (20 bars long)


def bar(n):
    """Tick at the start of bar n (1-based)."""
    return (n - 1) * BAR


# ---------------------------------------------------------------- bytes

def vlq(n):
    """Variable-length quantity: 7 bits a byte, high bit set on all but the last."""
    if n < 0 or n > 0x0FFFFFFF:
        raise ValueError("delta time out of range: %r" % n)
    out = [n & 0x7F]
    n >>= 7
    while n:
        out.append((n & 0x7F) | 0x80)
        n >>= 7
    return bytes(reversed(out))


def meta(kind, data):
    return b"\xff" + bytes([kind]) + vlq(len(data)) + data


def text(kind, s):
    data = s.encode("ascii")
    if b";" in data:
        raise ValueError("Bloop would eat that: %r" % s)
    return meta(kind, data)


class Track:
    """Events as (tick, order, raw bytes). Serialised with running status."""

    def __init__(self, name):
        self.events = []
        self.n = 0
        self.add(0, text(0x03, name))

    def add(self, tick, raw):
        self.events.append((tick, self.n, raw))
        self.n += 1

    def ch(self, tick, status, *args):
        self.add(tick, bytes([status] + list(args)))

    def note(self, tick, length, chan, key, vel):
        self.ch(tick, 0x90 | chan, key, vel)
        # note off as note-on velocity 0, so running status gets to do its job
        self.ch(tick + length, 0x90 | chan, key, 0)

    def cc(self, tick, chan, num, val):
        self.ch(tick, 0xB0 | chan, num, val)

    def bend(self, tick, chan, value):
        """value in -8192..8191, 0 is centre."""
        v = value + 8192
        self.ch(tick, 0xE0 | chan, v & 0x7F, v >> 7)

    def serialise(self, end_tick):
        out = bytearray()
        last_tick, running = 0, None
        # note-offs (velocity 0) at the same tick go before anything else there
        def key(e):
            tick, order, raw = e
            is_off = raw[0] & 0xF0 == 0x90 and raw[2] == 0
            return (tick, 0 if is_off else 1, order)
        for tick, _, raw in sorted(self.events, key=key):
            out += vlq(tick - last_tick)
            last_tick = tick
            if raw[0] == 0xFF:
                running = None
                out += raw
            elif raw[0] == running:
                out += raw[1:]
            else:
                running = raw[0]
                out += raw
        out += vlq(max(0, end_tick - last_tick)) + b"\xff\x2f\x00"
        return b"MTrk" + struct.pack(">I", len(out)) + bytes(out)


# ---------------------------------------------------------------- the piece

def conductor():
    t = Track("The Escalator That Wanted to Go Sideways")
    t.add(0, text(0x02, "Flutter, for the Sandbox Museum, Gallery CLXXXVII"))
    t.add(0, meta(0x51, (600000).to_bytes(3, "big")))      # crotchet = 100
    t.add(0, meta(0x58, bytes([4, 2, 24, 8])))              # 4/4
    t.add(0, meta(0x59, bytes([0, 0])))                     # C major
    for b, title, _ in MOVEMENTS:
        t.add(bar(b), text(0x06, title))
    t.add(bar(1), text(0x01, "PLEASE STAND ON THE RIGHT"))
    t.add(bar(5), text(0x01, "The escalator glances to the left."))
    t.add(bar(9), text(0x01, "DING. The lift would like everyone to know it goes up properly."))
    t.add(bar(13), text(0x01, "PLEASE STAND ON THE RIGHT, WALK ON THE LEFT"))
    t.add(bar(13) + PPQ, text(0x01, "(there was a semicolon on that sign. Bloop ate it.)"))
    t.add(bar(15), text(0x07, "Baron Gerald boards at the left"))
    t.add(bar(18) + 3 * PPQ, text(0x07, "Baron Gerald alights at the right, honking"))
    t.add(bar(19), meta(0x51, (857143).to_bytes(3, "big")))  # crotchet = 70, winding down
    t.add(bar(19), text(0x01, "This escalator is temporarily stairs. Sorry for the convenience."))
    return t


def setup(t, chan, program, pan, volume):
    t.cc(0, chan, 121, 0)                 # reset all controllers
    t.ch(0, 0xC0 | chan, program)
    t.cc(0, chan, 7, volume)
    t.cc(0, chan, 10, pan)
    # pitch bend range: RPN 0,0 = 2 semitones (a whole step sideways, at most)
    t.cc(0, chan, 101, 0)
    t.cc(0, chan, 100, 0)
    t.cc(0, chan, 6, 2)
    t.cc(0, chan, 38, 0)
    t.cc(0, chan, 101, 127)               # RPN null, so nothing else gets bent by accident
    t.cc(0, chan, 100, 127)


def escalator():
    t = Track("The Escalator (marimba, one step per quaver)")
    setup(t, ESC, MARIMBA, 127, 88)

    # I. Please Stand on the Right: up two octaves, hard right; then the steps
    # fold away underneath and come round to the bottom again, twice
    steps = (scale(48, 15) + [None]) * 2  # None: the top step folds flat
    for i, k in enumerate(steps):
        if k is None:
            continue
        t.note(bar(1) + i * EIGHTH, EIGHTH - 20, ESC, k, 72 if i % 2 == 0 else 60)

    # II. The Urge: up again, every step leans, pan drifts left
    steps = (scale(48, 15) + [None]) * 2  # None: the top step folds flat
    for i, k in enumerate(steps):
        tick = bar(5) + i * EIGHTH
        t.cc(tick, ESC, 10, 127 - i * 2)                 # 127 -> 65
        t.bend(tick, ESC, 0)
        if k is None:
            continue
        t.note(tick, EIGHTH - 20, ESC, k, 70)
        t.bend(tick + EIGHTH // 3, ESC, -1536 - 64 * i)  # it leans, harder each time
        t.bend(tick + 2 * EIGHTH // 3, ESC, -512)
    t.bend(bar(9), ESC, 0)
    t.cc(bar(9), ESC, 10, 64)

    # III. The Lift Is Jealous: the escalator carries on, quietly, sulking
    steps = scale(60, 16)
    for i, k in enumerate(steps):
        t.note(bar(9) + i * PPQ, PPQ - 40, ESC, k, 44)

    # IV. Sideways: one pitch, the pan does all the travelling
    n = 64  # six bars, sixty-four steps, all on the same stair
    start = bar(13)
    for i in range(n):
        tick = start + i * (6 * BAR // n)
        t.cc(tick, ESC, 10, i * 127 // (n - 1))          # 0 -> 127, left to right
        t.note(tick, 6 * BAR // n - 20, ESC, 72, 64 + (i % 4 == 0) * 16)

    # V. Temporarily Stairs: one held C in the middle, then nothing
    t.cc(bar(19), ESC, 10, 64)
    t.note(bar(19), 2 * BAR - PPQ, ESC, 60, 50)
    return t


def handrail():
    t = Track("The Handrail (slow strings, always slightly ahead)")
    setup(t, RAIL, SLOW_STRINGS, 120, 60)
    ahead = 30  # handrails are always a little faster than the steps
    chords = [(48, 52, 55), (53, 57, 60), (55, 59, 62), (48, 52, 55)]
    for b in range(4):  # I and II
        for k in chords[b]:
            t.note(max(0, bar(1 + b) - ahead), BAR, RAIL, k, 40)
            t.note(bar(5 + b) - ahead, BAR, RAIL, k, 40)
    # IV. Mayor Mittens is asleep on the handrail: a low purr, very soft
    t.add(bar(13), text(0x05, "purr"))
    t.cc(bar(13), RAIL, 10, 0)
    for i in range(6):
        t.cc(bar(13 + i), RAIL, 10, i * 127 // 5)        # Mittens travels with it
        t.note(bar(13 + i), BAR - 60, RAIL, 36, 28)
    for k in (48, 55, 64):
        t.note(bar(19), 2 * BAR - PPQ, RAIL, k, 34)
    return t


def lift():
    t = Track("The Lift (tubular bells, jealous)")
    setup(t, LIFT, TUBULAR_BELLS, 64, 70)
    # III. ding at every floor, going straight up the middle
    floors = ["Basement", "Ground", "Galleries", "Gift Shop", "Roof"]
    for i, floor in enumerate(floors[:4]):
        tick = bar(9 + i)
        t.add(tick, text(0x05, "ding"))
        t.add(tick, text(0x01, "Floor: %s" % floor))
        t.note(tick, PPQ, LIFT, 72 + 5 * i, 80)                 # up, properly
        t.note(tick + PPQ, PPQ * 2, LIFT, 67 + 5 * i, 70)
    t.add(bar(12) + 3 * PPQ, text(0x01, "Going up. Vertically. As is correct."))
    # IV. one sad ding, from the middle, while the escalator goes past it sideways
    t.add(bar(16), text(0x05, "ding?"))
    t.note(bar(16), PPQ * 3, LIFT, 67, 40)
    return t


def residents():
    t = Track("Residents (tuba for Baron Gerald, bassoon for Bloop)")
    setup(t, RES, TUBA, 0, 80)
    # IV. Baron Gerald rides the sideways escalator, panned with it, honking
    for i in range(12):
        tick = bar(15) + i * (BAR // 3)
        t.cc(tick, RES, 10, i * 127 // 11)
        t.add(tick, text(0x05, "HONK"))
        t.note(tick, PPQ // 2, RES, 46, 76)
        t.bend(tick + PPQ // 4, RES, 2048)                # the honk goes up at the end
        t.bend(tick + PPQ // 2, RES, 0)
    # Bloop eats the semicolon off the sign: om, nom (bassoon, then back to tuba)
    t.ch(bar(13) + PPQ, 0xC0 | RES, BASSOON)
    for j, word in enumerate(("om", "nom")):
        tick = bar(13) + PPQ + j * EIGHTH
        t.add(tick, text(0x05, word))
        t.note(tick, EIGHTH - 30, RES, 41, 50)
    t.ch(bar(14), 0xC0 | RES, TUBA)
    return t


def tracks():
    return [conductor(), escalator(), handrail(), lift(), residents()]


def build():
    ts = tracks()
    out = b"MThd" + struct.pack(">IHHH", 6, 1, len(ts), PPQ)
    for t in ts:
        out += t.serialise(bar(END_BAR))
    return out


# ---------------------------------------------------------------- reading it back

def read_vlq(data, pos):
    n, used = 0, 0
    while True:
        b = data[pos]
        pos += 1
        used += 1
        n = (n << 7) | (b & 0x7F)
        if not b & 0x80:
            return n, pos
        if used == 4:
            raise ValueError("VLQ longer than four bytes")


DATA_BYTES = {0x8: 2, 0x9: 2, 0xA: 2, 0xB: 2, 0xC: 1, 0xD: 1, 0xE: 2}


def parse(data):
    """A strict little SMF reader.

    Returns {'format', 'ppq', 'tracks': [[event, ...]], 'running_status': how many
    channel events arrived without their own status byte}.
    """
    if data[:4] != b"MThd":
        raise ValueError("no MThd")
    hlen, fmt, ntrk, ppq = struct.unpack(">IHHH", data[4:14])
    if hlen != 6:
        raise ValueError("odd header length")
    pos, out, running_total = 14, [], 0
    for _ in range(ntrk):
        if data[pos:pos + 4] != b"MTrk":
            raise ValueError("expected MTrk at %d" % pos)
        (ln,) = struct.unpack(">I", data[pos + 4:pos + 8])
        body, pos = data[pos + 8:pos + 8 + ln], pos + 8 + ln
        if len(body) != ln:
            raise ValueError("track shorter than it says")
        p, tick, running, events, ended = 0, 0, None, [], False
        reused = 0
        while p < len(body):
            if ended:
                raise ValueError("bytes after End of Track")
            delta, p = read_vlq(body, p)
            tick += delta
            b = body[p]
            if b == 0xFF:
                kind = body[p + 1]
                ln2, p = read_vlq(body, p + 2)
                events.append({"tick": tick, "meta": kind, "data": body[p:p + ln2]})
                p += ln2
                running = None
                ended = kind == 0x2F
            elif b in (0xF0, 0xF7):
                raise ValueError("no sysex expected here")
            else:
                if b & 0x80:
                    running, p = b, p + 1
                elif running is None:
                    raise ValueError("data byte without status")
                else:
                    reused += 1
                n = DATA_BYTES[running >> 4]
                args = list(body[p:p + n])
                if any(a & 0x80 for a in args):
                    raise ValueError("data byte with the high bit set")
                p += n
                events.append({"tick": tick, "status": running >> 4,
                               "chan": running & 0x0F, "args": args})
        if not ended:
            raise ValueError("track without End of Track")
        out.append(events)
        running_total += reused
    if pos != len(data):
        raise ValueError("trailing bytes")
    return {"format": fmt, "ppq": ppq, "tracks": out, "running_status": running_total}


# ---------------------------------------------------------------- words

PICTURE = r"""
        up (pitch)
          ^            _____
          |        ___|     an escalator, as designed
          |    ___|
          |___|
          +-------------------> sideways (pan)

          ____________________
         |_|_|_|_|_|_|_|_|_|_|    an escalator, as it would like to be
         L                    R
"""


def ride():
    lines = ["THE ESCALATOR THAT WANTED TO GO SIDEWAYS", "Gallery CLXXXVII. By Flutter.",
             PICTURE]
    for b, title, what in MOVEMENTS:
        lines.append("bar %2d  %s" % (b, title))
        lines.extend(textwrap.wrap(what, 78, initial_indent=" " * 8,
                                   subsequent_indent=" " * 8))
    lines.append("")
    lines.append("Up is pitch. Sideways is pan (CC10). The file is never played.")
    return "\n".join(lines)


def main(argv):
    t0 = time.perf_counter()
    data = build()
    took = time.perf_counter() - t0
    if "--ride" in argv:
        print(ride())
        return 0
    if "--check" in argv:
        with open(MID, "rb") as f:
            same = f.read() == data
        print("sideways-escalator.mid: %s (%d bytes, built in %.1f ms)"
              % ("matches" if same else "DIFFERS", len(data), took * 1000))
        return 0 if same else 1
    if "--time" in argv:
        print("built %d bytes in %.2f ms (the limit is 1000 ms)" % (len(data), took * 1000))
        return 0
    with open(MID, "wb") as f:
        f.write(data)
    print("wrote sideways-escalator.mid (%d bytes, built in %.1f ms)" % (len(data), took * 1000))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

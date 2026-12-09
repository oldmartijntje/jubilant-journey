#!/usr/bin/env python3
"""Requiem for the Last Semicolon (Gallery CLXVIII), by Sir Bartholomew Wigglesworth III.

A Standard MIDI File written byte by byte with struct, and nothing else. Nothing in here
ever plays it. It is pianissimo throughout, slow, and mostly rests.

    python3 requiem.py            # write requiem.mid (silently) and say so
    python3 requiem.py --score    # read requiem.mid back and print it as a text score
    python3 requiem.py --notices  # print the official notices (every meta-event text)
    python3 requiem.py --check    # rebuild in memory and compare with requiem.mid

The semicolon is ASCII 0x3B, which is MIDI note 59, B3. It never sounds.
The comma is ASCII 0x2C, note 44, A-flat 2. In the last movement it steps up.
"""
import os
import re
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MID = os.path.join(HERE, "requiem.mid")

PPQ = 480
EIGHTH = PPQ // 2
BAR = 8                      # eighths per bar (4/4)
BARS = 22
LOUDEST = 40                 # nothing louder than this. pp at the very most.
SEMICOLON, COMMA, FULL_STOP, COLON = 0x3B, 0x2C, 0x2E, 0x3A

NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]


def name(n):
    return f"{NAMES[n % 12]}{n // 12 - 1}"


def at(bar, eighth=0):
    """Tick of an eighth within a bar (bars counted from 1)."""
    return ((bar - 1) * BAR + eighth) * EIGHTH


# --------------------------------------------------------------------------------------
# The composition. Notes are (bar, eighth, length in eighths, pitch, velocity, lyric).
# --------------------------------------------------------------------------------------

MOVEMENTS = [  # (bar, marker, tempo, key (sharps/flats, minor), official notice)
    (1, "I. Introit: the Shortage Is Announced", 40, (-2, 1),
     "OFFICIAL NOTICE. The Sandbox Museum regrets to announce a shortage of semicolons. "
     "The gift shop had one. It now has none."),
    (5, "II. Rationing", 36, (-2, 1),
     "RATIONING BEGINS. One semicolon per sentence. This sentence did not get one. "
     "Substitutes (the colon, the full stop) are available on request."),
    (9, "III. Bloop's Confession", 32, (-2, 1),
     "The Committee calls Bloop. Bloop is reminded that he is not in trouble, yet."),
    (12, "IV. Lacrimosa: the Gift Shop's Last", 30, (-2, 1),
     "IN MEMORIAM. Gift shop, aisle 1. Stock: 1. Stock: 0."),
    (15, "V. In Paradisum: the Comma Steps Up", 44, (-3, 0),
     "The comma has agreed to step up. It is nervous. It is doing its best."),
    (19, "Coda: the Open Fifth", 30, (-2, 1),
     "Please remain seated. The final chord is missing its third, which was a B natural, "
     "which is note 59, which is a semicolon."),
]

EXTRA_MARKERS = [(5, 0, "rationing begins"), (9, 1, "Bloop swallows"),
                 (15, 4, "the comma steps up"), (21, 0, "two bars' silence for the semicolon")]
CUES = [(9, 0, "Bloop enters, stage left, chewing"), (15, 4, "a comma, very small, centre stage")]

CHOIR = [
    (1, 2, 2, 62, 30, "Re-"), (1, 4, 2, 67, 32, "qui-"), (1, 6, 2, 67, 32, "em"),
    (2, 0, 4, 69, 34, "for"), (2, 4, 2, 70, 34, "the"), (2, 6, 2, 69, 32, "last"),
    (3, 0, 2, 67, 30, "se-"), (3, 2, 2, 66, 30, "mi-"), (3, 4, 2, 67, 28, "co-"),
    (4, 0, 6, 67, 24, "lon"),
    (5, 0, 2, 62, 28, "one"), (5, 2, 2, 62, 28, "per"), (5, 4, 2, 63, 28, "sen-"),
    (5, 6, 2, 62, 26, "tence"),
    (6, 0, 2, 60, 24, "please"),
    (7, 0, 1, 62, 22, "thank"), (7, 2, 1, 62, 20, "you"),
    (11, 0, 4, 67, 22, "oh"), (11, 4, 4, 66, 20, "Bloop"),
    (12, 0, 4, 70, 30, "La-"), (12, 4, 2, 69, 28, "cri-"), (12, 6, 2, 67, 26, "mo-"),
    (13, 0, 8, 66, 24, "sa"),
    (15, 0, 2, 63, 28, "In"), (15, 2, 2, 67, 30, "pa-"), (15, 4, 2, 68, 32, "ra-"),
    (15, 6, 2, 70, 34, "di-"), (16, 0, 4, 70, 36, "sum"), (16, 4, 2, 68, 32, "the"),
    (16, 6, 2, 67, 30, "com-"), (17, 0, 4, 65, 30, "ma"), (17, 4, 2, 67, 32, "steps"),
    (17, 6, 2, 68, 34, "up"), (18, 0, 8, 67, 26, "and breathes"),
    (19, 0, 8, 62, 18, "A-"), (20, 0, 8, 62, 14, "men"),
]
CELLO = [
    (1, 0, 8, 43, 26, None), (2, 0, 8, 50, 26, None), (3, 0, 8, 51, 24, None),
    (4, 0, 8, 50, 24, None),
    (5, 0, 4, 43, 24, None), (6, 0, 2, 50, 22, None), (7, 0, 2, FULL_STOP, 20, None),
    (8, 0, 1, COLON, 18, None),
    (10, 0, 8, 50, 20, None),
    (12, 0, 8, 43, 24, None), (13, 0, 8, 50, 22, None),
    (15, 0, 8, 51, 24, None), (16, 0, 8, 48, 26, None), (17, 0, 8, FULL_STOP, 24, None),
    (18, 0, 8, 51, 22, None),
    (19, 0, 16, 43, 16, None),
]
BLOOP = [
    (9, 0, 1, 43, 16, "om"), (9, 2, 1, 43, 14, "nom"), (9, 4, 2, 39, 14, "nom"),
    (11, 4, 1, 38, 10, "hic"),
]
COMMA_PART = [
    (15, 4, 2, COMMA, 18, None), (16, 0, 4, COMMA, 22, None), (17, 0, 2, COMMA, 24, None),
    (17, 4, 2, COMMA, 24, None), (18, 0, 8, COMMA, 20, None),
]
# The semicolon's part: no notes at all. Only the rests where note 59 would have sounded.
SEMICOLON_RESTS = [
    (3, 6, "rest. B3 (59) was to sound here, between co- and lon."),
    (5, 0, "rest. Rationed."),
    (9, 1, "swallowed."),
    (14, 0, "a whole bar's rest, for the one that was in stock."),
    (19, 0, "the third of this chord. Not here."),
]
SUBSTITUTES = [(7, 0, "substitute: full stop (46)"), (8, 0, "substitute: colon (58)"),
               (17, 0, "the full stop holds the door (46)")]
BLOOP_TEXT = [(10, 0, "It was crunchy. I am sorry."),
              (15, 0, "Bloop is sitting quietly at the back. He has been given a biscuit.")]

TITLE = "Requiem for the Last Semicolon"
COPYRIGHT = "(c) 2026 The Sandbox Museum. Semicolons not included."
LAST_WORD = "This piece contains no semicolons. Please do not play it loudly."

# (track name, channel, General MIDI program, notes, extra text events)
PARTS = [
    ("Choir of the Remaining Punctuation", 0, 52, CHOIR, []),
    ("Cello, con sordino", 1, 42, CELLO, SUBSTITUTES),
    ("The Semicolon (absent)", 2, 8, [], SEMICOLON_RESTS),
    ("Bloop (bassoon, chewing)", 3, 70, BLOOP, BLOOP_TEXT),
    ("The Comma (understudy)", 4, 8, COMMA_PART, [(15, 4, "steps up")]),
]

# --------------------------------------------------------------------------------------
# Writing, one byte at a time.
# --------------------------------------------------------------------------------------


def vlq(n):
    out = [n & 0x7F]
    n >>= 7
    while n:
        out.append(0x80 | (n & 0x7F))
        n >>= 7
    return bytes(reversed(out))


def meta(kind, data):
    if isinstance(data, str):
        data = data.encode("ascii")
    return b"\xff" + bytes([kind]) + vlq(len(data)) + data


def track_chunk(events, end):
    """events: (tick, order, kind, payload). kind 'ch' = channel bytes (status first), else meta."""
    out, now, running = bytearray(), 0, None
    for tick, _, kind, data in sorted(events, key=lambda e: (e[0], e[1])):
        out += vlq(tick - now)
        now = tick
        if kind == "ch":
            if data[0] == running:          # running status: leave the status byte out
                out += data[1:]
            else:
                out += data
                running = data[0]
        else:
            out += data
            running = None                  # meta events cancel running status
    out += vlq(end - now) + meta(0x2F, b"")
    return b"MTrk" + struct.pack(">I", len(out)) + bytes(out)


def build():
    end = at(BARS + 1)
    cond = [(0, 0, "m", meta(0x03, TITLE)), (0, 0, "m", meta(0x02, COPYRIGHT)),
            (0, 1, "m", meta(0x58, bytes([4, 2, 24, 8])))]
    for bar, marker, bpm, (sf, mi), notice in MOVEMENTS:
        t = at(bar)
        cond += [(t, 2, "m", meta(0x06, marker)),
                 (t, 3, "m", meta(0x51, struct.pack(">I", 60_000_000 // bpm)[1:])),
                 (t, 4, "m", meta(0x59, struct.pack(">bB", sf, mi))),
                 (t, 5, "m", meta(0x01, notice))]
    cond += [(at(b, e), 6, "m", meta(0x06, s)) for b, e, s in EXTRA_MARKERS]
    cond += [(at(b, e), 7, "m", meta(0x07, s)) for b, e, s in CUES]
    cond.append((at(BARS, 7), 8, "m", meta(0x01, LAST_WORD)))
    chunks = [track_chunk(cond, end)]
    for title, ch, prog, notes, texts in PARTS:
        ev = [(0, 0, "m", meta(0x03, title)), (0, 0, "m", meta(0x04, title.split(" (")[0])),
              (0, 1, "ch", bytes([0xC0 | ch, prog])),
              (0, 2, "ch", bytes([0xB0 | ch, 7, 48])),       # channel volume: low
              (0, 3, "ch", bytes([0xB0 | ch, 91, 40]))]      # a little reverb, for the hall
        for bar, e, length, pitch, vel, lyric in notes:
            t = at(bar, e)
            if lyric:
                ev.append((t, 5, "m", meta(0x05, lyric)))
            ev.append((t, 6, "ch", bytes([0x90 | ch, pitch, vel])))
            ev.append((t + length * EIGHTH, 4, "ch", bytes([0x90 | ch, pitch, 0])))  # off = on, vel 0
        ev += [(at(b, e), 5, "m", meta(0x01, s)) for b, e, s in texts]
        chunks.append(track_chunk(ev, end))
    header = b"MThd" + struct.pack(">IHHH", 6, 1, len(chunks), PPQ)
    return header + b"".join(chunks)


# --------------------------------------------------------------------------------------
# Reading it back (our own parser; no libraries).
# --------------------------------------------------------------------------------------


class SMFError(ValueError):
    pass


def read_vlq(data, i):
    n = 0
    for _ in range(4):
        b = data[i]
        i += 1
        n = (n << 7) | (b & 0x7F)
        if not b & 0x80:
            return n, i
    raise SMFError("variable-length quantity longer than 4 bytes")


def parse(data):
    """Return dict(format, ntracks, division, tracks=[[event dicts]], used_running_status)."""
    if data[:4] != b"MThd":
        raise SMFError("no MThd")
    hlen, fmt, ntrk, div = struct.unpack(">IHHH", data[4:14])
    if hlen != 6:
        raise SMFError("header length is not 6")
    pos, tracks, used_rs = 8 + hlen, [], False
    for _ in range(ntrk):
        if data[pos:pos + 4] != b"MTrk":
            raise SMFError(f"expected MTrk at {pos}")
        (ln,) = struct.unpack(">I", data[pos + 4:pos + 8])
        body, pos = data[pos + 8:pos + 8 + ln], pos + 8 + ln
        if len(body) != ln:
            raise SMFError("track chunk shorter than its length says")
        i, tick, running, evs = 0, 0, None, []
        while i < len(body):
            delta, i = read_vlq(body, i)
            tick += delta
            status = body[i]
            if status == 0xFF:
                kind = body[i + 1]
                n, j = read_vlq(body, i + 2)
                evs.append({"tick": tick, "type": "meta", "kind": kind, "data": body[j:j + n]})
                i, running = j + n, None
                if kind == 0x2F and i != len(body):
                    raise SMFError("bytes after End of Track")
            elif status in (0xF0, 0xF7):
                n, j = read_vlq(body, i + 1)
                evs.append({"tick": tick, "type": "sysex", "data": body[j:j + n]})
                i, running = j + n, None
            else:
                if status & 0x80:
                    running, i = status, i + 1
                elif running is None:
                    raise SMFError("data byte with no running status")
                else:
                    used_rs = True
                size = 1 if running >> 4 in (0xC, 0xD) else 2
                args = body[i:i + size]
                i += size
                evs.append({"tick": tick, "type": "ch", "status": running >> 4,
                            "channel": running & 0xF, "args": tuple(args)})
        if not evs or evs[-1].get("kind") != 0x2F:
            raise SMFError("track does not end with End of Track")
        tracks.append(evs)
    if pos != len(data):
        raise SMFError("trailing bytes after the last chunk")
    return {"format": fmt, "ntracks": ntrk, "division": div, "tracks": tracks,
            "used_running_status": used_rs}


def texts(smf, kinds=(0x01, 0x02, 0x03, 0x05, 0x06, 0x07)):
    out = []
    for ti, trk in enumerate(smf["tracks"]):
        for e in trk:
            if e["type"] == "meta" and e["kind"] in kinds:
                out.append((e["tick"], ti, e["kind"], e["data"].decode("ascii")))
    return sorted(out, key=lambda x: (x[0], x[1]))


def notes(smf):
    """(track, start, end, pitch, velocity). Note-on velocity 0 counts as note-off."""
    out = []
    for ti, trk in enumerate(smf["tracks"]):
        held = {}
        for e in trk:
            if e["type"] != "ch" or e["status"] not in (8, 9):
                continue
            p, v = e["args"]
            if e["status"] == 9 and v:
                held[p] = (e["tick"], v)
            elif p in held:
                s, sv = held.pop(p)
                out.append((ti, s, e["tick"], p, sv))
    return out


def tempo_map(smf):
    m = [(0, 500_000)]
    for e in smf["tracks"][0]:
        if e["type"] == "meta" and e["kind"] == 0x51:
            m.append((e["tick"], int.from_bytes(e["data"], "big")))
    return sorted(m)


def seconds(smf, tick):
    s, last, us = 0.0, 0, 500_000
    for t, tempo in tempo_map(smf):
        if t >= tick:
            break
        s += (t - last) * us / smf["division"] / 1e6
        last, us = t, tempo
    return s + (tick - last) * us / smf["division"] / 1e6


def end_tick(smf):
    return max(trk[-1]["tick"] for trk in smf["tracks"])


def silence_share(smf):
    step = smf["division"] // 2
    slots = end_tick(smf) // step
    sounding = set()
    for _, s, e, _, _ in notes(smf):
        sounding.update(range(s // step, e // step))
    return 1 - len(sounding) / slots, slots


# --------------------------------------------------------------------------------------
# Printing it (quietly).
# --------------------------------------------------------------------------------------

KIND = {0x01: "notice", 0x02: "copyright", 0x03: "name", 0x05: "lyric", 0x06: "marker", 0x07: "cue"}


def mmss(sec):
    return f"{int(sec // 60)}:{sec % 60:04.1f}"


def notices_text(smf):
    names = {ti: e["data"].decode() for ti, trk in enumerate(smf["tracks"])
             for e in trk if e["type"] == "meta" and e["kind"] == 0x03}
    lines = [f"{TITLE}: the official notices", "(meta-event texts, in order. Nothing is played.)", ""]
    for tick, ti, kind, s in texts(smf, (0x01, 0x02, 0x06, 0x07)):
        who = "conductor" if ti == 0 else names.get(ti, f"track {ti}")
        lines.append(f"  {mmss(seconds(smf, tick)):>7}  {KIND[kind]:<9} {who:<36} {s}")
    return "\n".join(lines) + "\n"


def score_text(smf):
    step = smf["division"] // 2
    cells = end_tick(smf) // step
    names = {}
    for ti, trk in enumerate(smf["tracks"]):
        for e in trk:
            if e["type"] == "meta" and e["kind"] == 0x03:
                names[ti] = e["data"].decode()
    grid = {ti: ["  . "] * cells for ti in range(1, smf["ntracks"])}
    lyr = {ti: {} for ti in grid}
    for ti, s, e, p, v in notes(smf):
        a, b = s // step, e // step
        grid[ti][a] = f"{name(p):<4}"
        for k in range(a + 1, b):
            grid[ti][k] = " ~~ "
    for tick, ti, kind, s in texts(smf, (0x01, 0x05)):
        if ti == 0:
            continue
        if kind == 0x05:
            lyr[ti][tick // step] = s
        elif names.get(ti, "").startswith("The Semicolon"):
            grid[ti][tick // step] = "(;) "
    marks = [(tick, s) for tick, ti, kind, s in texts(smf, (0x06,))
             if re.match(r"^([IVX]+\.|Coda)", s)]
    notice_at = {tick: s for tick, ti, kind, s in texts(smf, (0x01,)) if ti == 0}
    bounds = [t // step for t, _ in marks] + [cells]
    width = 2 * BAR
    out = [TITLE.upper(), "for choir, cello, bassoon, celesta and one absent semicolon",
           "by Sir Bartholomew Wigglesworth III. pianissimo throughout. Not to be played aloud.",
           "", "  one cell = one eighth.  ~~ = held.  . = rest.  (;) = where note 59 would have been.", ""]
    for (tick, title), a, b in zip(marks, bounds, bounds[1:]):
        bpm = round(60_000_000 / dict(tempo_map(smf)).get(tick, 500_000))
        out += [f"{title}   (crotchet = {bpm}, at {mmss(seconds(smf, tick))})"]
        if tick in notice_at:
            out.append(f"  NOTICE: {notice_at[tick]}")
        for sys_a in range(a, b, width):
            sys_b = min(sys_a + width, b)
            bar_no = sys_a // BAR + 1
            out.append(f"  bar {bar_no}")
            for ti in sorted(grid):
                row = "".join(("|" if (k % BAR == 0) else "") + grid[ti][k] for k in range(sys_a, sys_b))
                label = re.sub(r"( of .*| \(.*|,.*)$", "", names[ti]).replace("The ", "")
                out.append(f"  {label:<12} {row}|")
                if any(sys_a <= k < sys_b for k in lyr[ti]):
                    line = [" "] * ((sys_b - sys_a) * 4 + 4 + (sys_b - sys_a) // BAR)
                    for k, word in sorted(lyr[ti].items()):
                        if sys_a <= k < sys_b:
                            col = (k - sys_a) * 4 + (k - sys_a) // BAR + 1
                            while col < len(line) and line[col - 1] != " ":
                                col += 1
                            for c, ch in enumerate(word):
                                if col + c >= len(line):
                                    line.append(" ")
                                line[col + c] = ch
                    out.append(f"  {'':<12} {''.join(line).rstrip()}")
            out.append("")
    share, _ = silence_share(smf)
    loud = max(v for *_, v in notes(smf))
    out += [f"Duration {mmss(seconds(smf, end_tick(smf)))}. Silence: {share:.0%} of the piece "
            f"(no note sounding at all). Loudest velocity: {loud} of 127.",
            "The Semicolon's own part: 100% rests. Times note 59 is played: "
            f"{sum(1 for n in notes(smf) if n[3] == SEMICOLON)}. Times the comma steps up: "
            f"{sum(1 for n in notes(smf) if n[3] == COMMA)}.",
            "", LAST_WORD]
    return "\n".join(out) + "\n"


def main(argv):
    if "--score" in argv:
        sys.stdout.write(score_text(parse(open(MID, "rb").read())))
    elif "--notices" in argv:
        sys.stdout.write(notices_text(parse(open(MID, "rb").read())))
    elif "--check" in argv:
        same = build() == open(MID, "rb").read()
        print("requiem.mid matches the score, byte for byte." if same else "requiem.mid differs.")
        return 0 if same else 1
    elif argv and argv[0] in ("-h", "--help"):
        print(__doc__)
    else:
        data = build()
        with open(MID, "wb") as fh:
            fh.write(data)
        share, _ = silence_share(parse(data))
        print(f"Wrote requiem.mid ({len(data)} bytes). It has not been played, and will not be. "
              f"It is {share:.0%} silence.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

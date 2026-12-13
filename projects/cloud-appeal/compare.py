"""compare.py: puts what real Pd did beside what render.py does, and says whether they tell the same story.

    python3 compare.py pd-hearing.wav pd-log.txt

Run in CI, after real Pd (apt's puredata) has held the hearing headless with `pd -nogui -batch`.
Two things are compared, one strictly and one kindly:

  the transcript   every line Pd's [print] boxes read out (REPORTER: ..., CLERK: ...) must be exactly the
                   lines render.py reads out, in the same order. Pd's console is the court record.
  the sound        Pd's own oscillators, noise and filters are not ours to the last bit, so only the shape
                   is checked: the length (within a third of a second), the loudest moment (gentle: under
                   0.3 of full scale), the loudness in every half second (within 4 dB wherever there is
                   something to hear), and the silences (still silent).

Nothing is played. Standard library only. Exits 1 if the stories differ.
"""
import math
import os
import re
import struct
import sys
from array import array

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import render  # noqa: E402

SPEAKERS = ("REPORTER", "CLERK", "MORAG", "COURT")
WINDOW = 0.5          # seconds
LOUD_DB = -45.0       # a window we can hear (in our render) must be this loud or louder
QUIET_DB = -70.0      # a window we render as silence
TOLERANCE_DB = 4.0
MAX_PEAK = 0.3


def read_wav(path):
    """(rate, samples as floats). Forgiving: if the data chunk's size was never filled in, read to the end."""
    with open(path, "rb") as f:
        blob = f.read()
    if blob[:4] != b"RIFF" or blob[8:12] != b"WAVE":
        raise ValueError(f"{path} is not a WAV file")
    pos, fmt, data = 12, None, None
    while pos + 8 <= len(blob):
        cid, size = blob[pos:pos + 4], struct.unpack("<I", blob[pos + 4:pos + 8])[0]
        body = pos + 8
        if cid == b"fmt ":
            fmt = struct.unpack("<HHIIHH", blob[body:body + 16])
            if fmt[0] == 0xFFFE and size >= 26:             # WAVE_FORMAT_EXTENSIBLE: the real tag is in the GUID
                fmt = (struct.unpack("<H", blob[body + 24:body + 26])[0],) + fmt[1:]
        elif cid == b"data":
            end = len(blob) if size in (0, 0xFFFFFFFF) or body + size > len(blob) else body + size
            data = blob[body:end]
            break
        pos = body + size + (size & 1)
    if fmt is None or data is None:
        raise ValueError(f"{path} has no fmt or data chunk")
    tag, channels, rate, _, _, bits = fmt
    width = bits // 8
    data = data[:len(data) - len(data) % (width * channels)]
    if tag == 3 and bits == 32:
        vals = array("f", data)
        if sys.byteorder != "little":
            vals.byteswap()
        vals = list(vals)
    elif tag == 1 and bits == 16:
        pcm = array("h", data)
        if sys.byteorder != "little":
            pcm.byteswap()
        vals = [v / 32768.0 for v in pcm]
    elif tag == 1 and bits == 24:
        vals = [int.from_bytes(data[k:k + 3], "little", signed=True) / 8388608.0 for k in range(0, len(data), 3)]
    else:
        raise ValueError(f"{path}: format {tag} at {bits} bits is not one this court reads")
    return rate, vals[::channels]


def pd_transcript(log_text):
    """The [print] lines from Pd's console, in order (anything else Pd says is ignored)."""
    pat = re.compile(r"^(%s): (.*)$" % "|".join(SPEAKERS))
    return [f"{m.group(1)}: {m.group(2).rstrip()}" for line in log_text.splitlines() if (m := pat.match(line.strip()))]


def db(x):
    return 20 * math.log10(x) if x > 1e-9 else -180.0


def windows(samples, rate):
    n = max(1, int(WINDOW * rate))
    return [db(math.sqrt(sum(v * v for v in samples[k:k + n]) / len(samples[k:k + n])))
            for k in range(0, len(samples) - n + 1, n)]


def compare(pd_rate, pd_samples, pd_lines, ours=None):
    """A list of complaints (empty: the same story) and a short report."""
    complaints, report = [], []
    court = ours or render.hold(rate=pd_rate)
    mine = court.samples()
    my_lines = [f"{name}: {text}" for _, name, text in court.transcript]

    if pd_lines != my_lines:
        complaints.append("the transcripts differ")
        for k in range(max(len(pd_lines), len(my_lines))):
            a = pd_lines[k] if k < len(pd_lines) else "(nothing)"
            b = my_lines[k] if k < len(my_lines) else "(nothing)"
            if a != b:
                report.append(f"  line {k + 1}:\n    Pd:     {a}\n    render: {b}")
    report.append(f"transcript: {len(pd_lines)} lines from Pd, {len(my_lines)} from render.py")

    pd_len, my_len = len(pd_samples) / pd_rate, len(mine) / pd_rate
    report.append(f"length: Pd {pd_len:.2f} s, render {my_len:.2f} s")
    if abs(pd_len - my_len) > 0.34:
        complaints.append(f"the lengths differ by {abs(pd_len - my_len):.2f} s")
    peak = max((abs(v) for v in pd_samples), default=0.0)
    report.append(f"peak: Pd {peak:.3f}, render {max((abs(v) for v in mine), default=0.0):.3f}")
    if peak > MAX_PEAK:
        complaints.append(f"Pd's hearing peaks at {peak:.3f}; the court does not raise its voice past {MAX_PEAK}")
    if peak < 0.02:
        complaints.append("Pd's hearing is silent all the way through")

    pw, mw = windows(pd_samples, pd_rate), windows(mine, pd_rate)
    worst = 0.0
    for k, (p, m) in enumerate(zip(pw, mw)):
        at = k * WINDOW
        if m >= LOUD_DB:
            worst = max(worst, abs(p - m))
            if abs(p - m) > TOLERANCE_DB:
                complaints.append(f"at {at:.1f} s Pd is {p:.1f} dB and render.py {m:.1f} dB")
        elif m <= QUIET_DB and p > LOUD_DB:
            complaints.append(f"at {at:.1f} s render.py is silent but Pd says {p:.1f} dB")
    report.append(f"loudness: {len(pw)} half-seconds compared, worst difference {worst:.2f} dB")
    return complaints, report


def main(argv):
    if len(argv) != 3:
        print("usage: python3 compare.py PD.wav PD-LOG.txt")
        return 2
    rate, samples = read_wav(argv[1])
    with open(argv[2], encoding="utf-8", errors="replace") as f:
        lines = pd_transcript(f.read())
    complaints, report = compare(rate, samples, lines)
    print("\n".join(report))
    if complaints:
        print("\nTHE STORIES DIFFER:")
        for c in complaints:
            print(" -", c)
        return 1
    print("\nReal Pd and render.py tell the same story. The appeal stands.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))

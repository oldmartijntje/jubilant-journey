"""render.py: a very small Pure Data, enough to hold the hearing at home, where there is no Pd.

It reads hearing.pd (with pdread.py), runs its messages the way Pd's scheduler does (logical time in
milliseconds, 64-sample blocks, clocks fired before each block), runs the signal boxes in order, and
keeps what Pd would keep: the lines the [print] boxes read out, and what [writesf~] writes down.

    python3 render.py                 # writes hearing.wav (22,050 Hz, 16-bit mono; never plays it)
    python3 render.py --transcript    # the court reporter's transcript, timed; quick, no sound at all
    python3 render.py --raw           # the transcript exactly as Pd prints it (for compare.py)
    python3 render.py -o FILE --rate 44100

The objects it knows: loadbang, trigger (b), delay, print, message boxes (with ',' and '; pd dsp/quit'),
osc~, noise~ (Pd's own noise recipe), lop~, vline~, *~, +~, clip~ and writesf~. Standard library only.
Nothing here opens an audio device; the court sits in silence and so does this file.
"""
import argparse
import heapq
import math
import os
import struct
import sys
import textwrap
from array import array

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pdread  # noqa: E402

PATCH = os.path.join(HERE, "hearing.pd")
WAV = os.path.join(HERE, "hearing.wav")
RATE = 22050
BLOCK = 64
TWO_PI = 2 * math.pi


class Quit(Exception):
    pass


class Court:
    """One run of the patch: control objects, signal objects, a clock list and a transcript."""

    def __init__(self, patch, rate=RATE, dsp_allowed=True, limit_ms=120_000):
        self.patch, self.rate, self.dsp_allowed, self.limit_ms = patch, rate, dsp_allowed, limit_ms
        problems = pdread.check(patch)
        if problems:
            raise ValueError("the patch is not in order: " + "; ".join(problems))
        self.now = 0.0
        self.tick_ms = 1000.0 * BLOCK / rate
        self.clocks, self.seq = [], 0
        self.dsp = False
        self.transcript = []           # (ms, name, text)
        self.recording = None          # list of float blocks while writesf~ is started
        self.recorded = []
        self.outfile = None
        self.wires = {}                # (box, outlet) -> [(box, inlet)]
        for a, o, z, i in patch.wires:
            self.wires.setdefault((a, o), []).append((z, i))
        self.state = {b.index: {} for b in patch.boxes}
        self.noise_seed = 307          # Pd's noise~ seeds itself from a static counter that starts at 307
        for b in patch.boxes:
            if pdread.canonical(b) == "noise~":
                self.noise_seed = (self.noise_seed * 1319) & 0xFFFFFFFF
                self.state[b.index]["val"] = self.noise_seed
            if pdread.canonical(b) == "delay":
                self.state[b.index]["ms"] = b.args[0] if b.args else 0.0
            if pdread.canonical(b) in ("osc~", "lop~", "*~", "+~", "clip~"):
                # what each inlet holds when no signal is wired to it: [osc~ 55] is 55 Hz in inlet 0,
                # [lop~ 700] is 700 Hz in inlet 1, [*~ 0.6] is 0.6 in inlet 1, [clip~ -0.5 0.5] fills 1 and 2
                nums = [a for a in b.args if isinstance(a, float)]
                first = 0 if pdread.canonical(b) == "osc~" else 1
                params = [0.0] * 3
                for k, v in enumerate(nums):
                    params[first + k] = v
                self.state[b.index]["params"] = params
        self.order = pdread.signal_order(patch)
        self.signal_in = {}            # box -> {inlet: [source boxes]}
        for a, o, z, i in patch.wires:
            s = pdread.shape(patch.boxes[a])
            if s[1][o] == pdread.SIG:
                self.signal_in.setdefault(z, {}).setdefault(i, []).append(a)

    # ---- messages ----------------------------------------------------------------------------
    def out(self, box, outlet, msg):
        for z, i in self.wires.get((box, outlet), []):
            self.receive(z, i, msg)

    def receive(self, idx, inlet, msg):
        b = self.patch.boxes[idx]
        kind, st = pdread.canonical(b), self.state[idx]
        sel = msg[0] if msg else "bang"
        if kind == "trigger":
            for o in range(len(b.args) - 1, -1, -1):          # right to left, as Pd does
                self.out(idx, o, ["bang"] if b.args[o] in ("b", "bang") else msg)
        elif kind == "delay":
            if inlet == 1:
                st["ms"] = float(msg[-1])
            elif sel == "stop":
                st.pop("due", None)
            else:
                if isinstance(sel, float):
                    st["ms"] = sel
                self.schedule(self.now + st["ms"], idx)
        elif kind == "msg":
            self.message_box(idx, b)
        elif kind == "print":
            name = b.args[0] if b.args else "print"
            words = msg[1:] if sel in ("list", "symbol") else msg
            text = " ".join(pdread.fmt(a) for a in words)
            self.transcript.append((self.now, name, text))
        elif kind == "vline~":
            if inlet == 0 and isinstance(sel, float):
                target = sel
                ramp = float(msg[1]) if len(msg) > 1 else 0.0
                delay = float(msg[2]) if len(msg) > 2 else 0.0
                segs = st.setdefault("segs", [])
                start = self.now + delay
                segs[:] = [s for s in segs if s[0] < start]      # a new segment cancels the later ones
                segs.append((start, start + ramp, target))
        elif kind in ("osc~", "lop~", "*~", "+~", "clip~"):
            if isinstance(sel, float):
                st["params"][inlet] = sel
        elif kind == "writesf~":
            if sel == "open":
                rest = [a for a in msg[1:]]
                while rest and isinstance(rest[0], str) and rest[0].startswith("-"):
                    rest = rest[2:]
                self.outfile = rest[0]
            elif sel == "start":
                self.recording = True
            elif sel == "stop":
                self.recording = False

    def message_box(self, idx, b):
        own, cur = [], []
        for a in b.atoms:
            if a == ";":
                break
            if a == ",":
                own.append(cur)
                cur = []
            else:
                cur.append(a)
        own.append(cur)
        for m in own:
            if m:
                self.out(idx, 0, m)
        for recv, *m in pdread.sends(b):
            if recv == "pd" and m[:1] == ["dsp"]:
                self.dsp = bool(m[1]) and self.dsp_allowed
            elif recv == "pd" and m[:1] == ["quit"]:
                raise Quit()

    def schedule(self, when, idx):
        st = self.state[idx]
        self.seq += 1
        st["due"] = (when, self.seq)
        heapq.heappush(self.clocks, (when, self.seq, idx))

    # ---- the scheduler -----------------------------------------------------------------------
    def run(self):
        for b in self.patch.boxes:
            if pdread.canonical(b) == "loadbang":
                self.out(b.index, 0, ["bang"])
        blocks = 0
        try:
            while self.now < self.limit_ms:
                horizon = blocks * self.tick_ms + self.tick_ms
                while self.clocks and self.clocks[0][0] < horizon:
                    when, seq, idx = heapq.heappop(self.clocks)
                    if self.state[idx].get("due") != (when, seq):
                        continue                       # stopped or re-set since
                    del self.state[idx]["due"]
                    self.now = when
                    self.out(idx, 0, ["bang"])
                self.now = horizon
                if self.dsp:
                    self.dsp_block(blocks)
                blocks += 1
        except Quit:
            pass
        return self

    # ---- signals -----------------------------------------------------------------------------
    def dsp_block(self, n):
        sr, t0 = self.rate, n * BLOCK
        outs = {}
        zero = [0.0] * BLOCK

        def inlet(idx, i, default=None):
            srcs = self.signal_in.get(idx, {}).get(i)
            if not srcs:
                return default
            if len(srcs) == 1:
                return outs[srcs[0]]
            return [sum(v) for v in zip(*(outs[s] for s in srcs))]

        for idx in self.order:
            b = self.patch.boxes[idx]
            kind, st = pdread.canonical(b), self.state[idx]
            if kind == "osc~":
                f = inlet(idx, 0)
                ph = st.get("phase", 0.0)
                y = [0.0] * BLOCK
                if f is None:
                    inc = st["params"][0] / sr
                    for k in range(BLOCK):
                        y[k] = math.cos(TWO_PI * ph)
                        ph += inc
                else:
                    for k in range(BLOCK):
                        y[k] = math.cos(TWO_PI * ph)
                        ph += f[k] / sr
                st["phase"] = ph - math.floor(ph)
                outs[idx] = y
            elif kind == "noise~":
                val = st["val"]
                y = [0.0] * BLOCK
                for k in range(BLOCK):
                    y[k] = ((val & 0x7FFFFFFF) - 0x40000000) * (1.0 / 0x40000000)
                    val = (val * 435898247 + 382842987) & 0xFFFFFFFF
                st["val"] = val
                outs[idx] = y
            elif kind == "lop~":
                x = inlet(idx, 0, zero)
                hz = st["params"][1]
                coef = min(1.0, max(0.0, hz * TWO_PI / sr))
                fb, last = 1.0 - coef, st.get("last", 0.0)
                y = [0.0] * BLOCK
                for k in range(BLOCK):
                    last = coef * x[k] + fb * last
                    y[k] = last
                st["last"] = last
                outs[idx] = y
            elif kind == "vline~":
                outs[idx] = self.vline_block(st, t0)
            elif kind in ("*~", "+~"):
                a = inlet(idx, 0, zero)
                bb = inlet(idx, 1)
                if bb is None:
                    s = st["params"][1]
                    outs[idx] = [v * s for v in a] if kind == "*~" else [v + s for v in a]
                else:
                    outs[idx] = [p * q for p, q in zip(a, bb)] if kind == "*~" else [p + q for p, q in zip(a, bb)]
            elif kind == "clip~":
                x = inlet(idx, 0, zero)
                lo, hi = st["params"][1], st["params"][2]
                outs[idx] = [lo if v < lo else hi if v > hi else v for v in x]
            elif kind == "writesf~":
                if self.recording:
                    self.recorded.append(inlet(idx, 0, zero))

    def vline_block(self, st, t0):
        """vline~: ramps placed at their exact sample, each from wherever the line is when it starts."""
        segs, val, ramp = st.setdefault("segs", []), st.get("val", 0.0), st.get("ramp")
        y = [0.0] * BLOCK
        ms_per = 1000.0 / self.rate
        for k in range(BLOCK):
            t = (t0 + k) * ms_per
            while segs and segs[0][0] <= t:
                start, end, target = segs.pop(0)
                ramp = (val, start, end, target) if end > start else None
                if ramp is None:
                    val = target
            if ramp:
                v0, start, end, target = ramp
                if t >= end:
                    val, ramp = target, None
                else:
                    val = v0 + (target - v0) * (t - start) / (end - start)
            y[k] = val
        st["val"], st["ramp"] = val, ramp
        return y

    def samples(self):
        out = array("d")
        for blk in self.recorded:
            out.extend(blk)
        return out


def hold(patch_path=PATCH, rate=RATE, sound=True):
    return Court(pdread.load(patch_path), rate=rate, dsp_allowed=sound).run()


def to_pcm16(samples):
    pcm = array("h", (max(-32768, min(32767, int(round(v * 32767)))) for v in samples))
    if sys.byteorder != "little":
        pcm.byteswap()
    return pcm


def write_wav(path, samples, rate):
    data = to_pcm16(samples).tobytes()
    with open(path, "wb") as f:
        f.write(b"RIFF" + struct.pack("<I", 36 + len(data)) + b"WAVE")
        f.write(b"fmt " + struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16))
        f.write(b"data" + struct.pack("<I", len(data)) + data)


def transcript_lines(court, width=78):
    out = []
    for ms, name, text in court.transcript:
        stamp = f"{int(ms // 60000)}:{ms % 60000 / 1000:04.1f}"
        head = f"{stamp:>6}  {name:<8}  "
        out.extend(textwrap.wrap(text, width, initial_indent=head, subsequent_indent=" " * len(head)))
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description="Hold the hearing without Pd.")
    ap.add_argument("--transcript", action="store_true", help="print the timed transcript (no sound)")
    ap.add_argument("--raw", action="store_true", help="print the transcript as Pd prints it (no sound)")
    ap.add_argument("-o", "--out", default=WAV)
    ap.add_argument("--rate", type=int, default=RATE)
    ap.add_argument("--patch", default=PATCH)
    a = ap.parse_args(argv)
    if a.transcript or a.raw:
        court = hold(a.patch, a.rate, sound=False)
        if a.raw:
            for _, name, text in court.transcript:
                print(f"{name}: {text}")
        else:
            print("THE COURT OF APPEAL (WEATHER DIVISION): Morag v. the Weather Line")
            print("Transcript of the hearing, from hearing.pd (the court reporter is doing his best)")
            print()
            print("\n".join(transcript_lines(court)))
            print()
            print("(The hearing itself is in hearing.wav. Nothing was played aloud.)")
        return 0
    court = hold(a.patch, a.rate, sound=True)
    s = court.samples()
    write_wav(a.out, s, a.rate)
    peak = max(abs(v) for v in s) if s else 0.0
    print(f"wrote {os.path.relpath(a.out)}: {len(s) / a.rate:.2f} s at {a.rate} Hz, peak {peak:.3f}, "
          f"{len(court.transcript)} lines in the transcript (nothing was played)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

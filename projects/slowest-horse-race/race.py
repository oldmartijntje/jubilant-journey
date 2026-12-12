#!/usr/bin/env python3
"""The Slow Stakes, read aloud: race commentary straight out of the LilyPond score.

    python3 projects/slowest-horse-race/race.py            # the race, bar by bar
    python3 projects/slowest-horse-race/race.py --result   # just the stewards' notice

LilyPond lives only in the cloud, so this reads slow-stakes.ly with a small
tokenizer for the plain dialect the score is written in: notes, rests, ties,
bar checks, \\tempo, \\mark and text markups. It keeps a stopwatch using the
tempo markings. Standard library only. No colour: the race is on an old
black-and-white television.
"""

import re
import sys
from fractions import Fraction
from pathlib import Path

SCORE = Path(__file__).with_name("slow-stakes.ly")
HORSES = [("treacle", "Old Treacle"), ("harry", "Hedgerow Harry"),
          ("glacier", "Glacier"), ("monday", "Monday Morning")]
BAR = Fraction(1)  # 4/4: one whole note per bar

TOKEN = re.compile(r'''
    (?P<str>"[^"]*")
  | (?P<cmd>\\[A-Za-z]+)
  | (?P<word>[A-Za-z]+[',]*\d*\.*(?:\*\d+)?)
  | (?P<num>\d+(?:/\d+)?)
  | (?P<sym>[|~{}^_=\-#<>])
''', re.X)
NOTE = re.compile(r"(?P<pitch>[a-g](?:is|es)*[',]*|[rRs])(?P<dur>\d+)?(?P<dots>\.*)(?:\*(?P<mul>\d+))?")
SKIP_ARGS = {"\\clef": 1, "\\key": 2, "\\time": 1, "\\bar": 1}


def strip_comments(text):
    """LilyPond line comments start with %, but not inside a string."""
    out = []
    for line in text.splitlines():
        keep, quoted = [], False
        for ch in line:
            if ch == '"':
                quoted = not quoted
            if ch == "%" and not quoted:
                break
            keep.append(ch)
        out.append("".join(keep))
    return "\n".join(out)


def tokenize(text):
    """Tokens, one at a time (so a block can stop at its closing brace)."""
    pos = 0
    while pos < len(text):
        if text[pos].isspace():
            pos += 1
            continue
        m = TOKEN.match(text, pos)
        if not m:
            raise ValueError(f"cannot read {text[pos:pos + 20]!r}")
        yield m.lastgroup, m.group()
        pos = m.end()


def block(text, name):
    """Tokens inside `name = { ... }`."""
    m = re.search(r"^%s\s*=\s*\{" % re.escape(name), text, re.M)
    if not m:
        raise KeyError(name)
    toks, depth = [], 1
    for tok in tokenize(text[m.end():]):
        depth += {"{": 1, "}": -1}.get(tok[1], 0)
        if depth == 0:
            return toks
        toks.append(tok)
    raise ValueError(f"{name}: no closing brace")


def read_markup(toks, i):
    """Read a markup starting at toks[i]. Returns (text, next index)."""
    while i < len(toks) and toks[i][0] == "cmd":
        i += 1
    if toks[i][0] == "str":
        return toks[i][1][1:-1], i + 1
    if toks[i][1] != "{":
        raise ValueError(f"markup expected, got {toks[i][1]!r}")
    depth, words = 0, []
    while True:
        kind, val = toks[i]
        depth += {"{": 1, "}": -1}.get(val, 0)
        if kind == "str":
            words.append(val[1:-1])
        i += 1
        if depth == 0:
            return " ".join(words), i


def walk(toks):
    """A voice, bar by bar. Returns a list of bars, each a dict with
    length, notes [(pitch, length, tied, fermata)], texts, tempos, marks."""
    bars, length = [], 4
    def fresh():
        return {"length": Fraction(0), "notes": [], "texts": [], "tempos": [], "marks": []}
    cur = fresh()
    i = 0
    while i < len(toks):
        kind, val = toks[i]
        if val == "|":
            bars.append(cur)
            cur = fresh()
            i += 1
        elif kind == "cmd" and val in SKIP_ARGS:
            i += 1 + SKIP_ARGS[val]
        elif val == "\\tempo":
            text = toks[i + 1][1][1:-1]
            i += 2
            bpm = None
            if i + 2 < len(toks) and toks[i][0] == "num" and toks[i + 1][1] == "=":
                unit, bpm = int(toks[i][1]), int(toks[i + 2][1])
                assert unit == 4, "the commentator only counts in crotchets"
                i += 3
            cur["tempos"].append((text, bpm))
        elif val == "\\mark":
            text, i = read_markup(toks, i + 1)
            cur["marks"].append(text)
        elif val in "^_":
            if toks[i + 1][1] == "\\markup":
                text, i = read_markup(toks, i + 2)
                cur["texts"].append(text)
            else:
                i += 1
        elif val == "\\fermata":
            if cur["notes"]:
                p, d, t, _ = cur["notes"][-1]
                cur["notes"][-1] = (p, d, t, True)
            i += 1
        elif val == "~":
            if cur["notes"]:
                p, d, _, f = cur["notes"][-1]
                cur["notes"][-1] = (p, d, True, f)
            i += 1
        elif kind == "word":
            m = NOTE.fullmatch(val)
            if not m:
                raise ValueError(f"not a note: {val!r}")
            if m.group("dur"):
                length = int(m.group("dur"))
            d = Fraction(1, length) * (2 - Fraction(1, 2 ** len(m.group("dots"))))
            d *= int(m.group("mul") or 1)
            cur["notes"].append((m.group("pitch"), d, False, False))
            cur["length"] += d
            i += 1
        elif kind == "cmd":
            i += 1  # dynamics and the like: \pp, \ppp
        else:
            raise ValueError(f"unexpected {val!r}")
    if cur["notes"] or cur["tempos"] or cur["marks"]:
        bars.append(cur)
    return bars


def expand(bars):
    """Split multi-bar segments (R1*6, s1*4) into single bars of BAR each.
    Words and tempos belong to the first bar of the segment."""
    out = []
    for seg in bars:
        n = seg["length"] / BAR
        if n.denominator != 1 or n < 1:
            raise ValueError(f"a segment of {seg['length']} is not whole bars")
        out.append(dict(seg, length=BAR))
        for _ in range(int(n) - 1):
            out.append({"length": BAR, "notes": [], "texts": [], "tempos": [], "marks": []})
    return out


def load(path=SCORE):
    text = strip_comments(path.read_text(encoding="utf-8"))
    race = {"commentary": expand(walk(block(text, "commentary")))}
    for var, _ in HORSES:
        race[var] = expand(walk(block(text, var)))
    tail = text[text.index("\\score"):]
    notice = tail[tail.index("\\markup", tail.index("\\midi")):]
    race["notice"] = [" ".join(s[1:-1] for s in re.findall(r'"[^"]*"', line))
                      for line in re.findall(r"\\line\s*\{([^}]*)\}", notice)]
    return race


def stopwatch(commentary):
    """Seconds at the start of every bar (and one more for the finish)."""
    bpm, t, times = None, Fraction(0), []
    for bar in commentary:
        for _, b in bar["tempos"]:
            if b:
                bpm = b
        times.append(t)
        t += Fraction(4 * 60, bpm)
    times.append(t)
    return times


def stop(text):
    """A full stop, unless the sentence already has one."""
    return text if text.endswith((".", "!", "?")) else text + "."


def clock(seconds):
    s = int(seconds)
    return f"{s // 60}:{s % 60:02d}"


def commentary_lines(race):
    times = stopwatch(race["commentary"])
    lines = ["THE SLOW STAKES", "(the world's slowest horse race, read from the score)", ""]
    for n, bar in enumerate(race["commentary"]):
        said = []
        for text, bpm in bar["tempos"]:
            said.append(f"  The commentator says: {text}" + (f" (crotchet = {bpm})." if bpm else "."))
        for text in bar["marks"]:
            said.append(f"  {stop(text)}")
        for var, name in HORSES:
            for text in race[var][n]["texts"]:
                said.append(f"  {name}: {stop(text)}")
        if said:
            lines.append(f"Bar {n + 1}, at {clock(times[n])}:")
            lines.extend(said)
    lines += ["", f"Finish, at {clock(times[-1])}. Fermatas all round, held until Mayor Mittens wakes up.",
              f"The race took {clock(times[-1])} of music, at the marked tempos.", ""]
    lines += race["notice"]
    return lines


def main(argv):
    race = load()
    if "--result" in argv:
        print("\n".join(race["notice"]))
    else:
        print("\n".join(commentary_lines(race)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

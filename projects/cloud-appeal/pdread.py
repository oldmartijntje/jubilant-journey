"""pdread.py: reads a Pure Data (vanilla) patch and checks it, with nothing but the standard library.

A .pd file is text: records that end in an unescaped ';', each a line of atoms. '#N canvas' opens the
canvas, '#X obj / msg / text' put boxes on it (every box, comments included, gets the next index), and
'#X connect a o b i' wires outlet o of box a to inlet i of box b. Inside a record, '\\,' '\\;' and
'\\$' are literal; an unescaped ',' starts a second message to the same box (', f 60' sets its width).

    python3 pdread.py hearing.pd        # lists the boxes and wires, then checks them; exits 1 on a problem

The checker knows the inlets and outlets of the objects this court uses (and a few more), and refuses:
unknown objects, wires to boxes or inlets that are not there, signal outlets wired into control-only
inlets, wires out of comments, signal loops, and anything that reaches the speakers (dac~, adc~,
or a message to 'pd' that turns audio devices on). The court sits in silence.
"""
import re
import sys
from dataclasses import dataclass, field

SIG, CTL = "~", "-"     # an inlet or outlet that carries signal, or only messages


@dataclass
class Box:
    index: int
    kind: str           # obj, msg, text, floatatom, symbolatom
    x: int
    y: int
    atoms: list         # what is written in the box (numbers as floats, the rest as str; ',' and ';' as such)
    width: int = 0

    @property
    def name(self):
        return self.atoms[0] if self.kind == "obj" and self.atoms else self.kind

    @property
    def args(self):
        return self.atoms[1:] if self.kind == "obj" else self.atoms

    def text(self):
        return " ".join(fmt(a) for a in self.atoms)


@dataclass
class Patch:
    canvas: list
    boxes: list = field(default_factory=list)
    wires: list = field(default_factory=list)    # (from_box, outlet, to_box, inlet)


def fmt(atom):
    """An atom the way Pd prints it (floats with %g, so 7.0 is '7')."""
    if isinstance(atom, float):
        return format(atom, "g")
    return atom


def _atom(tok):
    if tok in (",", ";"):
        return tok
    if re.fullmatch(r"[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?", tok):
        return float(tok)
    return re.sub(r"\\(.)", r"\1", tok)


def records(text):
    """Split a .pd file into records; each is a list of messages, each a list of tokens."""
    out, msg, msgs, tok, esc = [], [], [], "", False
    for ch in text + " ":
        if esc:
            tok += "\\" + ch
            esc = False
        elif ch == "\\":
            esc = True
        elif ch in " \t\r\n;,":
            if tok:
                msg.append(tok)
                tok = ""
            if ch == ",":
                msgs.append(msg)
                msg = []
            elif ch == ";":
                msgs.append(msg)
                out.append(msgs)
                msg, msgs = [], []
        else:
            tok += ch
    if msg or msgs:
        raise ValueError("the file ends in the middle of a record (no closing ';')")
    return out


def _unescape_body(toks):
    """Tokens inside a box: '\\,' and '\\;' are the box's own commas and semicolons."""
    return [{"\\,": ",", "\\;": ";"}.get(t, None) or _atom(t) for t in toks]


def parse(text):
    recs = records(text)
    if not recs or recs[0][0][:2] != ["#N", "canvas"]:
        raise ValueError("not a Pd patch: it must start with '#N canvas'")
    patch = Patch(canvas=[_atom(t) for t in recs[0][0][2:]])
    for msgs in recs[1:]:
        head = msgs[0]
        if head[:2] == ["#N", "canvas"]:
            raise ValueError("subpatches are not supported by this court (keep it to one canvas)")
        if head[0] != "#X":
            raise ValueError(f"unexpected record {' '.join(head[:3])!r}")
        kind = head[1]
        if kind in ("obj", "msg", "text", "floatatom", "symbolatom"):
            box = Box(len(patch.boxes), kind, int(float(head[2])), int(float(head[3])), _unescape_body(head[4:]))
            for extra in msgs[1:]:
                if extra[:1] == ["f"] and len(extra) == 2:
                    box.width = int(float(extra[1]))
                else:
                    raise ValueError(f"box {box.index}: unknown extra message {extra!r}")
            patch.boxes.append(box)
        elif kind == "connect":
            a, o, b, i = (int(t) for t in head[2:6])
            patch.wires.append((a, o, b, i))
        elif kind == "coords":
            continue
        else:
            raise ValueError(f"unsupported record '#X {kind}'")
    return patch


def load(path):
    with open(path, encoding="utf-8") as f:
        return parse(f.read())


# ---------------------------------------------------------------------------------------------
# What each object looks like from the outside: its inlets and outlets.
# ---------------------------------------------------------------------------------------------

def _arith(box):           # *~ +~ -~ /~: with an argument the right inlet takes only numbers
    return [SIG, CTL if box.args else SIG], [SIG]


SHAPES = {
    "loadbang": lambda b: ([], [CTL]),
    "trigger": lambda b: ([CTL], [CTL] * max(1, len(b.args))),
    "delay": lambda b: ([CTL, CTL], [CTL]),
    "print": lambda b: ([CTL], []),
    "osc~": lambda b: ([SIG, CTL], [SIG]),
    "noise~": lambda b: ([CTL], [SIG]),
    "lop~": lambda b: ([SIG, CTL], [SIG]),
    "vline~": lambda b: ([CTL, CTL, CTL], [SIG]),
    "line~": lambda b: ([CTL, CTL], [SIG]),
    "*~": _arith, "+~": _arith, "-~": _arith, "/~": _arith,
    "clip~": lambda b: ([SIG, CTL, CTL], [SIG]),
    "writesf~": lambda b: ([SIG] * max(1, int(b.args[0]) if b.args else 1), []),
    "dac~": lambda b: ([SIG] * max(1, len(b.args) or 2), []),
    "adc~": lambda b: ([CTL], [SIG] * max(1, len(b.args) or 2)),
    "msg": lambda b: ([CTL], [CTL]),
    "floatatom": lambda b: ([CTL], [CTL]),
    "symbolatom": lambda b: ([CTL], [CTL]),
    "text": lambda b: ([], []),
}
ALIASES = {"t": "trigger", "del": "delay"}
FORBIDDEN = {"dac~": "it would reach the speakers", "adc~": "the court does not listen in"}


def canonical(box):
    return ALIASES.get(box.name, box.name)


def shape(box):
    fn = SHAPES.get(canonical(box))
    return fn(box) if fn else None


def check(patch):
    """Every problem with the patch, as a list of sentences (empty means the court is satisfied)."""
    problems = []
    for b in patch.boxes:
        if b.kind == "obj" and shape(b) is None:
            problems.append(f"box {b.index} [{b.text()}]: no such object in this court's book")
        if canonical(b) in FORBIDDEN:
            problems.append(f"box {b.index} [{b.text()}]: not allowed: {FORBIDDEN[canonical(b)]}")
        if b.kind == "msg":
            for receiver, *rest in sends(b):
                if receiver == "pd" and rest and rest[0] in ("audio-dialog", "audio-setapi", "audio-properties"):
                    problems.append(f"box {b.index}: tries to open an audio device")
    seen = set()
    for w in patch.wires:
        a, o, z, i = w
        if w in seen:
            problems.append(f"wire {w}: connected twice")
        seen.add(w)
        if not (0 <= a < len(patch.boxes) and 0 <= z < len(patch.boxes)):
            problems.append(f"wire {w}: there is no box {a if not 0 <= a < len(patch.boxes) else z}")
            continue
        sa, sz = shape(patch.boxes[a]), shape(patch.boxes[z])
        if sa is None or sz is None:
            continue
        if not 0 <= o < len(sa[1]):
            problems.append(f"wire {w}: [{patch.boxes[a].text()}] has no outlet {o}")
            continue
        if not 0 <= i < len(sz[0]):
            problems.append(f"wire {w}: [{patch.boxes[z].text()}] has no inlet {i}")
            continue
        if sa[1][o] == SIG and sz[0][i] != SIG:
            problems.append(f"wire {w}: signal outlet of [{patch.boxes[a].text()}] into a control inlet "
                            f"of [{patch.boxes[z].text()}]")
    if signal_order(patch) is None:
        problems.append("the signal wires go round in a loop (Pd says 'DSP loop detected')")
    return problems


def signal_order(patch):
    """The boxes with signal outlets or inlets, in an order where every box comes after its sources."""
    sig = [b.index for b in patch.boxes if (s := shape(b)) and (SIG in s[0] or SIG in s[1])]
    edges = {n: set() for n in sig}
    for a, o, z, i in patch.wires:
        s = shape(patch.boxes[a]) if 0 <= a < len(patch.boxes) else None
        if s and o < len(s[1]) and s[1][o] == SIG and z in edges:
            edges[z].add(a)
    order, state = [], {}

    def visit(n):
        if state.get(n) == 1:
            return False
        if state.get(n) == 2:
            return True
        state[n] = 1
        for m in sorted(edges[n]):
            if not visit(m):
                return False
        state[n] = 2
        order.append(n)
        return True

    for n in sig:
        if not visit(n):
            return None
    return order


def sends(box):
    """The '; receiver message' parts of a message box, as lists of atoms."""
    out, cur, after = [], None, False
    for a in box.atoms:
        if a == ";":
            if cur:
                out.append(cur)
            cur, after = [], True
        elif after:
            cur.append(a)
    if cur:
        out.append(cur)
    # inside a send, a ',' separates messages to the same receiver
    result = []
    for part in out:
        recv, msgs = part[0], [[]]
        for a in part[1:]:
            if a == ",":
                msgs.append([])
            else:
                msgs[-1].append(a)
        result.extend([recv, *m] for m in msgs if m)
    return result


def main(argv):
    if len(argv) != 2:
        print(__doc__.strip().splitlines()[0])
        print("usage: python3 pdread.py PATCH.pd")
        return 2
    patch = load(argv[1])
    for b in patch.boxes:
        print(f"{b.index:3d} {b.kind:5s} {b.text()[:70]}")
    print(f"{len(patch.boxes)} boxes, {len(patch.wires)} wires")
    problems = check(patch)
    for p in problems:
        print("PROBLEM:", p)
    print("The patch is in order." if not problems else f"{len(problems)} problem(s).")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))

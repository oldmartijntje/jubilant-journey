#!/usr/bin/env python3
"""quacklint: a stdlib checker for party.dot (there is no Graphviz on Wick's machine).

    python3 quacklint.py [FILE.dot]      check a DOT file (default: party.dot)
    python3 quacklint.py --svg FILE.svg  check a drawing that Graphviz made (CI does this)

What it checks, without Graphviz:
  * strings and comments are closed, { } and [ ] balance
  * it is one digraph, and its arrows are -> (never --)
  * every statement parses (node, arrow chain, attribute, subgraph)
  * every node that an arrow touches is declared as a node of its own, once, with a label
  * the lipogram: no 'e' or 'E' in anything Graphviz would draw or show as a tooltip
    (labels of every kind, node IDs, the graph and subgraph IDs)

Everything this program prints is itself free of that letter. Gallery CCI. By Dusty.
"""

import html
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT = os.path.join(HERE, "party.dot")
KEYWORDS = {"graph", "node", "edge", "digraph", "subgraph", "strict"}
VISIBLE_ATTRS = {"label", "xlabel", "headlabel", "taillabel", "tooltip"}
CAPTION = {"label": "caption", "xlabel": "x-caption", "headlabel": "tip caption",
           "taillabel": "tail caption", "tooltip": "tooltip"}   # words for complaints (no fifth glyph)
FORBIDDEN = set("eE")


class Trouble(Exception):
    """A problem in a DOT file. Its text contains no fifth glyph."""


def mask(text):
    """Show a string with its forbidden glyphs hidden, so a complaint can quote it."""
    return "".join("_" if c in FORBIDDEN else c for c in text)


# ----------------------------------------------------------------------
# Tokens
# ----------------------------------------------------------------------

TOKEN = re.compile(r"""
    (?P<space>[ \t\r]+)
  | (?P<nl>\n)
  | (?P<comment>//[^\n]*|/\*.*?\*/)
  | (?P<hash>^\#[^\n]*)
  | (?P<string>"(?:[^"\\]|\\.)*")
  | (?P<arrow>->|--)
  | (?P<punct>[{}\[\];,=:])
  | (?P<num>-?(?:\.\d+|\d+(?:\.\d*)?))
  | (?P<id>[A-Za-z_\x80-￿][A-Za-z_0-9\x80-￿]*)
""", re.VERBOSE | re.DOTALL | re.MULTILINE)


def tokenize(text):
    """Returns [(kind, valu, row)]: kind is id, num, string, arrow or punct."""
    out, pos, row = [], 0, 1
    while pos < len(text):
        m = TOKEN.match(text, pos)
        if not m:
            c = text[pos]
            if c == '"':
                raise Trouble(f"row {row}: a string is not shut")
            if text.startswith("/*", pos):
                raise Trouble(f"row {row}: a /* ... */ block is not shut")
            if c == "<":
                raise Trouble(f"row {row}: HTML-ish captions with < > aren't for this party")
            raise Trouble(f"row {row}: stray symbol '{mask(c)}'")
        kind, valu = m.lastgroup, m.group()
        if kind == "string":
            out.append(("string", unquote(valu[1:-1]), row))
        elif kind in ("id", "num", "arrow", "punct"):
            out.append((kind, valu, row))
        row += valu.count("\n")
        pos = m.end()
    return out


def unquote(s):
    return re.sub(r'\\(["\\])', r"\1", s)


def balanced(tokens):
    stack = []
    pairs = {"}": "{", "]": "["}
    for kind, valu, row in tokens:
        if kind != "punct":
            continue
        if valu in "{[":
            stack.append((valu, row))
        elif valu in "}]":
            if not stack or stack[-1][0] != pairs[valu]:
                raise Trouble(f"row {row}: a stray {valu!r}")
            stack.pop()
    if stack:
        valu, row = stack[-1]
        raise Trouble(f"row {row}: a {valu!r} is not shut")


# ----------------------------------------------------------------------
# Parsing (a small, strict subset of DOT: what a hand-drawn diagram needs)
# ----------------------------------------------------------------------

class Diagram:
    def __init__(self):
        self.name = None
        self.nodes = {}          # id -> {attrs}, with the row it was drawn on
        self.arrows = []         # (tail, head, attrs, row)
        self.groups = []         # subgraph IDs
        self.visible = []        # (what, text, row): everything Graphviz would show


class Parser:
    def __init__(self, tokens):
        self.t = tokens
        self.i = 0
        self.d = Diagram()

    def peek(self, k=0):
        j = self.i + k
        return self.t[j] if j < len(self.t) else (None, None, self.t[-1][2] if self.t else 1)

    def take(self, kind=None, valu=None):
        tok = self.peek()
        if tok[0] is None:
            raise Trouble("it stops too soon: a '}' is missing at its finish")
        if (kind and tok[0] != kind) or (valu and tok[1] != valu):
            want = valu or kind
            raise Trouble(f"row {tok[2]}: wanted {want!r}, found '{mask(str(tok[1]))}'")
        self.i += 1
        return tok

    def ident(self):
        tok = self.peek()
        if tok[0] in ("id", "num", "string") and not (tok[0] == "id" and tok[1].lower() in KEYWORDS):
            self.i += 1
            return tok
        raise Trouble(f"row {tok[2]}: wanted a nam-, um, an ID; found '{mask(str(tok[1]))}'")

    def parse(self):
        kind, valu, row = self.peek()
        if kind == "id" and valu.lower() == "strict":
            self.i += 1
            kind, valu, row = self.peek()
        if not (kind == "id" and valu.lower() == "digraph"):
            raise Trouble(f"row {row}: only a digraph, thank you")
        self.i += 1
        if self.peek()[1] != "{":
            _, name, row = self.ident()
            self.d.name = name
            self.d.visible.append(("digraph ID", name, row))
        self.block()
        if self.peek()[0] is not None:
            raise Trouble(f"row {self.peek()[2]}: stuff found past its final '}}'")
        return self.d

    def block(self):
        self.take("punct", "{")
        while self.peek()[1] != "}":
            if self.peek()[0] is None:
                raise Trouble("it stops too soon: a '}' is missing at its finish")
            self.statement()
            if self.peek()[1] == ";":
                self.i += 1
        self.take("punct", "}")

    def attrs(self, what):
        got = {}
        while self.peek()[1] == "[":
            self.i += 1
            while self.peek()[1] != "]":
                _, key, row = self.ident()
                self.take("punct", "=")
                _, valu, _ = self.ident()
                got[key] = valu
                if key in VISIBLE_ATTRS:
                    self.d.visible.append((f"{CAPTION[key]} of {what}", valu, row))
                if self.peek()[1] in (",", ";"):
                    self.i += 1
            self.i += 1
        return got

    def statement(self):
        kind, valu, row = self.peek()
        low = valu.lower() if kind == "id" else None
        if low == "subgraph" or valu == "{":
            if low == "subgraph":
                self.i += 1
                if self.peek()[1] != "{":
                    _, name, row = self.ident()
                    self.d.groups.append(name)
                    self.d.visible.append(("group ID", name, row))
            if self.peek(0)[1] == "{" and self.after_block_is_arrow():
                raise Trouble(f"row {row}: arrows into a {{group}} can't go in this diagram")
            self.block()
            return
        if low in ("graph", "node", "edge"):
            self.i += 1
            self.attrs({"graph": "this digraph", "node": "all spots", "edge": "all arrows"}[low])
            return
        _, first, row = self.ident()
        if self.peek()[1] == "=":
            self.i += 1
            _, v, _ = self.ident()
            if first in VISIBLE_ATTRS:
                self.d.visible.append((f"{CAPTION[first]} of a group", v, row))
            return
        if self.peek()[1] == ":":
            raise Trouble(f"row {row}: ports (a:b) can't go in this diagram")
        chain = [first]
        while self.peek()[0] == "arrow":
            _, arrow, arow = self.take("arrow")
            if arrow == "--":
                raise Trouble(f"row {arow}: '--' in a digraph; try '->'")
            if self.peek()[1] in ("{",) or (self.peek()[0] == "id" and self.peek()[1].lower() == "subgraph"):
                raise Trouble(f"row {arow}: arrows into a {{group}} can't go in this diagram")
            chain.append(self.ident()[1])
        if len(chain) == 1:
            if first in self.d.nodes:
                raise Trouble(f"row {row}: '{mask(first)}' is drawn again")
            got = self.attrs(f"spot '{mask(first)}'")
            self.d.nodes[first] = dict(got, _row=row)
            self.d.visible.append(("spot ID", first, row))
        else:
            got = self.attrs("an arrow")
            for a, b in zip(chain, chain[1:]):
                self.d.arrows.append((a, b, got, row))

    def after_block_is_arrow(self):
        depth, j = 0, self.i
        while j < len(self.t):
            v = self.t[j][1]
            if v == "{":
                depth += 1
            elif v == "}":
                depth -= 1
                if depth == 0:
                    return j + 1 < len(self.t) and self.t[j + 1][0] == "arrow"
            j += 1
        return False


# ----------------------------------------------------------------------
# Checks
# ----------------------------------------------------------------------

def lint(text):
    """Returns the Diagram, or raises Trouble with an e-free complaint."""
    tokens = tokenize(text)
    if not tokens:
        raise Trouble("it is blank: no digraph at all")
    balanced(tokens)
    d = Parser(tokens).parse()
    for tail, head, _, row in d.arrows:
        for n in (tail, head):
            if n not in d.nodes:
                raise Trouble(f"row {row}: '{mask(n)}' is in an arrow but has no box of its own")
    for n, attrs in d.nodes.items():
        if not attrs.get("label"):
            raise Trouble(f"row {attrs['_row']}: '{mask(n)}' has no caption")
    for what, text_, row in d.visible:
        if FORBIDDEN & set(text_):
            raise Trouble(f"row {row}: fifth glyph found in {what}: '{mask(text_)}'")
    return d


SVG_TEXT = re.compile(r"<(text|title)\b[^>]*>(.*?)</\1>", re.DOTALL)


def lint_svg(svg):
    """Checks a drawing from Graphviz: no fifth glyph in any <text> or <title>. Returns a count."""
    found = 0
    for m in SVG_TEXT.finditer(svg):
        words = html.unescape(re.sub(r"<[^>]+>", "", m.group(2)))
        found += 1
        if FORBIDDEN & set(words):
            raise Trouble(f"in that drawing, a bit of writing holds a fifth glyph: '{mask(words)}'")
    if not found:
        raise Trouble("that drawing holds no writing at all; is it a Graphviz SVG?")
    return found


def verdict(d, path):
    nm = os.path.basename(path)
    return (f"{mask(nm)}: all good. {len(d.nodes)} spots, {len(d.arrows)} arrows, "
            f"{len(d.groups)} groups, {len(d.visible)} bits of writing, 0 fifth glyphs.\n"
            "A duck may now stop work for good. Quack.")


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv[:1] in (["-h"], ["--help"]):
        print("quacklint [PATH.dot]      look at a DOT diagram (party.dot if no path)\n"
              "quacklint --svg PATH.svg  look at a drawing from Graphviz\n"
              "Output is always without that fifth glyph.")
        return 0
    try:
        if argv[:1] == ["--svg"]:
            if len(argv) != 2:
                raise Trouble("--svg wants just a path to a drawing")
            with open(argv[1], encoding="utf-8") as fh:
                n = lint_svg(fh.read())
            print(f"{mask(os.path.basename(argv[1]))}: {n} bits of writing, 0 fifth glyphs. A good drawing.")
            return 0
        if len(argv) > 1:
            raise Trouble("just a path to a DOT diagram, or nothing at all")
        path = argv[0] if argv else DEFAULT
        with open(path, encoding="utf-8") as fh:
            d = lint(fh.read())
        print(verdict(d, path))
        return 0
    except Trouble as t:
        print(f"quacklint: {t}", file=sys.stderr)
        return 1
    except OSError as err:
        print(f"quacklint: cannot load that path ({mask(err.strerror or 'trouble')})", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())

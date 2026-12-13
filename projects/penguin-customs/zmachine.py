#!/usr/bin/env python3
"""A small Z-machine (version 3) interpreter, enough to play Penguin Point Customs.

It knows the instructions a hand-assembled story uses and refuses the rest by
name, so a bigger story file fails loudly instead of quietly misbehaving. It
reads the story's own header, dictionary and object table: nothing here knows
about penguins.

    python3 zmachine.py dist/penguin-customs.z3                 # play
    python3 zmachine.py dist/penguin-customs.z3 --walk walk.txt # play a walkthrough
    python3 zmachine.py dist/penguin-customs.z3 --verify        # check the checksum

For the real thing, open the .z3 in Frotz, Lectrote, Gargoyle or Parchment.
"""
import argparse
import sys
import textwrap

A0 = "abcdefghijklmnopqrstuvwxyz"
A1 = A0.upper()
A2 = " \n0123456789.,!?_#'\"/\\-:()"  # index 0 is the escape, index 1 newline (z-chars 6, 7, ...)


class Quit(Exception):
    pass


class ZMachine:
    def __init__(self, story, read_line, write, status=None):
        self.mem = bytearray(story)
        if self.mem[0] != 3:
            raise ValueError(f"this is a version {self.mem[0]} story; only version 3 is spoken here")
        self.read_line, self.write, self.status = read_line, write, status
        self.pc = self.word(6)
        self.stack = []
        self.globals = self.word(0x0C)
        self.dictionary = self.word(0x08)
        self.objects = self.word(0x0A)
        self.abbrevs = self.word(0x18)
        self.static = self.word(0x0E)

    # ---- memory ----
    def word(self, a):
        return (self.mem[a] << 8) | self.mem[a + 1]

    def set_word(self, a, v):
        if a + 1 >= self.static:
            raise RuntimeError(f"write to static memory at {a:#x}")
        self.mem[a:a + 2] = (v & 0xFFFF).to_bytes(2, "big")

    def set_byte(self, a, v):
        if a >= self.static:
            raise RuntimeError(f"write to static memory at {a:#x}")
        self.mem[a] = v & 0xFF

    def var(self, n):
        if n == 0:
            return self.stack.pop()
        if n < 16:
            raise RuntimeError("local variables outside a routine")
        return self.word(self.globals + 2 * (n - 16))

    def set_var(self, n, v):
        if n == 0:
            self.stack.append(v & 0xFFFF)
        elif n < 16:
            raise RuntimeError("local variables outside a routine")
        else:
            self.set_word(self.globals + 2 * (n - 16), v)

    # ---- text ----
    def decode(self, a, abbrev_ok=True):
        """Decode a Z-string at byte address a; returns (text, address after it)."""
        zs = []
        while True:
            w = self.word(a)
            a += 2
            zs += [(w >> 10) & 31, (w >> 5) & 31, w & 31]
            if w & 0x8000:
                break
        out, alpha, i = [], 0, 0
        while i < len(zs):
            z = zs[i]
            if z == 0:
                out.append(" ")
            elif z in (1, 2, 3):
                if not abbrev_ok or i + 1 >= len(zs):
                    raise RuntimeError("bad abbreviation")
                entry = self.word(self.abbrevs + 2 * (32 * (z - 1) + zs[i + 1]))
                out.append(self.decode(entry * 2, abbrev_ok=False)[0])
                i += 1
            elif z in (4, 5):
                alpha = z - 3
                i += 1
                continue
            elif alpha == 2 and z == 6:
                hi, lo = zs[i + 1:i + 3] if i + 2 < len(zs) else (0, 0)
                out.append(chr((hi << 5) | lo))
                i += 2
            else:
                out.append((A0, A1, A2)[alpha][z - 6])
            alpha = 0
            i += 1
        return "".join(out), a

    def encode_word(self, word):
        zs = []
        for ch in word:
            if ch in A0:
                zs.append(6 + A0.index(ch))
            elif ch in A2[1:]:
                zs += [5, 6 + A2.index(ch)]
            else:
                zs += [5, 6, ord(ch) >> 5, ord(ch) & 31]
        zs = (zs + [5] * 6)[:6]
        w1 = (zs[0] << 10) | (zs[1] << 5) | zs[2]
        w2 = (zs[3] << 10) | (zs[4] << 5) | zs[5] | 0x8000
        return w1.to_bytes(2, "big") + w2.to_bytes(2, "big")

    # ---- input ----
    def object_name(self, n):
        props = self.word(self.objects + 62 + 9 * (n - 1) + 7)
        return self.decode(props + 1)[0] if self.mem[props] else ""

    def sread(self, text_buf, parse_buf):
        if self.status:
            self.status(self.object_name(self.var(16)), self.var(17), self.var(18))
        line = self.read_line()
        if line is None:
            raise Quit()
        line = line.lower()[: max(self.mem[text_buf] - 1, 0)]
        for i, ch in enumerate(line):
            self.set_byte(text_buf + 1 + i, ord(ch))
        self.set_byte(text_buf + 1 + len(line), 0)
        d = self.dictionary
        seps = set(self.mem[d + 1:d + 1 + self.mem[d]].decode("latin-1"))
        e = d + 1 + self.mem[d]
        size, count = self.mem[e], self.word(e + 1)
        entries = {bytes(self.mem[e + 3 + k * size:e + 3 + k * size + 4]): e + 3 + k * size for k in range(count)}
        words, start = [], None
        for i, ch in enumerate(line + " "):
            if ch == " " or ch in seps:
                if start is not None:
                    words.append((start, line[start:i]))
                    start = None
                if ch in seps:
                    words.append((i, ch))
            elif start is None:
                start = i
        words = words[: self.mem[parse_buf]]
        self.set_byte(parse_buf + 1, len(words))
        for k, (pos, w) in enumerate(words):
            p = parse_buf + 2 + 4 * k
            self.set_word(p, entries.get(self.encode_word(w), 0))
            self.set_byte(p + 2, len(w))
            self.set_byte(p + 3, pos + 1)

    # ---- the loop ----
    def operand(self, kind):
        if kind == 0:
            v = self.word(self.pc)
            self.pc += 2
            return v
        v = self.mem[self.pc]
        self.pc += 1
        return v if kind == 1 else self.var(v)

    def branch(self, cond):
        b = self.mem[self.pc]
        self.pc += 1
        if b & 0x40:
            off = b & 0x3F
        else:
            off = ((b & 0x3F) << 8) | self.mem[self.pc]
            self.pc += 1
            if off & 0x2000:
                off -= 0x4000
        if bool(b & 0x80) == cond:
            if off in (0, 1):
                raise RuntimeError("return from a routine outside a routine")
            self.pc += off - 2

    def step(self):
        at = self.pc
        op = self.mem[self.pc]
        self.pc += 1
        if op < 0x80:                                  # long form 2OP
            kinds = [1 if op & 0x40 == 0 else 2, 1 if op & 0x20 == 0 else 2]
            ops = [self.operand(k) for k in kinds]
            name = ("2", op & 0x1F)
        elif op < 0xC0:                                # short form
            t = (op >> 4) & 3
            ops = [] if t == 3 else [self.operand(t)]
            name = ("0" if t == 3 else "1", op & 0x0F)
        else:                                          # variable form
            types = self.mem[self.pc]
            self.pc += 1
            ops = []
            for i in range(4):
                t = (types >> (6 - 2 * i)) & 3
                if t == 3:
                    break
                ops.append(self.operand(t))
            name = ("2" if op < 0xE0 else "V", op & 0x1F)
        s16 = lambda v: v - 0x10000 if v & 0x8000 else v
        kind, n = name
        if (kind, n) == ("2", 0x01):        # je
            self.branch(ops[0] in ops[1:])
        elif (kind, n) == ("2", 0x0D):      # store
            self.set_var(ops[0], ops[1])
        elif (kind, n) == ("2", 0x0F):      # loadw
            self.set_var(self.mem[self.pc], self.word(ops[0] + 2 * ops[1]))
            self.pc += 1
        elif (kind, n) == ("2", 0x10):      # loadb
            self.set_var(self.mem[self.pc], self.mem[ops[0] + ops[1]])
            self.pc += 1
        elif (kind, n) == ("2", 0x14):      # add
            self.set_var(self.mem[self.pc], s16(ops[0]) + s16(ops[1]))
            self.pc += 1
        elif (kind, n) == ("1", 0x05):      # inc
            self.set_var(ops[0], self.var(ops[0]) + 1)
        elif (kind, n) == ("1", 0x0C):      # jump
            self.pc += s16(ops[0]) - 2
        elif (kind, n) == ("0", 0x02):      # print
            text, self.pc = self.decode(self.pc)
            self.write(text)
        elif (kind, n) == ("0", 0x0B):      # new_line
            self.write("\n")
        elif (kind, n) == ("0", 0x0A):      # quit
            raise Quit()
        elif (kind, n) == ("V", 0x01):      # storew
            self.set_word(ops[0] + 2 * ops[1], ops[2])
        elif (kind, n) == ("V", 0x02):      # storeb
            self.set_byte(ops[0] + ops[1], ops[2])
        elif (kind, n) == ("V", 0x04):      # sread
            self.sread(ops[0], ops[1])
        else:
            raise RuntimeError(f"opcode {kind}OP:{n:#x} at {at:#x} is not spoken here")

    def run(self, limit=1_000_000):
        try:
            for _ in range(limit):
                self.step()
            raise RuntimeError("the story ran for a million steps without asking anything")
        except Quit:
            return


def verify(story):
    length = ((story[0x1A] << 8) | story[0x1B]) * 2
    return (sum(story[0x40:length]) & 0xFFFF) == ((story[0x1C] << 8) | story[0x1D])


def play(story, commands=None, echo=True):
    """Run the story. With commands, feed them and return the transcript."""
    out = []
    feed = iter(commands) if commands is not None else None

    def read_line():
        if feed is None:
            sys.stdout.write("".join(out)); sys.stdout.flush(); out.clear()
            try:
                return input()
            except EOFError:
                return None
        line = next(feed, None)
        if line is not None and echo:
            out.append(line + "\n")
        return line

    ZMachine(story, read_line, out.append).run()
    return "".join(out)


def wrap(text, width=78):
    return "\n".join(textwrap.fill(p, width) if p else "" for p in text.split("\n"))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("story")
    ap.add_argument("--walk", help="a file of commands, one per line")
    ap.add_argument("--verify", action="store_true")
    args = ap.parse_args()
    story = open(args.story, "rb").read()
    if args.verify:
        ok = verify(story)
        print("checksum ok" if ok else "checksum WRONG")
        return 0 if ok else 1
    if args.walk:
        cmds = [l.rstrip("\n") for l in open(args.walk, encoding="utf-8") if l.strip() and not l.startswith("#")]
        print(wrap(play(story, cmds)), end="")
        return 0

    def say(text):
        sys.stdout.write(wrap(text) if "\n" in text or len(text) > 78 else text)
        sys.stdout.flush()

    try:
        ZMachine(story, lambda: _input(), say).run()
    except KeyboardInterrupt:
        print()
    return 0


def _input():
    try:
        return input()
    except EOFError:
        return None


if __name__ == "__main__":
    sys.exit(main())

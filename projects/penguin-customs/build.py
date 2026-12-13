#!/usr/bin/env python3
"""Penguin Point Customs: a Z-machine version 3 story file, assembled by hand.

There is no Inform compiler here, so this script is the compiler: it lays out a
real .z3 file byte by byte (header, abbreviations, object table, globals,
dictionary, then the code) and assembles the game's Z-code from a little rule
table. Any Z-machine interpreter can play the result (Frotz, Lectrote,
Gargoyle, Parchment). zmachine.py is a small interpreter that plays it here.

    python3 build.py            # writes dist/penguin-customs.z3
    python3 build.py --check    # exits 1 if the committed story file is stale

The dice's twist: the first and the last line of every playthrough are the
same line.
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "dist" / "penguin-customs.z3"
SERIAL = b"261213"
RELEASE = 1
LINE = "Nothing to declare."  # the first line, and the last

# ---------------------------------------------------------------- text ----

A0 = "abcdefghijklmnopqrstuvwxyz"
A2 = "\n0123456789.,!?_#'\"/\\-:()"  # z-chars 7..31 of alphabet A2 (6 is the escape)


def zchars(text):
    out = []
    for ch in text:
        if ch == " ":
            out.append(0)
        elif ch in A0:
            out.append(6 + A0.index(ch))
        elif ch.lower() in A0 and ch.isupper():
            out += [4, 6 + A0.index(ch.lower())]
        elif ch in A2:
            out += [5, 7 + A2.index(ch)]
        else:
            z = ord(ch)
            if not 32 <= z <= 126:
                raise ValueError(f"no ZSCII for {ch!r}")
            out += [5, 6, z >> 5, z & 31]
    return out


def pack(zs):
    zs = list(zs) or [5, 5, 5]
    while len(zs) % 3:
        zs.append(5)
    words = [(zs[i] << 10) | (zs[i + 1] << 5) | zs[i + 2] for i in range(0, len(zs), 3)]
    words[-1] |= 0x8000
    return b"".join(w.to_bytes(2, "big") for w in words)


def zstring(text):
    return pack(zchars(text))


def dict_key(word):
    """Version 3 dictionary words: six z-characters, padded with 5s, in four bytes."""
    zs = zchars(word.lower())[:6]
    zs += [5] * (6 - len(zs))
    return pack(zs)

# ------------------------------------------------------------ assembler ----


class Var:
    def __init__(self, n):
        self.n = n


SP = Var(0)


class Label:
    def __init__(self, name=""):
        self.name = name


class Asm:
    def __init__(self):
        self.code = bytearray()
        self.at = {}
        self.fix = []  # (position, label, kind, on_true)

    def here(self, label):
        self.at[label] = len(self.code)

    @staticmethod
    def kind(o):
        if isinstance(o, Var):
            return 2, bytes([o.n])
        if 0 <= o <= 255:
            return 1, bytes([o])
        return 0, (o & 0xFFFF).to_bytes(2, "big")

    def var_form(self, first, operands):
        types, data = 0, b""
        for i in range(4):
            if i < len(operands):
                t, d = self.kind(operands[i])
                data += d
            else:
                t = 3
            types |= t << (6 - 2 * i)
        self.code += bytes([first, types]) + data

    def op2(self, n, *ops):          # 2OP in variable form (always legal)
        self.var_form(0xC0 | n, ops)

    def opv(self, n, *ops):          # a true VAR opcode
        self.var_form(0xE0 | n, ops)

    def op1(self, n, o):
        t, d = self.kind(o)
        self.code += bytes([0x80 | (t << 4) | n]) + d

    def op0(self, n):
        self.code += bytes([0xB0 | n])

    def branch(self, label, on_true):
        self.fix.append((len(self.code), label, "branch", on_true))
        self.code += b"\0\0"

    # the handful of instructions the game needs
    def je(self, a, bs, label, on_true=True):
        assert 1 <= len(bs) <= 3
        self.op2(0x01, a, *bs)
        self.branch(label, on_true)

    def loadw(self, arr, i, store):
        self.op2(0x0F, arr, i)
        self.code.append(store)

    def store(self, var, value):
        self.op2(0x0D, var, value)

    def add(self, a, b, store):
        self.op2(0x14, a, b)
        self.code.append(store)

    def inc(self, var):
        self.op1(0x05, var)

    def storew(self, arr, i, v):
        self.opv(0x01, arr, i, v)

    def sread(self, text, parse):
        self.opv(0x04, text, parse)

    def jump(self, label):
        self.code.append(0x8C)  # 1OP jump, large constant
        self.fix.append((len(self.code), label, "jump", None))
        self.code += b"\0\0"

    def print(self, text):
        self.op0(0x02)
        self.code += zstring(text)

    def new_line(self):
        self.op0(0x0B)

    def quit(self):
        self.op0(0x0A)

    def link(self):
        for pos, label, kind, on_true in self.fix:
            target = self.at[label]
            if kind == "branch":
                off = target - (pos + 2) + 2
                assert -8192 <= off < 8192, "branch too far"
                off &= 0x3FFF
                self.code[pos] = (0x80 if on_true else 0) | (off >> 8)
                self.code[pos + 1] = off & 0xFF
            else:
                off = target - (pos + 2) + 2
                self.code[pos:pos + 2] = (off & 0xFFFF).to_bytes(2, "big")
        return bytes(self.code)

# ------------------------------------------------------------ the game ----

# Words. The first of each group is the one the code compares against;
# v3 only reads six letters, so "suitcase" and "suitca" are the same word.
WORDS = {
    "look": ["look", "l"], "examine": ["examine", "x", "read", "check", "inspect", "smell"],
    "open": ["open", "unzip", "unpack"], "search": ["search"],
    "ask": ["ask", "talk", "question"], "about": ["about", "to"], "the": ["the", "a", "your", "her", "my"],
    "take": ["take", "confiscate", "seize", "get"], "weigh": ["weigh"],
    "stamp": ["stamp", "clear", "approve"], "wave": ["wave", "let", "allow"],
    "help": ["help", "hint", "hints"], "inventory": ["inventory", "i"], "declare": ["declare", "declaration"],
    "quit": ["quit", "q", "close"], "xyzzy": ["xyzzy"], "hello": ["hello", "hi"],
    "penguin": ["penguin", "wilhelmina", "rockhopper", "herself", "she"], "suitcase": ["suitcase", "case", "luggage", "fridge", "bag"],
    "form": ["form", "paperwork"], "passport": ["passport"],
    "fish": ["fish", "lunch", "herring"], "pebble": ["pebble", "stone", "rock"], "egg": ["egg", "hat"],
    "snow": ["snow"], "herbert": ["herbert", "bowtie", "tie"], "seal": ["seal"], "desk": ["desk", "sign", "ink", "pad"],
}
# "declare" and "declaration" are both "declar" to a v3 game: one dictionary entry each six letters.
KEYS = sorted({dict_key(w) for group in WORDS.values() for w in group})
_owner = {}
for _k, _group in WORDS.items():
    for _w in _group:
        assert _owner.setdefault(dict_key(_w), _k) == _k, f"{_w!r} shares six letters with another group's word"
ALL_WORDS = KEYS

# globals: G0 location, G1 score, G2 moves; then the game's own
G_VERB, G_NOUN, G_OPEN, G_FISH, G_PEBBLE, G_EGG, G_SNOW, G_ASKED, G_T = (Var(0x10 + i) for i in range(3, 12))
G_SCORE, G_MOVES = Var(0x11), Var(0x12)

WELCOME = (
    "The penguin says it again, more firmly, and slides a customs form across your desk with one flipper. "
    "It has been filled in very neatly. Under ITEMS TO DECLARE it says: nothing. Under PURPOSE OF VISIT it says: personal. "
    "The suitcase beside her is the size of a fridge, and it is humming.\n\n"
    "PENGUIN POINT CUSTOMS\nAn Interactive Declaration\n"
    f"Release {RELEASE} / Serial number {SERIAL.decode()} / a hand-assembled Z-machine story file by Wick\n\n"
)
ROOM = (
    "Customs Desk, Penguin Point\n"
    "A small desk at the edge of the ice, with a rubber stamp, an ink pad shaped like a fish, and a sign: "
    "ALL ARRIVALS MUST DECLARE. The queue behind the penguin is one seal, asleep. "
    "Wilhelmina Flapsworth, a rockhopper, waits with her suitcase."
)
TRY = "\n\n(Try LOOK, READ FORM, OPEN SUITCASE, ASK ABOUT something, STAMP PASSPORT. HELP if you are stuck.)\n"


def score_line(extra):
    return f"[End of shift. You found {{score}} of 4 things in the suitcase{extra}.]\n\n"


ENDINGS = {
    "love": (
        "You pick up the stamp. You look at the form. Under ITEMS TO DECLARE, where she wrote nothing, you write nothing too, "
        "and you stamp it CLEARED with the fish-shaped ink pad.\n\n"
        "Wilhelmina waddles through the barrier. Herbert stands up straight and fixes his bow tie. She puts the pebble down "
        "in front of him, carefully, the way you put down the last of something.\n\n"
        "He looks at it for a long time. Then he picks it up, and nods, and the seal in the queue wakes up just long enough to clap. "
        "The egg, at last, stops humming.\n\n"
        "You file the form. Some things cross every border and weigh nothing at all. There is no box for them, and no tax, "
        "so you write the only thing that fits:",
        ", and Herbert said yes"),
    "plain": (
        "You stamp it. CLEARED. Wilhelmina waddles through the barrier with her fridge of snow, and on the far side a small "
        "penguin in a bow tie stands up very straight. You never find out what the pebble was for. "
        "(Something tells you there was a question you did not ask.)\n\n"
        "You file the form. Under ITEMS TO DECLARE it says, in neat flipper writing:",
        ""),
    "closed": (
        "You put up the CLOSED sign. Wilhelmina waits politely all night, because the sign is facing the wrong way. "
        "In the morning the form is still on the desk, and it still says:",
        ""),
}

# Rules, tried in order: (verbs or None, nouns or None, {global: value} conditions, text, effects, ending)
#   effects: list of (global, value) to set; "score" adds one to the score.
ITEMS = ["fish", "egg", "pebble", "snow"]
RULES = [
    (["quit"], None, {}, None, [], "closed"),
    (["stamp", "wave"], None, {G_OPEN: 0},
     "Procedure first. ALL ARRIVALS MUST DECLARE, and you have not even looked in the humming suitcase.", [], None),
    (["stamp", "wave"], None, {G_ASKED: 1}, None, [], "love"),
    (["stamp", "wave"], None, {}, None, [], "plain"),
    (["help"], None, {G_OPEN: 0}, "The suitcase is humming. A good customs officer would OPEN SUITCASE.", [], None),
    (["help"], None, {G_ASKED: 0},
     "Everything in the suitcase has a story. ASK ABOUT each thing. One of them matters more than the others. "
     "When you are ready, STAMP PASSPORT.", [], None),
    (["help"], None, {}, "You know everything a customs officer needs to know. STAMP PASSPORT.", [], None),
    (["look"], None, {G_OPEN: 0}, ROOM, [], None),
    (["look"], None, {}, ROOM + " The suitcase is open: a fish, a pebble, an egg and a lot of snow.", [], None),
    (["inventory"], None, {}, "You have a rubber stamp, an ink pad shaped like a fish, and a strong sense of procedure.", [], None),
    (["xyzzy"], None, {}, "A hollow voice says \"fish\".", [], None),
    (["hello"], None, {}, "\"Hello,\" says Wilhelmina. \"I have nothing to declare.\"", [], None),
    (["declare"], None, {},
     "\"Do you have anything to declare?\" you ask. She looks at you as if you had asked whether ice is cold.", [], None),
    (["weigh"], None, {}, "You heave the suitcase onto the scale. The needle goes all the way round and points at a little drawing of a fridge.", [], None),
    (["take"], ["pebble"], {G_OPEN: 1},
     "Your hand hovers over the pebble. Nobody at Penguin Point has ever confiscated a pebble and slept again afterwards. You leave it.", [], None),
    (["take"], ["fish"], {G_OPEN: 1}, "There are rules about fish, and the rules say lunch is lunch. You leave it.", [], None),
    (["take"], ["egg"], {G_OPEN: 1}, "The egg hums a warning, a little higher. You leave it.", [], None),
    (["take"], None, {}, "You are a customs officer, not a thief. Mostly you are a customs officer.", [], None),
    # the suitcase
    (["open", "search"], None, {G_OPEN: 0},
     "You unzip the suitcase. It is packed with snow, carefully, like a nest. In the snow: a fish, a pebble, and an egg. "
     "The humming is coming from the egg.", [(G_OPEN, 1)], None),
    (["open", "search"], None, {}, "It is already open. It is still humming. (That is the egg.)", [], None),
    (None, ["suitcase"], {G_OPEN: 0}, "A suitcase the size of a fridge. It hums. It is closed, for now.", [], None),
    (None, ["suitcase"], {}, "Snow, a fish, a pebble, and an egg. The egg is humming.", [], None),
    # what is inside
    (None, ITEMS, {G_OPEN: 0}, "The suitcase is closed. Whatever you are thinking of is in there, probably, humming.", [], None),
    (None, ["fish"], {G_FISH: 0}, "\"That is lunch,\" says Wilhelmina. \"Lunch is not an item. Lunch is a plan.\"", [(G_FISH, 1), "score"], None),
    (None, ["fish"], {}, "It is still lunch.", [], None),
    (None, ["egg"], {G_EGG: 0},
     "\"It is not mine,\" she says quickly. \"I am minding it for a friend. It is a hat.\" The egg hums. It is not a hat.",
     [(G_EGG, 1), "score"], None),
    (None, ["egg"], {}, "It hums, quite happily, like a hat would not.", [], None),
    (None, ["snow"], {G_SNOW: 0},
     "\"Sentimental,\" she says. \"It is from home. All of it is from home. That is the problem with snow: you cannot take a little bit.\"",
     [(G_SNOW, 1), "score"], None),
    (None, ["snow"], {}, "A suitcase's worth of home.", [], None),
    (None, ["pebble"], {G_PEBBLE: 0},
     "She goes very still. \"That is not for anything.\" Then, quieter: \"It is for Herbert. He is on the other side of the barrier. "
     "Rockhoppers give a pebble when they ask. I have been choosing it for eleven years.\" You look past her. On the far side of the "
     "barrier, a small penguin in a bow tie is pretending not to watch.", [(G_PEBBLE, 1), (G_ASKED, 1), "score"], None),
    (None, ["pebble"], {}, "Grey, with a bit of more grey. Eleven years of choosing.", [], None),
    (None, ["herbert"], {G_ASKED: 1}, "\"He likes grey ones,\" she says, and does not look round, very deliberately.", [], None),
    (None, ["herbert"], {}, "Who?", [], None),
    (None, ["penguin"], {},
     "Wilhelmina Flapsworth, rockhopper, of the Outer Rocks. She has a yellow eyebrow on each side and is wearing a scarf she knitted "
     "on the boat. She is standing as still as a penguin can, which is not very.", [], None),
    (None, ["form"], {},
     "ITEMS TO DECLARE: nothing. PURPOSE OF VISIT: personal. LENGTH OF STAY: for ever, hopefully. Signed with a footprint.", [], None),
    (None, ["passport"], {}, "A small blue passport. The photo is of a penguin trying very hard not to blink.", [], None),
    (None, ["seal"], {}, "The seal is asleep. It has been in the queue since Tuesday and seems content.", [], None),
    (None, ["desk"], {}, "ALL ARRIVALS MUST DECLARE. The ink pad is shaped like a fish. It was a gift.", [], None),
    (["ask"], None, {}, "\"Ask me about anything,\" says Wilhelmina. \"I have nothing to declare.\"", [], None),
    (["examine"], None, {}, "Examine what? (The penguin, the form, the suitcase...)", [], None),
]
DEFAULT = "Wilhelmina tilts her head. The seal snores. (Try HELP.)"


def build():
    # ---- memory layout ----
    mem = bytearray(0x40)                       # header, filled in last
    abbrev = len(mem)
    mem += b"\0" * (96 * 2)                     # 96 abbreviation word-addresses (none used)
    objects = len(mem)
    mem += b"\0" * (31 * 2)                     # default property values
    obj1 = len(mem)
    mem += b"\0" * 9                            # object 1: the Customs Desk (for the status line)
    props = len(mem)
    name = zstring("Customs Desk, Penguin Point")
    mem += bytes([len(name) // 2]) + name + b"\0"
    mem[obj1 + 7:obj1 + 9] = props.to_bytes(2, "big")
    globals_ = len(mem)
    mem += b"\0" * (240 * 2)
    mem[globals_:globals_ + 2] = (1).to_bytes(2, "big")  # G0 = the location object
    text_buf = len(mem)
    mem += bytes([78]) + b"\0" * 79             # v3: byte 0 is the most letters, minus one
    parse_buf = len(mem)
    mem += bytes([10]) + b"\0" * 41             # up to ten words
    static = len(mem)
    dictionary = len(mem)
    seps = b".,\""
    mem += bytes([len(seps)]) + seps + bytes([7]) + len(ALL_WORDS).to_bytes(2, "big")
    addr = {}
    for key in KEYS:
        addr[key] = len(mem)
        mem += key + b"\0\0\0"
    while len(mem) % 2:
        mem.append(0)
    high = len(mem)

    word = {key: list(dict.fromkeys(addr[dict_key(w)] for w in group)) for key, group in WORDS.items()}

    # ---- the code ----
    a = Asm()
    L = Label
    loop, dispatch = L("loop"), L("dispatch")
    a.print(LINE + "\n\n" + WELCOME + ROOM + TRY)

    a.here(loop)
    a.new_line()
    a.print(">")
    for i in (1, 3, 5, 7):
        a.storew(parse_buf, i, 0)
    a.sread(text_buf, parse_buf)
    a.inc(G_MOVES.n)
    a.loadw(parse_buf, 1, G_VERB.n)
    a.loadw(parse_buf, 3, G_NOUN.n)
    # The noun is the first real word after "about", or else the first real word
    # ("ask wilhelmina about the pebble" is about the pebble; "x the egg" is the egg).
    fillers = word["the"]
    a.store(G_NOUN.n, 0)
    for idx in (3, 5, 7, 9):
        nxt, not_about = L(), L()
        a.loadw(parse_buf, idx, G_T.n)
        a.je(G_T, [0], nxt)
        a.je(G_T, word["about"][:3], not_about, on_true=False)
        a.store(G_NOUN.n, 0)
        a.jump(nxt)
        a.here(not_about)
        for i in range(0, len(fillers), 3):
            a.je(G_T, fillers[i:i + 3], nxt)
        a.je(G_NOUN, [0], nxt, on_true=False)
        a.store(G_NOUN.n, G_T)
        a.here(nxt)
    # a single word ("pebble", "help") is its own noun
    has_noun = L()
    a.je(G_NOUN, [0], has_noun, on_true=False)
    a.store(G_NOUN.n, G_VERB)
    a.here(has_noun)
    a.jump(dispatch)

    a.here(dispatch)

    def require(var, keys, fail):
        """Fall through when var is one of the words in keys, else jump to fail."""
        values = [v for k in keys for v in word[k]]
        ok = L()
        for i in range(0, len(values), 3):
            a.je(var, values[i:i + 3], ok, on_true=True)
        a.jump(fail)
        a.here(ok)

    for verbs, nouns, cond, text, effects, ending in RULES:
        nxt = L()
        if verbs:
            require(G_VERB, verbs, nxt)
        if nouns:
            require(G_NOUN, nouns, nxt)
        for var, value in cond.items():
            a.je(var, [value], nxt, on_true=False)
        for e in effects:
            if e == "score":
                a.add(G_SCORE, 1, G_SCORE.n)
            else:
                a.store(e[0].n, e[1])
        if ending:
            emit_ending(a, ending)
        else:
            a.print(text + "\n")
            a.jump(loop)
        a.here(nxt)
    a.print(DEFAULT + "\n")
    a.jump(loop)

    code = a.link()
    initial_pc = high
    mem += code
    while len(mem) % 2:
        mem.append(0)

    # ---- the header ----
    mem[0] = 3
    mem[2:4] = RELEASE.to_bytes(2, "big")
    mem[4:6] = high.to_bytes(2, "big")
    mem[6:8] = initial_pc.to_bytes(2, "big")
    mem[8:10] = dictionary.to_bytes(2, "big")
    mem[0x0A:0x0C] = objects.to_bytes(2, "big")
    mem[0x0C:0x0E] = globals_.to_bytes(2, "big")
    mem[0x0E:0x10] = static.to_bytes(2, "big")
    mem[0x12:0x18] = SERIAL
    mem[0x18:0x1A] = abbrev.to_bytes(2, "big")
    mem[0x1A:0x1C] = (len(mem) // 2).to_bytes(2, "big")
    mem[0x1C:0x1E] = (sum(mem[0x40:]) & 0xFFFF).to_bytes(2, "big")
    return bytes(mem)


def emit_ending(a, ending):
    text, extra = ENDINGS[ending]
    # the score, printed as a digit: one je per possible score
    a.print(score_line(extra).split("{score}")[0])
    done = Label()
    for n in range(5):
        skip = Label()
        a.je(G_SCORE, [n], skip, on_true=False)
        a.print(str(n))
        a.jump(done)
        a.here(skip)
    a.here(done)
    a.print(score_line(extra).split("{score}")[1] + text + "\n\n" + LINE + "\n")
    a.quit()


def main():
    story = build()
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_bytes() != story:
            print("dist/penguin-customs.z3 is stale: run python3 build.py")
            return 1
        print(f"dist/penguin-customs.z3 is up to date ({len(story)} bytes)")
        return 0
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_bytes(story)
    print(f"wrote {OUT.relative_to(HERE)} ({len(story)} bytes, {len(ALL_WORDS)} words in the dictionary)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""The BBS Art Scene viewer: shows .ans files the way a 1990s terminal would.

    python3 view.py porch-lamp.ans               # in colour, on a real terminal
    python3 view.py porch-lamp.ans --plain       # characters only (NO_COLOR does this too)
    python3 view.py porch-lamp.ans --sauce       # the SAUCE record: title, author, group...
    python3 view.py porch-bbs.ans --baud 2400    # the authentic modem crawl (Ctrl-C stops it)
    python3 view.py --sample                     # every piece, instantly, for the Basement

Standard library only. It decodes CP437 into Unicode, runs the ANSI escapes into an
80-column screen buffer and prints the buffer. It never makes a sound (no BEL, ever:
0x07 is drawn as the little dot it is in CP437).
"""
import os
import signal
import struct
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
WIDTH = 80
PIECES = ["porch-lamp.ans", "moth-crew.ans", "porch-bbs.ans"]

# --- CP437 -------------------------------------------------------------------------------
# 0x00-0x1F and 0x7F are drawn as the IBM PC's glyphs (smileys, card suits, arrows, the house).
_LOW = (" ☺☻♥♦♣♠•◘○◙♂♀♪♫☼►◄↕‼¶§▬↨↑↓→←∟↔▲▼")
_HIGH = ("ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒ"
         "áíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐"
         "└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀"
         "αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0")
CP437 = tuple(_LOW) + tuple(chr(c) for c in range(0x20, 0x7F)) + ("⌂",) + tuple(_HIGH)
assert len(CP437) == 256
_ENCODE = {ch: i for i, ch in enumerate(CP437)}


def decode_cp437(data):
    """Bytes to Unicode, every byte a glyph (the controls too)."""
    return "".join(CP437[b] for b in data)


def encode_cp437(text):
    """Unicode to CP437 bytes. Plain \\n, \\r and ESC stay themselves."""
    out = bytearray()
    for ch in text:
        if ch in "\r\n\x1b\x1a":
            out.append(ord(ch))
        else:
            out.append(_ENCODE[ch])
    return bytes(out)


# --- SAUCE -------------------------------------------------------------------------------
# The 128-byte trailer: "SAUCE" "00" title(35) author(20) group(20) date(8) filesize(u32)
# datatype filetype tinfo1..4(u16 each) comments tflags tinfos(22), little-endian.
SAUCE_FMT = "<5s2s35s20s20s8sIBBHHHHBB22s"
assert struct.calcsize(SAUCE_FMT) == 128
ICE_COLOURS = 0x01


def _field(text, n):
    raw = encode_cp437(text)
    if len(raw) > n:
        raise ValueError("%r is longer than %d bytes" % (text, n))
    return raw.ljust(n, b" ")


def build_sauce(title, author, group, date, filesize, lines, width=WIDTH,
                ice=True, font="IBM VGA", comments=()):
    """The EOF byte, an optional COMNT block and the SAUCE record, ready to append."""
    out = bytearray(b"\x1a")
    if comments:
        out += b"COMNT" + b"".join(_field(c, 64) for c in comments)
    out += struct.pack(SAUCE_FMT, b"SAUCE", b"00", _field(title, 35), _field(author, 20),
                       _field(group, 20), date.encode("ascii"), filesize, 1, 1,
                       width, lines, 0, 0, len(comments),
                       (ICE_COLOURS if ice else 0) | 0x02,  # 0x02: 8-pixel letter spacing
                       font.encode("ascii").ljust(22, b"\0"))
    return bytes(out)


def parse_sauce(data):
    """Returns (art_bytes, sauce_dict or None)."""
    if len(data) < 128 or data[-128:-123] != b"SAUCE":
        end = data.find(b"\x1a")
        return (data if end < 0 else data[:end]), None
    f = struct.unpack(SAUCE_FMT, data[-128:])
    txt = lambda b: decode_cp437(b).rstrip(" \0")
    n = f[13]
    comments, cut = [], len(data) - 128
    if n:
        start = cut - 5 - 64 * n
        if start >= 0 and data[start:start + 5] == b"COMNT":
            block = data[start + 5:cut]
            comments = [txt(block[i * 64:(i + 1) * 64]) for i in range(n)]
            cut = start
    art = data[:f[6]] if f[6] and f[6] <= cut else data[:cut]
    if art.endswith(b"\x1a"):
        art = art[:-1]
    sauce = {"version": f[1].decode("ascii", "replace"), "title": txt(f[2]), "author": txt(f[3]),
             "group": txt(f[4]), "date": f[5].decode("ascii", "replace"), "filesize": f[6],
             "datatype": f[7], "filetype": f[8], "width": f[9], "lines": f[10],
             "ice": bool(f[14] & ICE_COLOURS), "flags": f[14],
             "font": f[15].rstrip(b"\0").decode("ascii", "replace"), "comments": comments}
    return art, sauce


# --- the screen --------------------------------------------------------------------------
class Screen:
    """An 80-column terminal. Cells are (char, fg 0-15, bg 0-15).

    Bold makes the foreground bright; with iCE colours, blink makes the background bright
    (that is what blink was for on the scene). Wrapping is deferred, as on a VT100: writing
    in the last column leaves the cursor there until the next character arrives.
    """
    BLANK = (" ", 7, 0)

    def __init__(self, width=WIDTH, ice=True):
        self.width, self.ice = width, ice
        self.rows = []
        self.x = self.y = 0
        self.pending = False
        self.saved = (0, 0)
        self.reset_attrs()

    def reset_attrs(self):
        self.fg, self.bg, self.bold, self.blink = 7, 0, False, False

    def row(self, y):
        while len(self.rows) <= y:
            self.rows.append([self.BLANK] * self.width)
        return self.rows[y]

    def colours(self):
        fg = self.fg + (8 if self.bold and self.fg < 8 else 0)
        bg = self.bg + (8 if self.blink and self.ice and self.bg < 8 else 0)
        return fg, bg

    def put(self, ch):
        if self.pending:
            self.x, self.y, self.pending = 0, self.y + 1, False
        fg, bg = self.colours()
        self.row(self.y)[self.x] = (ch, fg, bg)
        if self.x == self.width - 1:
            self.pending = True
        else:
            self.x += 1

    def feed(self, data):
        """Interpret raw CP437 bytes with ANSI escapes."""
        i, n = 0, len(data)
        while i < n:
            b = data[i]
            if b == 0x1A:                     # EOF: the SAUCE starts here
                break
            if b == 0x1B and i + 1 < n and data[i + 1] == 0x5B:   # ESC [
                j = i + 2
                while j < n and not (0x40 <= data[j] <= 0x7E):
                    j += 1
                if j >= n:
                    break
                self.csi(data[i + 2:j].decode("ascii", "replace"), chr(data[j]))
                i = j + 1
                continue
            if b == 0x0D:
                self.x, self.pending = 0, False
            elif b == 0x0A:
                self.x, self.y, self.pending = 0, self.y + 1, False
                self.row(self.y)
            elif b == 0x1B:
                pass                          # a lone ESC: swallow it
            else:
                self.put(CP437[b])
            i += 1
        return self

    def csi(self, params, final):
        private = params.startswith("?")
        nums = [int(p) if p.isdigit() else 0 for p in params.lstrip("?").split(";")] if params else []
        arg = lambda k, d=1: nums[k] if len(nums) > k and nums[k] else d
        if private:
            return                            # ?7h and friends: nothing to draw
        if final == "m":
            for p in nums or [0]:
                if p == 0:
                    self.reset_attrs()
                elif p == 1:
                    self.bold = True
                elif p == 5:
                    self.blink = True
                elif p in (22,):
                    self.bold = False
                elif p == 25:
                    self.blink = False
                elif 30 <= p <= 37:
                    self.fg = p - 30
                elif p == 39:
                    self.fg = 7
                elif 40 <= p <= 47:
                    self.bg = p - 40
                elif p == 49:
                    self.bg = 0
                elif 90 <= p <= 97:
                    self.fg = p - 90 + 8
                elif 100 <= p <= 107:
                    self.bg = p - 100 + 8
            return
        self.pending = False if final in "ABCDHfGsuJ" else self.pending
        if final == "A":
            self.y = max(0, self.y - arg(0))
        elif final == "B":
            self.y += arg(0)
        elif final == "C":
            self.x = min(self.width - 1, self.x + arg(0))
        elif final == "D":
            self.x = max(0, self.x - arg(0))
        elif final == "G":
            self.x = min(self.width - 1, arg(0) - 1)
        elif final in "Hf":
            self.y, self.x = arg(0) - 1, min(self.width - 1, arg(1) - 1)
        elif final == "s":
            self.saved = (self.x, self.y)
        elif final == "u":
            self.x, self.y = self.saved
        elif final == "J" and arg(0, 0) == 2:
            self.rows, self.x, self.y = [], 0, 0
        elif final == "K":
            r = self.row(self.y)
            for x in range(self.x, self.width):
                r[x] = self.BLANK
        self.row(self.y)

    # --- output ---
    def lines(self, colour=True):
        out = []
        for r in self.rows:
            end = len(r)
            while end and r[end - 1][0] == " " and r[end - 1][2] == 0:
                end -= 1
            if not colour:
                out.append("".join(c[0] for c in r[:end]).replace("\u00a0", " ").rstrip())
                continue
            s, cur = [], None
            for ch, fg, bg in r[:end]:
                if (fg, bg) != cur:
                    s.append("\x1b[0;%d;%dm" % (30 + fg if fg < 8 else 82 + fg,
                                                 40 + bg if bg < 8 else 92 + bg))
                    cur = (fg, bg)
                s.append(ch)
            out.append("".join(s) + ("\x1b[0m" if cur else ""))
        while out and out[-1] in ("", "\x1b[0m"):
            out.pop()
        return out


def render(data, colour=True):
    art, sauce = parse_sauce(data)
    width = sauce["width"] if sauce and sauce["datatype"] == 1 and sauce["width"] else WIDTH
    ice = sauce["ice"] if sauce else True
    return Screen(width, ice).feed(art).lines(colour)


def load(path):
    if not os.path.exists(path) and os.path.exists(os.path.join(HERE, path)):
        path = os.path.join(HERE, path)
    with open(path, "rb") as fh:
        return fh.read()


def sauce_report(sauce):
    if not sauce:
        return ["(no SAUCE record: this piece is anonymous)"]
    d = sauce["date"]
    rows = [("Title", sauce["title"]), ("Author", sauce["author"]), ("Group", sauce["group"]),
            ("Date", "%s-%s-%s" % (d[:4], d[4:6], d[6:]) if len(d) == 8 else d),
            ("Size", "%d bytes of art" % sauce["filesize"]),
            ("Type", "Character / ANSi" if (sauce["datatype"], sauce["filetype"]) == (1, 1)
             else "%d/%d" % (sauce["datatype"], sauce["filetype"])),
            ("Width", "%d columns" % sauce["width"]), ("Lines", str(sauce["lines"])),
            ("iCE", "on (blink means bright background)" if sauce["ice"] else "off"),
            ("Font", sauce["font"] or "(default)")]
    rows += [("Comment", c) for c in sauce["comments"]]
    return ["%-8s %s" % r for r in rows]


# --- the modem ---------------------------------------------------------------------------
def tokens(text):
    """Characters, with each escape sequence kept whole so a stop never cuts one in half."""
    i, n = 0, len(text)
    while i < n:
        if text[i] == "\x1b":
            j = i + 2
            while j < n and not text[j].isalpha():
                j += 1
            yield text[i:j + 1]
            i = j + 1
        else:
            yield text[i]
            i += 1


def crawl(text, baud, out=sys.stdout):
    """Write at baud/10 characters a second (8N1: ten bits a byte). Ctrl-C restores the terminal."""
    per_sec = max(1, baud // 10)
    tick = 1 / 60
    step = max(1, round(per_sec * tick))
    old = signal.getsignal(signal.SIGINT)
    signal.signal(signal.SIGINT, signal.default_int_handler)
    try:
        out.write("\x1b[?25l")
        buf, start, sent = [], time.monotonic(), 0
        for tok in tokens(text):
            buf.append(tok)
            if len(buf) >= step:
                out.write("".join(buf))
                out.flush()
                sent += len(buf)
                buf = []
                lag = start + sent / per_sec - time.monotonic()
                if lag > 0:
                    time.sleep(lag)
        out.write("".join(buf))
        return 0
    except KeyboardInterrupt:
        out.write("\x1b[0m\n\nNO CARRIER\n")
        return 130
    finally:
        out.write("\x1b[0m\x1b[?25h")
        out.flush()
        signal.signal(signal.SIGINT, old)


# --- the door ----------------------------------------------------------------------------
def wants_colour(args, stream):
    if "--plain" in args or "NO_COLOR" in os.environ:
        return False
    if "--color" in args or "--colour" in args:
        return True
    return stream.isatty() and os.environ.get("TERM") != "dumb"


def sample(colour):
    out = []
    for name in PIECES:
        data = load(os.path.join(HERE, name))
        _, sauce = parse_sauce(data)
        title = sauce["title"] if sauce else name
        out.append("=== %s  (%s by %s/%s) ===" % (name, title, sauce["author"], sauce["group"]))
        out += render(data, colour)
        out.append("")
    out.append("Three pieces from the Moth Crew. Call The Porch BBS any time (it's always 2400 baud).")
    return out


USAGE = "Usage: view.py FILE [--plain] [--color] [--sauce] [--baud N] [--calm]  |  view.py --sample"


def main(argv):
    args = list(argv)
    if not args or "--help" in args or "-h" in args:
        print(__doc__.strip() if args else USAGE)
        return 0 if args else 2
    colour = wants_colour(args, sys.stdout)
    if "--sample" in args:
        print("\n".join(sample(colour)))
        return 0
    baud, files, i = None, [], 0
    while i < len(args):
        a = args[i]
        if a == "--baud":
            if i + 1 >= len(args) or not args[i + 1].isdigit() or int(args[i + 1]) < 10:
                print("--baud wants a number, like 2400", file=sys.stderr)
                return 2
            baud = int(args[i + 1])
            i += 1
        elif a.startswith("--"):
            if a not in ("--plain", "--color", "--colour", "--sauce", "--calm"):
                print(USAGE, file=sys.stderr)
                return 2
        else:
            files.append(a)
        i += 1
    if len(files) != 1:
        print(USAGE, file=sys.stderr)
        return 2
    try:
        data = load(files[0])
    except OSError as e:
        print("view.py: %s" % e, file=sys.stderr)
        return 1
    if "--sauce" in args:
        print("\n".join(sauce_report(parse_sauce(data)[1])))
        return 0
    text = "\n".join(render(data, colour)) + "\n"
    if baud and "--calm" not in args and sys.stdout.isatty():
        return crawl(text, baud)
    sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except BrokenPipeError:
        sys.exit(0)

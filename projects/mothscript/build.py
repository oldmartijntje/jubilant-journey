#!/usr/bin/env python3
"""Mothscript, the compiler: glyphs.txt in, real font files out.

    python3 projects/mothscript/build.py           # writes mothscript.psf and mothscript.bdf
    python3 projects/mothscript/build.py --check   # exits 1 if the built files are stale

Python standard library only. The output is byte-for-byte reproducible (no dates,
no hostnames), so the committed fonts can be checked against the source.

  mothscript.psf  a PSF2 console font, 256 slots of 8x16, with a unicode table.
                  ASCII sits at its own slot, the box (U+FFFD) at slot 0, and the
                  specials (U+E000..U+E005) at slots 128..133.
  mothscript.bdf  the same glyphs as a BDF 2.1 bitmap font, for X11 and friends.
"""

import os
import struct
import sys
from dataclasses import dataclass

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(HERE, "glyphs.txt")
PSF_OUT = os.path.join(HERE, "mothscript.psf")
BDF_OUT = os.path.join(HERE, "mothscript.bdf")

WIDTH, HEIGHT = 8, 16
ASCENT, DESCENT = 13, 3          # the baseline is under row 12
SLOTS = 256

PSF2_MAGIC = b"\x72\xb5\x4a\x86"
PSF2_HAS_UNICODE_TABLE = 0x01
PSF2_SEPARATOR = 0xFF            # ends one glyph's entry in the unicode table
PSF2_HEADER = struct.Struct("<4sIIIIIII")   # magic, version, headersize, flags, length, charsize, height, width

PUA = 0xE000
MISSING = 0xFFFD

# Other code points a glyph also answers to on the console (curly quotes and friends).
ALIASES = {
    0x20: [0xA0],               # a no-break space is still a space
    0x22: [0x201C, 0x201D],
    0x27: [0x2018, 0x2019],
    0x2D: [0x2010, 0x2013, 0x2212],
}


@dataclass(frozen=True)
class Glyph:
    codepoint: int
    name: str
    rows: tuple                 # HEIGHT strings of WIDTH '#'/'.'

    def bits(self):
        """One byte per row, leftmost pixel in the high bit."""
        return bytes(int(r.replace("#", "1").replace(".", "0"), 2) for r in self.rows)


class GlyphError(ValueError):
    pass


def parse(text, source="glyphs.txt"):
    """Read the hand-drawn grid. Strict, so a slipped pencil is caught early."""
    glyphs, current, rows = [], None, []

    def finish():
        if current is None:
            return
        cp, name, line = current
        if len(rows) != HEIGHT:
            raise GlyphError(f"{source}:{line}: {name} has {len(rows)} rows, wants {HEIGHT}")
        glyphs.append(Glyph(cp, name, tuple(rows)))

    for n, raw in enumerate(text.splitlines(), 1):
        line = raw.rstrip()
        if not line or line.startswith("//"):
            continue
        if line.startswith("="):
            finish()
            parts = line[1:].split()
            if len(parts) != 2 or not parts[0].startswith("U+"):
                raise GlyphError(f"{source}:{n}: a header looks like '= U+0041 A', not {line!r}")
            current, rows = (int(parts[0][2:], 16), parts[1], n), []
            continue
        if current is None:
            raise GlyphError(f"{source}:{n}: pixels before any '= U+XXXX name' header")
        if len(line) != WIDTH or set(line) - {"#", "."}:
            raise GlyphError(f"{source}:{n}: {current[1]} row {line!r} must be {WIDTH} of '#' and '.'")
        rows.append(line)
    finish()

    seen = {}
    for g in glyphs:
        if g.codepoint in seen:
            raise GlyphError(f"{source}: U+{g.codepoint:04X} is drawn twice ({seen[g.codepoint]} and {g.name})")
        seen[g.codepoint] = g.name
    return glyphs


def load(path=SOURCE):
    with open(path, encoding="utf-8") as f:
        return parse(f.read(), os.path.basename(path))


def slot_of(codepoint):
    """Where a glyph lives in the 256-slot console font."""
    if codepoint == MISSING:
        return 0
    if 0x20 <= codepoint < 0x7F:
        return codepoint
    if PUA <= codepoint < PUA + 0x80:
        return 0x80 + (codepoint - PUA)
    raise GlyphError(f"U+{codepoint:04X} has no slot in the console font")


def psf2(glyphs):
    """A PSF2 font: header, 256 bitmaps, then the unicode table."""
    charsize = HEIGHT * ((WIDTH + 7) // 8)
    bitmaps = [bytes(charsize)] * SLOTS
    maps = [[] for _ in range(SLOTS)]
    for g in glyphs:
        s = slot_of(g.codepoint)
        bitmaps[s] = g.bits()
        maps[s] = [g.codepoint] + ALIASES.get(g.codepoint, [])
    header = PSF2_HEADER.pack(PSF2_MAGIC, 0, PSF2_HEADER.size, PSF2_HAS_UNICODE_TABLE,
                              SLOTS, charsize, HEIGHT, WIDTH)
    table = b"".join("".join(map(chr, m)).encode("utf-8") + bytes([PSF2_SEPARATOR]) for m in maps)
    return header + b"".join(bitmaps) + table


def read_psf2(data):
    """The other way round, for the tests and the curious: (header dict, bitmaps, {slot: [cps]})."""
    magic, version, headersize, flags, length, charsize, height, width = PSF2_HEADER.unpack_from(data)
    if magic != PSF2_MAGIC:
        raise GlyphError("not a PSF2 font (the magic is wrong)")
    head = dict(version=version, headersize=headersize, flags=flags, length=length,
                charsize=charsize, height=height, width=width)
    body = data[headersize:headersize + length * charsize]
    bitmaps = [body[i * charsize:(i + 1) * charsize] for i in range(length)]
    table = {}
    if flags & PSF2_HAS_UNICODE_TABLE:
        rest = data[headersize + length * charsize:]
        entries = rest.split(bytes([PSF2_SEPARATOR]))
        if entries[-1] != b"" or len(entries) != length + 1:
            raise GlyphError("the unicode table has the wrong number of entries")
        for slot, entry in enumerate(entries[:-1]):
            if 0xFE in entry:
                raise GlyphError("sequences (0xFE) are not used in Mothscript")
            table[slot] = [ord(c) for c in entry.decode("utf-8")]
    return head, bitmaps, table


def bdf(glyphs):
    """A BDF 2.1 font, one STARTCHAR per glyph, in code point order."""
    glyphs = sorted(glyphs, key=lambda g: g.codepoint)
    props = [
        ("FOUNDRY", '"SandboxMuseum"'),
        ("FAMILY_NAME", '"Mothscript"'),
        ("WEIGHT_NAME", '"Medium"'),
        ("SLANT", '"R"'),
        ("SETWIDTH_NAME", '"Normal"'),
        ("ADD_STYLE_NAME", '""'),
        ("PIXEL_SIZE", str(HEIGHT)),
        ("POINT_SIZE", str(HEIGHT * 10)),
        ("RESOLUTION_X", "75"),
        ("RESOLUTION_Y", "75"),
        ("SPACING", '"C"'),
        ("AVERAGE_WIDTH", str(WIDTH * 10)),
        ("CHARSET_REGISTRY", '"ISO10646"'),
        ("CHARSET_ENCODING", '"1"'),
        ("FONT_ASCENT", str(ASCENT)),
        ("FONT_DESCENT", str(DESCENT)),
        ("DEFAULT_CHAR", str(MISSING)),
        ("COPYRIGHT", '"Drawn by Flutter for the Sandbox Museum of Questionable Software"'),
    ]
    out = [
        "STARTFONT 2.1",
        "COMMENT Mothscript: every capital is a moth. Built from glyphs.txt by build.py.",
        f"FONT -SandboxMuseum-Mothscript-Medium-R-Normal--{HEIGHT}-{HEIGHT * 10}-75-75-C-{WIDTH * 10}-ISO10646-1",
        f"SIZE {HEIGHT} 75 75",
        f"FONTBOUNDINGBOX {WIDTH} {HEIGHT} 0 {-DESCENT}",
        f"STARTPROPERTIES {len(props)}",
        *(f"{k} {v}" for k, v in props),
        "ENDPROPERTIES",
        f"CHARS {len(glyphs)}",
    ]
    for g in glyphs:
        out += [
            f"STARTCHAR {g.name}",
            f"ENCODING {g.codepoint}",
            f"SWIDTH {1000 * WIDTH // HEIGHT} 0",
            f"DWIDTH {WIDTH} 0",
            f"BBX {WIDTH} {HEIGHT} 0 {-DESCENT}",
            "BITMAP",
            *(f"{b:02X}" for b in g.bits()),
            "ENDCHAR",
        ]
    out.append("ENDFONT")
    return "\n".join(out) + "\n"


def main(argv):
    glyphs = load()
    psf, bd = psf2(glyphs), bdf(glyphs).encode("ascii")
    if "--check" in argv:
        stale = [p for p, want in ((PSF_OUT, psf), (BDF_OUT, bd))
                 if not os.path.exists(p) or open(p, "rb").read() != want]
        for p in stale:
            print(f"stale: {os.path.basename(p)} (run build.py)")
        return 1 if stale else 0
    for path, data in ((PSF_OUT, psf), (BDF_OUT, bd)):
        with open(path, "wb") as f:
            f.write(data)
    print(f"Mothscript: {len(glyphs)} glyphs drawn, {SLOTS} console slots.")
    print(f"  {os.path.basename(PSF_OUT)}  {len(psf)} bytes (PSF2, {WIDTH}x{HEIGHT}, unicode table)")
    print(f"  {os.path.basename(BDF_OUT)}  {len(bd)} bytes (BDF 2.1)")
    print("Try it on a Linux text console (not here, and not by a moth): setfont mothscript.psf")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

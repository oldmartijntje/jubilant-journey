"""A very small TrueType reader, for reading Royal Census Pica back.

The census never trusts its own drawings: the banner is drawn from the
compiled .ttf, not from glyphs.txt, so if the foundry casts a wrong byte,
the banner shows it. It reads the table directory, checks every checksum,
looks code points up in the cmap (format 4) and turns glyf outlines back
into pixels. It understands only the fonts build.py makes: simple glyphs,
on-curve points, straight lines. Anything fancier is somebody else's census.
"""

import struct


class Font:
    def __init__(self, data):
        self.data = data
        _, num, _, _, _ = struct.unpack_from(">IHHHH", data, 0)
        self.tables = {}
        for i in range(num):
            tag, chk, off, length = struct.unpack_from(">4sIII", data,
                                                       12 + 16 * i)
            self.tables[tag.decode("latin-1")] = (chk, off, length)
        head = self.table("head")
        self.units_per_em = struct.unpack_from(">H", head, 18)[0]
        self.loc_format = struct.unpack_from(">h", head, 50)[0]
        self.num_glyphs = struct.unpack_from(">H", self.table("maxp"), 4)[0]
        self.cmap = self._read_cmap()

    @classmethod
    def open(cls, path):
        with open(path, "rb") as f:
            return cls(f.read())

    def table(self, tag):
        _, off, length = self.tables[tag]
        return self.data[off:off + length]

    def bad_checksums(self):
        """Tags whose checksum does not add up, plus 'font' if the whole
        file fails the head.checkSumAdjustment test. [] is a clean bill."""
        def total(b):
            b = b + b"\0" * (-len(b) % 4)
            return sum(struct.unpack(f">{len(b) // 4}I", b)) & 0xFFFFFFFF
        bad = []
        for tag, (chk, off, length) in self.tables.items():
            raw = bytearray(self.data[off:off + length])
            if tag == "head":
                raw[8:12] = b"\0\0\0\0"
            if total(bytes(raw)) != chk:
                bad.append(tag)
        if total(self.data) != 0xB1B0AFBA:
            bad.append("font")
        return bad

    def _read_cmap(self):
        cmap = self.table("cmap")
        _, n = struct.unpack_from(">HH", cmap, 0)
        for i in range(n):
            pid, eid, off = struct.unpack_from(">HHI", cmap, 4 + 8 * i)
            if (pid, eid) == (3, 1):
                break
        else:
            raise ValueError("no Windows Unicode cmap")
        fmt, _, _, seg2 = struct.unpack_from(">HHHH", cmap, off)
        if fmt != 4:
            raise ValueError(f"cmap format {fmt}, the census reads only 4")
        n = seg2 // 2
        base = off + 14
        ends = struct.unpack_from(f">{n}H", cmap, base)
        starts = struct.unpack_from(f">{n}H", cmap, base + seg2 + 2)
        deltas = struct.unpack_from(f">{n}H", cmap, base + 2 * seg2 + 2)
        ranges = struct.unpack_from(f">{n}H", cmap, base + 3 * seg2 + 2)
        out = {}
        for s, e, d, r in zip(starts, ends, deltas, ranges):
            if r:
                raise ValueError("idRangeOffset is above the census' pay")
            for cp in range(s, e + 1):
                if cp != 0xFFFF:
                    out[cp] = (cp + d) % 0x10000
        return out

    def glyph_offset(self, gid):
        loca = self.table("loca")
        if self.loc_format:
            a, b = struct.unpack_from(">II", loca, 4 * gid)
        else:
            a, b = (2 * x for x in struct.unpack_from(">HH", loca, 2 * gid))
        return a, b

    def contours(self, gid):
        """[[(x, y), ...], ...] in font units."""
        a, b = self.glyph_offset(gid)
        if a == b:
            return []
        g = self.table("glyf")[a:b]
        nc = struct.unpack_from(">h", g, 0)[0]
        if nc < 0:
            raise ValueError("composite glyphs are not on the census form")
        ends = struct.unpack_from(f">{nc}H", g, 10)
        npts = ends[-1] + 1
        pos = 10 + 2 * nc
        ilen = struct.unpack_from(">H", g, pos)[0]
        pos += 2 + ilen
        flags = g[pos:pos + npts]
        if any(f != 0x01 for f in flags):
            raise ValueError("only plain on-curve points, please")
        pos += npts
        xs = struct.unpack_from(f">{npts}h", g, pos)
        ys = struct.unpack_from(f">{npts}h", g, pos + 2 * npts)
        pts, x, y = [], 0, 0
        for dx, dy in zip(xs, ys):
            x, y = x + dx, y + dy
            pts.append((x, y))
        out, start = [], 0
        for e in ends:
            out.append(pts[start:e + 1])
            start = e + 1
        return out

    def pixels(self, cp, px=128, lsb=64, cols=5, rows=8, above=7):
        """The glyph for a code point as rows of '#' and '.'."""
        gid = self.cmap.get(cp, 0)
        contours = self.contours(gid)
        grid = []
        for r in range(rows):
            yc = (above - r) * px - px // 2          # the pixel's centre
            line = ""
            for c in range(cols):
                xc = lsb + c * px + px // 2
                line += "#" if winding(contours, xc, yc) else "."
            grid.append(line)
        return grid


def winding(contours, x, y):
    """Non-zero winding number of a point: how TrueType decides ink."""
    w = 0
    for pts in contours:
        for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
            if (y0 <= y) != (y1 <= y):
                xi = x0 + (y - y0) * (x1 - x0) / (y1 - y0)
                if xi > x:
                    w += 1 if y1 > y0 else -1
    return w != 0

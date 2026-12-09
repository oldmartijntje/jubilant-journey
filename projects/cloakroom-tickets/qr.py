#!/usr/bin/env python3
"""The Cloakroom Ticket Machine's works: a QR code encoder, from scratch.

Python standard library only. Model 2 QR codes, versions 1 to 10, error
correction L/M/Q/H, numeric, alphanumeric and byte (UTF-8) modes.

    import qr
    m = qr.encode("https://example.org/", ecc="M")
    m.size, m.version, m.mask, m.modules[row][col]   # True = dark

The parts, in the order the machine uses them:
  GF(256) arithmetic -> Reed-Solomon -> bit stream -> blocks and interleaving
  -> function patterns -> zigzag placement -> the eight masks and their
  penalty scores -> format and version information.
"""

# ---------------------------------------------------------------- GF(256)
# The field QR uses: polynomials over GF(2) modulo x^8 + x^4 + x^3 + x^2 + 1.
EXP = [0] * 512
LOG = [0] * 256
_x = 1
for _i in range(255):
    EXP[_i] = _x
    LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    EXP[_i] = EXP[_i - 255]


def gf_mul(a, b):
    if a == 0 or b == 0:
        return 0
    return EXP[LOG[a] + LOG[b]]


def rs_generator(degree):
    """(x - a^0)(x - a^1)...(x - a^(degree-1)), highest power first."""
    g = [1]
    for i in range(degree):
        nxt = [0] * (len(g) + 1)
        for j, c in enumerate(g):
            nxt[j] ^= c
            nxt[j + 1] ^= gf_mul(c, EXP[i])
        g = nxt
    return g


def rs_remainder(data, degree):
    """The error correction codewords: data * x^degree mod generator."""
    gen = rs_generator(degree)
    rem = [0] * degree
    for byte in data:
        factor = byte ^ rem[0]
        rem = rem[1:] + [0]
        for i in range(degree):
            rem[i] ^= gf_mul(gen[i + 1], factor)
    return rem


def rs_syndromes(codeword, degree):
    """All zero for an undamaged block (data followed by its EC codewords)."""
    out = []
    for i in range(degree):
        s = 0
        for c in codeword:
            s = gf_mul(s, EXP[i]) ^ c
        out.append(s)
    return out


# ---------------------------------------------------------------- tables
# (EC codewords per block, [(number of blocks, data codewords per block), ...])
BLOCKS = {
    1: {"L": (7, [(1, 19)]), "M": (10, [(1, 16)]), "Q": (13, [(1, 13)]), "H": (17, [(1, 9)])},
    2: {"L": (10, [(1, 34)]), "M": (16, [(1, 28)]), "Q": (22, [(1, 22)]), "H": (28, [(1, 16)])},
    3: {"L": (15, [(1, 55)]), "M": (26, [(1, 44)]), "Q": (18, [(2, 17)]), "H": (22, [(2, 13)])},
    4: {"L": (20, [(1, 80)]), "M": (18, [(2, 32)]), "Q": (26, [(2, 24)]), "H": (16, [(4, 9)])},
    5: {"L": (26, [(1, 108)]), "M": (24, [(2, 43)]), "Q": (18, [(2, 15), (2, 16)]), "H": (22, [(2, 11), (2, 12)])},
    6: {"L": (18, [(2, 68)]), "M": (16, [(4, 27)]), "Q": (24, [(4, 19)]), "H": (28, [(4, 15)])},
    7: {"L": (20, [(2, 78)]), "M": (18, [(4, 31)]), "Q": (18, [(2, 14), (4, 15)]), "H": (26, [(4, 13), (1, 14)])},
    8: {"L": (24, [(2, 97)]), "M": (22, [(2, 38), (2, 39)]), "Q": (22, [(4, 18), (2, 19)]), "H": (26, [(4, 14), (2, 15)])},
    9: {"L": (30, [(2, 116)]), "M": (22, [(3, 36), (2, 37)]), "Q": (20, [(4, 16), (4, 17)]), "H": (24, [(4, 12), (4, 13)])},
    10: {"L": (18, [(2, 68), (2, 69)]), "M": (26, [(4, 43), (1, 44)]), "Q": (24, [(6, 19), (2, 20)]), "H": (28, [(6, 15), (2, 16)])},
}
MAX_VERSION = max(BLOCKS)
ALIGNMENT = {1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34],
             7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50]}
ECC_BITS = {"L": 1, "M": 0, "Q": 3, "H": 2}
ALNUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:"
MODES = {"numeric": 1, "alphanumeric": 2, "byte": 4}


def size_of(version):
    return 17 + 4 * version


def data_capacity(version, ecc):
    return sum(n * k for n, k in BLOCKS[version][ecc][1])


def raw_codewords(version):
    """Every codeword the symbol has room for (data and EC together)."""
    ec, groups = BLOCKS[version]["L"]
    return sum(n * (k + ec) for n, k in groups)


def count_bits(mode, version):
    small = {"numeric": 10, "alphanumeric": 9, "byte": 8}
    large = {"numeric": 12, "alphanumeric": 11, "byte": 16}
    return small[mode] if version <= 9 else large[mode]


# ---------------------------------------------------------------- bit stream
class Bits(list):
    def put(self, value, length):
        for i in range(length - 1, -1, -1):
            self.append((value >> i) & 1)


def pick_mode(text):
    if text and all(c in "0123456789" for c in text):
        return "numeric"
    if text and all(c in ALNUM for c in text):
        return "alphanumeric"
    return "byte"


def payload_bits(text, mode):
    """The data without its mode indicator and count: (bits, character count)."""
    b = Bits()
    if mode == "numeric":
        for i in range(0, len(text), 3):
            chunk = text[i:i + 3]
            b.put(int(chunk), {3: 10, 2: 7, 1: 4}[len(chunk)])
        return b, len(text)
    if mode == "alphanumeric":
        for i in range(0, len(text), 2):
            pair = text[i:i + 2]
            if len(pair) == 2:
                b.put(ALNUM.index(pair[0]) * 45 + ALNUM.index(pair[1]), 11)
            else:
                b.put(ALNUM.index(pair), 6)
        return b, len(text)
    raw = text.encode("utf-8") if isinstance(text, str) else bytes(text)
    for byte in raw:
        b.put(byte, 8)
    return b, len(raw)


def data_codewords(text, version, ecc, mode=None):
    """Mode, count, data, terminator, padding: exactly as many bytes as the version holds."""
    mode = mode or pick_mode(text)
    body, count = payload_bits(text, mode)
    bits = Bits()
    bits.put(MODES[mode], 4)
    bits.put(count, count_bits(mode, version))
    bits.extend(body)
    cap = data_capacity(version, ecc) * 8
    if len(bits) > cap:
        raise ValueError("too long for version %d-%s" % (version, ecc))
    bits.put(0, min(4, cap - len(bits)))
    bits.put(0, (-len(bits)) % 8)
    out = [int("".join(map(str, bits[i:i + 8])), 2) for i in range(0, len(bits), 8)]
    pad = 0xEC
    while len(out) < cap // 8:
        out.append(pad)
        pad ^= 0xEC ^ 0x11
    return out


def choose_version(text, ecc, mode=None, minimum=1):
    mode = mode or pick_mode(text)
    body, _ = payload_bits(text, mode)
    for v in range(minimum, MAX_VERSION + 1):
        if 4 + count_bits(mode, v) + len(body) <= data_capacity(v, ecc) * 8:
            return v
    raise ValueError("this coat is too big for the cloakroom: %d bits won't fit in version %d-%s"
                     % (len(body), MAX_VERSION, ecc))


def split_blocks(data, version, ecc):
    ec, groups = BLOCKS[version][ecc]
    blocks, i = [], 0
    for n, k in groups:
        for _ in range(n):
            blocks.append(data[i:i + k])
            i += k
    return blocks, [rs_remainder(b, ec) for b in blocks]


def interleave(data, version, ecc):
    """Data codewords column by column across the blocks, then the EC codewords likewise."""
    blocks, ecs = split_blocks(data, version, ecc)
    out = []
    for col in range(max(len(b) for b in blocks)):
        out += [b[col] for b in blocks if col < len(b)]
    for col in range(len(ecs[0])):
        out += [e[col] for e in ecs]
    return out


# ---------------------------------------------------------------- format / version
def format_bits(ecc, mask):
    """15 bits: 2 EC level + 3 mask, a BCH(15,5) remainder, XOR 101010000010010."""
    data = (ECC_BITS[ecc] << 3) | mask
    rem = data
    for _ in range(10):
        rem = (rem << 1) ^ ((rem >> 9) * 0x537)
    return ((data << 10) | (rem & 0x3FF)) ^ 0x5412


def version_bits(version):
    """18 bits for versions 7 and up: 6 version + a BCH(18,6) remainder."""
    rem = version
    for _ in range(12):
        rem = (rem << 1) ^ ((rem >> 11) * 0x1F25)
    return (version << 12) | (rem & 0xFFF)


MASKS = [
    lambda r, c: (r + c) % 2 == 0,
    lambda r, c: r % 2 == 0,
    lambda r, c: c % 3 == 0,
    lambda r, c: (r + c) % 3 == 0,
    lambda r, c: (r // 2 + c // 3) % 2 == 0,
    lambda r, c: (r * c) % 2 + (r * c) % 3 == 0,
    lambda r, c: ((r * c) % 2 + (r * c) % 3) % 2 == 0,
    lambda r, c: ((r + c) % 2 + (r * c) % 3) % 2 == 0,
]


# ---------------------------------------------------------------- the symbol
class Symbol:
    def __init__(self, version):
        self.version = version
        self.size = n = size_of(version)
        self.modules = [[False] * n for _ in range(n)]
        self.reserved = [[False] * n for _ in range(n)]
        self.mask = None
        self.ecc = None
        self._function_patterns()

    def _set(self, r, c, dark):
        self.modules[r][c] = bool(dark)
        self.reserved[r][c] = True

    def _function_patterns(self):
        n = self.size
        for i in range(n):                                   # timing
            self._set(6, i, i % 2 == 0)
            self._set(i, 6, i % 2 == 0)
        for cr, cc in ((3, 3), (3, n - 4), (n - 4, 3)):      # finders + separators
            for dr in range(-4, 5):
                for dc in range(-4, 5):
                    r, c = cr + dr, cc + dc
                    if 0 <= r < n and 0 <= c < n:
                        self._set(r, c, max(abs(dr), abs(dc)) not in (2, 4))
        pos = ALIGNMENT[self.version]
        for a in pos:
            for b in pos:
                if (a, b) in ((pos[0], pos[0]), (pos[0], pos[-1]), (pos[-1], pos[0])):
                    continue
                for dr in range(-2, 3):
                    for dc in range(-2, 3):
                        self._set(a + dr, b + dc, max(abs(dr), abs(dc)) != 1)
        self.draw_format(0)                                  # reserve the spots now
        if self.version >= 7:
            bits = version_bits(self.version)
            for i in range(18):
                bit = (bits >> i) & 1
                a, b = n - 11 + i % 3, i // 3
                self._set(b, a, bit)                         # top right
                self._set(a, b, bit)                         # bottom left

    def draw_format(self, bits):
        n = self.size
        bit = lambda i: (bits >> i) & 1
        # copy one, around the top-left finder: bit 0 at the top of column 8, bit 14 at the left of row 8
        for i in range(6):
            self._set(i, 8, bit(i))
        self._set(7, 8, bit(6))
        self._set(8, 8, bit(7))
        self._set(8, 7, bit(8))
        for i in range(9, 15):
            self._set(8, 14 - i, bit(i))
        # copy two, split between the other two finders
        for i in range(8):
            self._set(8, n - 1 - i, bit(i))
        for i in range(8, 15):
            self._set(n - 15 + i, 8, bit(i))
        self._set(n - 8, 8, 1)                               # the dark module, always dark

    def place(self, codewords):
        """The zigzag: two columns at a time, from the bottom right, skipping column 6."""
        n, i, total = self.size, 0, len(codewords) * 8
        right = n - 1
        while right >= 1:
            if right == 6:
                right = 5
            upward = ((right + 1) & 2) == 0
            for vert in range(n):
                r = n - 1 - vert if upward else vert
                for c in (right, right - 1):
                    if self.reserved[r][c]:
                        continue
                    if i < total:
                        self.modules[r][c] = bool((codewords[i >> 3] >> (7 - (i & 7))) & 1)
                    i += 1                                   # leftovers stay light
            right -= 2

    def apply_mask(self, mask):
        fn = MASKS[mask]
        for r in range(self.size):
            for c in range(self.size):
                if not self.reserved[r][c] and fn(r, c):
                    self.modules[r][c] = not self.modules[r][c]

    def copy(self):
        s = Symbol.__new__(Symbol)
        s.__dict__.update(self.__dict__)
        s.modules = [row[:] for row in self.modules]
        return s


# ---------------------------------------------------------------- penalties
FINDER_LIKE = ([1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1])


def penalties(m):
    """The four penalty rules, returned separately: (runs, boxes, finder-likes, balance)."""
    n = len(m)
    lines = [row for row in m] + [[m[r][c] for r in range(n)] for c in range(n)]
    n1 = n3 = 0
    for line in lines:
        run, prev = 0, None
        for v in line:
            if v == prev:
                run += 1
            else:
                if run >= 5:
                    n1 += run - 2
                run, prev = 1, v
        if run >= 5:
            n1 += run - 2
        ints = [int(v) for v in line]
        for i in range(n - 10):
            if ints[i:i + 11] in FINDER_LIKE:
                n3 += 40
    n2 = 0
    for r in range(n - 1):
        for c in range(n - 1):
            if m[r][c] == m[r][c + 1] == m[r + 1][c] == m[r + 1][c + 1]:
                n2 += 3
    dark = sum(sum(row) for row in m)
    pct = dark * 100 / (n * n)
    below = int(pct // 5) * 5
    n4 = int(min(abs(below - 50), abs(below + 5 - 50)) // 5) * 10
    return n1, n2, n3, n4


def penalty(m):
    return sum(penalties(m))


# ---------------------------------------------------------------- the front desk
def encode(text, ecc="M", version=None, mask=None, mode=None):
    """Make a symbol. version and mask are chosen for you unless you insist."""
    ecc = ecc.upper()
    if ecc not in ECC_BITS:
        raise ValueError("error correction must be L, M, Q or H")
    mode = mode or pick_mode(text)
    version = version or choose_version(text, ecc, mode)
    data = data_codewords(text, version, ecc, mode)
    base = Symbol(version)
    base.ecc = ecc
    base.data = data
    base.codewords = interleave(data, version, ecc)
    base.mode = mode
    base.place(base.codewords)
    best, scores = None, {}
    for k in ([mask] if mask is not None else range(8)):
        s = base.copy()
        s.apply_mask(k)
        s.draw_format(format_bits(ecc, k))
        s.mask = k
        scores[k] = penalty(s.modules)
        if best is None or scores[k] < scores[best.mask]:
            best = s
    best.scores = scores
    return best

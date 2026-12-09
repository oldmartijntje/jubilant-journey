"""Checks for the Cloakroom Ticket Machine.  python3 -m unittest discover -s projects/cloakroom-tickets"""

import io
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import qr  # noqa: E402
import ticket  # noqa: E402


# ---------------------------------------------------------------- a small independent reader
def read_symbol(m):
    """Decode a symbol back to (ecc, mask, data codewords), checking every RS block on the way."""
    n = len(m)
    version = (n - 17) // 4
    bits = 0
    for i in range(15):                     # copy two of the format info, read back bit by bit
        r, c = (8, n - 1 - i) if i < 8 else (n - 15 + i, 8)
        bits |= m[r][c] << i
    fmt = bits ^ 0x5412
    ecc = {1: "L", 0: "M", 3: "Q", 2: "H"}[fmt >> 13]
    mask = (fmt >> 10) & 7
    assert qr.format_bits(ecc, mask) == bits, "format bits fail their BCH check"
    blank = qr.Symbol(version)              # same function patterns, so same free modules
    stream, right = [], n - 1
    while right >= 1:
        if right == 6:
            right = 5
        upward = ((right + 1) & 2) == 0
        for vert in range(n):
            r = n - 1 - vert if upward else vert
            for c in (right, right - 1):
                if not blank.reserved[r][c]:
                    stream.append(int(m[r][c]) ^ int(qr.MASKS[mask](r, c)))
        right -= 2
    total = qr.raw_codewords(version)
    cws = [int("".join(map(str, stream[i * 8:i * 8 + 8])), 2) for i in range(total)]
    ec, groups = qr.BLOCKS[version][ecc]
    sizes = [k for cnt, k in groups for _ in range(cnt)]
    blocks = [[] for _ in sizes]
    i = 0
    for col in range(max(sizes)):
        for b, k in enumerate(sizes):
            if col < k:
                blocks[b].append(cws[i])
                i += 1
    ecs = [[] for _ in sizes]
    for col in range(ec):
        for b in range(len(sizes)):
            ecs[b].append(cws[i])
            i += 1
    for d, e in zip(blocks, ecs):
        assert qr.rs_syndromes(d + e, ec) == [0] * ec, "a block fails its Reed-Solomon check"
    return ecc, mask, [x for b in blocks for x in b]


def read_byte_payload(data):
    mode = data[0] >> 4
    assert mode == 4, "expected byte mode"
    count = ((data[0] & 15) << 4) | (data[1] >> 4)
    out = bytes(((data[i] & 15) << 4) | (data[i + 1] >> 4) for i in range(1, 1 + count))
    return out.decode("utf-8")


class GaloisField(unittest.TestCase):
    def test_tables(self):
        self.assertEqual(qr.EXP[8], 0x1D)                    # a^8 = x^4+x^3+x^2+1
        self.assertEqual(len(set(qr.EXP[:255])), 255)
        for a in (1, 2, 87, 255):
            self.assertEqual(qr.gf_mul(a, qr.EXP[255 - qr.LOG[a]]), 1)

    def test_generator_polynomial_degree_7(self):
        # The published degree-7 generator, as exponents of alpha: 0 87 229 146 149 238 102 21
        self.assertEqual([qr.LOG[c] for c in qr.rs_generator(7)], [0, 87, 229, 146, 149, 238, 102, 21])


class PublishedVectors(unittest.TestCase):
    def test_01234567_version_1_M(self):
        # ISO/IEC 18004 Annex I, the classic worked example
        s = qr.encode("01234567", "M", version=1)
        self.assertEqual(s.mode, "numeric")
        self.assertEqual(s.data, [16, 32, 12, 86, 97, 128, 236, 17, 236, 17, 236, 17, 236, 17, 236, 17])
        self.assertEqual(s.codewords[16:], [165, 36, 212, 193, 237, 54, 199, 135, 44, 85])

    def test_hello_world_version_1_Q(self):
        # Thonky's QR code tutorial walkthrough
        s = qr.encode("HELLO WORLD", "Q", version=1)
        self.assertEqual(s.mode, "alphanumeric")
        self.assertEqual(s.data, [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236])
        self.assertEqual(qr.rs_remainder(s.data, 13), [168, 72, 22, 82, 217, 54, 156, 0, 46, 15, 180, 122, 16])
        # the penalty scorer's pick, and the format string that goes with it
        self.assertEqual(s.mask, 6)
        self.assertEqual(format(qr.format_bits("Q", 6), "015b"), "010111011011010")
        self.assertEqual(read_symbol(s.modules), ("Q", 6, s.data))

    def test_format_table(self):
        table = {
            "L": ["111011111000100", "111001011110011", "111110110101010", "111100010011101",
                  "110011000101111", "110001100011000", "110110001000001", "110100101110110"],
            "M": ["101010000010010", "101000100100101", "101111001111100", "101101101001011",
                  "100010111111001", "100000011001110", "100111110010111", "100101010100000"],
            "Q": ["011010101011111", "011000001101000", "011111100110001", "011101000000110",
                  "010010010110100", "010000110000011", "010111011011010", "010101111101101"],
            "H": ["001011010001001", "001001110111110", "001110011100111", "001100111010000",
                  "000011101100010", "000001001010101", "000110100001100", "000100000111011"],
        }
        for ecc, row in table.items():
            self.assertEqual([format(qr.format_bits(ecc, k), "015b") for k in range(8)], row)

    def test_version_info(self):
        self.assertEqual(format(qr.version_bits(7), "018b"), "000111110010010100")
        self.assertEqual(format(qr.version_bits(10), "018b"), "001010010011010011")

    def test_capacity_tables_add_up(self):
        for v in qr.BLOCKS:
            # raw modules (Nayuki's formula) / 8 must equal every level's data + EC total
            raw = (16 * v + 128) * v + 64
            if v >= 2:
                k = v // 7 + 2
                raw -= (25 * k - 10) * k - 55
                if v >= 7:
                    raw -= 36
            for ecc in "LMQH":
                ec, groups = qr.BLOCKS[v][ecc]
                self.assertEqual(sum(n * (d + ec) for n, d in groups), raw // 8, (v, ecc))


class Symbols(unittest.TestCase):
    def test_finders_and_timing(self):
        s = qr.encode("HELLO WORLD", "Q")
        n = s.size
        for r0, c0 in ((0, 0), (0, n - 7), (n - 7, 0)):
            ring = [s.modules[r0][c0 + i] for i in range(7)]
            self.assertEqual(ring, [True] * 7)
            self.assertTrue(s.modules[r0 + 3][c0 + 3])
        self.assertEqual([s.modules[6][c] for c in range(8, n - 8)], [c % 2 == 0 for c in range(8, n - 8)])
        self.assertTrue(s.modules[n - 8][8])                 # the dark module

    def test_round_trip_every_level_and_mask(self):
        for ecc in "LMQH":
            for mask in range(8):
                s = qr.encode(ticket.FRONT_DOOR, ecc, mask=mask)
                got_ecc, got_mask, data = read_symbol(s.modules)
                self.assertEqual((got_ecc, got_mask), (ecc, mask))
                self.assertEqual(read_byte_payload(data), ticket.FRONT_DOOR)

    def test_bigger_versions_round_trip(self):
        text = "Coat no. 0142 · " + "1 goose, protesting · " * 4
        s = qr.encode(text, "Q")
        self.assertGreaterEqual(s.version, 7)                # version info gets drawn and read
        self.assertEqual(read_byte_payload(read_symbol(s.modules)[2]), text)

    def test_chosen_mask_has_lowest_penalty(self):
        s = qr.encode(ticket.FRONT_DOOR, "M")
        self.assertEqual(s.scores[s.mask], min(s.scores.values()))

    def test_too_big(self):
        with self.assertRaises(ValueError):
            qr.encode("x" * 500, "H")


class Ticket(unittest.TestCase):
    def run_ticket(self, *argv):
        buf = io.StringIO()
        with redirect_stdout(buf):
            self.assertEqual(ticket.main(list(argv)), 0)
        return buf.getvalue()

    def test_sample_is_deterministic(self):
        a, b = self.run_ticket("--sample"), self.run_ticket("--sample")
        self.assertEqual(a, b)
        self.assertIn("Coat no. 0142", a)
        self.assertIn("1 goose, protesting", a)
        self.assertNotIn("\x1b", a)                          # not a terminal: no colour

    def test_sample_subprocess_with_no_color(self):
        env = dict(os.environ, NO_COLOR="1")
        out = subprocess.run([sys.executable, os.path.join(HERE, "ticket.py"), "--sample"], env=env,
                             stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=10)
        self.assertEqual(out.returncode, 0)
        self.assertNotIn("\x1b", out.stdout)

    def test_invert_swaps_ink(self):
        s = qr.encode("HONK")
        plain, inv = ticket.half_blocks(s), ticket.half_blocks(s, invert=True)
        swap = {"█": " ", " ": "█", "▀": "▄", "▄": "▀"}
        self.assertEqual(["".join(swap[ch] for ch in line) for line in plain], inv)
        self.assertTrue(plain[0].strip("█") == "")           # the quiet zone is drawn, as ink

    def test_images(self):
        d = tempfile.mkdtemp(dir=os.path.join(HERE, "..", "..", "scratch", "dusty")) if os.path.isdir(
            os.path.join(HERE, "..", "..", "scratch", "dusty")) else tempfile.mkdtemp()
        try:
            out = self.run_ticket("--sample", "--svg", os.path.join(d, "t.svg"), "--pbm", os.path.join(d, "t.pbm"))
            self.assertIn("SVG written", out)
            with open(os.path.join(d, "t.pbm")) as f:
                head = f.read().split("\n")
            self.assertEqual(head[0], "P1")
            with open(os.path.join(d, "t.svg")) as f:
                self.assertIn("<svg", f.read())
        finally:
            shutil.rmtree(d)

    @unittest.skipUnless(shutil.which("zbarimg"), "zbarimg isn't installed")
    def test_zbarimg_reads_it(self):
        d = tempfile.mkdtemp()
        try:
            path = os.path.join(d, "t.pbm")
            with open(path, "w") as f:
                f.write(ticket.pbm(qr.encode(ticket.FRONT_DOOR)))
            out = subprocess.run(["zbarimg", "--raw", "-q", path], capture_output=True, text=True, timeout=30)
            self.assertEqual(out.stdout.strip(), ticket.FRONT_DOOR)
        finally:
            shutil.rmtree(d)


if __name__ == "__main__":
    unittest.main()

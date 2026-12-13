"""Tests for Gallery CC. Nothing is ever played: the .wav is only measured.

    python3 -m unittest discover -s projects/hedgehog-claim
"""
import array
import math
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import claim  # noqa: E402

REPO = os.path.abspath(os.path.join(HERE, "..", ".."))


class TheRecording(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix="hedgehog-claim-")
        cls.path = os.path.join(cls.tmp, "claim.wav")
        cls.wav, cls.cues = claim.build(cls.path)
        cls.pcm = array.array("h", cls.wav[44:])
        if sys.byteorder != "little":
            cls.pcm.byteswap()

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def windows(self, ms):
        w = int(claim.RATE * ms / 1000)
        return [math.sqrt(sum(x * x for x in self.pcm[i:i + w]) / w) for i in range(0, len(self.pcm) - w + 1, w)]

    def test_the_header_is_written_by_hand_and_right(self):
        h = self.wav[:44]
        self.assertEqual(h[0:4], b"RIFF")
        self.assertEqual(struct.unpack("<I", h[4:8])[0], len(self.wav) - 8)
        self.assertEqual(h[8:16], b"WAVEfmt ")
        size, fmt, ch, rate, byte_rate, align, bits = struct.unpack("<IHHIIHH", h[16:36])
        self.assertEqual((size, fmt, ch, rate, byte_rate, align, bits), (16, 1, 1, 16000, 32000, 2, 16))
        self.assertEqual(h[36:40], b"data")
        self.assertEqual(struct.unpack("<I", h[40:44])[0], len(self.wav) - 44)
        with open(self.path, "rb") as fh:
            self.assertEqual(fh.read(), self.wav)

    def test_short_and_small_enough_to_fit_on_the_floppy(self):
        seconds = len(self.pcm) / claim.RATE
        self.assertGreater(seconds, 20)
        self.assertLess(seconds, 60)
        self.assertLess(len(self.wav), 2_000_000)
        self.assertLessEqual(len(self.wav), claim.FLOPPY_FREE)

    def test_the_peak_is_about_minus_18_dbfs(self):
        peak = max(abs(x) for x in self.pcm)
        dbfs = 20 * math.log10(peak / 32768)
        self.assertAlmostEqual(dbfs, -18.0, delta=0.3)

    def test_no_sudden_loud_bits(self):
        w50 = sorted(self.windows(50))
        self.assertLessEqual(w50[-1], 3 * w50[int(len(w50) * 0.95)], "one 50 ms stretch stands far above the rest")
        w5 = self.windows(5)
        floor = 0.08 * max(w5)
        for i in range(10, len(w5)):
            before = max(w5[i - 10:i])
            self.assertLessEqual(w5[i], 4 * before + floor, f"a jump at {i * 5 / 1000:.2f} s")

    def test_it_starts_and_ends_in_silence(self):
        self.assertTrue(all(x == 0 for x in self.pcm[:1000]))
        self.assertTrue(all(abs(x) < 50 for x in self.pcm[-2000:]))

    def test_the_same_claim_every_time(self):
        again, _ = claim.build(os.path.join(self.tmp, "again.wav"))
        self.assertEqual(again, self.wav)

    def test_every_line_and_every_effect_is_on_the_cue_sheet_in_order(self):
        times = [t for t, _ in self.cues]
        self.assertEqual(times, sorted(times))
        sung = [w for _, w in self.cues if w.startswith("FLUTTER-V2 sings")]
        self.assertEqual(len(sung), len(claim.SONG))
        for fx in claim.EFFECTS:
            self.assertTrue(any(claim.EFFECT_NAMES[fx] in w for _, w in self.cues), fx)
        self.assertLess(times[-1], len(self.pcm) / claim.RATE)

    def test_something_is_audible_at_every_cue(self):
        for t, what in self.cues:
            i = int((t + 0.15) * claim.RATE)
            chunk = self.pcm[i:i + 4000]
            level = math.sqrt(sum(x * x for x in chunk) / len(chunk))
            self.assertGreater(level, 40, what)

    @unittest.skipUnless(shutil.which("file"), "no file(1) here")
    def test_file_agrees_it_is_wave(self):
        said = subprocess.run(["file", self.path], capture_output=True, text=True).stdout
        self.assertIn("WAVE audio", said)
        self.assertIn("16 bit, mono 16000 Hz", said)


class TheSequel(unittest.TestCase):
    def test_the_voicebank_it_continues_exists(self):
        v1 = os.path.join(REPO, "projects", "flutter-v1")
        self.assertTrue(os.path.isfile(os.path.join(v1, "README.md")))
        with open(os.path.join(v1, "lore", "06-testimony-flutter.md"), encoding="utf-8") as fh:
            promise = fh.read()
        self.assertIn("FLUTTER-V2", promise)
        self.assertIn("curfew", promise)
        with open(os.path.join(REPO, "index.html"), encoding="utf-8") as fh:
            page = fh.read()
        self.assertIn("<h2>flutter-v1</h2>", page)
        self.assertLess(page.index("<h2>flutter-v1</h2>"), page.index("<h2>hedgehog-claim</h2>"))

    def test_v2_sings_the_l_cards_v1_lost(self):
        first = claim.SONG[0][1].split()
        self.assertEqual(first, ["la", "le", "li", "lo", "lu"])
        for syl in first:
            onset, _, _ = claim.parse_syllable(syl)
            self.assertEqual(onset, ["l"])

    def test_and_its_own_name_with_the_l_in_it(self):
        shown, sung, _ = claim.SONG[-1]
        self.assertIn("Flutter", shown)
        self.assertEqual(claim.parse_syllable(sung.split()[0])[0], ["f", "l"])

    def test_the_l_cards_sample_in_git_is_what_the_voice_sings_today(self):
        with open(os.path.join(HERE, "l-cards.wav"), "rb") as fh:
            kept = fh.read()
        self.assertEqual(kept, claim.l_cards(), "remake it with: python3 claim.py --l-cards")
        self.assertLess(len(kept), 100_000)
        pcm = array.array("h", kept[44:])
        if sys.byteorder != "little":
            pcm.byteswap()
        self.assertAlmostEqual(20 * math.log10(max(abs(x) for x in pcm) / 32768), -18.0, delta=0.3)

    def test_monuzi_is_three_cards_again(self):
        self.assertEqual([claim.parse_syllable(s)[1] for s in ("mo", "nu", "zi")], [["o"], ["u"], ["i"]])


class TheForm(unittest.TestCase):
    def test_the_form_adds_up_and_is_stamped(self):
        f = claim.form()
        self.assertIn("CLAIM No. CC (200)", f)
        self.assertIn("APPROVED  (except the pillow)", f)
        for _, item, _, _, _ in claim.ITEMS:
            self.assertIn(item, f)
        beetles = sum(int(a.split()[0]) for _, _, _, a, _ in claim.ITEMS if "beetle" in a)
        paid = sum(int(a.split()[0]) for _, _, _, a, r in claim.ITEMS if "beetle" in a and r.startswith("PAID"))
        self.assertIn(f"Total claimed: 1 pound and {beetles} beetles", f)
        self.assertIn(f"Total paid:    1 pound and {paid} beetles", f)
        self.assertTrue(all(len(line) == 78 for line in f.splitlines()))

    def test_form_only_writes_nothing(self):
        out = subprocess.run([sys.executable, os.path.join(HERE, "claim.py"), "--form"],
                             capture_output=True, text=True, cwd=tempfile.gettempdir())
        self.assertEqual(out.returncode, 0)
        self.assertIn("HEDGEROW MUTUAL", out.stdout)
        self.assertNotIn("bytes", out.stdout)

    def test_syllables_parse(self):
        self.assertEqual(claim.parse_syllable("kleim"), (["k", "l"], ["e", "i"], ["m"]))
        self.assertEqual(claim.parse_syllable("bonkt"), (["b"], ["o"], ["n", "k", "t"]))
        self.assertEqual(claim.parse_syllable("thri"), (["th", "r"], ["i"], []))
        self.assertEqual(claim.parse_syllable("hej"), (["h"], ["e"], ["j"]))


if __name__ == "__main__":
    unittest.main()

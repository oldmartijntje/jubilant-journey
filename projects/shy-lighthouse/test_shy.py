"""Checks the Shy Lighthouse with numbers, never with ears (the speakers are real).

Standard library only:  python3 -m unittest discover -s projects/shy-lighthouse
"""
import io
import math
import os
import sys
import unittest
import wave
from array import array

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import shy  # noqa: E402

WAV = os.path.join(HERE, "shy-lighthouse.wav")


def frames(blob):
    with wave.open(io.BytesIO(blob)) as w:
        params = w.getparams()
        pcm = array("h", w.readframes(w.getnframes()))
    if sys.byteorder != "little":
        pcm.byteswap()
    return params, pcm


def rms(pcm, start, end):
    seg = pcm[int(start * shy.RATE):int(end * shy.RATE)]
    return math.sqrt(sum(x * x for x in seg) / len(seg)) / 32767


class ShyLighthouse(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.blob = shy.wav_bytes(shy.render(10))
        cls.params, cls.pcm = frames(cls.blob)

    def test_valid_wav(self):
        self.assertEqual(self.params.nchannels, 1)
        self.assertEqual(self.params.sampwidth, 2)
        self.assertEqual(self.params.framerate, 22050)
        self.assertEqual(self.params.comptype, "NONE")

    def test_right_length(self):
        self.assertEqual(self.params.nframes, 30 * 22050)
        self.assertEqual(len(self.pcm), 30 * 22050)

    def test_deterministic(self):
        self.assertEqual(shy.wav_bytes(shy.render(10)), self.blob)

    def test_committed_wav_matches_the_generator(self):
        with open(WAV, "rb") as fh:
            self.assertEqual(fh.read(), self.blob, "run: python3 projects/shy-lighthouse/shy.py")

    def test_small_enough_to_hang_on_the_wall(self):
        self.assertLess(len(self.blob), 2_000_000)

    def test_no_clipping(self):
        peak = max(abs(x) for x in self.pcm)
        self.assertLessEqual(peak, int(shy.PEAK * 32767) + 1)
        self.assertLess(peak, 32767)

    def test_quiet_bits_really_are_quieter(self):
        first_hoo = rms(self.pcm, 2.0, 2.55)
        foghorn = rms(self.pcm, 23.0, 26.0)
        self.assertGreater(first_hoo, rms(self.pcm, 0.2, 1.8), "the first hoo is audible over the sea")
        self.assertGreater(foghorn, 10 * first_hoo, "the foghorn is the loud bit")
        last_hoo = rms(self.pcm, 29.0, 29.4)
        self.assertLess(last_hoo, foghorn / 10, "and then it is mortified again")

    def test_courage_grows(self):
        hoos = [rms(self.pcm, s, s + length) for s, length, kind, *_ in shy.SCORE
                if kind in ("hoo?", "hoo!", "HOO", "FOGHORN")]
        self.assertEqual(hoos, sorted(hoos), "each honk is braver than the last")

    def test_no_courage_no_foghorn(self):
        _, timid = frames(shy.wav_bytes(shy.render(0)))
        self.assertLess(max(abs(x) for x in timid), 0.1 * 32767)
        self.assertLess(rms(timid, 22.3, 27.9), rms(timid, 2.0, 2.55))

    def test_exactly_one_soup_joke(self):
        self.assertEqual(self.blob.lower().count(b"soup"), 1)
        self.assertIn(b"pea-souper", self.blob)
        with open(os.path.join(HERE, "shy.py"), encoding="utf-8") as fh:
            source = fh.read().lower()
        self.assertEqual(source.count("pea-souper"), 1)

    def test_bad_courage_is_refused(self):
        with self.assertRaises(ValueError):
            shy.render(11)

    def test_describe_makes_no_file(self):
        text = shy.describe(10)
        self.assertIn("FOGHORN", text)
        self.assertIn("needs courage 6", shy.describe(5))


if __name__ == "__main__":
    unittest.main()

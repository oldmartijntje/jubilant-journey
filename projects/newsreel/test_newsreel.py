"""Checks for the Coronation Newsreel: python3 -m unittest discover -s projects/newsreel"""
import hashlib
import os
import re
import shutil
import subprocess
import sys
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import render  # noqa: E402

STAMP = re.compile(r"^(\d\d):(\d\d):(\d\d)\.(\d\d\d) --> (\d\d):(\d\d):(\d\d)\.(\d\d\d)$")


def seconds(h, m, s, ms):
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000


def cues(path):
    """Parse a WebVTT file strictly enough to catch our own mistakes: [(start, end, text lines)]."""
    with open(path, encoding="utf-8") as f:
        text = f.read()
    blocks = text.strip("\n").split("\n\n")
    assert blocks[0] == "WEBVTT", f"{path} must start with WEBVTT"
    out = []
    for b in blocks[1:]:
        lines = b.split("\n")
        if not STAMP.match(lines[0]):
            lines = lines[1:]  # a cue identifier
        m = STAMP.match(lines[0])
        assert m, f"bad timing line in {path}: {lines[0]!r}"
        g = m.groups()
        out.append((seconds(*g[:4]), seconds(*g[4:]), lines[1:]))
    return out


class Frames(unittest.TestCase):
    def test_length_is_a_newsreel(self):
        self.assertTrue(30 <= render.TOTAL / render.FPS <= 60, render.TOTAL / render.FPS)
        self.assertTrue(12 <= render.FPS <= 18)

    def test_frame_dimensions(self):
        for f in (0, 100, render.TOTAL - 1):
            for steady in (False, True):
                self.assertEqual(len(render.frame(f, steady)), render.W * render.H)
        data = render.pgm(render.frame(5))
        self.assertTrue(data.startswith(b"P5\n480 360\n255\n"))
        self.assertEqual(len(data), len(b"P5\n480 360\n255\n") + 480 * 360)

    def test_every_shot_draws(self):
        for start, n, _ in render.timeline():
            for f in (start, start + n // 2, start + n - 1):
                self.assertEqual(len(render.draw(f).px), render.W * render.H)
                self.assertLessEqual(max(render.draw(f).px), 15)
        with self.assertRaises(IndexError):
            render.draw(render.TOTAL)

    def test_a_frame_is_the_same_every_time(self):
        a = hashlib.sha256(render.frame(300)).hexdigest()
        render.frame(12)  # drawing other frames first changes nothing
        render.frame(299)
        self.assertEqual(hashlib.sha256(render.frame(300)).hexdigest(), a)

    def test_a_frame_is_the_same_in_another_process(self):
        code = "import hashlib, render; print(hashlib.sha256(render.frame(444)).hexdigest())"
        env = dict(os.environ, PYTHONHASHSEED="12345")
        got = subprocess.run([sys.executable, "-c", code], cwd=HERE, env=env, stdin=subprocess.DEVNULL,
                             capture_output=True, text=True, check=True).stdout.strip()
        self.assertEqual(got, hashlib.sha256(render.frame(444)).hexdigest())

    def test_the_film_stock_does_something_and_the_steady_print_does_less(self):
        f = 300
        grainy, steady = render.frame(f), render.frame(f, steady=True)
        self.assertNotEqual(grainy, steady)
        # the steady print never flickers: two frames of the same card are identical
        start = render.timeline()[2][0]
        self.assertEqual(render.frame(start + 1, True), render.frame(start + 2, True))
        self.assertNotEqual(render.frame(start + 1), render.frame(start + 2))

    def test_vignette_darkens_the_corners(self):
        field = render.fields(True)[0]
        self.assertLess(field[2 * 480 + 2], field[180 * 480 + 240])
        lut = render.lut(1.0)
        self.assertLess(lut[field[2 * 480 + 2] + 15], lut[field[180 * 480 + 240] + 15])


class Words(unittest.TestCase):
    def test_vtt_files_are_up_to_date(self):
        for name, body in (("newsreel.vtt", render.captions()), ("descriptions.vtt", render.descriptions()),
                           ("script.txt", render.script())):
            with open(os.path.join(HERE, name), encoding="utf-8") as f:
                self.assertEqual(f.read().rstrip("\n"), body.rstrip("\n"), f"{name} is stale: run render.py --text")

    def test_vtt_timestamps_increase_and_do_not_overlap(self):
        for name in ("newsreel.vtt", "descriptions.vtt"):
            cs = cues(os.path.join(HERE, name))
            self.assertTrue(cs, name)
            last_end = 0.0
            for start, end, text in cs:
                self.assertLess(start, end, name)
                self.assertGreaterEqual(start, last_end, f"{name}: cue at {start} overlaps the one before")
                self.assertTrue(text and all(t.strip() for t in text), name)
                self.assertNotIn("<", "".join(text))
                last_end = end
            self.assertLessEqual(last_end, render.TOTAL / render.FPS + 0.001)

    def test_descriptions_cover_the_whole_film(self):
        cs = cues(os.path.join(HERE, "descriptions.vtt"))
        self.assertEqual(cs[0][0], 0.0)
        self.assertAlmostEqual(cs[-1][1], render.TOTAL / render.FPS, places=3)
        for (_, end, _), (start, _, _) in zip(cs, cs[1:]):
            self.assertAlmostEqual(end, start, places=3)

    def test_every_intertitle_is_captioned_and_in_the_page(self):
        captions = " ".join(" ".join(t) for _, _, t in cues(os.path.join(HERE, "newsreel.vtt")))
        with open(os.path.join(HERE, "index.html"), encoding="utf-8") as f:
            page = f.read().replace("&quot;", '"').replace("&amp;", "&")
        page = " ".join(page.split())
        for kind, _, payload, _ in render.SHOTS:
            if kind == "card":
                for line in payload:
                    words = render.plain(line.lstrip("#"))
                    if words:
                        self.assertIn(words, " ".join(captions.split()))
                        self.assertIn(words, page, f"the transcript in index.html is missing {words!r}")

    def test_script_flag_is_quick_and_needs_no_stdin(self):
        t0 = time.monotonic()
        r = subprocess.run([sys.executable, os.path.join(HERE, "render.py"), "--script"], stdin=subprocess.DEVNULL,
                           capture_output=True, text=True, timeout=10, env=dict(os.environ, PATH=""))
        self.assertLess(time.monotonic() - t0, 10)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("IS THIS?!", r.stdout)
        self.assertEqual(r.stdout, render.script())
        self.assertIn("SCENE", r.stdout)


class Page(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(HERE, "index.html"), encoding="utf-8") as f:
            self.page = f.read()

    def test_no_autoplay_and_both_tracks(self):
        self.assertNotIn("autoplay", self.page.lower().replace("no autoplay", ""))
        self.assertRegex(self.page, r'<track[^>]*kind="captions"[^>]*default')
        self.assertRegex(self.page, r'<track[^>]*kind="descriptions"')
        self.assertIn("<video", self.page)
        self.assertIn("controls", self.page)
        self.assertNotIn("PaymentRequest", self.page)


@unittest.skipUnless(shutil.which("ffprobe"), "ffprobe is not installed")
class Silence(unittest.TestCase):
    def test_the_films_have_no_audio_stream(self):
        for name in ("newsreel.webm", "newsreel-steady.webm"):
            path = os.path.join(HERE, name)
            self.assertTrue(os.path.exists(path), name)
            self.assertLess(os.path.getsize(path), 2_000_000, name)
            out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", path],
                                 stdin=subprocess.DEVNULL, capture_output=True, text=True, check=True).stdout.split()
            self.assertEqual(out, ["video"], f"{name} must hold one video stream and nothing else")


if __name__ == "__main__":
    unittest.main()

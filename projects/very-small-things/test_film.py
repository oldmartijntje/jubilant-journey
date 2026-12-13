"""Tests for The Museum of Very Small Things. python3 -m unittest discover -s projects/very-small-things"""

import json
import os
import shutil
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import render  # noqa: E402

HAVE_FFMPEG = bool(shutil.which("ffmpeg") and shutil.which("ffprobe"))


class TheScript(unittest.TestCase):
    def test_short_and_in_order(self):
        self.assertLess(render.duration(), 60)
        starts = [s[1] for s in render.shots()]
        self.assertEqual(starts, sorted(starts))
        for a, b, style, text in render.captions():
            self.assertLess(a, b)
            self.assertLessEqual(len(text), 66, text)     # fits across the frame
            self.assertTrue(text.isascii())

    def test_the_captions_file_matches_the_script(self):
        with open(render.VTT, encoding="utf-8") as f:
            self.assertEqual(f.read(), render.vtt())
        self.assertEqual(render.vtt().count(" --> "), len(render.captions()))

    def test_the_title_cards(self):
        cards = render.cards()
        for ex in render.EXHIBITS:
            self.assertIn(ex[1], cards)
        self.assertIn("Nothing is played here", cards)


class TheFrames(unittest.TestCase):
    def test_a_frame_is_gray_bytes_and_the_same_every_time(self):
        n = int((render.TITLE_S + 5.5) * render.FPS)
        a = render.frame(n)
        self.assertEqual(len(a), render.W * render.H)
        self.assertEqual(a, render.frame(n))

    def test_the_glass_makes_the_small_thing_large(self):
        def ink(m):   # pixels inside the glass that show the semicolon
            hits = 0
            for y in range(render.H):
                for x in range(render.W):
                    if (x - render.OBJ_X) ** 2 + (y - render.OBJ_Y) ** 2 < render.LENS_R ** 2:
                        wx, wy = render.through_glass(render.OBJ_X, render.OBJ_Y, m, x, y)
                        u, v = (wx - render.OBJ_X) / render.OBJ_R, (wy - render.OBJ_Y) / render.OBJ_R
                        hits += render.specimen("semicolon", u, v) is not None
            return hits
        self.assertLess(ink(1.0), 10)
        self.assertGreater(ink(render.MAGNIFY), 100 * ink(1.0))
        path = render.lens_path(5.0)
        self.assertEqual(path, (render.OBJ_X, render.OBJ_Y, path[2]))
        self.assertGreater(path[2], 10)

    def test_the_iris_closes(self):
        last = render.frame(render.frames() - 1)
        self.assertEqual(max(last), 0)


@unittest.skipUnless(HAVE_FFMPEG, "ffmpeg is not installed")
class TheFilm(unittest.TestCase):
    def probe(self):
        out = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", render.FILM],
                             capture_output=True, text=True, check=True).stdout
        return json.loads(out)

    def test_small_short_silent(self):
        info = self.probe()
        self.assertLess(os.path.getsize(render.FILM), 3_000_000)
        self.assertLess(float(info["format"]["duration"]), 60)
        kinds = [s["codec_type"] for s in info["streams"]]
        self.assertEqual(kinds, ["video"])                   # no sound track at all
        v = info["streams"][0]
        self.assertEqual((v["width"], v["height"]), (render.OUT_W, render.OUT_H))

    def test_every_frame_has_no_colour(self):
        """Every chroma sample of every frame, decoded, is neutral: 128, give or take the encoder's 1."""
        w, h = render.OUT_W, render.OUT_H
        y_size, c_size = w * h, (w // 2) * (h // 2)
        proc = subprocess.Popen(["ffmpeg", "-v", "error", "-i", render.FILM, "-f", "rawvideo", "-pix_fmt", "yuv420p", "-"],
                                stdout=subprocess.PIPE)
        count = 0
        while True:
            buf = proc.stdout.read(y_size + 2 * c_size)
            if len(buf) < y_size + 2 * c_size:
                break
            chroma = buf[y_size:]
            # 128 is no colour. VP9 rounds a few samples to 129 (a tint of 1/255 nobody can see); nothing more.
            self.assertEqual(chroma.count(128) + chroma.count(127) + chroma.count(129), len(chroma),
                             f"colour in frame {count}")
            count += 1
        proc.wait()
        self.assertEqual(count, render.frames())

    def test_some_frames_decoded_to_rgb_are_gray(self):
        w, h = render.OUT_W, render.OUT_H
        for t in (3.0, 18.5, 30.0, 41.0):
            rgb = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", render.FILM, "-frames:v", "1",
                                  "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
            self.assertEqual(len(rgb), w * h * 3)
            self.assertTrue(rgb[0::3] == rgb[1::3] == rgb[2::3], f"colour at {t} s")


if __name__ == "__main__":
    unittest.main()

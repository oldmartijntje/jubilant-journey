import json
import os
import re
import shutil
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import vend  # noqa: E402


class Screenplay(unittest.TestCase):
    def test_chapters_are_back_to_back(self):
        self.assertEqual(vend.CHAPTERS[0][2], vend.TOC_CARD[1])
        for a, b in zip(vend.CHAPTERS, vend.CHAPTERS[1:]):
            self.assertEqual(a[3], b[2])
        self.assertEqual(vend.CHAPTERS[-1][3], vend.END_CARD[0])

    def test_the_table_of_contents_is_tiny(self):
        lines = vend.toc_lines()
        self.assertEqual(len(lines), 1 + len(vend.CHAPTERS))
        self.assertLessEqual(max(map(len, lines)), 26)
        w, h = vend.TOC_SIZE
        self.assertLess(w * h, vend.W * vend.H / 15)  # under a fifteenth of the screen

    def test_every_opinion_fits_on_the_display(self):
        for _, text, face in vend.LED:
            self.assertLessEqual(len(vend.wrap_led(text)), 7, text)
            self.assertEqual(len(face), 5)

    def test_every_opinion_is_inside_a_chapter(self):
        for start, end, _, _ in vend.led_windows():
            self.assertLess(start, end)
            self.assertIsNotNone(vend.chapter_at(start))

    def test_the_machine_is_right_about_the_time(self):
        t = next(t for t, text, _ in vend.LED if "WATCHED FOR" in text)
        said = int(re.search(r"(\d+) SECONDS", next(x for _, x, _ in vend.LED if "WATCHED" in x)).group(1))
        self.assertEqual(int(t), said)

    def test_bloop_eats_the_semicolon_and_only_the_semicolon(self):
        before = next(x for _, x, _ in vend.LED if ";" in x)
        after = vend.LED[[x for _, x, _ in vend.LED].index(before) + 1][1]
        self.assertEqual(before.replace(";", " "), after)
        self.assertIsNone(vend.STOCK["C"][0])  # the semicolon spiral is empty, naturally

    def test_every_sound_has_a_recipe_and_a_caption(self):
        for i, (_, kind) in enumerate(vend.SOUNDS):
            self.assertIn(kind, vend.SOUND_WORDS)
            vend.sfx(kind, i)

    def test_drops_come_from_real_spirals(self):
        for what, code, falls, lands, gone, color in vend.DROPS:
            item = vend.STOCK[code[0]][int(code[1]) - 1]
            self.assertEqual(item[1], color, what)
            self.assertLess(falls, lands)
            self.assertLess(lands, gone)

    def test_text_files_are_up_to_date(self):
        for name, body in (("captions.vtt", vend.captions_vtt()), ("chapters.vtt", vend.chapters_vtt()),
                           ("script.txt", vend.screenplay())):
            with open(os.path.join(HERE, name), encoding="utf-8") as f:
                self.assertEqual(f.read(), body, name + " is stale: run vend.py --text")

    def test_captions_are_well_formed(self):
        stamp = re.compile(r"^\d\d:\d\d\.\d\d\d --> \d\d:\d\d\.\d\d\d$")
        lines = vend.captions_vtt().splitlines()
        self.assertEqual(lines[0], "WEBVTT")
        self.assertTrue(sum(1 for l in lines if stamp.match(l)) > 30)
        for a, b, _ in vend.caption_cues():
            self.assertLessEqual(0, a)
            self.assertLess(a, b)
            self.assertLessEqual(b, vend.LENGTH)


@unittest.skipUnless(shutil.which("ffprobe"), "no ffprobe here")
class Film(unittest.TestCase):
    def probe(self):
        out = subprocess.run(["ffprobe", "-v", "error", "-print_format", "json", "-show_format",
                              "-show_streams", "-show_chapters", os.path.join(HERE, "vending.webm")],
                             capture_output=True, text=True, check=True).stdout
        return json.loads(out)

    def test_the_film(self):
        info = self.probe()
        self.assertAlmostEqual(float(info["format"]["duration"]), vend.LENGTH, delta=0.5)
        self.assertEqual(sorted(s["codec_type"] for s in info["streams"]), ["audio", "video"])
        self.assertLess(os.path.getsize(os.path.join(HERE, "vending.webm")), 2 * 1024 * 1024)

    def test_the_film_has_the_tiny_table_of_contents_inside(self):
        titles = [c["tags"]["title"] for c in self.probe()["chapters"]]
        self.assertEqual(titles, ["%s. %s" % (c[0], c[1]) for c in vend.CHAPTERS])


if __name__ == "__main__":
    unittest.main()

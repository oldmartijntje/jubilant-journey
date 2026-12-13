"""Checks the cloud's appeal with numbers and text, never with ears (the speakers are real).

Standard library only:  python3 -m unittest discover -s projects/cloud-appeal
"""
import os
import re
import struct
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import compare  # noqa: E402
import pdread  # noqa: E402
import render  # noqa: E402

GALLERY = re.compile(r"Gallery ([IVXLCDM]+)\b")
_HEARING = {}


def hearing():
    """The full hearing, rendered once for every test that wants it (about a second)."""
    if "court" not in _HEARING:
        _HEARING["court"] = render.hold()
    return _HEARING["court"]


class Reading(unittest.TestCase):
    def test_the_records_and_their_escapes(self):
        recs = pdread.records("#X msg 1 2 open x.wav \\, start, f 30;\n#X text 3 4 a \\; b;")
        self.assertEqual(recs[0], [["#X", "msg", "1", "2", "open", "x.wav", "\\,", "start"], ["f", "30"]])
        p = pdread.parse("#N canvas 0 0 100 100 10;\n#X msg 1 2 open x.wav \\, start, f 30;\n"
                         "#X msg 1 2 \\; pd dsp 1;\n#X obj 5 5 osc~ 440;\n#X connect 0 0 1 0;")
        self.assertEqual(p.boxes[0].atoms, ["open", "x.wav", ",", "start"])
        self.assertEqual(p.boxes[0].width, 30)
        self.assertEqual(pdread.sends(p.boxes[1]), [["pd", "dsp", 1.0]])
        self.assertEqual(p.boxes[2].args, [440.0])
        self.assertEqual(p.wires, [(0, 0, 1, 0)])

    def test_not_a_patch(self):
        with self.assertRaises(ValueError):
            pdread.parse("hello;")
        with self.assertRaises(ValueError):
            pdread.parse("#N canvas 0 0 1 1 10;\n#X obj 1 1 osc~")

    def test_the_hearing_is_in_order(self):
        p = pdread.load(render.PATCH)
        self.assertEqual(pdread.check(p), [])
        names = [b.name for b in p.boxes if b.kind == "obj"]
        for needed in ("loadbang", "osc~", "noise~", "lop~", "vline~", "writesf~", "print"):
            self.assertIn(needed, names)
        self.assertGreater(len(p.wires), 80)

    def test_the_checker_objects(self):
        base = "#N canvas 0 0 1 1 10;\n#X obj 1 1 osc~ 440;\n#X obj 1 1 print;\n#X text 1 1 a note;\n"
        cases = {
            "#X connect 0 0 1 0;": "control inlet",          # a signal into [print]
            "#X connect 0 1 1 0;": "no outlet 1",
            "#X connect 0 0 9 0;": "no box 9",
            "#X connect 2 0 1 0;": "no outlet 0",            # out of a comment
        }
        for wire, words in cases.items():
            problems = pdread.check(pdread.parse(base + wire))
            self.assertTrue(any(words in p for p in problems), (wire, problems))
        self.assertTrue(pdread.check(pdread.parse(base + "#X obj 1 1 dac~;")))
        self.assertTrue(pdread.check(pdread.parse(base + "#X obj 1 1 expr~ $v1;")))
        loop = "#N canvas 0 0 1 1 10;\n#X obj 1 1 +~;\n#X obj 1 1 *~ 2;\n#X connect 0 0 1 0;\n#X connect 1 0 0 0;"
        self.assertTrue(any("loop" in p for p in pdread.check(pdread.parse(loop))))

    def test_the_court_never_reaches_the_speakers(self):
        p = pdread.load(render.PATCH)
        self.assertFalse([b for b in p.boxes if b.kind == "obj" and b.name in ("dac~", "adc~")])
        players = ("ap" + "lay", "pap" + "lay", "pw-" + "play", "ff" + "play", "Audio" + "Context")
        for name in os.listdir(HERE):
            if name.endswith((".py", ".pd", ".md", ".sh")):
                with open(os.path.join(HERE, name), encoding="utf-8") as f:
                    text = f.read()
                for word in players:
                    self.assertNotIn(word, text, f"{name} mentions {word}")


class TheTranscript(unittest.TestCase):
    def test_every_line_is_read_out_in_order(self):
        court = render.hold(sound=False)
        self.assertEqual(len(court.transcript), 19)
        times = [t for t, _, _ in court.transcript]
        self.assertEqual(times, sorted(times))
        self.assertEqual(court.transcript[0][1:], ("REPORTER", "In re: Soup. Gallery CLXV. The appeal resumes "
                                                   "before His Worship Mayor Mittens."))
        self.assertIn("rated FAIR with sunny spells", " ".join(t for _, _, t in court.transcript))

    def test_no_commas_or_semicolons_for_bloop(self):
        # Pd would read them as message separators, and Bloop would eat them anyway
        for _, _, text in render.hold(sound=False).transcript:
            self.assertNotRegex(text, r"[,;$\\{}]")

    def test_every_gallery_the_reporter_names_is_real(self):
        with open(os.path.join(REPO, "index.html"), encoding="utf-8") as f:
            html = f.read()
        hung = {}
        for m in re.finditer(r"<h2>([^<]+)</h2>\s*<div class=\"meta\">([^\n]*)</div>", html):
            for g in GALLERY.findall(m.group(2)):
                hung.setdefault(g, set()).add(m.group(1))
        named = {g for _, _, t in render.hold(sound=False).transcript for g in GALLERY.findall(t)}
        self.assertEqual(named, {"CLXV", "CLIX", "CLXI", "IV", "CCXVII", "XVI"})
        for g in named:
            self.assertIn(g, hung, f"Gallery {g} is not hanging upstairs")
        self.assertEqual(hung["CLXV"], {"soup-appeal"})
        self.assertEqual(hung["CLIX"], {"shy-lighthouse"})
        self.assertEqual(hung["XVI"], {"thunderstorm"})
        # two exhibits share Gallery IV, which is why the clerk has to say which one
        self.assertEqual(hung["IV"], {"icon-horoscope", "repo-weather"})

    def test_every_mix_up_is_put_right(self):
        lines = render.hold(sound=False).transcript
        for k, (_, who, text) in enumerate(lines):
            if who == "REPORTER" and GALLERY.search(text):
                self.assertLess(k + 1, len(lines), "the reporter has the last word on a mix-up")
                self.assertNotEqual(lines[k + 1][1], "REPORTER", f"nobody corrects: {text}")
        self.assertEqual(lines[-1][1:], ("REPORTER", "The cloud remains fluffy. Biscuits are served anyway."))

    def test_the_timed_transcript_fits_80_columns(self):
        for line in render.transcript_lines(render.hold(sound=False)):
            self.assertLessEqual(len(line), 80)


class TheSound(unittest.TestCase):
    def test_gentle_and_the_right_length(self):
        s = hearing().samples()
        self.assertAlmostEqual(len(s) / render.RATE, 41.0, delta=0.05)
        self.assertLess(max(abs(v) for v in s), 0.2)
        self.assertEqual(max(abs(v) for v in s[: render.RATE * 2]), 0.0, "silence before Morag arrives")
        self.assertLess(max(abs(v) for v in s[-render.RATE // 2:]), 0.01, "she has gone by the end")

    def test_the_wav_on_the_wall_is_the_patch(self):
        rate, wall = compare.read_wav(render.WAV)
        self.assertEqual(rate, render.RATE)
        fresh = render.to_pcm16(hearing().samples())
        self.assertEqual(len(wall), len(fresh))
        self.assertLessEqual(max(abs(a * 32768 - b) for a, b in zip(wall, fresh)), 2.0)

    def test_noise_is_pds_own_recipe(self):
        p = pdread.parse("#N canvas 0 0 1 1 10;\n#X obj 1 1 noise~;\n#X obj 1 1 writesf~ 1;\n"
                         "#X msg 1 1 \\; pd dsp 1;\n#X obj 1 1 loadbang;\n#X msg 1 1 start;\n"
                         "#X connect 0 0 1 0;\n#X connect 3 0 2 0;\n#X connect 3 0 4 0;\n#X connect 4 0 1 0;")
        court = render.Court(p, limit_ms=1).run()
        first = court.samples()[:2]
        val = 307 * 1319
        expect = []
        for _ in range(2):
            expect.append(((val & 0x7FFFFFFF) - 0x40000000) / 0x40000000)
            val = (val * 435898247 + 382842987) & 0xFFFFFFFF
        self.assertEqual(list(first), expect)

    def test_vline_ramps_from_where_it_is(self):
        court = render.Court(pdread.parse("#N canvas 0 0 1 1 10;\n#X obj 1 1 vline~;"), rate=1000)
        court.receive(0, 0, [1.0, 10.0, 5.0])     # to 1 over 10 ms, starting in 5 ms
        st = court.state[0]
        y = court.vline_block(st, 0)
        self.assertEqual(y[:6], [0.0] * 6)
        self.assertAlmostEqual(y[10], 0.5)
        self.assertEqual(y[15:20], [1.0] * 5)


class Comparing(unittest.TestCase):
    def wav(self, samples, rate=render.RATE, data_size=None):
        tmp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
        tmp.close()
        render.write_wav(tmp.name, samples, rate)
        if data_size is not None:                      # as if Pd quit before writesf~ filled in the header
            with open(tmp.name, "r+b") as f:
                f.seek(40)
                f.write(struct.pack("<I", data_size))
        self.addCleanup(os.unlink, tmp.name)
        return tmp.name

    def raw_lines(self):
        return [f"{n}: {t}" for _, n, t in hearing().transcript]

    def test_the_same_story(self):
        rate, pcm = compare.read_wav(self.wav(hearing().samples(), data_size=0xFFFFFFFF))
        complaints, _ = compare.compare(rate, pcm, self.raw_lines(), ours=hearing())
        self.assertEqual(complaints, [])

    def test_a_different_story(self):
        s = list(hearing().samples())
        loud = [v * 3 for v in s]
        complaints, _ = compare.compare(render.RATE, loud, self.raw_lines(), ours=hearing())
        self.assertTrue(any("dB" in c for c in complaints))
        short = s[: render.RATE * 30]
        complaints, _ = compare.compare(render.RATE, short, self.raw_lines(), ours=hearing())
        self.assertTrue(any("lengths differ" in c for c in complaints))
        lines = self.raw_lines()
        lines[3] = "MORAG: HONK"
        complaints, report = compare.compare(render.RATE, s, lines, ours=hearing())
        self.assertIn("the transcripts differ", complaints)
        self.assertIn("MORAG: HONK", "\n".join(report))

    def test_reading_pds_console(self):
        log = "warning: no audio\nREPORTER: In re: Soup.\nerror: nothing\nCOURT: State your grievance.\n"
        self.assertEqual(compare.pd_transcript(log), ["REPORTER: In re: Soup.", "COURT: State your grievance."])


if __name__ == "__main__":
    unittest.main()

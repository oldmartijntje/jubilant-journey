#!/usr/bin/env python3
"""Tests for the Residents' Ringtone Pack. Run: python3 projects/ringtones/test.py
Nothing here makes a sound."""

import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import wave

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rtttl  # noqa: E402
from rtttl import RTTTLError, parse  # noqa: E402


class Defaults(unittest.TestCase):
    def test_explicit_defaults(self):
        t = parse("Test:d=8,o=5,b=125:c")
        self.assertEqual((t.duration, t.octave, t.bpm), (8, 5, 125))
        self.assertEqual((t.notes[0].duration, t.notes[0].octave), (8, 5))

    def test_spec_defaults_when_missing(self):
        t = parse("Test::c")
        self.assertEqual((t.duration, t.octave, t.bpm), (4, 6, 63))

    def test_defaults_any_order_spaces_and_case(self):
        t = parse("Test: B=200 , d=16, O=7 :c")
        self.assertEqual((t.duration, t.octave, t.bpm), (16, 7, 200))

    def test_partial_defaults(self):
        t = parse("Test:b=100:c")
        self.assertEqual((t.duration, t.octave, t.bpm), (4, 6, 100))


class Notes(unittest.TestCase):
    def test_note_overrides(self):
        n = parse("T:d=4,o=5,b=120:16g#7")
        self.assertEqual(n.notes[0].pitch, "g#")
        self.assertEqual((n.notes[0].duration, n.notes[0].octave), (16, 7))

    def test_sharps(self):
        notes = parse("T:o=5:c#,d#,f#,g#,a#").notes
        self.assertEqual([n.pitch for n in notes], ["c#", "d#", "f#", "g#", "a#"])
        self.assertEqual(notes[0].midi - 1, parse("T:o=5:c").notes[0].midi)

    def test_dotted_after_note_and_after_octave(self):
        a, b, c = parse("T:d=4,o=5,b=60:4c.,4c6.,8e.6").notes
        self.assertTrue(a.dotted and b.dotted and c.dotted)
        self.assertEqual(c.octave, 6)
        self.assertAlmostEqual(a.ms, 1500.0)
        self.assertAlmostEqual(c.ms, 750.0)

    def test_pauses(self):
        t = parse("T:d=4,o=5,b=60:p,8p,2p.,c")
        self.assertTrue(all(n.is_pause for n in t.notes[:3]))
        self.assertEqual(t.notes[2].ms, 3000.0)
        self.assertEqual(t.notes[0].freq, 0.0)

    def test_h_is_b(self):
        self.assertEqual(parse("T::h").notes[0].midi, parse("T::b").notes[0].midi)

    def test_frequencies(self):
        a5, a4, c6 = parse("T::a5,a4,c6").notes
        self.assertAlmostEqual(a5.freq, 880.0)
        self.assertAlmostEqual(a4.freq, 440.0)
        self.assertAlmostEqual(c6.freq, 1046.502, places=2)

    def test_octave_bounds(self):
        for good in ("c4", "b7", "p4"):
            parse(f"T::{good}")
        for bad in ("c3", "c8", "c0"):
            with self.assertRaisesRegex(RTTTLError, "octave .* out of range"):
                parse(f"T::{bad}")
        for bad in ("o=3", "o=8"):
            with self.assertRaisesRegex(RTTTLError, "octave"):
                parse(f"T:{bad}:c")


class Durations(unittest.TestCase):
    def test_against_bpm(self):
        # b is quarter notes per minute: at 120 bpm a quarter is 500 ms
        cases = {(4, 120): 500, (8, 120): 250, (1, 120): 2000, (2, 60): 2000,
                 (16, 150): 100, (32, 125): 60}
        for (d, b), ms in cases.items():
            t = parse(f"T:d={d},b={b}:c")
            self.assertAlmostEqual(t.notes[0].ms, ms, msg=f"d={d} b={b}")

    def test_dotted_is_one_and_a_half(self):
        self.assertAlmostEqual(rtttl.note_ms(4, 100, True), 1.5 * rtttl.note_ms(4, 100))

    def test_total(self):
        t = parse("T:d=4,b=120:c,8d,8e,2f.")
        self.assertAlmostEqual(t.total_ms, 500 + 250 + 250 + 1500)


class Malformed(unittest.TestCase):
    def bad(self, text, pattern):
        with self.assertRaisesRegex(RTTTLError, pattern):
            parse(text)

    def test_structure(self):
        self.bad("", "empty")
        self.bad("# only a comment", "empty")
        self.bad("Name:d=4,c,d", "three parts")
        self.bad("A:b:c:d", "three parts")
        self.bad(":d=4:c", "name")
        self.bad("Waytoolongname::c", "10")
        self.bad("T:d=4:", "no notes")

    def test_defaults(self):
        self.bad("T:d=3:c", "duration 3")
        self.bad("T:x=4:c", "unknown key 'x'")
        self.bad("T:d4:c", "key=value")
        self.bad("T:b=fast:c", "whole number")
        self.bad("T:b=10:c", "out of range")
        self.bad("T:b=901:c", "out of range")
        self.bad("T:d=4,d=8:c", "twice")

    def test_notes(self):
        self.bad("T::c,,d", "empty note")
        self.bad("T::c,", "empty note")
        self.bad("T::z", "unknown note 'z'")
        self.bad("T::64c", "duration 64")
        self.bad("T::3c", "duration 3")
        self.bad("T::p#", "pause can't be sharp")
        self.bad("T::e#", "no e#.*f")
        self.bad("T::b#", "no b#")
        self.bad("T::4c..", "one dot")
        self.bad("T::4.c", "dot goes after")
        self.bad("T::c##", "can't read")

    def test_error_says_which_note(self):
        with self.assertRaisesRegex(RTTTLError, r"note 3 \('q'\)"):
            parse("T::c,d,q,e")


class Synth(unittest.TestCase):
    TONE = "Synth:d=8,o=5,b=160:c,e,g,p,4c6.,16a#"

    def test_deterministic(self):
        a = rtttl.render_samples(parse(self.TONE))
        b = rtttl.render_samples(parse(self.TONE))
        self.assertEqual(a, b)
        self.assertEqual(len(a), round(parse(self.TONE).total_ms * rtttl.SAMPLE_RATE / 1000))

    def test_wav_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            p1, p2 = os.path.join(tmp, "a.wav"), os.path.join(tmp, "b.wav")
            rtttl.write_wav(parse(self.TONE), p1)
            rtttl.write_wav(parse(self.TONE), p2)
            with open(p1, "rb") as f1, open(p2, "rb") as f2:
                self.assertEqual(hashlib.sha256(f1.read()).digest(),
                                 hashlib.sha256(f2.read()).digest())
            with wave.open(p1) as w:
                self.assertEqual((w.getnchannels(), w.getsampwidth(), w.getframerate()),
                                 (1, 1, rtttl.SAMPLE_RATE))

    def test_pause_is_silent_and_notes_are_square(self):
        data = rtttl.render_samples(parse("T:d=4,b=120:p,a5"))
        half = len(data) // 2
        self.assertEqual(set(data[:half]), {128})
        self.assertEqual(len(set(data[half:])), 3)   # high, low, and the gap

    def test_pitch_by_zero_crossings(self):
        data = rtttl.render_samples(parse("T:d=1,b=60:a5"))   # 4 s of 880 Hz
        rises = sum(1 for x, y in zip(data, data[1:]) if x < 128 < y)
        self.assertAlmostEqual(rises / 4.0, 880, delta=3)


class Phone(unittest.TestCase):
    def test_phone_text(self):
        buf = io.StringIO()
        rtttl.run_phone(rtttl.resolve("gerald"), out=buf, animate=False)
        text = buf.getvalue()
        self.assertIn("Incoming call:", text)
        self.assertIn("GERALD", text)
        self.assertIn("Missed call: GERALD", text)

    def test_frame_lines_line_up(self):
        frame = rtttl.phone_frame(rtttl.resolve("bloop"), 5).splitlines()
        screen = [line for line in frame if line.startswith(" |  |")]
        self.assertEqual(len({len(line) for line in screen}), 1)

    def test_animation_sleeps_in_tempo(self):
        slept = []
        tone = parse("T:d=4,b=120:c,d")
        rtttl.run_phone(tone, speed=2, out=io.StringIO(), animate=True, sleep=slept.append)
        self.assertEqual(slept, [0.25, 0.25])


class Shipped(unittest.TestCase):
    def test_eight_to_twelve_tones(self):
        self.assertTrue(8 <= len(rtttl.shipped_tones()) <= 12)

    def test_every_tone_parses_and_has_metadata(self):
        for path in rtttl.shipped_tones():
            with self.subTest(path=os.path.basename(path)):
                t = rtttl.load(path)
                self.assertTrue(t.title and t.caller and t.missed)
                self.assertLessEqual(len(t.name), 10)
                self.assertLess(t.total_ms, 15000)
                self.assertFalse(re.search(r"\s", t.source))

    def test_index_html_matches_files(self):
        with open(os.path.join(rtttl.HERE, "index.html"), encoding="utf-8") as f:
            html = f.read()
        block = re.search(r"const TONES = (\[.*?\n\]);", html, re.S).group(1)
        page = {t["file"]: t for t in json.loads(block.replace(",\n]", "\n]"))}
        files = {os.path.basename(p): rtttl.load(p) for p in rtttl.shipped_tones()}
        self.assertEqual(set(page), set(files))
        for name, tone in files.items():
            self.assertEqual(page[name]["rtttl"], tone.source)
            self.assertEqual(page[name]["title"], tone.title)

    def test_recordings_exist(self):
        for path in rtttl.shipped_tones():
            stem = os.path.splitext(os.path.basename(path))[0]
            ogg = os.path.join(rtttl.RECORDINGS_DIR, stem + ".ogg")
            self.assertTrue(os.path.isfile(ogg), ogg)
            self.assertLess(os.path.getsize(ogg), 64 * 1024)

    @unittest.skipUnless(shutil.which("node"), "node not installed")
    def test_browser_parser_agrees(self):
        script = ("const R=require(process.argv[1]);const fs=require('fs');"
                  "const out={};for(const f of process.argv.slice(2)){"
                  "const t=R.parse(fs.readFileSync(f,'utf8'));"
                  "out[f]=t.notes.map(n=>[n.ms,Math.round(n.freq*1000)]);}"
                  "console.log(JSON.stringify(out));")
        tones = rtttl.shipped_tones()
        res = subprocess.run(["node", "-e", script, os.path.join(rtttl.HERE, "rtttl.js"), *tones],
                             capture_output=True, text=True, check=True)
        js = json.loads(res.stdout)
        for path in tones:
            py = [[n.ms, round(n.freq * 1000)] for n in rtttl.load(path).notes]
            self.assertEqual(len(js[path]), len(py))
            for (jm, jf), (pm, pf) in zip(js[path], py):
                self.assertAlmostEqual(jm, pm)
                self.assertEqual(jf, pf)


class CommandLine(unittest.TestCase):
    def test_bad_input_exit_code(self):
        err = io.StringIO()
        old = sys.stderr
        sys.stderr = err
        try:
            self.assertEqual(rtttl.main(["T::q"]), 2)
        finally:
            sys.stderr = old
        self.assertIn("unknown note 'q'", err.getvalue())


if __name__ == "__main__":
    unittest.main(verbosity=1)

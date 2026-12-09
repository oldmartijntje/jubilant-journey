"""Inspections for the Requiem for the Last Semicolon. Stdlib unittest. Nothing is played.

    python3 -m unittest projects/semicolon-requiem/test_requiem.py
"""
import os
import struct
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import requiem as r  # noqa: E402

DATA = open(r.MID, "rb").read()


class TheFile(unittest.TestCase):
    def setUp(self):
        self.smf = r.parse(DATA)

    def test_deterministic_build_matches_committed_file(self):
        self.assertEqual(r.build(), DATA)
        self.assertEqual(r.build(), r.build())

    def test_header(self):
        self.assertEqual(DATA[:4], b"MThd")
        self.assertEqual(struct.unpack(">IHHH", DATA[4:14]), (6, 1, 6, 480))

    def test_chunk_lengths_add_up(self):
        pos, n = 14, 0
        while pos < len(DATA):
            self.assertEqual(DATA[pos:pos + 4], b"MTrk")
            (ln,) = struct.unpack(">I", DATA[pos + 4:pos + 8])
            body = DATA[pos + 8:pos + 8 + ln]
            self.assertEqual(len(body), ln)
            self.assertEqual(body[-3:], b"\xff\x2f\x00", "each track ends with End of Track")
            pos, n = pos + 8 + ln, n + 1
        self.assertEqual(pos, len(DATA))
        self.assertEqual(n, 6)

    def test_running_status_is_used_and_parses(self):
        self.assertTrue(self.smf["used_running_status"])
        for trk in self.smf["tracks"]:
            ticks = [e["tick"] for e in trk]
            self.assertEqual(ticks, sorted(ticks))

    def test_every_note_ends(self):
        ons = sum(1 for t in self.smf["tracks"] for e in t
                  if e["type"] == "ch" and e["status"] == 9 and e["args"][1])
        self.assertEqual(ons, len(r.notes(self.smf)))

    def test_all_tracks_end_together_after_the_silence(self):
        ends = {t[-1]["tick"] for t in self.smf["tracks"]}
        self.assertEqual(ends, {r.at(r.BARS + 1)})
        last_note = max(e for _, _, e, _, _ in r.notes(self.smf))
        self.assertGreaterEqual(r.end_tick(self.smf) - last_note, 2 * r.BAR * r.EIGHTH)

    def test_parser_refuses_nonsense(self):
        for bad in (b"RIFF" + DATA[4:], DATA[:-1], DATA + b"\0"):
            with self.assertRaises((r.SMFError, IndexError)):
                r.parse(bad)


class TheQuiet(unittest.TestCase):
    def setUp(self):
        self.smf = r.parse(DATA)

    def test_velocities_stay_pianissimo(self):
        vels = [v for *_, v in r.notes(self.smf)]
        self.assertTrue(vels)
        self.assertLessEqual(max(vels), r.LOUDEST)
        self.assertLessEqual(r.LOUDEST, 48)

    def test_channel_volume_is_low(self):
        for t in self.smf["tracks"]:
            for e in t:
                if e["type"] == "ch" and e["status"] == 0xB and e["args"][0] == 7:
                    self.assertLessEqual(e["args"][1], 64)

    def test_slow(self):
        for _, us in r.tempo_map(self.smf)[1:]:
            self.assertLessEqual(round(60_000_000 / us), 44)

    def test_the_semicolon_never_sounds(self):
        self.assertNotIn(r.SEMICOLON, [p for _, _, _, p, _ in r.notes(self.smf)])
        semi = [i for i, t in enumerate(self.smf["tracks"])
                if any(e["type"] == "meta" and e["data"] == b"The Semicolon (absent)" for e in t)]
        self.assertEqual(len(semi), 1)
        self.assertFalse([n for n in r.notes(self.smf) if n[0] == semi[0]])

    def test_the_comma_steps_up_only_in_paradisum(self):
        commas = [s for _, s, _, p, _ in r.notes(self.smf) if p == r.COMMA]
        self.assertEqual(len(commas), 5)
        self.assertTrue(all(r.at(15) <= s < r.at(19) for s in commas))

    def test_a_good_deal_is_missing(self):
        share, _ = r.silence_share(self.smf)
        self.assertGreater(share, 0.2)


class TheNotices(unittest.TestCase):
    def setUp(self):
        self.smf = r.parse(DATA)
        self.all = [s for *_, s in r.texts(self.smf)]

    def test_meta_texts_are_there(self):
        for want in ("Requiem for the Last Semicolon", "RATIONING BEGINS", "rationing begins",
                     "Bloop swallows", "It was crunchy. I am sorry.", "the comma steps up",
                     "two bars' silence for the semicolon", "Semicolons not included."):
            self.assertTrue(any(want in s for s in self.all), want)

    def test_movements_in_order(self):
        marks = [s for _, _, k, s in r.texts(self.smf, (0x06,)) if s[0] in "IVC"]
        self.assertEqual([m.split(".")[0].split(":")[0] for m in marks],
                         ["I", "II", "III", "IV", "V", "Coda"])

    def test_lyrics(self):
        lyrics = [s for _, _, k, s in r.texts(self.smf, (0x05,))]
        self.assertEqual("".join(lyrics[:10]).replace("-", ""), "Requiemforthelastsemicolon")
        self.assertIn("nom", lyrics)

    def test_contains_no_semicolons(self):
        self.assertFalse([s for s in self.all if ";" in s])

    def test_score_and_notices_print(self):
        score = r.score_text(self.smf)
        self.assertIn("(;)", score)
        self.assertIn("Times note 59 is played: 0", score)
        self.assertIn("Bloop swallows", r.notices_text(self.smf))


if __name__ == "__main__":
    unittest.main()

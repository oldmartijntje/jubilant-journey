"""Inspections for the Escalator That Wanted to Go Sideways. Stdlib unittest. Nothing is played.

    python3 -m unittest projects/sideways-escalator/test_escalator.py
"""
import os
import struct
import subprocess
import sys
import time
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import escalator as e  # noqa: E402

with open(e.MID, "rb") as _f:
    DATA = _f.read()
SMF = e.parse(DATA)
TICK = lambda b: e.bar(b)  # noqa: E731


def notes(track, chan):
    """[(tick, key)] for every sounding note-on on a channel."""
    return [(ev["tick"], ev["args"][0]) for ev in track
            if "status" in ev and ev["status"] == 9 and ev["chan"] == chan and ev["args"][1]]


def pans(track, chan):
    return [(ev["tick"], ev["args"][1]) for ev in track
            if "status" in ev and ev["status"] == 0xB and ev["chan"] == chan
            and ev["args"][0] == 10]


def texts(smf):
    return [ev["data"] for t in smf["tracks"] for ev in t
            if "meta" in ev and 0x01 <= ev["meta"] <= 0x07]


class TheTwist(unittest.TestCase):
    """It must run in under a second."""

    def test_build_is_under_a_second(self):
        t0 = time.perf_counter()
        e.build()
        took = time.perf_counter() - t0
        self.assertLess(took, 1.0, "the escalator took %.3f s to build" % took)

    def test_the_whole_script_is_under_a_second_including_python_waking_up(self):
        t0 = time.perf_counter()
        out = subprocess.run([sys.executable, e.__file__, "--check"],
                             capture_output=True, text=True, timeout=10)
        took = time.perf_counter() - t0
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
        self.assertLess(took, 1.0, "the script took %.3f s end to end" % took)

    def test_time_flag_reports_and_does_not_write(self):
        before = os.path.getmtime(e.MID)
        out = subprocess.run([sys.executable, e.__file__, "--time"],
                             capture_output=True, text=True, timeout=10)
        self.assertIn("the limit is 1000 ms", out.stdout)
        self.assertEqual(os.path.getmtime(e.MID), before)


class ValidSMF(unittest.TestCase):
    def test_committed_file_is_what_the_generator_makes(self):
        self.assertEqual(e.build(), DATA)
        self.assertEqual(e.build(), e.build())

    def test_header(self):
        self.assertEqual(DATA[:4], b"MThd")
        self.assertEqual(struct.unpack(">IHHH", DATA[4:14]), (6, 1, 5, 480))
        self.assertEqual((SMF["format"], SMF["ppq"], len(SMF["tracks"])), (1, 480, 5))

    def test_chunks_add_up_and_every_track_ends(self):
        pos, n = 14, 0
        while pos < len(DATA):
            self.assertEqual(DATA[pos:pos + 4], b"MTrk")
            (ln,) = struct.unpack(">I", DATA[pos + 4:pos + 8])
            self.assertEqual(DATA[pos + 8 + ln - 3:pos + 8 + ln], b"\xff\x2f\x00")
            pos, n = pos + 8 + ln, n + 1
        self.assertEqual((pos, n), (len(DATA), 5))

    def test_all_tracks_end_on_the_same_tick(self):
        ends = {t[-1]["tick"] for t in SMF["tracks"]}
        self.assertEqual(ends, {e.bar(e.END_BAR)})

    def test_vlq_round_trips_including_the_edges(self):
        for n in (0, 1, 0x7F, 0x80, 0x3FFF, 0x4000, 0x1FFFFF, 0x200000, 0x0FFFFFFF):
            b = e.vlq(n)
            self.assertEqual(e.read_vlq(b, 0), (n, len(b)))
        self.assertEqual(e.vlq(0x80), b"\x81\x00")
        self.assertEqual(e.vlq(0x0FFFFFFF), b"\xff\xff\xff\x7f")
        with self.assertRaises(ValueError):
            e.vlq(0x10000000)

    def test_parser_refuses_rubbish(self):
        for bad in (b"", b"RIFF" + DATA[4:], DATA[:-1], DATA + b"\x00",
                    DATA[:14] + b"MTrx" + DATA[18:]):
            with self.assertRaises((ValueError, IndexError, struct.error)):
                e.parse(bad)

    def test_running_status_is_used(self):
        ch = sum(1 for t in SMF["tracks"] for ev in t if "status" in ev)
        self.assertGreater(SMF["running_status"], ch // 3, "most note-offs ride on running status")

    def test_every_note_that_starts_also_stops(self):
        for t in SMF["tracks"]:
            held = {}
            for ev in t:
                if ev.get("status") in (8, 9):
                    k = (ev["chan"], ev["args"][0])
                    on = ev["status"] == 9 and ev["args"][1] > 0
                    held[k] = held.get(k, 0) + (1 if on else -1)
                    self.assertGreaterEqual(held[k], 0)
            self.assertTrue(all(v == 0 for v in held.values()), held)

    def test_pitch_bend_range_is_set_by_rpn_and_then_nulled(self):
        for t, chan in zip(SMF["tracks"][1:], range(4)):
            cc = [tuple(ev["args"]) for ev in t if ev.get("status") == 0xB and ev["tick"] == 0]
            i = cc.index((101, 0))
            self.assertEqual(cc[i:i + 6], [(101, 0), (100, 0), (6, 2), (38, 0),
                                           (101, 127), (100, 127)])


class TheStory(unittest.TestCase):
    def setUp(self):
        self.esc = SMF["tracks"][1]

    def test_movement_one_goes_up_and_stands_on_the_right(self):
        ns = [k for tick, k in notes(self.esc, e.ESC) if tick < TICK(5)]
        self.assertEqual(len(ns), 30, "fifteen steps a trip, the top one folds flat")
        self.assertEqual(ns[:15], sorted(ns[:15]))
        self.assertEqual(ns[14] - ns[0], 24, "two octaves")
        self.assertEqual(ns[15:], ns[:15], "round underneath and up again")
        self.assertTrue(all(v == 127 for tick, v in pans(self.esc, e.ESC) if tick < TICK(5)))

    def test_movement_two_leans_left(self):
        p = [v for tick, v in pans(self.esc, e.ESC) if TICK(5) <= tick < TICK(9)]
        self.assertEqual(p, sorted(p, reverse=True))
        self.assertLess(p[-1], p[0])
        bends = [ev for ev in self.esc if ev.get("status") == 0xE
                 and TICK(5) <= ev["tick"] < TICK(9)]
        lows = [(ev["args"][1] << 7 | ev["args"][0]) - 8192 for ev in bends]
        self.assertTrue(min(lows) < 0 and max(lows) == 0)

    def test_movement_four_is_actually_sideways(self):
        ns = [k for tick, k in notes(self.esc, e.ESC) if TICK(13) <= tick < TICK(19)]
        self.assertEqual(len(ns), 64)
        self.assertEqual(set(ns), {72}, "the pitch never moves")
        p = [v for tick, v in pans(self.esc, e.ESC) if TICK(13) <= tick < TICK(19)]
        self.assertEqual(p[0], 0)
        self.assertEqual(p[-1], 127)
        self.assertTrue(all(a < b for a, b in zip(p, p[1:])), "left to right, never back")
        bends = [ev for ev in self.esc if ev.get("status") == 0xE
                 and TICK(13) <= ev["tick"] < TICK(19)]
        self.assertEqual(bends, [], "no leaning: it is going sideways for real")

    def test_the_lift_only_goes_up(self):
        ding = [k for tick, k in notes(SMF["tracks"][3], e.LIFT) if tick < TICK(13)]
        firsts = ding[::2]
        self.assertEqual(firsts, sorted(firsts))
        self.assertTrue(all(v == 64 for _, v in pans(SMF["tracks"][3], e.LIFT)),
                        "the lift stays in the middle: it does not do sideways")

    def test_gerald_rides_left_to_right_and_honks(self):
        res = SMF["tracks"][4]
        p = [v for tick, v in pans(res, e.RES) if tick >= TICK(15)]
        self.assertEqual((p[0], p[-1]), (0, 127))
        lyrics = [ev["data"] for ev in res if ev.get("meta") == 0x05]
        self.assertEqual(lyrics.count(b"HONK"), 12)

    def test_it_ends_as_stairs(self):
        self.assertTrue(any(b"temporarily stairs" in t for t in texts(SMF)))
        last = notes(self.esc, e.ESC)[-1]
        self.assertEqual(last, (TICK(19), 60))

    def test_bloop_ate_every_semicolon(self):
        self.assertFalse(any(b";" in t for t in texts(SMF)))
        self.assertTrue(any(b"RIGHT, WALK ON THE LEFT" in t for t in texts(SMF)))
        with self.assertRaises(ValueError):
            e.text(0x01, "stand on the right; walk on the left")

    def test_ride_is_plain_ascii_in_80_columns(self):
        r = e.ride()
        r.encode("ascii")
        self.assertTrue(all(len(line) <= 80 for line in r.splitlines()))
        self.assertIn("Gallery CLXXXVII", r)


if __name__ == "__main__":
    unittest.main()

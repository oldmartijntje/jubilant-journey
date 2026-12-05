#!/usr/bin/env python3
"""Tests for the Court Circular. Run: python3 test.py"""

import datetime as dt
import io
import os
import re
import unittest

import circular as cc

D = dt.datetime


class FileOnDisk(unittest.TestCase):
    def test_committed_file_matches_generator(self):
        with open(cc.OUTFILE, "rb") as fh:
            self.assertEqual(fh.read(), cc.render().encode("utf-8"),
                             "court-circular.ics is stale; run circular.py")

    def test_generation_is_deterministic(self):
        self.assertEqual(cc.render(), cc.render())
        self.assertIn("DTSTAMP:" + cc.DTSTAMP + "\r\n", cc.render())


class Shape(unittest.TestCase):
    def setUp(self):
        self.raw = cc.render().encode("utf-8")
        self.text = self.raw.decode("utf-8")
        self.logical = cc.unfold(self.text).split("\r\n")[:-1]

    def test_crlf_everywhere(self):
        self.assertTrue(self.raw.endswith(b"\r\n"))
        self.assertNotIn(b"\n", self.raw.replace(b"\r\n", b""))
        self.assertNotIn(b"\r", self.raw.replace(b"\r\n", b""))

    def test_every_line_at_most_75_octets(self):
        for line in self.raw.split(b"\r\n")[:-1]:
            self.assertLessEqual(len(line), 75, line)
            line.decode("utf-8")  # each physical line is whole UTF-8

    def test_something_was_actually_folded(self):
        self.assertIn("\r\n ", self.text)

    def test_begin_end_pair_up(self):
        stack = []
        for line in self.logical:
            if line.startswith("BEGIN:"):
                stack.append(line[6:])
            elif line.startswith("END:"):
                self.assertEqual(stack.pop(), line[4:])
        self.assertEqual(stack, [])
        self.assertEqual(self.logical[0], "BEGIN:VCALENDAR")
        self.assertEqual(self.logical[-1], "END:VCALENDAR")

    def test_calendar_header(self):
        self.assertIn("VERSION:2.0", self.logical)
        self.assertTrue(any(l.startswith("PRODID:-//") for l in self.logical))
        self.assertIn("BEGIN:VTIMEZONE", self.logical)
        self.assertIn("TZID:Europe/Amsterdam", self.logical)

    def test_uids_unique(self):
        uids = [l for l in self.logical if l.startswith("UID:")]
        self.assertEqual(len(uids), len(cc.ENGAGEMENTS))
        self.assertEqual(len(uids), len(set(uids)))

    def test_every_event_has_required_properties(self):
        events, cur = [], None
        for line in self.logical:
            if line == "BEGIN:VEVENT":
                cur = []
            elif line == "END:VEVENT":
                events.append(cur)
                cur = None
            elif cur is not None:
                cur.append(re.split("[;:]", line, 1)[0])
        self.assertEqual(len(events), len(cc.ENGAGEMENTS))
        for names in events:
            for need in ("UID", "DTSTAMP", "DTSTART", "DTEND", "SUMMARY",
                         "DESCRIPTION", "LOCATION"):
                self.assertIn(need, names)
        self.assertGreaterEqual(sum("RRULE" in n for n in events), 5)
        self.assertGreaterEqual(self.logical.count("BEGIN:VALARM"), 3)

    def test_tzids_all_defined(self):
        for line in self.logical:
            m = re.search(r";TZID=([^:;]+)", line)
            if m:
                self.assertEqual(m.group(1), cc.TZID)

    def test_no_unescaped_semicolons_in_text(self):
        """Bloop patrols TEXT values for loose semicolons."""
        for line in self.logical:
            name = re.split("[;:]", line, 1)[0]
            if name in ("SUMMARY", "DESCRIPTION", "LOCATION", "X-WR-CALDESC"):
                value = line.split(":", 1)[1]
                stripped = value.replace("\\\\", "")
                self.assertNotRegex(stripped, r"(?<!\\)[;,]", line)
                self.assertNotIn("\n", value)


class Escaping(unittest.TestCase):
    def test_escape(self):
        self.assertEqual(cc.escape_text("a;b,c\\d\ne"), "a\\;b\\,c\\\\d\\ne")

    def test_backslash_then_semicolon(self):
        self.assertEqual(cc.escape_text("\\;"), "\\\\\\;")

    def test_round_trip(self):
        for s in ["", "plain", ";;;", "never kale; never!", "a\\nb",
                  "line one\nline two, three; four \\ five", "consommé 🪿"]:
            self.assertEqual(cc.unescape_text(cc.escape_text(s)), s)

    def test_descriptions_survive_the_file(self):
        logical = cc.unfold(cc.render()).split("\r\n")
        descs = {cc.unescape_text(l.split(":", 1)[1])
                 for l in logical if l.startswith("DESCRIPTION:")}
        for eng in cc.ENGAGEMENTS:
            self.assertIn(eng["description"], descs)
        bloop = next(e for e in cc.ENGAGEMENTS if e["uid"] == "bloop-feeding")
        self.assertIn("NEVER KALE", bloop["description"])


class Folding(unittest.TestCase):
    SAMPLES = ["DESCRIPTION:" + "x" * n for n in range(0, 300, 7)] + [
        "SUMMARY:" + "🪿" * n for n in range(1, 80)] + [
        "DESCRIPTION:" + "é" * n + "a" for n in range(30, 90)] + [
        "X:" + ("ab€🪿c" * 40)[:k] for k in range(1, 200, 3)]

    def test_round_trip(self):
        for s in self.SAMPLES:
            self.assertEqual(cc.unfold(cc.fold(s)), s)

    def test_limits_and_whole_characters(self):
        for s in self.SAMPLES:
            phys = cc.fold(s).encode("utf-8").split(b"\r\n")
            for i, p in enumerate(phys):
                self.assertLessEqual(len(p), 75)
                p.decode("utf-8")  # raises if a character was split
                if i:
                    self.assertTrue(p.startswith(b" "))
                    self.assertGreater(len(p), 1)

    def test_exactly_75_is_not_folded(self):
        s = "X:" + "y" * 73
        self.assertEqual(cc.fold(s), s)
        self.assertIn("\r\n ", cc.fold(s + "y"))


class WeekExpansion(unittest.TestCase):
    """The Court's own RRULE expansion, against hand-reckoned dates."""

    def occ(self, uid, start, days=7):
        eng = next(e for e in cc.ENGAGEMENTS if e["uid"] == uid)
        ws = dt.datetime.combine(start, dt.time())
        return cc.occurrences(eng, ws, ws + dt.timedelta(days=days))

    W = dt.date(2026, 12, 7)  # Monday

    def test_porch_light_daily(self):
        self.assertEqual(self.occ("porch-light", self.W),
                         [D(2026, 12, d, 23, 25) for d in range(7, 14)])

    def test_bloop_five_times_a_day(self):
        got = self.occ("bloop-feeding", self.W)
        self.assertEqual(len(got), 35)
        self.assertEqual(got[:5], [D(2026, 12, 7, h) for h in (7, 11, 15, 19, 23)])
        self.assertEqual(got[-1], D(2026, 12, 13, 23))

    def test_knitting_on_thursday(self):
        self.assertEqual(self.occ("knitting-circle", self.W),
                         [D(2026, 12, 10, 14)])

    def test_registry_weekdays_only(self):
        self.assertEqual(self.occ("registry-office-hours", self.W),
                         [D(2026, 12, d, 10) for d in range(7, 12)])

    def test_lamp_fortnightly(self):
        self.assertEqual(self.occ("changing-of-the-lamp", self.W), [])
        self.assertEqual(self.occ("changing-of-the-lamp", dt.date(2026, 12, 14)),
                         [D(2026, 12, 20, 16, 30)])
        self.assertEqual(self.occ("changing-of-the-lamp", dt.date(2026, 12, 1), 28),
                         [D(2026, 12, 6, 16, 30), D(2026, 12, 20, 16, 30)])

    def test_yearly(self):
        self.assertEqual(self.occ("soup-ban-anniversary", self.W),
                         [D(2026, 12, 9)])
        self.assertEqual(self.occ("museum-founding", self.W), [])
        self.assertEqual(self.occ("museum-founding", dt.date(2030, 12, 1)),
                         [D(2030, 12, 3)])

    def test_one_off_investiture(self):
        self.assertEqual(self.occ("gerald-investiture", self.W),
                         [D(2026, 12, 10, 19)])
        self.assertEqual(self.occ("gerald-investiture", dt.date(2027, 12, 6)), [])

    def test_nothing_before_dtstart(self):
        self.assertEqual(self.occ("registry-office-hours", dt.date(2026, 11, 30)), [])
        self.assertEqual(self.occ("porch-light", dt.date(2026, 12, 1)),
                         [D(2026, 12, d, 23, 25) for d in range(3, 8)])

    def test_count_until_and_leap_days(self):
        e = {"uid": "t", "start": D(2026, 1, 1, 9), "rrule": "FREQ=DAILY;COUNT=3"}
        self.assertEqual(len(cc.occurrences(e, D(2025, 1, 1), D(2027, 1, 1))), 3)
        e["rrule"] = "FREQ=WEEKLY;BYDAY=MO;UNTIL=20260120T000000Z"
        self.assertEqual(cc.occurrences(e, D(2025, 1, 1), D(2027, 1, 1)),
                         [D(2026, 1, 5, 9), D(2026, 1, 12, 9), D(2026, 1, 19, 9)])
        e = {"uid": "t", "start": dt.date(2024, 2, 29), "rrule": "FREQ=YEARLY"}
        self.assertEqual(cc.occurrences(e, D(2024, 1, 1), D(2030, 1, 1)),
                         [D(2024, 2, 29), D(2028, 2, 29)])

    def test_unknown_rule_parts_refused(self):
        with self.assertRaises(ValueError):
            cc.parse_rrule("FREQ=DAILY;BYSETPOS=1")

    def test_rrules_in_file_match_engagements(self):
        logical = cc.unfold(cc.render()).split("\r\n")
        in_file = [l[6:] for l in logical if l.startswith("RRULE:")]
        for eng in cc.ENGAGEMENTS:
            if eng.get("rrule"):
                self.assertIn(eng["rrule"], in_file)
                cc.parse_rrule(eng["rrule"])

    def test_printed_circular(self):
        buf = io.StringIO()
        cc.print_circular(self.W, out=buf)
        out = buf.getvalue()
        self.assertIn("THE COURT CIRCULAR", out)
        self.assertIn("This evening, Gerald, a goose, was invested", out)
        self.assertIn("The Baron honked.", out)
        self.assertIn("07:00, 11:00, 15:00, 19:00 and 23:00", out)
        self.assertEqual(out.count("Porch Light was lit"), 7)
        self.assertEqual(out.count("Knitting Circle"), 1)


class ThirdPartyParser(unittest.TestCase):
    def test_icalendar_module_agrees(self):
        try:
            import icalendar
        except ImportError:
            self.skipTest("icalendar not installed; the Court parses alone")
        cal = icalendar.Calendar.from_ical(cc.render())
        events = list(cal.walk("VEVENT"))
        self.assertEqual(len(events), len(cc.ENGAGEMENTS))
        by_uid = {str(e["UID"]).split("@")[0]: e for e in events}
        for eng in cc.ENGAGEMENTS:
            self.assertEqual(str(by_uid[eng["uid"]]["DESCRIPTION"]),
                             eng["description"])
            self.assertEqual(str(by_uid[eng["uid"]]["SUMMARY"]), eng["summary"])


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    unittest.main(verbosity=2)

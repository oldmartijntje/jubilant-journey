#!/usr/bin/env python3
"""Checks for the Basement Gramophone.

    python3 -m unittest projects/basement-gramophone/test_gramophone.py

records.json must be well formed, the page must only use record fields that
every record has, the colours must be readable, and the recorder must leave
the visitor's ledger alone.
"""

import datetime
import json
import os
import re
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.dont_write_bytecode = True
sys.path.insert(0, HERE)
import record  # noqa: E402  (sets BASEMENT_LEDGER to a temp file on import)

with open(os.path.join(HERE, "records.json"), encoding="utf-8") as fh:
    DOC = json.load(fh)
with open(os.path.join(HERE, "index.html"), encoding="utf-8") as fh:
    PAGE = fh.read()

TYPES = {"key": str, "title": str, "maker": str, "gallery": str, "wing": str, "blurb": str,
         "tags": list, "command": str, "status": str, "lines": list, "seconds": (int, float),
         "date": str}


def luminance(hexcolour):
    h = hexcolour.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    chans = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    chans = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in chans]
    return 0.2126 * chans[0] + 0.7152 * chans[1] + 0.0722 * chans[2]


def contrast(a, b):
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


class RecordsJson(unittest.TestCase):
    def test_top_level(self):
        self.assertIsInstance(DOC["records"], list)
        self.assertGreater(len(DOC["records"]), 10)
        datetime.date.fromisoformat(DOC["recorded"])
        self.assertEqual(DOC["fields"], list(record.FIELDS))

    def test_every_record_has_every_field_with_the_right_type(self):
        for rec in DOC["records"]:
            with self.subTest(rec.get("key")):
                self.assertEqual(set(rec), set(record.FIELDS))
                for name, kind in TYPES.items():
                    self.assertIsInstance(rec[name], kind, name)
                self.assertTrue(rec["lines"] and all(isinstance(l, str) for l in rec["lines"]))
                self.assertTrue(rec["tags"] and all(isinstance(t, str) for t in rec["tags"]))
                self.assertGreaterEqual(rec["seconds"], 0)
                datetime.date.fromisoformat(rec["date"])
                self.assertTrue(rec["title"] and rec["command"])

    def test_keys_are_unique_and_url_safe(self):
        keys = [r["key"] for r in DOC["records"]]
        self.assertEqual(len(keys), len(set(keys)))
        for k in keys:
            self.assertRegex(k, r"^[a-z0-9-]+$")

    def test_no_games_and_no_escape_codes(self):
        for rec in DOC["records"]:
            self.assertNotIn("game", rec["tags"], rec["key"])
            for line in rec["lines"]:
                self.assertNotRegex(line, r"[\x00-\x08\x0b-\x1f\x7f\x1b]", rec["key"])

    def test_no_home_paths_on_the_public_website(self):
        home = os.path.expanduser("~")
        text = json.dumps(DOC, ensure_ascii=False)
        self.assertNotIn(REPO, text)
        if home not in ("", "/"):
            self.assertNotIn(home, text)


class Page(unittest.TestCase):
    def test_page_only_uses_fields_that_records_have(self):
        used = set(re.findall(r"\brec\.([a-z]\w*)\b", PAGE))
        used -= {"_hay"}     # the page's own search index, made after loading
        self.assertTrue(used, "the page should read some record fields")
        self.assertLessEqual(used, set(record.FIELDS), used - set(record.FIELDS))

    def test_page_shows_the_fields_the_brief_asks_for(self):
        used = set(re.findall(r"\brec\.([a-z]\w*)\b", PAGE))
        for name in ("title", "maker", "gallery", "tags", "command", "lines", "seconds", "date"):
            self.assertIn(name, used)

    def test_static_and_self_contained(self):
        self.assertIn('fetch("records.json"', PAGE)
        self.assertNotRegex(PAGE, r"""(src|href)=["']https?://""")
        self.assertNotIn("PaymentRequest", PAGE)

    def test_accessibility_bits(self):
        self.assertRegex(PAGE, r'<pre id="screen" tabindex="0"')
        self.assertIn("prefers-reduced-motion", PAGE)
        self.assertIn(":focus-visible", PAGE)
        self.assertIn('id="instant"', PAGE)
        self.assertIn("localStorage", PAGE)
        # no live region on the screen itself: it would read every line aloud
        pre = re.search(r"<pre[^>]*>", PAGE).group(0)
        self.assertNotIn("aria-live", pre)
        self.assertNotIn('role="log"', PAGE)

    def test_colours_have_good_contrast(self):
        root = re.search(r":root\s*{(.*?)}", PAGE, re.S).group(1)
        c = dict(re.findall(r"--(\w+):\s*(#[0-9a-fA-F]{3,6})", root))
        for fg in ("fg", "dim", "amber"):
            for bg in ("bg", "panel", "screen"):
                with self.subTest(f"{fg} on {bg}"):
                    self.assertGreaterEqual(contrast(c[fg], c[bg]), 4.5)
        self.assertGreaterEqual(contrast("#000000", c["amber"]), 4.5)   # pressed buttons
        for bg in ("bg", "panel", "screen"):
            self.assertGreaterEqual(contrast(c["focus"], c[bg]), 3.0)   # focus ring
            self.assertGreaterEqual(contrast(c["line"], c[bg]), 1.5)    # borders are decoration


class Recorder(unittest.TestCase):
    def test_ledger_is_a_temp_file(self):
        ledger = os.environ["BASEMENT_LEDGER"]
        self.assertTrue(ledger.startswith(os.path.join(HERE, "work") + os.sep))
        self.assertNotEqual(ledger, os.path.join(REPO, "projects", "basement", "work", "ledger.json"))
        import frontdesk
        self.assertEqual(frontdesk.LEDGER_PATH, ledger)

    def test_only_readable_rooms_are_recorded(self):
        rooms = record.recordable()
        self.assertTrue(rooms)
        self.assertFalse(any(r.live_only for r in rooms))

    def test_cut_one_room(self):
        room = next(r for r in record.recordable() if r.key == "haiku")
        rec = record.cut(room, today="2026-12-08")
        self.assertEqual(set(rec), set(record.FIELDS))
        self.assertEqual(rec["status"], "ok")
        self.assertEqual(rec["date"], "2026-12-08")

    def test_list_runs_quietly(self):
        out = subprocess.run([sys.executable, os.path.join(HERE, "record.py"), "--list"],
                             capture_output=True, text=True, timeout=60)
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertIn("haiku", out.stdout)


if __name__ == "__main__":
    unittest.main()

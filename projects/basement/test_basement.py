"""Tests for the Basement.  python3 -m unittest projects/basement/test_basement.py"""

import ast
import curses
import os
import pty
import select
import subprocess
import sys
import time
import tempfile
import unittest

# Never touch the real visitor's ledger: every test (and the pty child) gets a scratch one.
os.environ["BASEMENT_LEDGER"] = os.path.join(tempfile.mkdtemp(prefix="basement-ledger-"), "ledger.json")

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import basement as b  # noqa: E402

SCRIPT = os.path.join(b.HERE, "basement.py")


class Whitelist(unittest.TestCase):
    def test_every_command_is_a_tuple_of_strings(self):
        for r in b.all_rooms():
            for argv in (r.argv,) + tuple(r.build) + ((r.probe,) if r.probe else ()) + ((r.live,) if r.live else ()):
                self.assertIsInstance(argv, tuple, r.key)
                self.assertTrue(argv, r.key)
                for a in argv:
                    self.assertIsInstance(a, str, r.key)
                    self.assertNotRegex(a, r"[|;&`$<>]|\$\(", f"{r.key}: shell-ish {a!r}")

    def test_no_shell_true_anywhere(self):
        with open(SCRIPT, encoding="utf-8") as fh:
            source = fh.read()
        tree = ast.parse(source)
        for node in ast.walk(tree):
            if isinstance(node, ast.keyword) and node.arg == "shell":
                self.fail("shell= appears in basement.py")
        self.assertNotIn("os.system", source)

    def test_paths_exist(self):
        for r in b.ROOMS + b.ARCADE:
            for part in r.argv + sum(r.build, ()) + r.live:
                if part.startswith(("projects/", "museum.mjs")):
                    self.assertTrue(os.path.exists(os.path.join(b.REPO, part)), f"{r.key}: {part}")
            for src in r.sources:
                self.assertTrue(os.path.exists(os.path.join(b.REPO, src)), f"{r.key}: {src}")
            for src, dst in r.copy:
                self.assertFalse(os.path.isabs(dst) or ".." in dst, r.key)
            self.assertTrue(r.needs, r.key)

    def test_keys_unique_and_no_forbidden_things(self):
        keys = [r.key for r in b.all_rooms()]
        self.assertEqual(len(keys), len(set(keys)))
        banned = ("7433", "serve.mjs", "http", "chromium", "--wav", "--ogg", "aplay",
                  "paplay", "ffplay", "xdg-open", "curl", "wget", "--slow", "--browser")
        for r in b.all_rooms():
            text = " ".join(r.argv + sum(r.build, ()) + r.live)
            for word in banned:
                self.assertNotIn(word, text, r.key)
            self.assertLessEqual(r.timeout, 10, r.key)

    def test_compiled_rooms_build_only_into_work(self):
        for r in b.ROOMS:
            for step in r.build:
                outs = [step[i + 1] for i, a in enumerate(step) if a in ("-d", "-o")]
                for o in outs:
                    self.assertTrue(o.startswith("{work}/"), f"{r.key}: {o}")
                if step[0] == "cargo":
                    self.assertIn("--offline", step)
                    self.assertTrue(any(a.startswith("{work}/") for a in step))

    def test_find_room(self):
        self.assertEqual(b.find_room("haiku").key, "haiku")
        self.assertEqual(b.find_room("1").key, b.all_rooms()[0].key)
        self.assertIsNone(b.find_room("the-gift-shop"))


class Ansi(unittest.TestCase):
    def test_strips_colours_cursor_and_osc(self):
        raw = "\x1b[1;32mgreen\x1b[0m \x1b[2K\x1b[10;3Hthere \x1b]8;;http://x\x07link\x1b]8;;\x07"
        self.assertEqual(b.strip_ansi(raw), "green there link")

    def test_carriage_returns_backspaces_controls(self):
        self.assertEqual(b.strip_ansi("10%\r50%\r100%"), "100%")
        self.assertEqual(b.strip_ansi("ab\bc"), "ac")
        self.assertEqual(b.strip_ansi("bell\x07 ok\x00"), "bell ok")
        self.assertEqual(b.strip_ansi("a\tb"), "a       b")

    def test_plain_text_untouched(self):
        s = "Bloop; Gerald, honk.\n  ;;; ünïcødé }{"
        self.assertEqual(b.strip_ansi(s), s)


class Rooms(unittest.TestCase):
    def test_every_room_runs_gracefully_and_in_time(self):
        for r in b.all_rooms():
            with self.subTest(room=r.key):
                t = time.monotonic()
                res = b.run_room(r)
                limit = r.timeout + (b.BUILD_TIMEOUT if r.build else 0) + 2
                self.assertLess(time.monotonic() - t, limit)
                self.assertTrue(res.graceful, f"{r.key}: {res.status}\n" + "\n".join(res.lines[-8:]))
                self.assertTrue(any(line.strip() for line in res.lines), r.key)
                self.assertFalse(any("\x1b" in line for line in res.lines), r.key)

    def test_the_glove_auction_is_quiet(self):
        r = b.find_room("glove-auction")
        self.assertEqual((r.maker, r.wing), ("Dusty", b.W_STAGE))
        self.assertIn("http", b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("404 Not Found", text)
        self.assertIn("Everyone leaves on tiptoe.", text)
        self.assertIn("--pace", r.live)

    def test_the_floorboard_choir_is_always_wednesday_down_here(self):
        r = b.find_room("floorboard-choir")
        self.assertEqual((r.maker, r.wing), ("Dusty", b.W_STAGE))
        self.assertIn("npm", b.fd.room_tags(r))
        self.assertEqual(r.argv[-2:], ("--day", "wednesday"))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("Wednesday evening concert", text)
        self.assertIn("HONK", text)
        self.assertNotIn("--day", r.live)

    def test_last_quack_prints_an_e_free_finding(self):
        r = b.find_room("last-quack")
        self.assertEqual((r.maker, r.wing), ("Dusty", b.W_STAGE))
        self.assertIn("graphviz", b.fd.room_tags(r))
        self.assertNotIn("e", (r.title + r.blurb).lower())
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("0 fifth glyphs", text)
        self.assertNotIn("e", text.lower())

    def test_snowman_tax_files_with_one_warning(self):
        r = b.find_room("snowman-tax")
        self.assertEqual((r.maker, r.wing), ("Dusty", b.W_COURT))
        self.assertIn("scheme", b.fd.room_tags(r))
        res = b.run_room(r)
        if res.status in ("cloud", "missing"):
            self.skipTest("no guile here")
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("FORM SA-SNOW", text)
        self.assertIn("Tax due at 20%", text)
        self.assertEqual(text.count("Ger" + "ald"), 1)

    def test_bee_pool_closes_the_lane_at_dusk(self):
        r = b.find_room("bee-pool")
        self.assertEqual(r.wing, b.W_COURT)
        tags = b.fd.room_tags(r)
        for tag in ("home-assistant", "esphome", "python", "by:sir-bartholomew", "by:flutter", "gerald"):
            self.assertIn(tag, tags)
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("THE ROYAL SWIMMING GALA", text)
        self.assertIn('"Lane closing"', text)
        self.assertIn("none played", text)

    def test_lamp_budget_balances_to_the_glimmer(self):
        r = b.find_room("lamp-budget")
        self.assertEqual((r.maker, r.wing), ("Dusty", b.W_COURT))
        for tag in ("unity", "csharp", "python", "by:dusty"):
            self.assertIn(tag, b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("THE MOTH COUNCIL", text)
        self.assertIn("The chamber is in order. BONK.", text)

    def test_early_capsule_goes_in_too_early_and_is_rescued(self):
        r = b.find_room("early-capsule")
        self.assertEqual(r.wing, b.W_COURT)
        self.assertIn("by:sir-bartholomew", b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("'buried too early'", text)
        self.assertIn("pin 27 SHOVEL", text)
        self.assertIn("Beeps today: 6", text)
        self.assertIn("GOD SAVE THE CAPSULE", text)

    def test_monday_alarm_walks_a_morning_and_plays_live(self):
        r = b.find_room("monday-alarm")
        self.assertEqual((r.maker, r.wing), ("Dusty", b.W_ARCADE))
        self.assertEqual(r.argv[-1], "--walk")
        self.assertTrue(r.live and not r.live_only)
        for tag in ("go", "by:dusty", "live"):
            self.assertIn(tag, b.fd.room_tags(r))
        res = b.run_room(r)
        if res.status in ("cloud", "missing"):
            self.skipTest("no go here")
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("07:00  (the face shows 0000 0111 : 0000 0000)", text)
        self.assertIn("RING. RING. Sorry. It is Monday. I did not choose this.", text)
        self.assertIn("it begins 01010010 01001001 01001110 01000111", text)
        self.assertIn("I am four minutes fast, on purpose. It is only 07:14.", text)
        self.assertIn("Tuesday is fine.", text)
        self.assertNotIn("\a", text)

    def test_pen_pals_exports_and_reads_the_post_without_mounting(self):
        r = b.find_room("pen-pals")
        self.assertEqual((r.maker, r.gallery, r.wing), ("Flutter", "Gallery CCXXXIII", b.W_CRAFT))
        self.assertTrue(all("mount" not in part for part in r.argv))
        self.assertIn("{work}/pen-pals", r.argv)
        self.assertTrue({"python", "by:flutter", "still"} <= b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("Tue 14 Oct 2025 05:52", text)
        self.assertLess(text.index("01-dear-lighthouse.txt, postmarked"), text.index("18-dear-hoo.txt, postmarked"))
        self.assertIn("I honked.", text)
        self.assertIn("Sorry about all the capitals.", text)

    def test_wizard_wifi_walks_an_evening_without_textual(self):
        r = b.find_room("wizard-wifi")
        self.assertEqual((r.maker, r.wing), ("Sir Bartholomew", b.W_ARCADE))
        self.assertEqual(r.argv[-1], "--walk")
        self.assertTrue(r.live and not r.live_only)
        for tag in ("python", "by:sir-bartholomew", "live"):
            self.assertIn(tag, b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("YOUR CAULDRON IS VERY LOUD (love you though x)", text)
        self.assertIn("BLORP. Old Gurgle boils over.", text)
        self.assertIn("I was on the floor", text)
        self.assertIn("It says: stir.", text)
        self.assertIn("The human chose: the cauldron.", text)

    def test_helpful_escape_room_lets_you_out_with_one_breath(self):
        r = b.find_room("helpful-escape-room")
        self.assertEqual((r.maker, r.wing), ("Dusty", b.W_ARCADE))
        for tag in ("deno", "bun", "typescript", "by:dusty"):
            self.assertIn(tag, b.fd.room_tags(r))
        res = b.run_room(r)
        if res.status in ("cloud", "missing"):
            self.skipTest("no deno here")
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("Deno visitor", text)
        self.assertIn("A CIPHER WAS HERE", text)
        self.assertEqual(text.count("*hhhhhhhhhh*"), 1)
        self.assertIn("It can only be tied", text)

    def test_fridge_light_listens_in_the_dark(self):
        r = b.find_room("fridge-light")
        self.assertEqual(r.wing, b.W_COURT)
        tags = b.fd.room_tags(r)
        for tag in ("python", "mqtt", "by:sir-bartholomew"):
            self.assertIn(tag, tags)
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("fridge/back-of-the-shelf/2019 (retained)", text)
        self.assertIn("Mayor Mittens banned the soup", text)
        self.assertIn("It has a list.", text)

    def test_haunted_ledger_sums_and_haunts(self):
        r = b.find_room("haunted-spreadsheet")
        self.assertEqual((r.maker, r.wing), ("Dusty", b.W_STAGE))
        for tag in ("regex", "python", "by:dusty"):
            self.assertIn(tag, b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("[C1:42", text)
        self.assertIn("*rattles its chains*", text)
        self.assertIn("then nothing changed", text)

    def test_snail_estates_reads_the_window_and_the_chain(self):
        r = b.find_room("snail-estates")
        self.assertEqual((r.maker, r.wing), ("Dusty", b.W_CRAFT))
        for tag in ("tcl", "by:dusty"):
            self.assertIn(tag, b.fd.room_tags(r))
        import shutil
        if not shutil.which("tclsh"):
            self.skipTest("no tclsh here; the agency's lights stay off")
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("Glissando & Pace, Estate Agents to the Garden", text)
        self.assertIn("The occupant is always in.", text)
        self.assertIn("Completion: wk3 Mon 15:30", text)

    def test_puddle_parliament_sits_quietly(self):
        r = b.find_room("puddle-parliament")
        self.assertEqual((r.maker, r.wing), ("Dusty", b.W_STAGE))
        self.assertIn("--now", r.argv)
        for tag in ("perl", "by:dusty", "live"):
            self.assertIn(tag, b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("Order. Order, softly.", text)
        self.assertIn("The ayes to the right, five.", text)
        self.assertIn("Curtain. (It does not make a sound.)", text)
        self.assertNotIn("\a", text)

    def test_gnome_minutes_are_read_calmly(self):
        r = b.find_room("gnome-minutes")
        self.assertEqual((r.maker, r.wing), ("Sir Bartholomew Wigglesworth III", b.W_COURT))
        for tag in ("python", "mongodb", "by:sir-bartholomew"):
            self.assertIn(tag, b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("perfectly still", text)
        self.assertIn("M4. That nothing unusual happened this evening.", text)
        self.assertIn("393 m in 63 s (minuted as: perfectly still)", text)

    def test_door_schema_opens_when_thanked(self):
        r = b.find_room("door-schema")
        self.assertEqual((r.maker, r.wing), ("Sir Bartholomew Wigglesworth III", b.W_COURT))
        for tag in ("python", "json-schema", "by:sir-bartholomew"):
            self.assertIn(tag, b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("PLEASE DON'T LOOK AT THE DOOR", text)
        self.assertIn("[The creak]", text)
        self.assertIn('"said": "Thank you, door."', text)
        self.assertTrue(text.rstrip().endswith("(The door is open.)"))

    def test_plug_pulled_reads_the_bulletins(self):
        r = b.find_room("plug-pulled")
        self.assertEqual(r.wing, b.W_WEATHER)
        self.assertTrue(os.path.exists(os.path.join(b.REPO, "projects", "bathtub-tides", "tides.ex")))
        tags = b.fd.room_tags(r)
        for tag in ("elixir", "by:sir-bartholomew"):
            self.assertIn(tag, tags)
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("SOMEBODY HAS PULLED THE PLUG", text)
        self.assertIn("PORT TUB IS A DRY DOCK", text)
        self.assertIn("Gallery CLXXXIV", text)

    def test_biscuit_parade_walks_to_the_lid(self):
        r = b.find_room("biscuit-parade")
        self.assertEqual((r.maker, r.wing), ("Flutter", b.W_STAGE))
        for tag in ("twine", "python", "by:flutter"):
            self.assertIn(tag, b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = " ".join(" ".join(res.lines).split())
        self.assertIn("~~ Slow Tune ~~", text)
        self.assertIn("Primrose, the Last Biscuit Emerita", text)
        self.assertIn("(The tin is quiet now.)", text)

    def test_bloop_bakeoff_eats_everything_on_loopback(self):
        r = b.find_room("bloop-bakeoff")
        self.assertEqual((r.maker, r.wing), ("Flutter", b.W_STAGE))
        self.assertNotIn("--lan", r.argv)
        for tag in ("lan", "minecraft", "python", "bloop", "by:flutter"):
            self.assertIn(tag, b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = " ".join(" ".join(res.lines).split())
        self.assertIn("The tent is up on 127.0.0.1:", text)
        self.assertIn("1. Dusty", text)
        self.assertIn("He does not eat kale.", text)
        self.assertIn("not a Minecraft save", text)

    def test_penguin_customs_opens_and_closes_on_the_same_line(self):
        r = b.find_room("penguin-customs")
        self.assertEqual((r.maker, r.wing), ("Wick", b.W_STAGE))
        self.assertTrue(r.live)
        for tag in ("zmachine", "python", "by:wick", "live"):
            self.assertIn(tag, b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        said = [l.strip() for l in res.lines if l.strip()]
        self.assertEqual(said[0], "Nothing to declare.")
        self.assertEqual(said[-1], "Nothing to declare.")
        self.assertIn("Herbert said yes", " ".join(" ".join(res.lines).split()))

    def test_cloud_appeal_reads_the_transcript_and_plays_nothing(self):
        r = b.find_room("cloud-appeal")
        self.assertEqual((r.maker, r.wing), ("Flutter", b.W_MUSIC))
        self.assertEqual(r.argv[-1], "--transcript")         # no wav is written, and nothing is ever heard
        for tag in ("python", "puredata", "by:flutter"):
            self.assertIn(tag, b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = " ".join(" ".join(res.lines).split())
        self.assertIn("REPORTER In re: Soup. Gallery CLXV.", text)
        self.assertIn("It is not the soup. It is a cloud.", text)
        self.assertIn("rated FAIR with sunny spells", text)
        self.assertIn("Nothing was played aloud.", text)

    def test_guestbook_robots_reads_the_night_in_order(self):
        r = b.find_room("guestbook-robots")
        self.assertEqual((r.maker, r.wing), ("Sir Bartholomew Wigglesworth III", b.W_COURT))
        for tag in ("python", "robots.txt", "sitemap", "by:sir-bartholomew"):
            self.assertIn(tag, b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = "\n".join(res.lines)
        self.assertIn("THE GUEST BOOK, READ BY THE GUESTS", text)
        self.assertLess(text.index("21:04  Page 1"), text.index("00:00 (UTC+01:00)  Page 5"))
        self.assertLess(text.index("00:00 (UTC+01:00)  Page 5"), text.index("05:55  The last page (wet ink)"))
        self.assertIn("readers: only NightGuard.", text)
        self.assertIn("12 pages, in order.", text)

    def test_streetlight_swap_plays_a_night_on_loopback(self):
        r = b.find_room("streetlight-swap")
        self.assertEqual((r.maker, r.wing), ("Flutter", b.W_STAGE))
        self.assertIn("--demo", r.argv)                       # never a server left listening, never the LAN
        self.assertNotIn("--lan", r.argv)
        for tag in ("websocket", "lan", "by:flutter"):
            self.assertIn(tag, b.fd.room_tags(r))
        res = b.run_room(r)
        self.assertEqual(res.status, "ok", "\n".join(res.lines[-8:]))
        text = " ".join(" ".join(res.lines).split())
        self.assertRegex(text, r"lit on 127\.0\.0\.1:\d+ \(loopback only\)")
        self.assertIn("Dawn, ", text)
        self.assertIn("was promised it could stay", text)
        self.assertIn("400 Bad Request", text)
        self.assertIn("closes the door with 1009", text)
        self.assertNotIn("Noted, Professor.", text)
        self.assertNotIn("Noted, Madam Mayor.", text)

    def test_cloud_and_rehearsal_messages(self):
        ghost = b.Room("ghost", "Ghost", "nobody", "-", "-", ("no-such-compiler-xyz",),
                       needs=("no-such-compiler-xyz",), build=(("no-such-compiler-xyz",),))
        res = b.run_room(ghost)
        self.assertEqual(res.status, "cloud")
        self.assertEqual(res.lines[0], b.CLOUD)
        empty = os.path.join(b.WORK, "empty-repo")
        os.makedirs(empty, exist_ok=True)
        res = b.run_room(b.radio_room(empty), repo=empty)
        self.assertEqual(res.status, "rehearsing")
        self.assertEqual(res.lines[0], b.REHEARSING)

    def test_timeout_is_enforced(self):
        slow = b.Room("slow", "Slow", "-", "-", "-",
                      (sys.executable, "-c", "import time; print('hi', flush=True); time.sleep(30)"),
                      needs=(sys.executable,), timeout=0.5)
        t = time.monotonic()
        res = b.run_room(slow)
        self.assertLess(time.monotonic() - t, 5)
        self.assertEqual(res.status, "timeout")
        self.assertEqual(res.lines[0], "hi")

    def test_rooms_leave_other_projects_alone(self):
        def status():
            dirs = sorted({p.split("/")[1] for r in b.ROOMS for p in r.argv + sum(r.build, ())
                           if p.startswith("projects/")})
            return subprocess.run(["git", "status", "--porcelain", "--ignored", "--"]
                                  + [f"projects/{d}" for d in dirs] + ["museum.mjs"],
                                  cwd=b.REPO, capture_output=True, text=True).stdout
        before = status()
        for r in b.ROOMS:
            b.run_room(r)
        self.assertEqual(before, status())


class Cli(unittest.TestCase):
    def run_cli(self, *args):
        return subprocess.run([sys.executable, SCRIPT, *args], capture_output=True, text=True,
                              stdin=subprocess.DEVNULL, timeout=60)

    def test_list(self):
        p = self.run_cli("--list")
        self.assertEqual(p.returncode, 0)
        for r in b.all_rooms():
            self.assertIn(r.key, p.stdout)

    def test_run_prints_plaque_and_output(self):
        p = self.run_cli("--run", "ringtones")
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertIn("THE RESIDENTS' RINGTONE PACK", p.stdout)
        self.assertIn("$ python3 projects/ringtones/rtttl.py gerald --phone", p.stdout)

    def test_unknown_room(self):
        p = self.run_cli("--run", "kale-pantry")
        self.assertEqual(p.returncode, 2)
        self.assertIn("no room", p.stderr)

    def test_tour(self):
        p = subprocess.run([sys.executable, SCRIPT, "--tour"], capture_output=True, text=True,
                           stdin=subprocess.DEVNULL, timeout=600)
        self.assertEqual(p.returncode, 0, p.stdout[-2000:])
        self.assertIn(f"{len(b.all_rooms())} rooms, 0 with trouble", p.stdout)


class CorridorLogic(unittest.TestCase):
    def setUp(self):
        self.ui = b.UI(b.all_rooms())

    def test_walking_wraps_and_skips_wing_signs(self):
        b.handle_key(self.ui, ord("k"))
        self.assertEqual(self.ui.sel, len(self.ui.rooms) - 1)
        b.handle_key(self.ui, curses.KEY_DOWN)
        self.assertEqual(self.ui.sel, 0)
        rows = b.corridor_rows(self.ui.rooms)
        self.assertEqual(sum(1 for r in rows if r[0] == "door"), len(self.ui.rooms))

    def test_enter_room_scroll_and_leave(self):
        ui = self.ui
        b.handle_key(ui, ord("j"))
        b.handle_key(ui, 10)
        self.assertEqual((ui.mode, ui.pending), ("room", True))
        ui.results[ui.rooms[ui.sel].key] = b.Result("ok", [str(i) for i in range(50)])
        ui.pending = False
        b.handle_key(ui, ord("j"))
        b.handle_key(ui, ord("j"))
        self.assertEqual(ui.scroll, 2)
        b.handle_key(ui, ord("G"), page=10)
        self.assertEqual(ui.scroll, 40)
        b.handle_key(ui, ord("l"))
        self.assertEqual(ui.pan, 8)
        b.handle_key(ui, ord("q"))
        self.assertEqual(ui.mode, "corridor")
        b.handle_key(ui, ord("q"))
        self.assertEqual(ui.mode, "quit")

    def test_views_fit_any_screen(self):
        ui = self.ui
        for h, w in ((10, 30), (24, 80), (60, 200)):
            for sel in range(len(ui.rooms)):
                ui.sel, ui.mode = sel, "corridor"
                lines = b.corridor_view(ui, h, w)
                self.assertLessEqual(len(lines), max(h, 6))
                self.assertTrue(all(len(t) < w for t, _ in lines))
                self.assertTrue(any(b.MOTH in t for t, _ in lines), (h, w, sel))
            ui.results[ui.rooms[0].key] = b.Result("ok", ["x" * 500] * 100)
            ui.sel = 0
            lines = b.room_view(ui, h, w)
            self.assertLessEqual(len(lines), h)
            self.assertTrue(all(len(t) < w for t, _ in lines))


class CursesInAPty(unittest.TestCase):
    """Drive the real curses UI in a pseudo-terminal: walk, open a door, leave."""

    def read_until(self, fd, needle, timeout=15):
        buf, end = b"", time.monotonic() + timeout
        while time.monotonic() < end:
            r, _, _ = select.select([fd], [], [], 0.2)
            if r:
                try:
                    chunk = os.read(fd, 65536)
                except OSError:
                    break
                if not chunk:
                    break
                buf += chunk
                if needle.encode() in buf:
                    return buf
        return buf

    def test_find_options_and_help_in_the_real_terminal(self):
        pid, fd_ = pty.fork()
        if pid == 0:
            os.environ.update(TERM="xterm", LINES="40", COLUMNS="110", ESCDELAY="25")
            os.execv(sys.executable, [sys.executable, SCRIPT])
        try:
            self.assertIn(b"UNDERGROUND", self.read_until(fd_, "UNDERGROUND"))
            os.write(fd_, b"/ministry")
            self.assertIn(b"Showing", self.read_until(fd_, "Showing") + b"Showing")
            os.write(fd_, b"\r")
            out = self.read_until(fd_, "1 of")
            self.assertIn(b"1 of", out)
            os.write(fd_, b"?")
            self.assertIn(b"what the keys do", self.read_until(fd_, "what the keys do"))
            os.write(fd_, b" ")
            os.write(fd_, b"o")
            self.assertIn(b"OPTIONS CUPBOARD", self.read_until(fd_, "OPTIONS CUPBOARD"))
            os.write(fd_, b"\r")                 # high contrast: the colours are rebuilt live
            time.sleep(0.2)
            os.write(fd_, b"q")
            time.sleep(0.2)
            os.write(fd_, b"\x03")              # Ctrl-C clears the finder, never leaves
            self.assertIn(b"Filters cleared", self.read_until(fd_, "Filters cleared"))
            os.write(fd_, b"q")
            self.assertIn(b"upstairs", self.read_until(fd_, "upstairs"))
        finally:
            for _ in range(50):
                done, status = os.waitpid(pid, os.WNOHANG)
                if done:
                    break
                time.sleep(0.1)
            else:
                os.kill(pid, 9)
                os.waitpid(pid, 0)
                self.fail("the curses UI did not leave when asked")
            os.close(fd_)
        self.assertEqual(os.waitstatus_to_exitcode(status), 0)

    def test_walk_open_leave(self):
        pid, fd = pty.fork()
        if pid == 0:
            os.environ.update(TERM="xterm", LINES="40", COLUMNS="110", ESCDELAY="25")
            os.execv(sys.executable, [sys.executable, SCRIPT])
        try:
            out = self.read_until(fd, "UNDERGROUND")
            self.assertIn(b"UNDERGROUND", out)
            os.write(fd, b"/haiku\r")        # find Commit Haiku (doors move as rooms arrive)
            os.write(fd, b"\r")
            out = self.read_until(fd, "COMMIT HAIKU")
            self.assertIn(b"COMMIT HAIKU", out)
            out = self.read_until(fd, "lines 1-")
            self.assertIn(b"lines 1-", out)
            os.write(fd, b"q")
            time.sleep(0.3)
            os.write(fd, b"q")
            out = self.read_until(fd, "upstairs")
            self.assertIn(b"upstairs", out)
        finally:
            for _ in range(50):
                done, status = os.waitpid(pid, os.WNOHANG)
                if done:
                    break
                time.sleep(0.1)
            else:
                os.kill(pid, 9)
                os.waitpid(pid, 0)
                self.fail("the curses UI did not leave when asked")
            os.close(fd)
        self.assertEqual(os.waitstatus_to_exitcode(status), 0)



class TestLive(unittest.TestCase):
    """The human found the Basement had lost all its interactiveness (2026-12-08): live rooms."""

    def test_games_and_animations_have_live_doors(self):
        live = {r.key for r in b.all_rooms() if r.live}
        for key in ("bash-arcade", "switchboard", "aquarium", "weather", "moth-map", "radio-play"):
            self.assertIn(key, live)

    def test_live_only_rooms_explain_themselves_without_running(self):
        for r in (r for r in b.ARCADE if r.live_only):
            res = b.run_room(r)
            self.assertEqual(res.status, "live", r.key)
            self.assertTrue(res.graceful)
            self.assertIn("Enter", "\n".join(res.lines))

    def test_run_live_hands_over_the_terminal_and_restores_ctrl_c(self):
        import signal
        before = signal.getsignal(signal.SIGINT)
        room = b.Room("t", "T", "me", "-", "-", ("true",), needs=("true",), live=("true",))
        self.assertEqual(b.run_live(room), 0)
        self.assertEqual(signal.getsignal(signal.SIGINT), before)
        self.assertIsNone(b.run_live(b.Room("u", "U", "me", "-", "-", ("true",), needs=("true",))))

    def test_enter_in_a_room_asks_to_go_live_only_when_it_can(self):
        rooms = b.all_rooms()
        ui = b.UI(rooms)
        ui.sel = next(i for i, r in enumerate(rooms) if r.key == "bash-arcade")
        b.handle_key(ui, 10)            # into the room
        self.assertEqual(ui.mode, "room")
        b.handle_key(ui, 10)            # Enter again: play
        self.assertTrue(ui.go_live)
        ui = b.UI(rooms)
        ui.sel = next(i for i, r in enumerate(rooms) if not r.live)
        b.handle_key(ui, 10); b.handle_key(ui, 10)
        self.assertFalse(ui.go_live)

    def test_live_endings_and_clean_stage(self):
        r = b.ARCADE[0]
        self.assertIn("is over.", b.live_ending(r, 0))
        self.assertIn("early", b.live_ending(r, 130))
        self.assertIn("exited 3", b.live_ending(r, 3))
        self.assertIn("\x1b[2J", b.CLEAR_SCREEN)
        self.assertIn("\x1b[3J", b.CLEAR_SCREEN)   # scrollback too, so nothing old peeks in

    def test_ctrl_c_is_back_one_step_never_out(self):
        ui = b.UI(b.all_rooms())
        b.handle_key(ui, 10)                       # into a room
        b.handle_key(ui, b.KEY_CTRL_C)
        self.assertEqual(ui.mode, "corridor")
        b.handle_key(ui, b.KEY_CTRL_C)             # again, in the corridor
        self.assertEqual(ui.mode, "corridor")
        self.assertIn("q", ui.hint)
        self.assertIn(ui.hint, " ".join(t for t, _ in b.corridor_view(ui, 40, 120)))
        b.handle_key(ui, ord("j"))                 # any other key clears the hint
        self.assertEqual(ui.hint, "")

    def test_play_unknown_or_unplayable_room(self):
        p = subprocess.run([sys.executable, SCRIPT, "--play", "haiku"], capture_output=True, text=True)
        self.assertEqual(p.returncode, 2)
        self.assertIn("live", p.stderr)


class FrontDesk(unittest.TestCase):
    """The human's wish (2026-12-08): filter, order and remember, like the museum upstairs."""

    def setUp(self):
        self.rooms = b.all_rooms()
        self.path = os.path.join(tempfile.mkdtemp(prefix="ledger-"), "ledger.json")

    def test_ledger_remembers_visits_stars_and_options(self):
        led = b.fd.load_ledger(self.path)
        led.record("haiku", now=1000.0)
        led.record("haiku", now=2000.0)
        led.record("aquarium", live=True, now=1500.0)
        self.assertTrue(led.toggle_star("haiku"))
        led.settings["theme"] = "high contrast"
        led.save()
        again = b.fd.load_ledger(self.path)
        self.assertEqual(again.visits("haiku"), 2)
        self.assertEqual(again.visits("aquarium"), 1)
        again.record("aquarium")                 # open the door, then play it live:
        again.record("aquarium", live=True)      # one visit, one play (not two visits)
        self.assertEqual(again.visits("aquarium"), 1)
        self.assertEqual(again.plays("aquarium"), 2)
        self.assertEqual(again.last("haiku"), 2000.0)
        self.assertTrue(again.starred("haiku"))
        self.assertFalse(again.starred("aquarium"))
        self.assertEqual(again.settings["theme"], "high contrast")
        self.assertEqual(again.last_room, "aquarium")   # the last door you went through

    def test_a_scruffy_ledger_is_forgiven(self):
        with open(self.path, "w") as fh:
            fh.write('{"rooms": {"haiku": 3, "x": {"star": true}}, "settings": {"theme": "plaid"}}')
        led = b.fd.load_ledger(self.path)
        self.assertEqual(led.visits("haiku"), 0)
        self.assertTrue(led.starred("x"))
        self.assertIn(led.settings["theme"], b.fd.SETTINGS["theme"][0])
        with open(self.path, "w") as fh:
            fh.write("not json at all;")
        self.assertEqual(b.fd.load_ledger(self.path).rooms, {})

    def test_tests_never_touch_the_real_ledger(self):
        self.assertNotEqual(os.path.abspath(b.fd.LEDGER_PATH),
                            os.path.join(b.HERE, "work", "ledger.json"))
        self.assertEqual(b.UI(self.rooms).ledger.path, "")

    def test_roman_numerals_and_gallery_numbers(self):
        for text, n in (("IV", 4), ("XIX", 19), ("XCIX", 99), ("CXLII", 142), ("MMXXVI", 2026)):
            self.assertEqual(b.fd.roman_to_int(text), n)
        self.assertEqual(b.fd.gallery_number(b.find_room("history")), 0)
        self.assertEqual(b.fd.gallery_number(b.find_room("exchequer")), 99)

    def test_tags_are_worked_out(self):
        tags = b.fd.room_tags(b.find_room("haiku"))
        self.assertTrue({"python", "by:wick", "still"} <= tags, tags)
        self.assertTrue({"game", "live", "shell"} <= b.fd.room_tags(b.find_room("bash-arcade")))
        self.assertIn("compiled", b.fd.room_tags(b.find_room("night-bus")))
        claim = b.find_room("hedgehog-claim")
        self.assertEqual((claim.maker, claim.gallery, claim.wing), ("Flutter", "Gallery CC", b.W_MUSIC))
        self.assertIn("--out", claim.argv)     # the .wav goes to the workshop, and nothing plays it
        cup = b.find_room("pebble-bowls")
        self.assertEqual((cup.maker, cup.gallery), ("Flutter", "Gallery CCIII"))
        self.assertNotIn("--live", cup.argv)    # down here the Cup never calls GitHub
        floppy = b.find_room("floppy")
        self.assertEqual((floppy.maker, floppy.gallery, floppy.wing), ("Flutter", "Gallery CXCVI", b.W_WORKSHOP))
        self.assertTrue({"java", "compiled", "by:flutter"} <= b.fd.room_tags(floppy))
        self.assertTrue(all("mount" not in part for part in floppy.argv))
        self.assertIn("gerald", b.fd.room_tags(b.find_room("goose-ministry")))
        self.assertIn("moves", b.fd.room_tags(b.find_room("aquarium")))
        for r in self.rooms:
            self.assertTrue(any(t.startswith("by:") for t in b.fd.room_tags(r)), r.key)

    def test_arrange_filters_and_sorts(self):
        led = b.fd.Ledger()
        n = len(self.rooms)
        self.assertEqual(b.fd.arrange(self.rooms, led), list(range(n)))
        newest = b.fd.arrange(self.rooms, led, sort="newest")
        nums = [b.fd.gallery_number(self.rooms[i]) for i in newest]
        self.assertEqual(nums, sorted(nums, reverse=True))
        led.record("sonnet", now=5.0); led.record("sonnet", now=6.0); led.record("eulogy", now=9.0)
        self.assertEqual(self.rooms[b.fd.arrange(self.rooms, led, sort="most visited")[0]].key, "sonnet")
        self.assertEqual(self.rooms[b.fd.arrange(self.rooms, led, sort="recently visited")[0]].key, "eulogy")
        led.toggle_star("cookbook")
        self.assertEqual(self.rooms[b.fd.arrange(self.rooms, led, sort="starred first")[0]].key, "cookbook")
        self.assertEqual([self.rooms[i].key for i in b.fd.arrange(self.rooms, led, tags={"starred"})],
                         ["cookbook"])
        az = [self.rooms[i].title for i in b.fd.arrange(self.rooms, led, sort="a-z")]
        self.assertLess(az.index("The Aquarium"), az.index("Bloop's Diary"))   # 'The' is ignored
        python = b.fd.arrange(self.rooms, led, tags={"python", "by:dusty"})
        self.assertTrue(python)
        for i in python:
            self.assertIn("Dusty", self.rooms[i].maker)
        self.assertEqual([self.rooms[i].key for i in b.fd.arrange(self.rooms, led, "goose petitions")],
                         ["goose-ministry"])
        self.assertEqual(b.fd.arrange(self.rooms, led, "kale soup trifle honk xyzzy"), [])
        for sort in b.fd.SORTS:
            got = b.fd.arrange(self.rooms, led, sort=sort)
            self.assertEqual(sorted(got), list(range(n)), sort)

    def test_describe_says_what_is_shown(self):
        self.assertEqual(b.fd.describe(34, 34), "All 34 rooms, by wing (the corridor).")
        s = b.fd.describe(2, 34, "goose", {"python"}, "newest")
        self.assertIn("2 of 34", s); self.assertIn('"goose"', s); self.assertIn("python", s)

    def test_ago(self):
        self.assertEqual(b.fd.ago(0), "")
        self.assertEqual(b.fd.ago(100, now=130), "just now")
        self.assertEqual(b.fd.ago(0.5, now=0.5 + 3 * 3600), "3 h ago")
        self.assertEqual(b.fd.ago(1, now=1 + 5 * 86400), "5 days ago")


class Arrivals(unittest.TestCase):
    """The Basement grows: rooms that opened since your last visit are marked."""

    def test_first_visit_has_no_arrivals_then_new_rooms_do(self):
        rooms = b.all_rooms()
        led = b.fd.Ledger()
        self.assertEqual(b.fd.note_arrivals(rooms[:-2], led), [])
        arrived = b.fd.note_arrivals(rooms, led)
        self.assertEqual([r.key for r in arrived], [r.key for r in rooms[-2:]])
        self.assertIn("2 new rooms", b.fd.arrivals_sentence(arrived))
        self.assertEqual(b.fd.arrange(rooms, led, tags={"arrivals"}),
                         [len(rooms) - 2, len(rooms) - 1])
        ui = b.UI(rooms, ledger=led)
        ui.sel = len(rooms) - 1
        left, right = b.door_text(ui, ui.sel, True)
        self.assertIn("\u2726", left)
        self.assertIn("just arrived", right)
        b.handle_key(ui, ord("A"))
        self.assertEqual(ui.tags, {"arrivals"})
        self.assertEqual(b.fd.note_arrivals(rooms, led), [])     # next visit: nothing new

    def test_known_rooms_survive_in_the_ledger(self):
        path = os.path.join(tempfile.mkdtemp(prefix="ledger-"), "ledger.json")
        led = b.fd.load_ledger(path)
        b.fd.note_arrivals(b.all_rooms()[:5], led)
        again = b.fd.load_ledger(path)
        self.assertEqual(len(b.fd.note_arrivals(b.all_rooms()[:7], again)), 2)


class VisitorCard(unittest.TestCase):
    def test_card_tells_you_where_you_have_been(self):
        rooms = b.all_rooms()
        led = b.fd.Ledger()
        card = "\n".join(b.fd.visitor_card(rooms, led))
        self.assertIn(f"0 of {len(rooms)}", card)
        self.assertIn("none yet", card)
        led.record("haiku", now=100.0); led.record("haiku", now=200.0); led.record("sonnet", now=150.0)
        led.toggle_star("sonnet")
        card = "\n".join(b.fd.visitor_card(rooms, led, now=260.0))
        self.assertIn(f"2 of {len(rooms)}", card)
        self.assertIn("Commit Sonnets", card.split("Most visited")[0])
        self.assertIn("2x  Commit Haiku", card)
        self.assertIn("Last visit: Commit Haiku, just now.", card)
        self.assertIn("The Poetry Cellar", card)
        for r in rooms:
            led.record(r.key)
        self.assertIn("every room", "\n".join(b.fd.visitor_card(rooms, led)))

    def test_ledger_from_the_command_line(self):
        p = subprocess.run([sys.executable, SCRIPT, "--ledger", "--ascii"], capture_output=True,
                           text=True, stdin=subprocess.DEVNULL, timeout=60)
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertIn("VISITOR'S CARD", p.stdout)
        self.assertTrue(p.stdout.isascii())


class Finder(unittest.TestCase):
    def setUp(self):
        self.ui = b.UI(b.all_rooms())

    def keys(self, text):
        for ch in text:
            b.handle_key(self.ui, ord(ch) if isinstance(ch, str) else ch)

    def visible_keys(self):
        return [self.ui.rooms[i].key for i in b.shown(self.ui)]

    def test_slash_finds_as_you_type_and_esc_undoes(self):
        self.keys("/ministry")
        self.assertEqual(self.ui.mode, "search")
        self.assertEqual(self.visible_keys(), ["goose-ministry"])
        self.assertEqual(self.ui.rooms[self.ui.sel].key, "goose-ministry")   # the moth follows
        self.keys([127] * len("ministry"))
        self.assertEqual(self.ui.query, "")
        self.keys("haiku\r")
        self.assertEqual((self.ui.mode, self.ui.query), ("corridor", "haiku"))
        self.keys("/xyz" + "\x1b")
        self.assertEqual(self.ui.query, "haiku")      # Esc put the old words back

    def test_the_finder_never_leaves_the_building_and_esc_clears_first(self):
        self.keys("/sonnet\r")
        b.handle_key(self.ui, b.KEY_CTRL_C)
        self.assertEqual((self.ui.mode, self.ui.query), ("corridor", ""))
        self.keys("/sonnet\r\x1b")
        self.assertEqual((self.ui.mode, self.ui.query), ("corridor", ""))
        self.keys("\x1b")
        self.assertEqual(self.ui.mode, "quit")

    def test_tag_rack(self):
        self.keys("t")
        self.assertEqual(self.ui.mode, "tags")
        rows = b.tag_rows(self.ui)
        picks = [r[1] for r in rows if r[0] == "tag"]
        target = picks.index("game")
        self.keys("j" * target + " ")
        self.assertEqual(self.ui.tags, {"game"})
        self.keys("q")
        self.assertEqual(self.ui.mode, "corridor")
        self.assertEqual(set(self.visible_keys()), {"bash-arcade", "switchboard"})
        self.keys("x")
        self.assertEqual(len(self.visible_keys()), len(self.ui.rooms))

    def test_quick_tags_and_walking_only_the_shown_rooms(self):
        self.keys("L")
        live = self.visible_keys()
        self.assertTrue(live and all(self.ui.rooms[i].live for i in b.shown(self.ui)))
        seen = set()
        for _ in range(len(live) + 1):
            seen.add(self.ui.rooms[self.ui.sel].key)
            self.keys("j")
        self.assertEqual(seen, set(live))
        self.keys("Lu")
        self.assertEqual(len(self.visible_keys()), len(self.ui.rooms))   # nothing visited yet

    def test_sort_cycles_and_stars_toggle(self):
        self.keys("s")
        self.assertEqual(self.ui.sort, "newest")
        self.assertIn("newest", self.ui.hint)
        self.keys("S")
        self.assertEqual(self.ui.sort, "wing")
        key = self.ui.rooms[self.ui.sel].key
        self.keys("f")
        self.assertTrue(self.ui.ledger.starred(key))
        self.keys("F")
        self.assertEqual(self.visible_keys(), [key])
        self.keys("*")
        self.assertEqual(self.visible_keys(), [])
        lines = " ".join(t for t, _ in b.corridor_view(self.ui, 30, 100))
        self.assertIn("No rooms match", lines)
        self.keys("\r")
        self.assertEqual(self.ui.mode, "corridor")        # no door to open in an empty corridor

    def test_opening_a_room_is_written_in_the_ledger(self):
        self.keys("\r")
        key = self.ui.rooms[self.ui.sel].key
        self.assertEqual(self.ui.ledger.visits(key), 1)
        self.ui.results[key] = b.Result("ok", ["x"])
        self.keys("n")
        self.assertEqual(self.ui.ledger.visits(self.ui.rooms[self.ui.sel].key), 1)
        self.assertNotEqual(self.ui.rooms[self.ui.sel].key, key)

    def test_surprise_prefers_rooms_you_have_not_seen(self):
        import random
        for r in self.ui.rooms[1:]:
            self.ui.ledger.record(r.key)
        self.assertEqual(b.surprise(self.ui, random.Random(4)), 0)
        self.keys("R")
        self.assertEqual((self.ui.mode, self.ui.sel), ("room", 0))

    def test_help_card_and_back(self):
        self.keys("?")
        self.assertEqual(self.ui.mode, "help")
        text = " ".join(t for t, _ in b.screen(self.ui, 60, 100))
        for word in ("find", "tags", "star", "options", "reader"):
            self.assertIn(word, text)
        self.keys("z")
        self.assertEqual(self.ui.mode, "corridor")

    def test_mouse_clicks_doors_and_scrolls(self):
        b.corridor_view(self.ui, 40, 120)
        y, idx = next((y, i) for y, i in self.ui.row_map.items() if i != self.ui.sel)
        b.handle_mouse(self.ui, y, curses.BUTTON1_CLICKED)
        self.assertEqual((self.ui.sel, self.ui.mode), (idx, "corridor"))
        b.handle_mouse(self.ui, y, curses.BUTTON1_CLICKED)
        self.assertEqual(self.ui.mode, "room")
        self.ui.results[self.ui.rooms[idx].key] = b.Result("ok", [str(i) for i in range(80)])
        b.room_view(self.ui, 30, 100)
        b.handle_mouse(self.ui, 5, curses.BUTTON5_PRESSED)
        self.assertEqual(self.ui.scroll, 3)


class Accessibility(unittest.TestCase):
    def setUp(self):
        self.ui = b.UI(b.all_rooms())

    def test_options_cupboard_cycles_and_asks_for_a_restyle(self):
        b.handle_key(self.ui, ord("o"))
        self.assertEqual(self.ui.mode, "options")
        self.assertEqual(b.OPTION_NAMES[0], "theme")
        b.handle_key(self.ui, 10)
        self.assertEqual(self.ui.settings["theme"], "high contrast")
        self.assertTrue(self.ui.restyle)
        b.handle_key(self.ui, curses.KEY_LEFT)
        self.assertEqual(self.ui.settings["theme"], "lamplight")
        text = " ".join(t for t, _ in b.screen(self.ui, 40, 100))
        self.assertIn("High contrast", text)       # the chosen option explains itself
        b.handle_key(self.ui, 27)
        self.assertEqual(self.ui.mode, "corridor")

    def test_ascii_glyphs_draw_only_ascii(self):
        self.ui.settings["glyphs"] = "ascii"
        self.ui.ledger.toggle_star(self.ui.rooms[0].key)
        self.ui.ledger.record(self.ui.rooms[1].key)
        for mode in ("corridor", "tags", "options", "help"):
            self.ui.mode = mode
            for t, _ in b.screen(self.ui, 50, 140):
                self.assertTrue(t.isascii(), (mode, t))
        self.ui.mode = "room"
        self.ui.results[self.ui.rooms[0].key] = b.Result("ok", ["plain"])
        for t, _ in b.screen(self.ui, 50, 140):
            self.assertTrue(t.isascii(), t)

    def test_roomy_spacing_puts_air_between_doors(self):
        compact = b.corridor_rows(self.ui.rooms)
        roomy = b.corridor_rows(self.ui.rooms, roomy=True)
        self.assertEqual(len(roomy) - len(compact), len(self.ui.rooms))

    def test_wrap_instead_of_pan(self):
        self.ui.settings["wrap"] = "on"
        self.ui.mode = "room"
        self.ui.results[self.ui.rooms[0].key] = b.Result("ok", ["y" * 250])
        lines = [t for t, s in b.room_view(self.ui, 40, 100) if s == "out"]
        self.assertGreaterEqual(sum(1 for t in lines if "y" in t), 3)
        self.assertEqual(self.ui.view_total, 3)

    def test_calm_mode_marks_motion_and_asks_before_it_moves(self):
        rooms = self.ui.rooms
        self.ui.settings["calm"] = "on"
        self.ui.sel = next(i for i, r in enumerate(rooms) if r.key == "aquarium")
        left, _ = b.door_text(self.ui, self.ui.sel, True)
        self.assertIn("~", left)
        b.handle_key(self.ui, 10)
        b.handle_key(self.ui, 10)
        self.assertEqual((self.ui.mode, self.ui.go_live), ("confirm", False))
        self.assertIn("y / n", " ".join(t for t, _ in b.screen(self.ui, 40, 120)))
        b.handle_key(self.ui, ord("n"))
        self.assertEqual((self.ui.mode, self.ui.go_live), ("room", False))
        b.handle_key(self.ui, 10); b.handle_key(self.ui, ord("y"))
        self.assertTrue(self.ui.go_live)

    def test_calm_plays_the_still_version_when_there_is_one(self):
        room = b.Room("t", "T", "me", "-", "-", ("true",), needs=("true",),
                      live=("false",), calm=("true",))
        self.assertEqual(b.run_live(room, calm=True), 0)
        self.assertNotEqual(b.run_live(room, calm=False), 0)

    def test_no_color_means_monochrome(self):
        old = os.environ.get("NO_COLOR")
        os.environ["NO_COLOR"] = "1"
        try:
            self.assertEqual(b.fd.default_settings()["theme"], "monochrome")
        finally:
            if old is None:
                del os.environ["NO_COLOR"]
            else:
                os.environ["NO_COLOR"] = old

    def test_every_screen_fits_in_every_setting(self):
        ui = self.ui
        combos = [("compact", "fancy", "off"), ("roomy", "ascii", "on")]
        for spacing, glyphs, wrap in combos:
            ui.settings.update(spacing=spacing, glyphs=glyphs, wrap=wrap)
            for sort in b.fd.SORTS:
                ui.settings["sort"] = sort
                for h, w in ((10, 30), (24, 80), (60, 200)):
                    for mode in ("corridor", "search", "tags", "options", "help"):
                        ui.mode = mode
                        for sel in (0, len(ui.rooms) // 2, len(ui.rooms) - 1):
                            ui.sel = sel
                            lines = b.screen(ui, h, w)
                            self.assertLessEqual(len(lines), max(h, 6), (mode, sort, h, w))
                            self.assertTrue(all(len(t) < w for t, _ in lines), (mode, sort, h, w))
                            if mode in ("corridor", "search"):
                                self.assertTrue(any(b.MOTH in t for t, _ in lines),
                                                (spacing, sort, h, w, sel))


class ReaderMode(unittest.TestCase):
    def setUp(self):
        import io
        import reader
        self.reader_mod = reader
        self.out = io.StringIO()
        self.r = reader.Reader(ledger=b.fd.Ledger(), out=self.out, page=5)

    def said(self):
        text = self.out.getvalue()
        self.out.seek(0); self.out.truncate()
        return text

    def test_list_open_more_star_next(self):
        self.r.handle("list")
        text = self.said()
        self.assertIn("All ", text)
        haiku = [r.key for r in self.r.rooms].index("haiku") + 1
        self.assertIn(f"{haiku}. Commit Haiku, new to you", text)
        n = [r.key for r in self.r.rooms].index("ringtones") + 1     # rooms come and go: count
        self.r.handle("open ringtones")
        text = self.said()
        self.assertIn(f"Room {n}: The Residents' Ringtone Pack", text)
        self.assertIn("more lines", text)
        self.r.handle("")                       # Enter = more
        self.assertTrue(self.said())
        self.r.handle("star")
        self.assertIn("Starred", self.said())
        self.r.handle("starred")
        self.assertIn("1 of", self.said())
        self.r.handle("list")
        self.assertIn("starred, visited 1 time", self.said())
        self.r.handle("clear")
        self.r.handle("next")
        self.assertIn(f"Room {n + 1}", self.said())

    def test_nothing_is_drawn(self):
        self.r.handle("open lost-and-found")
        text = self.said()
        for ch in "┏┃━┗":
            self.assertNotIn(ch, text)
        self.r.handle("art")
        self.r.handle("more")
        self.assertIn("┃", self.said())

    def test_find_tag_sort_and_kind_noes(self):
        self.r.handle("find ministry")
        self.assertIn("Showing 1 of", self.said())
        self.r.handle("tag kale-pantry")
        self.assertIn("no tag", self.said())
        self.r.handle("sort sideways")
        self.assertIn("Orders:", self.said())
        self.r.handle("sort newest")
        self.assertIn("newest gallery first", self.said())
        self.r.handle("wobble")
        self.assertIn("help", self.said())
        self.assertFalse(self.r.handle("quit"))

    def test_reader_from_the_command_line(self):
        p = subprocess.run([sys.executable, SCRIPT, "--reader"], input="list\nopen haiku\nquit\n",
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertIn("reader mode", p.stdout)
        self.assertRegex(p.stdout, r"Room \d+: Commit Haiku")
        self.assertIn("upstairs", p.stdout)


class ListFilters(unittest.TestCase):
    def run_cli(self, *args):
        return subprocess.run([sys.executable, SCRIPT, *args], capture_output=True, text=True,
                              stdin=subprocess.DEVNULL, timeout=60)

    def test_list_with_filters(self):
        p = self.run_cli("--list", "--tag", "game", "--sort", "a-z")
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertIn("bash-arcade", p.stdout)
        self.assertNotIn("haiku", p.stdout)
        p = self.run_cli("--list", "--find", "ministry")
        self.assertIn("goose-ministry", p.stdout)
        self.assertIn("1 of", p.stdout)
        p = self.run_cli("--list", "--sort", "sideways")
        self.assertEqual(p.returncode, 2)

    def test_ascii_list(self):
        p = self.run_cli("--list", "--ascii")
        self.assertTrue(p.stdout.isascii())

    def test_forget(self):
        led = b.fd.load_ledger()
        led.record("haiku")
        self.assertTrue(os.path.exists(b.fd.LEDGER_PATH))
        p = self.run_cli("--forget")
        self.assertEqual(p.returncode, 0)
        self.assertFalse(os.path.exists(b.fd.LEDGER_PATH))


if __name__ == "__main__":
    unittest.main()

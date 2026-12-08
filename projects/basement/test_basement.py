"""Tests for the Basement.  python3 -m unittest projects/basement/test_basement.py"""

import ast
import curses
import os
import pty
import select
import subprocess
import sys
import time
import unittest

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

    def test_walk_open_leave(self):
        pid, fd = pty.fork()
        if pid == 0:
            os.environ.update(TERM="xterm", LINES="40", COLUMNS="110", ESCDELAY="25")
            os.execv(sys.executable, [sys.executable, SCRIPT])
        try:
            out = self.read_until(fd, "UNDERGROUND")
            self.assertIn(b"UNDERGROUND", out)
            os.write(fd, b"jjjjjjj")          # down to the eighth door: Commit Haiku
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
        for r in b.ARCADE:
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


if __name__ == "__main__":
    unittest.main()

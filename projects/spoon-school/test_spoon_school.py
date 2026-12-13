"""Spoon School, examined: the day on its own, then a real school and real spoons on 127.0.0.1.

    python3 -m unittest discover -s projects/spoon-school

Every school here opens on 127.0.0.1 with an ephemeral port (0) and seeded dice,
and every test closes what it opened (the last test checks no thread is left).
"""

import io
import json
import os
import socket
import subprocess
import sys
import threading
import time
import unittest
from contextlib import redirect_stdout

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import spoon_school as ss  # noqa: E402


def scripted(answers):
    it = iter(answers)
    return lambda prompt: next(it)


class TheDay(unittest.TestCase):
    def test_checks(self):
        self.assertEqual(ss.check(20, -5, 30), "crit")
        self.assertEqual(ss.check(1, 10, 2), "fumble")
        self.assertEqual(ss.check(10, 1, 11), "success")   # meeting the DC is enough
        self.assertEqual(ss.check(10, 0, 11), "fail")

    def test_a_whole_day(self):
        day = ss.Day("Dot", ["Ladle"])
        self.assertIn("Ladle", day.scene()["text"])
        self.assertEqual(day.choose("a", None)["outcome"], "chosen")   # a teaspoon
        self.assertEqual(day.mods["Balance"], 2)
        outcomes = [day.choose("c", r)["outcome"] for r in (20, 1, 9, 13, 14)]
        self.assertEqual(outcomes, ["crit", "fumble", "fail", "success", "success"])
        self.assertTrue(day.done)
        rep = day.report()
        self.assertEqual(rep["wins"], 3)
        self.assertEqual([g for _, g in rep["grades"]], ["A*", "see me", "C (tried)", "A", "A"])
        self.assertTrue(rep["verdict"].startswith("TOP DRAWER"))
        with self.assertRaises(ValueError):
            day.choose("a", 10)

    def test_bad_choices_and_dice(self):
        day = ss.Day("Dot")
        with self.assertRaises(ValueError):
            day.choose("z", None)
        day.choose("b", None)
        for roll in (0, 21, "7", 2.5, True, None):
            with self.assertRaises(ValueError, msg=repr(roll)):
                day.choose("a", roll)
        with self.assertRaises(ValueError):
            day.choose("q", 10)
        self.assertEqual(day.step, 1, "nothing counted")

    def test_every_lesson_is_winnable_and_losable(self):
        for lesson in ss.LESSONS:
            self.assertEqual([c["key"] for c in lesson["choices"]], ["a", "b", "c"])
            for c in lesson["choices"]:
                self.assertIn(c["skill"], ss.SKILLS)
                self.assertTrue(2 <= c["dc"] <= 20)

    def test_verdicts(self):
        self.assertTrue(ss.verdict(5).startswith("HEAD SPOON"))
        self.assertTrue(ss.verdict(0).startswith("A SPOON OF GREAT PROMISE"))


class SchoolCase(unittest.TestCase):
    def open_school(self, seed=7):
        school = ss.School(ss.LOOPBACK, 0, seed=seed, quiet=True, find_port=0).start()
        self.addCleanup(school.close)
        return school

    def play(self, school, answers, name="Dot"):
        lines = []
        rep = ss.play(ss.LOOPBACK, school.port, name, ask=scripted(answers), out=lines.append, timeout=5)
        return rep, lines


class OverLoopback(SchoolCase):
    ANSWERS = ["c", "a", "", "b", "", "a", "", "a", "", "a", ""]   # a wooden spoon, Wick rolls all

    def test_binds_only_to_loopback_by_default(self):
        school = self.open_school()
        self.assertEqual(school.server_address[0], "127.0.0.1")
        self.assertEqual(school.finder.sock.getsockname()[0], "127.0.0.1")
        self.assertNotEqual(school.port, ss.SCHOOL_PORT, "tests use an ephemeral port")

    def test_seeded_dice_give_the_same_day_twice(self):
        reps = []
        for _ in range(2):
            school = self.open_school(seed=7)
            rep, lines = self.play(school, self.ANSWERS)
            reps.append((rep, lines))
        self.assertEqual(reps[0], reps[1])
        rep, lines = reps[0]
        self.assertEqual(rep["kind"], "wooden spoon")
        self.assertEqual(len(rep["grades"]), 5)
        self.assertTrue(any("SCHOOL REPORT" in line for line in lines))
        # the rolls are exactly what a Random(7) says, in order
        import random
        rng = random.Random(7)
        rolls = [rng.randint(1, 20) for _ in range(5)]
        shown = [line for line in lines if "Wick shakes the thimble" in line]
        self.assertEqual([int(s.split(":")[1].split(",")[0]) for s in shown], rolls)

    def test_real_dice_typed_in(self):
        school = self.open_school()
        answers = ["d", "a", "20", "a", "nine", "25", "1", "a", "12", "c", "14", "c", "19"]
        rep, lines = self.play(school, answers)
        self.assertEqual([g for _, g in rep["grades"]], ["A*", "see me", "A", "A", "A"])
        self.assertTrue(any("twenty sides" in line for line in lines), "bad dice are asked again")
        self.assertTrue(all("Wick shakes" not in line for line in lines))
        self.assertIn("Dot, Registration: you rolled 20", "\n".join(school.lines))

    def test_find_the_school_over_udp(self):
        school = self.open_school()
        self.assertEqual(ss.find_school(school.finder.port, timeout=2), ("127.0.0.1", school.port))

    def test_nobody_answers(self):
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as quiet:
            quiet.bind((ss.LOOPBACK, 0))
            self.assertIsNone(ss.find_school(quiet.getsockname()[1], timeout=0.2))

    def test_two_spoons_in_one_drawer(self):
        school = self.open_school()
        gate = threading.Event()
        seen = {}

        def first():
            def ask(prompt):
                gate.wait(5)
                return "a" if "Choose" in prompt else ""
            out = []
            ss.play(ss.LOOPBACK, school.port, "Dot", ask=ask, out=out.append, timeout=5)
            seen["Dot"] = out

        t = threading.Thread(target=first)
        t.start()
        deadline = time.monotonic() + 5
        while "Dot" not in school.register and time.monotonic() < deadline:
            time.sleep(0.01)
        rep, lines = self.play(school, self.ANSWERS, name="Ladle")
        gate.set()
        t.join(5)
        self.assertFalse(t.is_alive())
        self.assertIn("Also in the drawer today: Dot.", " ".join(" ".join(lines).split()))
        self.assertTrue(any("SCHOOL REPORT" in line for line in seen["Dot"]))
        self.assertEqual(school.register, [])

    def test_nonsense_is_shown_out_and_the_school_carries_on(self):
        school = self.open_school()
        with socket.create_connection((ss.LOOPBACK, school.port), timeout=5) as s:
            f = s.makefile("rwb")
            json.loads(f.readline())
            f.write(b"semicolons;;;;\n")
            f.flush()
            self.assertEqual(json.loads(f.readline())["t"], "oops")
            self.assertEqual(f.readline(), b"")
        with socket.create_connection((ss.LOOPBACK, school.port), timeout=5) as s:
            f = s.makefile("rwb")
            f.readline()
            f.write(b'{"t": "name", "name": "Dot"}\n{"t": "choose", "key": "b"}\n'
                    b'{"t": "choose", "key": "a", "roll": 99}\n')
            f.flush()
            self.assertEqual(json.loads(f.readline())["t"], "scene")
            self.assertEqual(json.loads(f.readline())["outcome"], "chosen")
            self.assertEqual(json.loads(f.readline())["t"], "scene")
            self.assertEqual(json.loads(f.readline())["t"], "oops")   # a d20 has no 99
            self.assertEqual(json.loads(f.readline())["n"], 1, "the same lesson again")
        rep, _ = self.play(school, self.ANSWERS)
        self.assertEqual(rep["t"], "report")

    def test_a_bad_name_is_refused_politely(self):
        school = self.open_school()
        lines = []
        self.assertIsNone(ss.play(ss.LOOPBACK, school.port, "x" * 40, ask=scripted([]),
                                  out=lines.append, timeout=5))
        self.assertIn("1 to 24", lines[-1])


class TheCommandLine(unittest.TestCase):
    def test_the_spoon_stays_home_without_lan(self):
        buf = io.StringIO()
        with redirect_stdout(buf):
            code = ss.main(["spoon", "--host", "10.9.8.7", "--port", "1"])
        self.assertEqual(code, 2)
        self.assertIn("--lan", buf.getvalue())

    def test_nobody_home(self):
        with socket.socket() as s:
            s.bind((ss.LOOPBACK, 0))
            port = s.getsockname()[1]     # bound, never listening: refused
            buf = io.StringIO()
            with redirect_stdout(buf):
                code = ss.main(["spoon", "--port", str(port)])
        self.assertEqual(code, 1)
        self.assertIn("Open the school first", buf.getvalue())

    def test_demo_is_quick_and_the_same_every_time(self):
        runs = []
        for _ in range(2):
            t = time.monotonic()
            res = subprocess.run([sys.executable, os.path.join(HERE, "spoon_school.py"), "demo"],
                                 capture_output=True, text=True, timeout=20, stdin=subprocess.DEVNULL)
            self.assertLess(time.monotonic() - t, 5)
            self.assertEqual(res.returncode, 0, res.stderr)
            runs.append(res.stdout)
        self.assertEqual(runs[0], runs[1])
        out = runs[0]
        for want in ("SPOON-SCHOOL?", "NATURAL 20", "NATURAL 1", "Your own d20: 17", "TOP DRAWER",
                     "Wick's DM screen", "Spoony goes home: 4/5"):
            self.assertIn(want, out)
        self.assertNotIn("\a", out, "no bell")
        self.assertTrue(all(len(line) <= 80 for line in out.splitlines()))

    def test_solo_in_one_terminal_and_walking_out(self):
        script = os.path.join(HERE, "spoon_school.py")
        res = subprocess.run([sys.executable, script, "solo", "--seed", "3", "--name", "Dot"],
                             input="a\na\n\nb\n5\nc\n\na\n20\nb\n\n", capture_output=True, text=True, timeout=20)
        self.assertEqual(res.returncode, 0, res.stderr)
        self.assertIn("SCHOOL REPORT", res.stdout)
        self.assertIn("Dot, teaspoon", res.stdout)
        res = subprocess.run([sys.executable, script, "solo"], input="b\n", capture_output=True,
                             text=True, timeout=20)
        self.assertEqual(res.returncode, 0, res.stderr)
        self.assertIn("You wander off", res.stdout)

    def test_lan_mode_says_so_in_the_help(self):
        buf = io.StringIO()
        with redirect_stdout(buf), self.assertRaises(SystemExit):
            ss.main(["school", "--help"])
        self.assertIn("others on your network can see it", " ".join(buf.getvalue().split()))


class ZzzNothingLeftRunning(unittest.TestCase):
    def test_no_school_threads_left(self):
        time.sleep(0.1)
        left = [t for t in threading.enumerate() if t is not threading.main_thread() and t.is_alive()]
        self.assertEqual(left, [])


if __name__ == "__main__":
    unittest.main()

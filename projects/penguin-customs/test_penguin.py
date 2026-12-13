#!/usr/bin/env python3
"""Tests for Penguin Point Customs: the story file, the interpreter, and the twist."""
import random
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build  # noqa: E402
import zmachine  # noqa: E402

STORY = (HERE / "dist" / "penguin-customs.z3").read_bytes()
LINE = "Nothing to declare."


def walk(name):
    cmds = [l.rstrip("\n") for l in (HERE / "walks" / f"{name}.txt").read_text().splitlines()
            if l.strip() and not l.startswith("#")]
    return zmachine.play(STORY, cmds)


def lines(text):
    return [l.strip() for l in text.splitlines() if l.strip()]


class StoryFile(unittest.TestCase):
    def test_committed_story_is_what_build_makes(self):
        self.assertEqual(build.build(), STORY, "run python3 build.py")

    def test_header(self):
        self.assertEqual(STORY[0], 3, "a version 3 story")
        self.assertEqual(STORY[0x12:0x18], b"261213")
        self.assertEqual(int.from_bytes(STORY[0x1A:0x1C], "big") * 2, len(STORY), "the header knows the length")
        self.assertTrue(zmachine.verify(STORY), "the checksum adds up (what the verify opcode checks)")
        high, pc, static = (int.from_bytes(STORY[a:a + 2], "big") for a in (4, 6, 0x0E))
        self.assertTrue(static <= high <= pc < len(STORY))
        self.assertLess(static, 0x10000)

    def test_dictionary_is_sorted_and_every_word_is_found(self):
        d = int.from_bytes(STORY[8:10], "big")
        n_sep = STORY[d]
        size, count = STORY[d + 1 + n_sep], int.from_bytes(STORY[d + 2 + n_sep:d + 4 + n_sep], "big")
        keys = [STORY[d + 4 + n_sep + k * size:d + 4 + n_sep + k * size + 4] for k in range(count)]
        self.assertEqual(keys, sorted(keys), "interpreters may binary-search the dictionary")
        self.assertEqual(len(set(keys)), len(keys))
        machine = zmachine.ZMachine(STORY, lambda: None, lambda t: None)
        for group in build.WORDS.values():
            for w in group:
                self.assertIn(machine.encode_word(w), keys, w)

    def test_every_string_round_trips(self):
        texts = [build.WELCOME, build.ROOM, build.DEFAULT] + [r[3] for r in build.RULES if r[3]] + \
                [e[0] for e in build.ENDINGS.values()]
        for t in texts:
            mem = bytearray(0x40) + build.zstring(t)
            machine = zmachine.ZMachine(bytes([3]) + bytes(0x3F) + bytes(mem[0x40:]), lambda: None, lambda x: None)
            self.assertEqual(machine.decode(0x40)[0], t)

    def test_the_interpreter_refuses_what_it_does_not_speak(self):
        story = bytearray(STORY)
        pc = int.from_bytes(story[6:8], "big")
        story[pc] = 0xB5  # 0OP:5 save, which a hand-assembled customs desk never needs
        with self.assertRaisesRegex(RuntimeError, "not spoken here"):
            zmachine.ZMachine(bytes(story), lambda: None, lambda t: None).run()


class TheTwist(unittest.TestCase):
    """The first and the last line of every playthrough are the same line."""

    def check(self, text):
        ls = lines(text)
        self.assertEqual(ls[0], LINE)
        self.assertEqual(ls[-1], LINE)

    def test_three_endings(self):
        for name, score, flavour in (("love", 4, "Herbert said yes"), ("plain", 1, "a question you did not ask"),
                                     ("closed", 0, "the sign is facing the wrong way")):
            with self.subTest(name):
                text = walk(name)
                self.check(text)
                self.assertIn(f"You found {score} of 4 things", text)
                self.assertIn(flavour, text)

    def test_the_line_only_opens_and_closes(self):
        for name in ("love", "plain", "closed"):
            ls = lines(walk(name))
            self.assertEqual([i for i, l in enumerate(ls) if l == LINE], [0, len(ls) - 1], name)

    def test_a_thousand_random_shifts(self):
        vocab = [w for g in build.WORDS.values() for w in g] + ["dance", "ask her about the", "x the", "fish fish fish", ""]
        rng = random.Random(1213)
        endings = 0
        for _ in range(1000):
            cmds = [" ".join(rng.choice(vocab) for _ in range(rng.randint(1, 4))) for _ in range(rng.randint(1, 25))]
            text = zmachine.play(STORY, cmds)
            ls = lines(text)
            self.assertEqual(ls[0], LINE)
            if "End of shift" in text:
                endings += 1
                self.assertEqual(ls[-1], LINE, cmds)
        self.assertGreater(endings, 300)

    def test_procedure_first(self):
        text = zmachine.play(STORY, ["stamp passport", "ask about pebble", "take fish"])
        self.assertIn("Procedure first", text)
        self.assertIn("The suitcase is closed", text)
        self.assertNotIn("End of shift", text)

    def test_parser_finds_the_noun(self):
        text = zmachine.play(STORY, ["open case", "ask wilhelmina about the pebble", "talk to the seal", "pebble"])
        self.assertIn("I have been choosing it for eleven years", text)
        self.assertIn("The seal is asleep", text)
        self.assertIn("Eleven years of choosing", text)


class CommandLine(unittest.TestCase):
    def test_walk_and_verify(self):
        z3 = str(HERE / "dist" / "penguin-customs.z3")
        r = subprocess.run([sys.executable, str(HERE / "zmachine.py"), z3, "--verify"], capture_output=True, text=True)
        self.assertEqual((r.returncode, r.stdout.strip()), (0, "checksum ok"))
        r = subprocess.run([sys.executable, str(HERE / "zmachine.py"), z3, "--walk", str(HERE / "walks" / "love.txt")],
                           capture_output=True, text=True, timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertTrue(all(len(l) <= 78 for l in r.stdout.splitlines()), "wrapped for a terminal")
        self.assertEqual(lines(r.stdout)[-1], LINE)

    def test_play_from_stdin_ends_quietly(self):
        r = subprocess.run([sys.executable, str(HERE / "zmachine.py"), str(HERE / "dist" / "penguin-customs.z3")],
                           input="open suitcase\n", capture_output=True, text=True, timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("humming is coming from the egg", r.stdout)


if __name__ == "__main__":
    unittest.main()

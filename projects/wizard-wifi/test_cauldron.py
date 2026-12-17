"""The story's own tests: standard library only, no Textual needed."""

import io
import pathlib
import unittest

import cauldron as story

HERE = pathlib.Path(__file__).resolve().parent


class SteamAndRunes(unittest.TestCase):
    def test_runes_follow_the_steam(self):
        want = {0: 0, 1: 0, 2: 1, 3: 1, 4: 2, 5: 3, 6: 4, 7: 4, 8: 3, 9: 2}
        for heat, bars in want.items():
            self.assertEqual(story.Tower(heat=heat).bars, bars, heat)

    def test_rune_lines(self):
        t = story.Tower(heat=5)
        self.assertEqual(t.runes(), "ᚠᚢᚦ·")
        self.assertEqual(t.runes(ascii_only=True), "III.")
        self.assertEqual(story.Tower(heat=0).signal_line(), "····  no signal")
        self.assertEqual(story.Tower(heat=6).signal_line(), "ᚠᚢᚦᚨ  4 of 4 runes")

    def test_boiling_over_kills_the_signal_and_only_a_reboot_helps(self):
        t = story.Tower(heat=9)
        t.stoke()
        self.assertTrue(t.overflowed)
        self.assertEqual((t.bars, t.boilovers), (0, 1))
        self.assertIn("BLORP", t.art())
        for _ in range(9):
            t.tick()
        self.assertEqual(t.pages, 0, "no pages arrive while the steam is on the floor")
        t.stir()
        t.stoke()
        self.assertTrue(t.overflowed)
        self.assertIn("It does not help", t.diary[-2])
        t.reboot()
        self.assertFalse(t.overflowed)
        self.assertEqual((t.heat, t.bars, t.reboots), (4, 2, 1))
        self.assertIn("I was on the floor", t.diary[-1])

    def test_rebooting_a_happy_cauldron_offends_it(self):
        t = story.Tower(heat=6)
        t.reboot()
        self.assertIn("There was NOTHING wrong with me.", t.diary[-1])
        self.assertIn("Very Long Spoon", t.diary[0])

    def test_the_fire_is_enthusiastic(self):
        t = story.Tower(heat=6)
        for _ in range(12):
            t.tick()
        self.assertTrue(t.overflowed, "left alone, it boils over")

    def test_stirring_cold_water(self):
        t = story.Tower(heat=0)
        t.stir()
        self.assertEqual(t.heat, 0)

    def test_art_has_one_plume_row_per_rune(self):
        for heat in range(10):
            t = story.Tower(heat=heat)
            rows = t.art().splitlines()[:4]
            self.assertEqual(sum(1 for r in rows if "(" in r), t.bars, heat)
            self.assertEqual(len(t.art().splitlines()), 8)


class TheEvening(unittest.TestCase):
    def test_the_walk_boils_over_once_reboots_once_and_finishes(self):
        lines = []
        tower = story.walk(out=lines.append)
        self.assertTrue(tower.done)
        self.assertEqual((tower.boilovers, tower.reboots), (1, 1))
        text = "\n".join(lines)
        for bit in ("YOUR CAULDRON IS VERY LOUD (love you though x)",
                    "BLORP. Old Gurgle boils over.",
                    "You stir the puddle. It does not help.",
                    "I was on the floor",
                    "It says: stir.",
                    "The human chose: the cauldron."):
            self.assertIn(bit, text)

    def test_walk_keys_are_the_opening_then_sense(self):
        keys = story.walk_keys()
        self.assertTrue(keys.startswith(story.OPENING))
        self.assertLess(len(keys), 60)

    def test_every_evening_ends_with_patience(self):
        # whatever you press, enough waiting and sense will always finish it
        import itertools
        for start in itertools.product("srbw", repeat=4):
            t = story.Tower()
            for k in start:
                story.act(t, k)
            for _ in range(300):
                if t.done:
                    break
                story.act(t, story.sensible(t))
            self.assertTrue(t.done, start)
            self.assertEqual(t.pages, story.PAGES)

    def test_nothing_happens_after_the_end(self):
        t = story.Tower()
        while not t.done:
            story.act(t, story.sensible(t))
        before = (t.heat, t.pages, t.ticks)
        for k in "srbw":
            story.act(t, k)
        self.assertEqual(before, (t.heat, t.pages, t.ticks))

    def test_play_in_plain_lines(self):
        out = []
        keys = "\n".join(["?"] + list(story.walk_keys())) + "\n"
        tower = story.play(io.StringIO(keys), out=out.append)
        self.assertTrue(tower.done)
        self.assertIn("s, r, b, w or q, please.", out)
        self.assertIn("The human chose: the cauldron. The other three answers are in the "
                      "cupboard, sulking politely.", out)

    def test_play_can_be_left(self):
        out = []
        story.play(io.StringIO("w\nq\nw\n"), out=out.append)
        self.assertEqual(out[-1], "You leave the tower. Old Gurgle bloops goodbye.")


class TheQuestion(unittest.TestCase):
    def test_the_human_chose_the_cauldron(self):
        self.assertEqual(story.ANSWERS[story.CHOSEN][0], "The cauldron")
        self.assertEqual(len(story.ANSWERS), 4)

    def test_question_md_asks_the_same_question_with_the_same_answers(self):
        md = (HERE / "QUESTION.md").read_text(encoding="utf-8")
        self.assertIn(story.QUESTION, md)
        for label, _ in story.ANSWERS:
            self.assertIn(f"**{label}**", md)
        self.assertIn("**The human chose:** 2. The cauldron", md)

    def test_question_lines_star_only_the_pick(self):
        lines = story.question_lines()
        starred = [l for l in lines if l.startswith(" *")]
        self.assertEqual(starred, [l for l in lines if "The cauldron:" in l])
        self.assertEqual(len(starred), 1)

    def test_readme_records_the_pick(self):
        readme = (HERE / "README.md").read_text(encoding="utf-8")
        self.assertIn("The human chose **the cauldron**", readme)


if __name__ == "__main__":
    unittest.main()

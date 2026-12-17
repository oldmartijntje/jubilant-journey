"""The real Textual app, driven headlessly with app.run_test() and a Pilot.

Textual is never installed on the human's machine, so here at home these
tests are skipped politely; the wizard-wifi workflow pip installs a pinned
Textual and runs them for real.
"""

import importlib.util
import unittest

import cauldron as story

HAVE_TEXTUAL = importlib.util.find_spec("textual") is not None
SIZE = (100, 40)


@unittest.skipUnless(HAVE_TEXTUAL, "Textual is only installed in CI (see PACKAGES.md)")
class TheApp(unittest.IsolatedAsyncioTestCase):
    def make(self, tick_seconds=None):
        from app import WizardWifi
        return WizardWifi(tick_seconds=tick_seconds)

    async def test_the_study_at_first(self):
        app = self.make()
        async with app.run_test(size=SIZE) as pilot:
            await pilot.pause()
            self.assertEqual(app.panel("runes").said, "Signal: ᚠᚢᚦ·  3 of 4 runes")
            self.assertIn("YOUR CAULDRON IS VERY LOUD (love you though x)", app.panel("networks").said)
            self.assertIn("Bloop. Bloop. Working on it.", app.panel("gurgle").said)
            self.assertFalse(app.panel("question").display)
            self.assertIn("the router is a cauldron", app.sub_title)

    async def test_keys_boil_it_over_and_a_reboot_brings_it_back(self):
        app = self.make()
        async with app.run_test(size=SIZE) as pilot:
            await pilot.press("w", "s")
            await pilot.pause()
            self.assertEqual(app.tower.heat, 7)
            self.assertEqual(app.panel("runes").said, "Signal: ᚠᚢᚦᚨ  4 of 4 runes")
            await pilot.press("s", "w", "w")
            await pilot.pause()
            self.assertTrue(app.tower.overflowed)
            self.assertEqual(app.panel("runes").said, "Signal: ····  no signal")
            self.assertTrue(app.panel("runes").has_class("dark"))
            self.assertIn("BLORP", app.panel("art").said)
            self.assertIn("on the floor", app.panel("gurgle").said)
            await pilot.press("b")
            await pilot.pause()
            self.assertFalse(app.tower.overflowed)
            self.assertFalse(app.panel("runes").has_class("dark"))
            self.assertEqual(app.tower.reboots, 1)
            self.assertIn("I was on the floor", app.tower.diary[-2])

    async def test_the_buttons_do_what_the_keys_do(self):
        app = self.make()
        async with app.run_test(size=SIZE) as pilot:
            await pilot.click("#stoke")
            await pilot.pause()
            self.assertEqual(app.tower.heat, 7)
            await pilot.click("#stir")
            await pilot.pause()
            self.assertEqual(app.tower.heat, 6)
            await pilot.click("#wait")
            await pilot.pause()
            self.assertEqual(app.tower.ticks, 1)
            await pilot.click("#reboot")
            await pilot.pause()
            self.assertEqual((app.tower.reboots, app.tower.heat), (1, 4))

    async def test_the_whole_evening_and_the_question_at_the_end(self):
        app = self.make()
        async with app.run_test(size=SIZE) as pilot:
            for key in story.walk_keys():
                await pilot.press(key)
            await pilot.pause()
            plain = story.Tower()
            for key in story.walk_keys():
                story.act(plain, key)
            self.assertTrue(app.tower.done)
            self.assertEqual(app.tower.diary, plain.diary, "the app tells the same story")
            self.assertEqual(app.query_one("#download").progress, story.PAGES)
            question = app.panel("question")
            self.assertTrue(question.display)
            self.assertIn(story.QUESTION, question.said)
            self.assertIn("The human chose: the cauldron.", question.said)
            self.assertIn("downloaded!", app.sub_title)

    async def test_q_shows_and_hides_the_question(self):
        app = self.make()
        async with app.run_test(size=SIZE) as pilot:
            await pilot.press("q")
            await pilot.pause()
            self.assertTrue(app.panel("question").display)
            await pilot.press("q")
            await pilot.pause()
            self.assertFalse(app.panel("question").display)

    async def test_time_passes_by_itself(self):
        app = self.make(tick_seconds=0.05)
        async with app.run_test(size=SIZE) as pilot:
            for _ in range(60):
                await pilot.pause(0.05)
                if app.tower.ticks >= 2:
                    break
            self.assertGreaterEqual(app.tower.ticks, 2)
            self.assertGreater(app.tower.pages, 0)

    async def test_x_leaves_the_tower(self):
        app = self.make()
        async with app.run_test(size=SIZE) as pilot:
            await pilot.press("x")
        self.assertIsNone(app.return_value)


if __name__ == "__main__":
    unittest.main()

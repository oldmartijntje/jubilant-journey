"""The Capsule: every state, every transition, every exception, as SPEC.md states them."""
import datetime
import unittest

from .helpers import (OPEN_ON, Watch, buried, buried_too_early, capsule, fakegpio as g, fresh,
                      lean_on_button, sealed, shut_lid)

BEEP = [1, 0]
SHOVEL_RUN = [1, 0]
DAY = datetime.timedelta(days=1)


class Exceptions(unittest.TestCase):
    def test_capsule_error_is_an_exception(self):
        self.assertTrue(issubclass(capsule.CapsuleError, Exception))

    def test_all_four_are_capsule_errors(self):
        for name in ('CapsuleSealed', 'LidOpen', 'AlreadyBuried', 'TooSoon'):
            self.assertTrue(issubclass(getattr(capsule, name), capsule.CapsuleError), name)

    def test_the_four_are_different(self):
        four = {capsule.CapsuleSealed, capsule.LidOpen, capsule.AlreadyBuried, capsule.TooSoon}
        self.assertEqual(len(four), 4)


class Starting(unittest.TestCase):
    def test_starts_open_and_empty(self):
        c = fresh()
        self.assertEqual(c.state, 'open')
        self.assertEqual(c.contents, [])
        self.assertEqual(c.left_on_the_lawn, [])

    def test_contents_and_lawn_are_lists(self):
        c = fresh()
        self.assertIsInstance(c.contents, list)
        self.assertIsInstance(c.left_on_the_lawn, list)


class Add(unittest.TestCase):
    def test_add_when_open_appends_in_order(self):
        c = fresh()
        for item in ('a drawing of a moth', 'one semicolon (spare)', 'a goose feather'):
            c.add(item)
        self.assertEqual(c.contents, ['a drawing of a moth', 'one semicolon (spare)', 'a goose feather'])
        self.assertEqual(c.left_on_the_lawn, [])

    def test_add_when_sealed_raises_capsule_sealed(self):
        c = sealed()
        with self.assertRaises(capsule.CapsuleSealed):
            c.add('a late postcard')

    def test_add_when_buried_raises_capsule_sealed(self):
        c = buried()
        with self.assertRaises(capsule.CapsuleSealed):
            c.add('a later postcard')

    def test_add_when_buried_too_early_goes_on_the_lawn(self):
        c = buried_too_early()
        c.add('the letter that was meant to go in')
        c.add('a photo of everyone')
        self.assertEqual(c.left_on_the_lawn, ['the letter that was meant to go in', 'a photo of everyone'])
        self.assertEqual(c.contents, [])

    def test_add_when_buried_too_early_beeps_once(self):
        c = buried_too_early()
        with Watch(capsule.BEEPER) as w:
            c.add('a sandwich')
        self.assertEqual(w.writes, BEEP)

    def test_add_when_open_does_not_run_the_shovel(self):
        c = fresh()
        with Watch(capsule.SHOVEL) as w:
            c.add('a pebble')
        self.assertNotIn(g.HIGH, w.writes)
        self.assertEqual(g.level(capsule.SHOVEL), g.LOW)


class Seal(unittest.TestCase):
    def test_seal_with_the_lid_open_raises_lid_open(self):
        c = fresh()
        with self.assertRaises(capsule.LidOpen):
            c.seal()

    def test_seal_with_the_lid_shut(self):
        c = fresh()
        shut_lid()
        c.seal()
        self.assertEqual(c.state, 'sealed')
        self.assertEqual(g.level(capsule.SEAL_LED), g.HIGH)

    def test_sealing_twice_is_harmless(self):
        c = sealed()
        c.seal()
        self.assertEqual(c.state, 'sealed')
        self.assertEqual(g.level(capsule.SEAL_LED), g.HIGH)

    def test_seal_does_not_run_the_shovel(self):
        c = fresh()
        shut_lid()
        with Watch(capsule.SHOVEL) as w:
            c.seal()
        self.assertNotIn(g.HIGH, w.writes)

    def test_seal_led_is_low_before_sealing(self):
        fresh()
        self.assertEqual(g.level(capsule.SEAL_LED), g.LOW)


class Bury(unittest.TestCase):
    def test_bury_a_sealed_capsule(self):
        c = sealed()
        with Watch(capsule.SHOVEL) as w:
            c.bury()
        self.assertEqual(c.state, 'buried')
        self.assertEqual(w.writes, SHOVEL_RUN)
        self.assertEqual(g.level(capsule.SHOVEL), g.LOW)

    def test_bury_an_open_capsule_is_too_early(self):
        c = fresh()
        with Watch(capsule.SHOVEL) as w:
            c.bury()
        self.assertEqual(c.state, 'buried too early')
        self.assertEqual(w.writes, SHOVEL_RUN)

    def test_too_early_beeps_the_sad_pattern_three_times(self):
        c = fresh()
        with Watch(capsule.BEEPER) as w:
            c.bury()
        self.assertEqual(w.writes, BEEP * 3)
        self.assertEqual(g.level(capsule.BEEPER), g.LOW)

    def test_burying_a_buried_capsule_raises_already_buried(self):
        c = buried()
        with self.assertRaises(capsule.AlreadyBuried):
            c.bury()


class Poll(unittest.TestCase):
    def test_nobody_on_the_button(self):
        c = fresh()
        self.assertIs(c.poll(), False)
        self.assertEqual(c.state, 'open')

    def test_somebody_leans_on_the_button_while_open(self):
        c = fresh()
        lean_on_button()
        with Watch(capsule.SHOVEL) as s, Watch(capsule.BEEPER) as b:
            self.assertIs(c.poll(), True)
        self.assertEqual(c.state, 'buried too early')
        self.assertEqual(s.writes, SHOVEL_RUN)
        self.assertEqual(b.writes, BEEP * 3)

    def test_button_while_sealed_buries_properly(self):
        c = sealed()
        lean_on_button()
        self.assertIs(c.poll(), True)
        self.assertEqual(c.state, 'buried')

    def test_button_while_buried_does_nothing(self):
        c = buried()
        lean_on_button()
        with Watch(capsule.SHOVEL) as s:
            self.assertIs(c.poll(), False)
        self.assertEqual(c.state, 'buried')
        self.assertNotIn(g.HIGH, s.writes)

    def test_button_while_buried_too_early_does_nothing(self):
        c = buried_too_early()
        lean_on_button()
        with Watch(capsule.SHOVEL) as s:
            self.assertIs(c.poll(), False)
        self.assertEqual(c.state, 'buried too early')
        self.assertNotIn(g.HIGH, s.writes)

    def test_button_let_go_does_nothing_while_sealed(self):
        c = sealed()
        self.assertIs(c.poll(), False)
        self.assertEqual(c.state, 'sealed')


class DigUp(unittest.TestCase):
    def test_rescue_is_allowed_any_day(self):
        for today in (OPEN_ON - DAY * 365 * 24, OPEN_ON - DAY, OPEN_ON, OPEN_ON + DAY):
            c = buried_too_early()
            c.dig_up(today)
            self.assertEqual(c.state, 'open', today)

    def test_buried_before_open_on_is_too_soon(self):
        c = buried()
        with self.assertRaises(capsule.TooSoon):
            c.dig_up(OPEN_ON - DAY)

    def test_buried_on_open_on_is_allowed(self):
        c = buried()
        c.dig_up(OPEN_ON)
        self.assertEqual(c.state, 'open')

    def test_buried_after_open_on_is_allowed(self):
        c = buried()
        c.dig_up(OPEN_ON + DAY * 3)
        self.assertEqual(c.state, 'open')

    def test_digging_up_an_open_capsule_is_too_soon(self):
        c = fresh()
        with self.assertRaises(capsule.TooSoon):
            c.dig_up(OPEN_ON + DAY)

    def test_digging_up_a_sealed_capsule_is_too_soon(self):
        c = sealed()
        with self.assertRaises(capsule.TooSoon):
            c.dig_up(OPEN_ON + DAY)

    def test_dig_up_runs_the_shovel_and_puts_the_seal_led_out(self):
        c = buried()
        with Watch(capsule.SHOVEL) as w:
            c.dig_up(OPEN_ON)
        self.assertEqual(w.writes, SHOVEL_RUN)
        self.assertEqual(g.level(capsule.SEAL_LED), g.LOW)
        self.assertEqual(g.level(capsule.SHOVEL), g.LOW)

    def test_dig_up_returns_the_contents(self):
        c = fresh()
        c.add('a map')
        c.add('a key')
        shut_lid()
        c.seal()
        c.bury()
        self.assertEqual(c.dig_up(OPEN_ON), ['a map', 'a key'])

    def test_the_rescue_returns_contents_then_the_lawn(self):
        c = fresh()
        c.add('in the capsule')
        c.bury()
        c.add('on the lawn, first')
        c.add('on the lawn, second')
        got = c.dig_up(OPEN_ON - DAY * 1000)
        self.assertEqual(got, ['in the capsule', 'on the lawn, first', 'on the lawn, second'])

    def test_after_the_rescue_the_lawn_is_empty_and_contents_hold_everything(self):
        c = fresh()
        c.add('in the capsule')
        c.bury()
        c.add('on the lawn')
        c.dig_up(OPEN_ON - DAY)
        self.assertEqual(c.left_on_the_lawn, [])
        self.assertEqual(sorted(c.contents), sorted(['in the capsule', 'on the lawn']))

    def test_after_the_rescue_you_can_add_again(self):
        c = buried_too_early()
        c.dig_up(OPEN_ON - DAY)
        c.add('a second try')
        self.assertIn('a second try', c.contents)

    def test_after_the_rescue_it_can_be_sealed_and_buried_properly(self):
        c = buried_too_early()
        c.dig_up(OPEN_ON - DAY)
        shut_lid()
        c.seal()
        c.bury()
        self.assertEqual(c.state, 'buried')


class Letter(unittest.TestCase):
    PHRASE = 'buried too early'

    def test_the_letter_is_a_string(self):
        self.assertIsInstance(fresh().letter(), str)

    def test_says_buried_too_early_when_it_was(self):
        self.assertIn(self.PHRASE, buried_too_early().letter())

    def test_does_not_say_it_when_open(self):
        self.assertNotIn(self.PHRASE, fresh().letter())

    def test_does_not_say_it_when_sealed(self):
        self.assertNotIn(self.PHRASE, sealed().letter())

    def test_does_not_say_it_when_buried_on_time(self):
        self.assertNotIn(self.PHRASE, buried().letter())

    def test_does_not_say_it_after_the_rescue(self):
        c = buried_too_early()
        c.add('something for the lawn')
        c.dig_up(OPEN_ON - DAY)
        self.assertNotIn(self.PHRASE, c.letter())


if __name__ == '__main__':
    unittest.main()

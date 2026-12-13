"""fakegpio's own contract, as SPEC.md states it."""
import unittest

from .helpers import fakegpio as g


class FakeGpio(unittest.TestCase):
    def setUp(self):
        g.reset()
        g.setmode(g.BCM)

    def test_high_is_1_and_low_is_0(self):
        self.assertEqual(g.HIGH, 1)
        self.assertEqual(g.LOW, 0)

    def test_the_other_constants_exist_and_differ(self):
        for name in ('BCM', 'OUT', 'IN', 'PUD_UP', 'PUD_DOWN'):
            self.assertTrue(hasattr(g, name), name)
        self.assertNotEqual(g.OUT, g.IN)
        self.assertNotEqual(g.PUD_UP, g.PUD_DOWN)

    def test_level_is_the_last_value_written(self):
        g.setup(5, g.OUT)
        g.output(5, g.HIGH)
        self.assertEqual(g.level(5), g.HIGH)
        g.output(5, g.LOW)
        self.assertEqual(g.level(5), g.LOW)

    def test_history_is_every_value_written_in_order(self):
        g.setup(5, g.OUT)
        g.output(5, g.HIGH)
        g.output(5, g.LOW)
        g.output(5, g.HIGH)
        # Whether setup's initial LOW counts as a write is not in the spec, so either is accepted.
        self.assertIn(list(g.history(5)), ([1, 0, 1], [0, 1, 0, 1]))

    def test_history_is_a_list(self):
        g.setup(5, g.OUT)
        self.assertIsInstance(g.history(5), list)

    def test_output_on_a_pin_never_set_up_raises_runtime_error(self):
        with self.assertRaises(RuntimeError):
            g.output(6, g.HIGH)

    def test_input_on_a_pin_never_set_up_raises_runtime_error(self):
        with self.assertRaises(RuntimeError):
            g.input(6)

    def test_output_on_an_input_pin_raises_runtime_error(self):
        g.setup(7, g.IN)
        with self.assertRaises(RuntimeError):
            g.output(7, g.HIGH)

    def test_pull_up_reads_high_until_pressed(self):
        g.setup(8, g.IN, pull_up_down=g.PUD_UP)
        self.assertEqual(g.input(8), g.HIGH)
        g.press(8, g.LOW)
        self.assertEqual(g.input(8), g.LOW)
        g.press(8, g.HIGH)
        self.assertEqual(g.input(8), g.HIGH)

    def test_pull_down_reads_low_until_pressed(self):
        g.setup(9, g.IN, pull_up_down=g.PUD_DOWN)
        self.assertEqual(g.input(9), g.LOW)
        g.press(9, g.HIGH)
        self.assertEqual(g.input(9), g.HIGH)

    def test_no_pull_reads_low(self):
        g.setup(10, g.IN)
        self.assertEqual(g.input(10), g.LOW)

    def test_reset_forgets_pins(self):
        g.setup(11, g.OUT)
        g.reset()
        with self.assertRaises(RuntimeError):
            g.output(11, g.HIGH)
        with self.assertRaises(RuntimeError):
            g.input(11)

    def test_reset_forgets_history(self):
        g.setup(12, g.OUT)
        g.output(12, g.HIGH)
        g.output(12, g.HIGH)
        g.reset()
        g.setup(12, g.OUT)
        self.assertNotIn(g.HIGH, g.history(12))

    def test_reset_forgets_presses(self):
        g.setup(13, g.IN, pull_up_down=g.PUD_UP)
        g.press(13, g.LOW)
        g.reset()
        g.setup(13, g.IN, pull_up_down=g.PUD_UP)
        self.assertEqual(g.input(13), g.HIGH)

    def test_setmode_and_cleanup_can_be_called(self):
        g.setmode(g.BCM)
        g.setup(14, g.OUT)
        g.cleanup()


if __name__ == '__main__':
    unittest.main()

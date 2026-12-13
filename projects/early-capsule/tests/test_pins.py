"""The five pins: numbers, directions, pulls, starting levels, and setmode(BCM)."""
import unittest

from .helpers import OPEN_ON, Spy, capsule, fakegpio as g, fresh


class Pins(unittest.TestCase):
    def test_pin_numbers(self):
        self.assertEqual((capsule.SEAL_LED, capsule.SHOVEL, capsule.BEEPER, capsule.LID, capsule.DIG_BUTTON),
                         (17, 27, 24, 22, 23))

    def test_constructor_calls_setmode_bcm_and_sets_up_all_five_pins(self):
        g.reset()
        spy = Spy(g)
        capsule.Capsule(spy, OPEN_ON)
        self.assertIn(('setmode', g.BCM), spy.calls)
        setups = {args['pin']: args for name, args in spy.calls if name == 'setup'}
        self.assertEqual(set(setups), {17, 27, 24, 22, 23})

    def test_directions_and_pull_ups_as_set_up(self):
        g.reset()
        spy = Spy(g)
        capsule.Capsule(spy, OPEN_ON)
        setups = {args['pin']: args for name, args in spy.calls if name == 'setup'}
        for pin in (capsule.SEAL_LED, capsule.SHOVEL, capsule.BEEPER):
            self.assertEqual(setups[pin]['direction'], g.OUT, pin)
        for pin in (capsule.LID, capsule.DIG_BUTTON):
            self.assertEqual(setups[pin]['direction'], g.IN, pin)
            self.assertEqual(setups[pin].get('pull_up_down'), g.PUD_UP, pin)

    def test_outputs_start_low(self):
        fresh()
        for pin in (capsule.SEAL_LED, capsule.SHOVEL, capsule.BEEPER):
            self.assertEqual(g.level(pin), g.LOW, pin)

    def test_outputs_are_really_outputs(self):
        fresh()
        for pin in (capsule.SEAL_LED, capsule.SHOVEL, capsule.BEEPER):
            g.output(pin, g.LOW)  # must not raise

    def test_inputs_are_really_inputs(self):
        fresh()
        for pin in (capsule.LID, capsule.DIG_BUTTON):
            with self.assertRaises(RuntimeError):
                g.output(pin, g.HIGH)

    def test_inputs_have_pull_ups_so_they_read_high_untouched(self):
        fresh()
        self.assertEqual(g.input(capsule.LID), g.HIGH)
        self.assertEqual(g.input(capsule.DIG_BUTTON), g.HIGH)


if __name__ == '__main__':
    unittest.main()

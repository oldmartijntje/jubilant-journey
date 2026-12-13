#!/usr/bin/env python3
"""Tests for check.py and for the device itself. Run: python3 test_check.py"""
import copy
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check  # noqa: E402
from check import Tagged, parse, YamlError  # noqa: E402


def clean():
    return check.load_device(), check.load_secrets(), check.contract(), check.ha_references()


class Reader(unittest.TestCase):
    def test_mappings_sequences_and_scalars(self):
        doc = parse('a: 1\nb: "two"\nc:\n  - x\n  - y: 3\n    z: true\nd: 1.5\n')
        self.assertEqual(doc, {'a': 1, 'b': 'two', 'c': ['x', {'y': 3, 'z': True}], 'd': 1.5})

    def test_tags_are_kept(self):
        doc = parse("ssid: !secret wifi_ssid\nl: !lambda 'return 1;'\n")
        self.assertEqual(doc['ssid'], Tagged('secret', 'wifi_ssid'))
        self.assertEqual(doc['l'], Tagged('lambda', 'return 1;'))

    def test_block_literal_and_comments(self):
        doc = parse('x: |-\n  line one  # not a comment in a lambda? it is kept\n  line two\ny: 2   # a comment\n')
        self.assertEqual(doc['x'], 'line one  # not a comment in a lambda? it is kept\nline two')
        self.assertEqual(doc['y'], 2)

    def test_hash_inside_quotes_is_not_a_comment(self):
        self.assertEqual(parse('t: "c#,d"\n')['t'], 'c#,d')

    def test_empty_key_and_sequence_at_same_indent(self):
        self.assertEqual(parse('captive_portal:\nota:\n- platform: esphome\n'),
                         {'captive_portal': None, 'ota': [{'platform': 'esphome'}]})

    def test_duplicate_keys_and_tabs_are_refused(self):
        with self.assertRaises(YamlError):
            parse('a: 1\na: 2\n')
        with self.assertRaises(YamlError):
            parse('a:\n\tb: 1\n')

    def test_substitutions(self):
        self.assertEqual(check.substitute({'n': '${a}-x'}, {'a': 'bee'}), {'n': 'bee-x'})
        with self.assertRaises(YamlError):
            check.substitute('${nope}', {})


class Device(unittest.TestCase):
    def test_the_pool_is_clean(self):
        self.assertEqual(check.inspect(*clean()), [])

    def test_seventeen_entities_named_like_home_assistant_would(self):
        ents = check.entities(check.load_device())
        self.assertEqual(len(ents), 17)
        self.assertIn('binary_sensor.bee_pool_bee_in_water', ents)
        # Home Assistant has no text_sensor domain (Sir Bartholomew caught this on the workbench)
        self.assertIn('sensor.bee_pool_swim_stroke', ents)
        self.assertNotIn('text_sensor.bee_pool_swim_stroke', ents)
        self.assertEqual(ents['sensor.bee_pool_water_temperature']['unit_of_measurement'], '°C')

    def test_the_bones_of_an_esphome_config(self):
        dev = check.load_device()
        self.assertEqual(dev['esphome']['name'], 'bee-pool')
        self.assertEqual(dev['esp32']['board'], 'esp32dev')
        self.assertEqual(dev['wifi']['ssid'], Tagged('secret', 'wifi_ssid'))
        self.assertEqual(dev['api']['encryption']['key'], Tagged('secret', 'api_encryption_key'))

    def test_secrets_are_obviously_fake_and_the_real_file_is_ignored(self):
        for name, val in check.load_secrets().items():
            self.assertRegex(check._decoded(val).lower(), 'fake|not-a-real', name)
        here = os.path.dirname(os.path.abspath(__file__))
        self.assertFalse(os.path.exists(os.path.join(here, 'secrets.yaml')))
        with open(os.path.join(here, '.gitignore')) as f:
            self.assertIn('secrets.yaml', f.read().split())

    def test_the_fanfare_is_a_tune(self):
        tune = check.load_device()['button'][0]['on_press'][0]['rtttl.play']['rtttl']
        self.assertTrue(check.rtttl_ok(tune))
        self.assertFalse(check.rtttl_ok('honk honk honk'))


class Faults(unittest.TestCase):
    """The inspector must actually catch things, or it is only a moth nodding."""

    def faults(self, mutate=None, refs=None, con=None):
        dev, sec, c, r = clean()
        dev = copy.deepcopy(dev)
        if mutate:
            mutate(dev)
        return check.inspect(dev, sec, con or c, r if refs is None else refs)

    def test_plain_text_password(self):
        f = self.faults(lambda d: d['wifi'].__setitem__('password', 'hunter2'))
        self.assertTrue(any('wifi.password is written in plain text' in x for x in f), f)

    def test_unknown_secret(self):
        f = self.faults(lambda d: d['ota'][0].__setitem__('password', Tagged('secret', 'gerald_pin')))
        self.assertTrue(any('gerald_pin' in x for x in f), f)

    def test_lambda_pointing_nowhere(self):
        f = self.faults(lambda d: d['sensor'][1].__setitem__('lambda', 'return id(goose_count);'))
        self.assertTrue(any('id(goose_count)' in x for x in f), f)

    def test_pin_used_twice_and_input_only_pin(self):
        f = self.faults(lambda d: d['switch'][0].__setitem__('pin', 'GPIO34'))
        self.assertTrue(any('GPIO34 is used twice' in x for x in f), f)
        self.assertTrue(any('GPIO34 is input-only' in x for x in f), f)

    def test_entity_missing_from_contract(self):
        def add(d):
            d['switch'].append({'platform': 'gpio', 'name': 'Diving Board', 'pin': 'GPIO13'})
        f = self.faults(add)
        self.assertIn('device exposes switch.bee_pool_diving_board but ENTITIES.md does not list it', f)

    def test_renamed_entity_breaks_contract(self):
        f = self.faults(lambda d: d['sensor'][0].__setitem__('name', 'Pond Temperature'))
        self.assertTrue(any('ENTITIES.md lists sensor.bee_pool_water_temperature' in x for x in f), f)

    def test_home_using_an_entity_the_device_lacks(self):
        with tempfile.TemporaryDirectory() as tmp:
            with open(os.path.join(tmp, 'automations.yaml'), 'w') as fh:
                fh.write('entity_id: switch.bee_pool_diving_board\n')
            refs = check.ha_references(tmp)
        f = self.faults(refs=refs)
        self.assertTrue(any('switch.bee_pool_diving_board, which the device does not have' in x for x in f), f)


class Contract(unittest.TestCase):
    """Every entity, action and event the home (Sir Bartholomew's homeassistant/) uses exists on the device."""

    def test_every_home_reference_exists(self):
        dev = check.load_device()
        ents = set(check.entities(dev))
        con = check.contract()
        for ref, files in check.ha_references().items():
            self.assertTrue(ref in ents or ref in con['services'] or ref in con['events'],
                            '%s (in %s) is not on the device' % (ref, ', '.join(sorted(files))))


if __name__ == '__main__':
    unittest.main(verbosity=1)

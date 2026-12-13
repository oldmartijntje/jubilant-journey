#!/usr/bin/env python3
"""Tests for the home side of the Bee Pool. python3 -m unittest projects/bee-pool/homeassistant/test_home.py"""

import copy
import os
import re
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import check     # noqa: E402
import minyaml   # noqa: E402
import simulate  # noqa: E402


class MiniYaml(unittest.TestCase):
    def test_bare_on_is_true_like_pyyaml(self):
        self.assertEqual(minyaml.loads("to: on\nfrom: 'off'\n"), {"to": True, "from": "off"})

    def test_lists_at_the_same_indent_as_their_key(self):
        self.assertEqual(minyaml.loads("a:\n- 1\n- k: v\n  j: 2\nb: x\n"),
                         {"a": [1, {"k": "v", "j": 2}], "b": "x"})

    def test_block_scalars_flow_and_tags(self):
        doc = minyaml.loads("c: |\n  # not a comment\n  two\nd: >-\n  folded\n  line\n"
                            "e: [1, 'a, b', {p: q}]\nf: !secret wifi\ng: !lambda 'return 1;'\nh: 4.5 # c\n")
        self.assertEqual(doc["c"], "# not a comment\ntwo\n")
        self.assertEqual(doc["d"], "folded line")
        self.assertEqual(doc["e"], [1, "a, b", {"p": "q"}])
        self.assertEqual(doc["f"], minyaml.Tag("!secret", "wifi"))
        self.assertEqual(doc["g"], minyaml.Tag("!lambda", "return 1;"))
        self.assertEqual(doc["h"], 4.5)

    def test_refuses_what_it_does_not_know(self):
        for bad in ("a: 1\na: 2\n", "a: &x 1\n", "a:\n\tb: 1\n", "a: 'open\n"):
            with self.assertRaises(minyaml.YamlError, msg=bad):
                minyaml.loads(bad)

    def test_reads_flutters_whole_device(self):
        doc = minyaml.load(check.DEVICE_YAML)
        self.assertIn("esphome", doc)
        self.assertTrue(doc["sensor"])


class TheHome(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.home, cls.device, cls.contract, cls.problems = check.inspect()

    def test_the_inspection_finds_nothing(self):
        self.assertEqual(self.problems, [])

    def test_every_automation_has_id_alias_triggers_and_actions(self):
        ids = []
        for a in self.home["automation"]:
            self.assertTrue(a.get("id"), a)
            self.assertTrue(a.get("alias"), a)
            self.assertTrue(check.plural(a, "trigger"), a["id"])
            self.assertTrue(check.plural(a, "action"), a["id"])
            ids.append(a["id"])
        self.assertEqual(len(ids), len(set(ids)))
        self.assertGreaterEqual(len(ids), 4)

    def test_the_brief_is_obeyed(self):
        text = {a["id"]: repr(a) for a in self.home["automation"]}
        self.assertIn("switch.bee_pool_towel_warmer", text["bee_pool_warm_the_towel"])
        self.assertIn("'below': 18", text["bee_pool_warm_the_towel"])
        self.assertIn("button.bee_pool_fanfare", text["bee_pool_personal_best"])
        self.assertIn("sunset", text["bee_pool_lane_closing_at_dusk"])
        self.assertIn("binary_sensor.bee_pool_goose_detected", text["bee_pool_gerald_approaches"])
        self.assertIn("switch.turn_on", text["bee_pool_gerald_approaches"])

    def test_scripts_have_alias_and_sequence(self):
        for key, s in self.home["script"].items():
            self.assertTrue(s.get("alias") and s.get("sequence"), key)

    def test_the_dashboard_is_a_gala_programme(self):
        dash = self.home["dashboard"]
        self.assertEqual(dash["title"], "The Royal Swimming Gala")
        self.assertIn("Order of Events", repr(dash))
        for v in dash["views"]:
            for card in v["cards"]:
                self.assertIn("type", card)

    def test_secrets_are_obviously_fake(self):
        self.assertTrue(self.home["secrets"])
        for key, value in self.home["secrets"].items():
            self.assertTrue(check.obviously_fake(value), key)


class TheContract(unittest.TestCase):
    """The most important tests: the home only uses what the device really has."""

    @classmethod
    def setUpClass(cls):
        cls.home, cls.device, cls.contract, _ = check.inspect()
        used = set()
        for part in (cls.home["automation"], cls.home["script"], cls.home["dashboard"]):
            used |= check.entity_refs(part)
        cls.used = {u for u in used if u.split(".")[0] in check.DEVICE_DOMAINS}

    def test_every_device_entity_used_is_in_entities_md(self):
        self.assertTrue(self.used)
        self.assertEqual(sorted(self.used - self.contract["entities"]), [])

    def test_every_device_entity_used_comes_out_of_the_esphome_yaml(self):
        self.assertEqual(sorted(self.used - self.device["entities"]), [])

    def test_entities_md_and_the_device_agree(self):
        self.assertEqual(self.contract["entities"], self.device["entities"])

    def test_actions_and_events_on_both_sides(self):
        self.assertIn("esphome.bee_pool_play_rtttl", self.contract["actions"])
        self.assertIn("esphome.bee_pool_play_rtttl", self.device["actions"])
        self.assertIn("esphome.bee_pool_lap_goal_reached", self.contract["events"])
        self.assertIn("esphome.bee_pool_lap_goal_reached", self.device["events"])

    def test_ids_are_derived_the_way_home_assistant_names_them(self):
        self.assertEqual(check.slugify("WiFi Signal"), "wifi_signal")
        self.assertIn("sensor.bee_pool_wifi_signal", self.device["entities"])
        self.assertIn("sensor.bee_pool_swim_stroke", self.device["entities"])   # text_sensor -> sensor
        self.assertNotIn("text_sensor.bee_pool_swim_stroke", self.device["entities"])
        self.assertEqual(self.device["limits"]["text.bee_pool_announcement"], 32)

    def test_a_rename_on_the_device_is_caught(self):
        with open(check.DEVICE_YAML, encoding="utf-8") as fh:
            yaml = fh.read()
        self.assertIn('name: "Towel Warmer"', yaml)
        with tempfile.TemporaryDirectory() as tmp:
            renamed = os.path.join(tmp, "bee-pool.yaml")
            with open(renamed, "w", encoding="utf-8") as fh:
                fh.write(yaml.replace('name: "Towel Warmer"', 'name: "Towel Toaster"'))
            device = check.read_device(renamed)
        problems = check.check(self.home, device, self.contract)
        self.assertIn("contract: switch.bee_pool_towel_warmer does not come out of esphome/bee-pool.yaml",
                      problems)

    def test_an_entity_missing_from_entities_md_is_caught(self):
        contract = copy.deepcopy(self.contract)
        contract["entities"].discard("binary_sensor.bee_pool_goose_detected")
        problems = check.check(self.home, self.device, contract)
        self.assertIn("contract: binary_sensor.bee_pool_goose_detected is not in ENTITIES.md", problems)


class TheInspectorsEye(unittest.TestCase):
    def setUp(self):
        self.home, self.device, self.contract, _ = check.inspect()
        self.home = copy.deepcopy(self.home)

    def test_a_bare_on_is_caught(self):
        self.home["automation"][1]["triggers"][0]["to"] = True
        self.assertTrue(any("bare on" in p for p in check.check(self.home, self.device, self.contract)))

    def test_a_long_announcement_is_caught(self):
        step = self.home["automation"][0]["actions"][1]
        step["data"]["value"] = "Hear ye, hear ye, the pool is now open"
        self.assertTrue(any("the board holds 32" in p for p in check.check(self.home, self.device, self.contract)))

    def test_missing_id_alias_triggers_actions_are_caught(self):
        a = self.home["automation"][2]
        for key in ("id", "alias", "triggers", "actions"):
            a.pop(key)
        problems = check.check(self.home, self.device, self.contract)
        for word in ("no id", "no alias", "no triggers", "no actions"):
            self.assertTrue(any(word in p for p in problems), word)

    def test_a_service_on_the_wrong_domain_is_caught(self):
        self.home["automation"][0]["actions"][0]["target"]["entity_id"] = "button.bee_pool_fanfare"
        self.assertIn("switch.turn_off cannot act on button.bee_pool_fanfare",
                      check.check(self.home, self.device, self.contract))

    def test_an_undefined_helper_is_caught(self):
        self.home["configuration"] = dict(self.home["configuration"], input_number={})
        self.assertIn("input_number.bee_pool_record_laps: not defined in this configuration",
                      check.check(self.home, self.device, self.contract))

    def test_a_real_looking_secret_is_caught(self):
        self.home["secrets"] = {"pool_latitude": 52.37, "pool_longitude": 0.0}
        self.assertTrue(any("pool_latitude" in p for p in check.check(self.home, self.device, self.contract)))


class TheDay(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pool = simulate.Pool().replay()
        cls.log = "\n".join(cls.pool.log)

    def fired(self, auto_id):
        return [simulate.clock(t) for t, a in self.pool.fired if a == auto_id]

    def test_a_cold_bee_gets_a_warm_towel(self):
        self.assertEqual(self.fired("bee_pool_warm_the_towel"), ["07:55:00", "20:30:00"])
        self.assertIn("the towel switches itself off", self.log)

    def test_personal_bests_bring_fanfares(self):
        self.assertEqual(len(self.fired("bee_pool_personal_best")), 3)
        self.assertEqual(self.pool.states["sensor.bee_pool_personal_best"], "3.9")

    def test_a_record_is_entered_in_the_registry(self):
        self.assertEqual(len(self.fired("bee_pool_record_laps")), 4)
        self.assertEqual(self.pool.states["input_number.bee_pool_record_laps"], "24.0")

    def test_the_goal_is_written_but_the_fanfare_not_pressed_twice(self):
        self.assertEqual(self.fired("bee_pool_lap_goal_reached"), ["08:05:03"])
        self.assertIn('"Goal! 12 laps. Huzzah."', self.log)
        goal_block = self.log.split("today's goal!")[1].split("08:15:00")[0]
        self.assertEqual(goal_block.count("FANFARE"), 1)

    def test_gerald_raises_the_rope_and_his_return_resets_the_clock(self):
        self.assertEqual(self.fired("bee_pool_gerald_approaches"), ["13:10:00", "13:13:00"])
        self.assertEqual(self.fired("bee_pool_gerald_departs"), ["13:16:00"])

    def test_the_lane_closes_with_ceremony_at_dusk(self):
        self.assertEqual(self.fired("bee_pool_lane_closing_at_dusk"), ["20:46:00"])
        self.assertIn('"Lane closing"', self.log)
        self.assertIn('"Last lap, if you please."', self.log)
        self.assertEqual(self.pool.states["switch.bee_pool_lane_rope"], "on")
        self.assertEqual(self.pool.states["text.bee_pool_announcement"], "Lane closed. Goodnight, bee.")

    def test_every_board_fits_and_nothing_is_played(self):
        self.assertTrue(self.pool.boards)
        for text in self.pool.boards:
            self.assertLessEqual(len(text), 32, text)
        self.assertNotRegex(self.log, re.compile(r"\{\{"))

    def test_the_day_is_the_same_every_time(self):
        self.assertEqual(simulate.Pool().replay().log, self.pool.log)

    def test_the_scripts_run_from_the_command_line(self):
        for script in ("check.py", "simulate.py"):
            out = subprocess.run([sys.executable, os.path.join(HERE, script)], capture_output=True,
                                 text=True, timeout=30)
            self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
        self.assertIn("The pool may open.", subprocess.run(
            [sys.executable, os.path.join(HERE, "check.py")], capture_output=True, text=True).stdout)


if __name__ == "__main__":
    unittest.main()

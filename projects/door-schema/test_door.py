"""Tests for Please Don't Look at the Door (Gallery CCXXI). Standard library only.

    python3 -m unittest discover -s projects/door-schema
"""

import copy
import json
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import door  # noqa: E402
import doorkeeper as dk  # noqa: E402

SCHEMA = json.loads((HERE / "door.schema.json").read_text(encoding="utf-8"))
STEPS = sorted((HERE / "walkthrough").glob("*.json"))
WRONG = sorted((HERE / "wrong-turns").glob("*.json"))
FINAL = json.loads(STEPS[-1].read_text(encoding="utf-8"))


def load(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))


def errors(doc, schema=SCHEMA):
    return dk.validate(schema, doc)


class TheSchema(unittest.TestCase):
    def test_it_is_draft_2020_12_and_the_doorkeeper_knows_every_keyword(self):
        self.assertEqual(SCHEMA["$schema"], "https://json-schema.org/draft/2020-12/schema")
        dk.check_schema(SCHEMA)

    def test_unknown_keywords_are_refused_loudly_wherever_they_hide(self):
        for where in (lambda s: s, lambda s: s["$defs"]["remark"]["allOf"][2]["not"],
                      lambda s: s["allOf"][3]["then"]):
            s = copy.deepcopy(SCHEMA)
            where(s)["maxLength"] = 3
            with self.assertRaisesRegex(dk.SchemaError, "UNKNOWN KEYWORD 'maxLength'"):
                dk.validate(s, {})

    def test_other_drafts_far_refs_and_slippery_regexes_are_refused(self):
        bad = [{"$schema": "http://json-schema.org/draft-07/schema#"},
               {"$schema": dk.DRAFT, "$ref": "https://example.invalid/door.json"},
               {"$schema": dk.DRAFT, "$ref": "#/$defs/nowhere"},
               {"$schema": dk.DRAFT, "pattern": "^knock$"},
               {"$schema": dk.DRAFT, "pattern": "kn.ck"},
               {"$schema": dk.DRAFT, "pattern": "\\bthanks"},
               {"$schema": dk.DRAFT, "pattern": "(?i)thanks"},
               {"$schema": dk.DRAFT, "type": ["string", "null"]},
               {"$schema": dk.DRAFT, "allOf": [{"$schema": dk.DRAFT}]}]
        for s in bad:
            with self.subTest(s=s), self.assertRaises(dk.SchemaError):
                dk.check_schema(s)

    def test_json_equality_is_jsons_not_pythons(self):
        self.assertFalse(dk.json_equal(True, 1))
        self.assertFalse(dk.json_equal(0, False))
        self.assertTrue(dk.json_equal(1, 1.0))
        self.assertTrue(dk.json_equal({"a": [1, {"b": None}]}, {"a": [1.0, {"b": None}]}))
        s = {"$schema": dk.DRAFT, "enum": [1, "turn"]}
        self.assertEqual([e.keyword for e in dk.validate(s, True)], ["enum"])
        self.assertEqual(dk.validate({"$schema": dk.DRAFT, "const": 1}, 1.0), [])
        self.assertEqual(dk.validate({"$schema": dk.DRAFT, "type": "integer"}, 2.0), [])
        self.assertEqual(len(dk.validate({"$schema": dk.DRAFT, "type": "integer"}, False)), 1)

    def test_every_line_the_door_can_say_has_a_title(self):
        def walk(node):
            if isinstance(node, dict):
                if "description" in node:
                    yield node
                for v in node.values():
                    yield from walk(v)
            elif isinstance(node, list):
                for v in node:
                    yield from walk(v)
        lines = list(walk(SCHEMA))
        self.assertGreaterEqual(len(lines), 15)
        for node in lines:
            self.assertTrue(node.get("title"), node["description"][:40])


class TheWalkthrough(unittest.TestCase):
    BEATS = ["I. A corridor", "Too loud", "II. A knock", "III. The wrong half", "IV. The door laughs",
             "The creak", "V. The door goes", "VI. The handle turns", "The thing nobody says"]

    def test_one_step_at_a_time_and_the_door_opens_at_the_end(self):
        self.assertEqual(len(STEPS), len(self.BEATS) + 1)
        for step, beat in zip(STEPS, self.BEATS):
            with self.subTest(step=step.name):
                errs = errors(load(step))
                self.assertEqual(len(errs), 1, [e.title for e in errs])
                self.assertTrue(errs[0].title.startswith(beat), errs[0].title)
        self.assertEqual(errors(FINAL), [])

    def test_the_transcript_is_the_one_sir_bartholomew_read_through(self):
        opened, out = door.walk(door.load_schema())
        self.assertTrue(opened)
        expected = (HERE / "expected-walkthrough.txt").read_text(encoding="utf-8")
        self.assertEqual("\n".join(out) + "\n", expected)

    def test_the_save_you_start_with_is_empty(self):
        self.assertEqual(load(HERE / "save.json"), {})

    def test_the_door_never_speaks_its_introduction_as_a_complaint(self):
        for save in STEPS + WRONG:
            for e in errors(load(save)):
                with self.subTest(save=save.name, at=e.pointer):
                    self.assertNotEqual(e.line, SCHEMA["description"])
                    self.assertTrue(e.line and e.title)


class TheThankYou(unittest.TestCase):
    def said(self, text):
        doc = dict(FINAL, said=text)
        return [e.keyword for e in errors(doc)]

    def test_no_thank_you_no_door(self):
        doc = dict(FINAL)
        del doc["said"]
        self.assertEqual([(e.pointer, e.keyword) for e in errors(doc)], [("", "required")])
        self.assertIn('"said"', errors(doc)[0].line)

    def test_generous_about_spelling(self):
        for text in ["thank you", "THANK YOU", "Thankyou", "thank-you", "thanks!", "Thanx", "thank u",
                     "thx", "Thnx", "Cheers", "dank je wel", "Danke", "merci", "Gracias", "grazie",
                     "arigato", "No thanks, I'm fine", "Thank you, door."]:
            with self.subTest(text=text):
                self.assertEqual(self.said(text), [])

    def test_but_it_has_to_be_a_thank_you(self):
        for text in ["please", "Open sesame", "", "you're welcome", "THANK", "ty", "much obliged"]:
            with self.subTest(text=text):
                if text == "THANK":
                    self.assertEqual(self.said(text), [])   # it is the first word, after all
                else:
                    self.assertEqual(self.said(text), ["pattern"])
        self.assertEqual(self.said(7), ["type"])

    def test_it_must_be_typed_nothing_in_the_schema_says_it_for_you(self):
        self.assertNotIn("default", json.dumps(SCHEMA))
        self.assertNotIn("examples", json.dumps(SCHEMA))
        self.assertEqual(errors({"handle": "turn"} | {k: v for k, v in FINAL.items() if k != "said"})[0].keyword,
                         "required")


class TheWrongTurns(unittest.TestCase):
    EXPECTED = {
        "bang.json": [("/knock", "pattern"), ("/knock", "not")],
        "kick.json": [("", "required"), ("", "not")],
        "knock-is-a-number.json": [("/knock", "type")],
        "nobody.json": [("/who", "minLength")],
        "paint-and-oak.json": [("/remark", "not"), ("/remark", "not")],
        "punchline-first.json": [("", "required"), ("", "dependentRequired")],
        "push.json": [("/handle", "enum")],
        "thanks-already.json": [],
    }

    def test_each_wrong_turn_goes_wrong_in_its_own_way(self):
        self.assertEqual(sorted(p.name for p in WRONG), sorted(self.EXPECTED))
        for save in WRONG:
            with self.subTest(save=save.name):
                self.assertEqual([(e.pointer, e.keyword) for e in errors(load(save))], self.EXPECTED[save.name])

    def test_the_command_line(self):
        def run(*args):
            return subprocess.run([sys.executable, str(HERE / "door.py"), *args], capture_output=True,
                                  text=True, cwd=HERE, timeout=30)
        r = run(str(HERE / "wrong-turns" / "push.json"))
        self.assertEqual(r.returncode, 1)
        self.assertIn("PULL", r.stdout)
        self.assertEqual(r.stderr, "")
        r = run(str(STEPS[-1]))
        self.assertEqual((r.returncode, r.stderr), (0, ""))
        self.assertIn("The door opens", r.stdout)
        r = run(str(HERE / "wrong-turns" / "smudge.txt"))
        self.assertEqual(r.returncode, 1)
        self.assertIn("smudge", r.stdout)
        r = run("--verdict", str(STEPS[0]))
        self.assertEqual(r.stdout, "invalid\n")
        r = run("--errors", str(HERE / "wrong-turns" / "bang.json"))
        self.assertEqual(json.loads(r.stdout), [["/knock", "not"], ["/knock", "pattern"]])
        r = run()
        self.assertEqual(r.returncode, 1)
        self.assertIn("PLEASE DON'T LOOK AT THE DOOR", r.stdout)


if __name__ == "__main__":
    unittest.main()

"""python3 -m unittest discover -s projects/gnome-minutes

The fixtures hold together, the pipelines are MongoDB pipelines, the pocket evaluator behaves like
MongoDB on small cases worked by hand, the expected outputs are right (checked against arithmetic
done here without any pipeline at all), and the minutes never once admit to anything.
"""
import copy
import json
import os
import re
import shutil
import subprocess
import unittest

import check
import pocket_mongo as pm

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))


def expected(name):
    with open(os.path.join(HERE, "expected", name + ".json"), encoding="utf-8") as f:
        return json.load(f)


class Fixtures(unittest.TestCase):
    def setUp(self):
        self.db = check.load_db()

    def test_the_records_are_in_order(self):
        self.assertEqual(check.fixture_problems(self.db), [])

    def test_a_gnome_who_does_not_exist_is_noticed(self):
        db = copy.deepcopy(self.db)
        db["motions"][0]["votes"].append({"gnome": "gerald", "vote": "for"})
        db["speeches"][0]["gnome"] = "flutter"
        problems = check.fixture_problems(db)
        self.assertTrue(any("'gerald'" in p for p in problems))
        self.assertTrue(any("'flutter'" in p for p in problems))

    def test_twice_recorded_and_bad_votes_are_noticed(self):
        db = copy.deepcopy(self.db)
        db["attendance"].append({"_id": 99, "gnome": "nettle", "status": "present", "laps_of_the_pond": 0})
        db["motions"][1]["votes"][0]["vote"] = "HONK"
        problems = check.fixture_problems(db)
        self.assertTrue(any("recorded twice" in p for p in problems))
        self.assertTrue(any("for, against or abstain" in p for p in problems))

    def test_the_honorary_angler_has_never_held_a_rod(self):
        pip = next(g for g in self.db["gnomes"] if g["_id"] == "pip")
        self.assertIn("Angler", pip["office"])
        self.assertEqual(pip["fishing_rods_held"], 0)
        self.assertEqual([g["_id"] for g in self.db["gnomes"] if g["fishing_rods_held"] == 0], ["pip"])


class Pipelines(unittest.TestCase):
    def setUp(self):
        self.db = check.load_db()
        self.pipes = check.load_pipelines()

    def test_every_pipeline_is_a_list_of_single_key_known_stages(self):
        self.assertEqual(check.pipeline_problems(self.pipes, self.db), [])
        for name, (coll, pipeline) in self.pipes.items():
            for stage in pipeline:
                self.assertEqual(len(stage), 1, name)

    def test_an_unknown_or_two_key_stage_is_refused(self):
        bad = {"x": ("gnomes", [{"$fish": {}}]), "y": ("gnomes", [{"$match": {}, "$sort": {"_id": 1}}]),
               "z": ("gnomes", [{"$graphLookup": {}}])}
        problems = check.pipeline_problems(bad, self.db)
        self.assertTrue(any("'$fish' is not a MongoDB stage" in p for p in problems))
        self.assertTrue(any("exactly one key" in p for p in problems))
        self.assertTrue(any("pocket evaluator cannot check it" in p for p in problems))

    def test_the_pipelines_use_lookup_between_gnomes_and_motions(self):
        _, register = self.pipes["register"]
        self.assertIn({"$lookup": {"from": "motions", "localField": "_id", "foreignField": "proposer", "as": "proposed"}}, register)
        _, motions = self.pipes["motions"]
        self.assertTrue(any(s.get("$lookup", {}).get("from") == "gnomes" for s in motions))

    def test_the_pocket_evaluator_agrees_with_every_expected_file(self):
        for name, (coll, pipeline) in self.pipes.items():
            with self.subTest(name):
                self.assertEqual(pm.canonical(pm.aggregate(self.db, coll, pipeline)), pm.canonical(expected(name)))

    def test_check_py_is_satisfied(self):
        r = subprocess.run(["python3", os.path.join(HERE, "check.py")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertIn("The Secretary is satisfied.", r.stdout)


class ExpectedByHand(unittest.TestCase):
    """The expected files, checked with plain Python arithmetic and no pipelines at all."""

    def setUp(self):
        self.db = check.load_db()

    def test_who_spoke_longest(self):
        totals = {}
        for s in self.db["speeches"]:
            totals[s["gnome"]] = totals.get(s["gnome"], 0) + s["seconds"]
        top = sorted(totals.items(), key=lambda kv: (-kv[1], kv[0]))[:3]
        names = {g["_id"]: g["name"] for g in self.db["gnomes"]}
        self.assertEqual([(s["name"], s["seconds"]) for s in expected("speakers")], [(names[g], n) for g, n in top])
        self.assertEqual(expected("speakers")[0]["name"], "Pip Underleaf")  # on fishing, which he has never done

    def test_the_votes(self):
        for m, e in zip(self.db["motions"], expected("motions")):
            votes = [v["vote"] for v in m["votes"]]
            self.assertEqual((e["_id"], e["for"], e["against"], e["abstained"]),
                             (m["_id"], votes.count("for"), votes.count("against"), votes.count("abstain")))
            self.assertEqual(e["carried"], votes.count("for") > votes.count("against"))
        self.assertEqual([e["carried"] for e in expected("motions")], [True, False, True, True])

    def test_eight_votes_from_seven_gnomes_present(self):
        present = sum(a["status"] == "present" for a in self.db["attendance"])
        self.assertEqual(present, 7)
        self.assertEqual(expected("motions")[0]["for"], 8)  # nobody minuted this

    def test_the_stampede_and_the_stillness(self):
        to_table = [m for m in self.db["movements"] if m["to"] == "the refreshment table"]
        s, = expected("stampede")
        self.assertEqual((s["gnomes"], s["metres"], s["fastest_seconds"]),
                         (len(to_table), sum(m["metres"] for m in to_table), min(m["seconds"] for m in to_table)))
        still, = expected("stillness")
        self.assertEqual(still["metres_moved"], sum(m["metres"] for m in self.db["movements"]))
        self.assertEqual(still["minuted_as"], "perfectly still")

    def test_attendance(self):
        self.assertEqual(expected("attendance"), [
            {"_id": "apologies", "gnomes": 1, "laps_of_the_pond": 14},
            {"_id": "present", "gnomes": 7, "laps_of_the_pond": 26}])


class PocketEvaluator(unittest.TestCase):
    db = {"g": [{"_id": 1, "k": "a", "n": 2, "t": [{"v": "x"}, {"v": "y"}]},
                {"_id": 2, "k": "b", "n": 5, "t": []},
                {"_id": 3, "k": "a", "n": 1}],
          "f": [{"_id": "a", "name": "Ay"}, {"_id": "c", "name": "Sea"}]}

    def test_match_group_sort(self):
        got = pm.aggregate(self.db, "g", [{"$match": {"n": {"$gt": 1}}},
                                          {"$group": {"_id": "$k", "n": {"$sum": "$n"}, "c": {"$sum": 1}}},
                                          {"$sort": {"n": -1}}])
        self.assertEqual(got, [{"_id": "b", "n": 5, "c": 1}, {"_id": "a", "n": 2, "c": 1}])

    def test_unwind_drops_empty_and_missing_arrays_like_mongodb(self):
        got = pm.aggregate(self.db, "g", [{"$unwind": "$t"}, {"$project": {"_id": 1, "v": "$t.v"}}])
        self.assertEqual(got, [{"_id": 1, "v": "x"}, {"_id": 1, "v": "y"}])

    def test_lookup_and_size(self):
        got = pm.aggregate(self.db, "g", [{"$lookup": {"from": "f", "localField": "k", "foreignField": "_id", "as": "j"}},
                                          {"$project": {"_id": 0, "found": {"$size": "$j"}, "names": "$j.name"}}])
        self.assertEqual(got, [{"found": 1, "names": ["Ay"]}, {"found": 0, "names": []}, {"found": 1, "names": ["Ay"]}])

    def test_cond_literal_and_exclusion(self):
        got = pm.aggregate(self.db, "g", [{"$project": {"t": 0}},
                                          {"$set": {"big": {"$cond": {"if": {"$gte": ["$n", 2]}, "then": "yes", "else": "no"}},
                                                    "lit": {"$literal": "$n"}}},
                                          {"$limit": 2}])
        self.assertEqual(got, [{"_id": 1, "k": "a", "n": 2, "big": "yes", "lit": "$n"},
                               {"_id": 2, "k": "b", "n": 5, "big": "yes", "lit": "$n"}])

    def test_anything_else_is_refused(self):
        for pipeline in ([{"$fish": {}}], [{"$group": {"_id": None, "x": {"$avg": "$n"}}}],
                         [{"$project": {"x": {"$multiply": [1, 2]}}}], [{"$match": {"$or": []}}]):
            with self.assertRaises(pm.Unsupported):
                pm.aggregate(self.db, "g", pipeline)


class TheMinutes(unittest.TestCase):
    def setUp(self):
        import minutes
        self.text = minutes.read_minutes()
        self.prose = " ".join(m["minute"] for m in check.load_db()["minutes"])

    def test_the_minutes_are_calm(self):
        self.assertIn("perfectly still", self.prose)
        self.assertIn("in an orderly manner", self.prose)
        for word in ("ran", "running", "sprint", "stampede", "shout", "loud", "chaos", "fast", "speed", "!"):
            self.assertIsNone(re.search(r"(?<!\w)" + re.escape(word) + r"(?!\w)", self.prose, re.I), word)

    def test_the_reading_has_the_votes_and_the_figures(self):
        self.assertIn("For 3, against 4, abstained 1. FELL.", self.text)
        self.assertIn("M4. That nothing unusual happened this evening.", self.text)
        self.assertIn("393 m in 63 s (minuted as: perfectly still)", self.text)
        self.assertIn("rods held    Pip Underleaf", self.text)


class TheCloud(unittest.TestCase):
    """What runs in CI: the mongosh scripts and the workflow (checked here without MongoDB)."""

    def test_the_mongosh_scripts_parse(self):
        if not shutil.which("node"):
            self.skipTest("no node")
        for f in ("load.js", "pipelines.js"):
            r = subprocess.run(["node", "--check", os.path.join(HERE, "mongo", f)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)

    def test_the_workflow_runs_mongo_7_and_both_scripts(self):
        with open(os.path.join(REPO, ".github", "workflows", "gnome-minutes.yml"), encoding="utf-8") as f:
            wf = f.read()
        self.assertIn("image: mongo:7", wf)
        self.assertIn("projects/gnome-minutes/**", wf)
        for script in ("mongo/load.js", "mongo/pipelines.js"):
            self.assertRegex(wf, r"docker exec .*mongosh --quiet --file /gnomes/" + re.escape(script))

    def test_the_scripts_know_every_collection_and_pipeline(self):
        with open(os.path.join(HERE, "mongo", "load.js"), encoding="utf-8") as f:
            load = f.read()
        for c in check.COLLECTIONS:
            self.assertIn(f"'{c}'", load)
        self.assertIn("unique: true", load)


if __name__ == "__main__":
    unittest.main()

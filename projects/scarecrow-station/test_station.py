"""Tests for the Scarecrow Weather Station. python3 -m unittest discover -s projects/scarecrow-station"""

import contextlib
import io
import json
import os
import shutil
import sys
import tempfile
import unittest
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import station  # noqa: E402

SPONSOR = station.SPONSOR


def run(*args):
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
        code = station.main(list(args))
    return code, out.getvalue()


class TheRealPack(unittest.TestCase):
    def test_the_inspector_is_satisfied(self):
        self.assertEqual(station.check(), [])
        self.assertEqual(run("check")[0], 0)

    def test_the_1_21_layout(self):
        with open(os.path.join(station.PACK, "pack.mcmeta"), encoding="utf-8") as f:
            self.assertEqual(json.load(f)["pack"]["pack_format"], 48)
        self.assertTrue(os.path.isdir(os.path.join(station.PACK, "data", "scarecrow", "function")))
        self.assertEqual(set(station.function_tags()), {"minecraft:load", "minecraft:tick"})
        self.assertIn("pack_format 48", station.read(os.path.join(HERE, "README.md")))

    def test_every_bulletin_credits_the_sponsor(self):
        for sky in station.SKIES:
            for wind in range(8):
                for time in (0, 6000, 13000, 20000):
                    chat = station.rehearse(sky=sky, wind=wind, time=time)
                    with self.subTest(sky=sky, wind=wind, time=time):
                        self.assertEqual(sum(SPONSOR in line for line in chat), 2)  # the masthead and the message
                        self.assertEqual(sum(line.startswith("Sky: ") for line in chat), 1)
                        self.assertEqual(sum(line.startswith("Outlook: ") for line in chat), 1)
                        self.assertIn(f"Wind: {7 - wind} of 7 crows still perched ({wind} blown off).", chat)

    def test_the_sky_is_read_from_the_predicates(self):
        said = {sky: " ".join(station.rehearse(sky=sky, wind=0)) for sky in station.SKIES}
        self.assertIn("The straw is dry", said["clear"])
        self.assertIn("stays stuffed", said["rain"])
        self.assertIn("not a lightning rod", said["thunder"])

    def test_the_crows_and_the_cat(self):
        self.assertIn("Check for a cat.", " ".join(station.rehearse(wind=7)))
        roll = station.rehearse("scarecrow:crows", wind=2)
        self.assertTrue(any("Bramble" in line for line in roll))
        self.assertFalse(any("Dot" in line or "Little Ned" in line for line in roll))
        empty = station.rehearse("scarecrow:crows", wind=7)
        self.assertTrue(any("A goose has applied" in line for line in empty))
        self.assertTrue(any(SPONSOR in line for line in empty))

    def test_random_wind_stays_on_the_arms(self):
        for seed in range(20):
            chat = " ".join(station.rehearse(seed=seed))
            self.assertRegex(chat, r"Wind: [0-7] of 7 crows")

    def test_every_function_runs_in_the_rehearsal(self):
        for fid in station.functions():
            with self.subTest(fid):
                station.rehearse(fid, wind=3)

    def test_automatic_bulletins_every_quarter_day(self):
        field = station.Field(wind=1)
        field.call("scarecrow:load")
        field.chat.clear()
        for _ in range(7000):
            field.call("scarecrow:tick")
        self.assertEqual(field.chat, [])          # off by default: the tick does nothing
        field.call("scarecrow:auto_on")
        field.chat.clear()
        for _ in range(5999):
            field.call("scarecrow:tick")
        self.assertEqual(field.chat, [])
        field.call("scarecrow:tick")
        self.assertTrue(field.chat and "THE SCARECROW WEATHER STATION" in field.chat[0])

    def test_uninstall_takes_the_scores_down(self):
        field = station.Field(wind=0)
        field.call("scarecrow:load")
        field.call("scarecrow:forecast")
        field.call("scarecrow:uninstall")
        self.assertEqual(field.scores, {})
        self.assertNotIn("station", field.objectives)

    def test_the_bulletin_command_and_a_missing_function(self):
        code, out = run("bulletin", "--sky", "thunder", "--wind", "5", "--time", "20000")
        self.assertEqual(code, 0)
        self.assertIn("Night reading", out)
        self.assertIn("holding on by one foot", out)
        self.assertEqual(run("run", "scarecrow:umbrella")[0], 2)

    def test_the_zip_is_the_pack(self):
        tmp = tempfile.mkdtemp()
        try:
            out = station.build(out=os.path.join(tmp, "pack.zip"))
            with zipfile.ZipFile(out) as z:
                names = set(z.namelist())
            self.assertIn("pack.mcmeta", names)
            self.assertIn("data/scarecrow/function/forecast.mcfunction", names)
            self.assertIn("data/minecraft/tags/function/load.json", names)
            with open(out, "rb") as f:
                first = f.read()
            station.build(out=out)
            with open(out, "rb") as f:
                self.assertEqual(first, f.read())   # the same pack makes the same zip
        finally:
            shutil.rmtree(tmp)


class TheInspector(unittest.TestCase):
    """A copy of the pack to make mistakes in. The real one is never written to."""

    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.pack = os.path.join(self.tmp, "pack")
        shutil.copytree(station.PACK, self.pack)

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def write(self, path, text):
        p = os.path.join(self.pack, path)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def append(self, path, text):
        with open(os.path.join(self.pack, path), "a", encoding="utf-8") as f:
            f.write(text)

    def problems(self):
        return "\n".join(station.check(self.pack))

    def test_a_copy_is_clean(self):
        self.assertEqual(station.check(self.pack), [])

    def test_bad_json_and_a_wrong_format(self):
        self.write("pack.mcmeta", '{"pack": {"pack_format": 15, "description": "Straw"}}')
        self.write("data/scarecrow/predicate/foggy.json", "{fog")
        p = self.problems()
        self.assertIn("pack_format is 15", p)
        self.assertIn("must credit the sponsor", p)
        self.assertIn("foggy.json: not valid JSON", p)

    def test_missing_functions_tags_and_predicates(self):
        self.append("data/scarecrow/function/forecast.mcfunction",
                    "function scarecrow:umbrella\nexecute if predicate scarecrow:foggy run say fog\n")
        self.write("data/minecraft/tags/function/load.json", '{"values": ["scarecrow:opening"]}')
        os.remove(os.path.join(self.pack, "data/minecraft/tags/function/tick.json"))
        p = self.problems()
        self.assertIn("calls scarecrow:umbrella, which does not exist", p)
        self.assertIn("asks predicate scarecrow:foggy, which does not exist", p)
        self.assertIn("tag #minecraft:load points at scarecrow:opening", p)
        self.assertIn("no #minecraft:tick tag", p)

    def test_unknown_commands_slashes_macros_and_bad_tellraw(self):
        self.append("data/scarecrow/function/help.mcfunction",
                    "kill @e\n/say hello\n$say $(name)\ntellraw @a {\"text\":\"oops\"\n")
        p = self.problems()
        self.assertIn("unknown command 'kill'", p)
        self.assertIn("no leading slash", p)
        self.assertIn("macro lines", p)
        self.assertIn("tellraw text is not valid JSON", p)

    def test_not_ascii_and_the_old_plural_folder(self):
        self.append("data/scarecrow/function/help.mcfunction", 'say the scarecrow — a gentleman\n')
        self.write("data/scarecrow/functions/old.mcfunction", "say hello\n")
        p = self.problems()
        self.assertIn("help.mcfunction: not plain ASCII", p)
        self.assertIn("plural folder", p)

    def test_the_sponsor_must_be_credited(self):
        for fid, path in station.functions(self.pack).items():
            with open(path, encoding="utf-8") as f:
                text = f.read()
            with open(path, "w", encoding="utf-8") as f:
                f.write(text.replace(SPONSOR, "Some Straw"))
        self.assertIn("the sponsor is not credited", self.problems())


if __name__ == "__main__":
    unittest.main()

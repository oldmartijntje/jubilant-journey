"""python3 -m unittest discover -s projects/haunted-spreadsheet   (standard library only)"""
import ast
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import haunt  # noqa: E402

RULES = haunt.load(os.path.join(HERE, "rules.regex"))
REPO = os.path.dirname(os.path.dirname(HERE))


def sheet(rows, ticks=0):
    return "A TEST SHEET\nTICKS: " + "o" * ticks + "\n\n" + "\n".join(rows) + "\n"


def cells(text):
    return dict(re.findall(r"\[([A-Z]+\d+):([^\]]*)\]", text))


def value(text, name):
    return re.match(r"\d+|#REF!", cells(text)[name]).group(0)


class TheDriverHasNoLogic(unittest.TestCase):
    def test_the_driver_is_tiny_and_never_decides_anything(self):
        with open(os.path.join(HERE, "haunt.py"), encoding="utf-8") as fh:
            src = fh.read()
        tree = ast.parse(src)
        code_lines = [l for l in src.splitlines() if l.strip() and not l.strip().startswith("#")]
        self.assertLess(len(code_lines), 60)
        banned = (ast.If, ast.IfExp, ast.Match, ast.Try)
        found = [n for n in ast.walk(tree) if isinstance(n, banned)]
        # the one allowed: the usual `if __name__ == "__main__":` at the bottom, which is I/O, not logic
        self.assertEqual([ast.unparse(n.test) for n in found], ["__name__ == '__main__'"])
        for comp in (n for n in ast.walk(tree) if isinstance(n, ast.comprehension)):
            self.assertEqual(comp.ifs, [], "no filtering in comprehensions either")
        called = {n.func.attr for n in ast.walk(tree) if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute)
                  and isinstance(n.func.value, ast.Name) and n.func.value.id == "re"}
        self.assertEqual(called, {"compile"}, "the driver compiles the rules; it never matches anything of its own")
        for word in ("SUM", "TICKS", "REF", "ghost", "👻", "Lamp_5", "°"):
            self.assertNotIn(word, src.split('"""')[2], f"the driver mentions {word}")

    def test_every_rule_compiles_and_there_are_plenty(self):
        self.assertGreater(len(RULES), 30)
        with open(os.path.join(HERE, "rules.regex"), encoding="utf-8") as fh:
            lines = [l for l in fh.read().splitlines() if l.strip() and not l.startswith("//")]
        self.assertEqual(len(lines), len(RULES), "every non-comment line is a rule")


class Arithmetic(unittest.TestCase):
    def test_sums(self):
        out = haunt.run(RULES, sheet(["[A1:12] [B1:30] [C1:=SUM({A1},{B1})]",
                                      "[A2:=SUM({C1},99,1)] [B2:=SUM()] [C2:=SUM(0)]"]))
        self.assertEqual(value(out, "C1"), "42")
        self.assertEqual(value(out, "A2"), "142")
        self.assertEqual(value(out, "B2"), "0")
        self.assertEqual(value(out, "C2"), "0")

    def test_carries_all_the_way(self):
        out = haunt.run(RULES, sheet(["[A1:99] [B1:1] [C1:=SUM({A1},{B1})] [D1:=SUM({C1},{C1},{C1},{C1},{C1},{C1},{C1},{C1},{C1},{C1})]"]))
        self.assertEqual(value(out, "C1"), "100")
        self.assertEqual(value(out, "D1"), "1000")

    def test_a_reference_below_and_a_chain(self):
        out = haunt.run(RULES, sheet(["[A1:=SUM({B2},1)] [B1:=SUM({A1},{A1})]", "[A2:3] [B2:=SUM({A2},{A2})]"]))
        self.assertEqual([value(out, c) for c in ("B2", "A1", "B1")], ["6", "7", "14"])

    def test_ref_a_cell_deleted_in_1987_and_a_circle(self):
        out = haunt.run(RULES, sheet(["[A1:5] [B1:=SUM({A1},{A1987})] [C1:=SUM({C1})] [D1:=SUM({B1},{A1})]"]))
        self.assertEqual(value(out, "A1"), "5")
        for c in ("B1", "C1", "D1"):
            self.assertEqual(value(out, c), "#REF!", c)


class TheHaunting(unittest.TestCase):
    def walk(self, ticks, start="B1"):
        rows = ["[A1:1] [B1:2] [C1:3]", "[A2:#REF!] [B2:0 Lamp_5 (dark)] [C2:4]"]
        text = sheet(rows, ticks).replace(f"[{start}:2]", f"[{start}:2👻]")
        seen = []
        haunt.run(RULES, text, lambda s: seen.append(s))
        path = []
        for s in seen:
            where = re.search(r"\[([A-Z]+\d+):[^\]]*👻\]", s).group(1)
            if not path or path[-1] != where:
                path.append(where)
        return path, seen[-1]

    def test_the_ghost_walks_in_reading_order_and_wraps(self):
        path, final = self.walk(8)
        self.assertEqual(path, ["B1", "C1", "A2", "B2", "C2", "A1", "B1", "C1", "A2"])
        self.assertIn("TICKS: \n", final)

    def test_the_walk_is_deterministic(self):
        self.assertEqual(self.walk(13), self.walk(13))

    def test_chains_rattle_once_and_the_lamp_flickers_once(self):
        _, final = self.walk(14)
        self.assertEqual(final.count("*rattles its chains*"), 1)
        self.assertEqual(final.count("*flickers once, then nothing*"), 1)

    def test_three_cold_spots_make_a_whisper(self):
        _, final = self.walk(6 * 3)
        c = cells(final)
        self.assertIn('*whispers: "who deleted A1987?"*', c["C1"])
        self.assertNotIn("°°°", final)

    def test_no_ticks_no_ghost_movement(self):
        path, _ = self.walk(0)
        self.assertEqual(path, ["B1"])


class TheLedger(unittest.TestCase):
    def test_the_ledger_rewrites_to_its_known_result(self):
        with open(os.path.join(HERE, "ledger.sheet"), encoding="utf-8") as fh:
            out = haunt.run(RULES, fh.read())
        with open(os.path.join(HERE, "ledger.expected"), encoding="utf-8") as fh:
            self.assertEqual(out, fh.read())
        self.assertEqual([value(out, c) for c in ("C1", "B2", "C2", "C3", "A4", "B4", "C4")],
                         ["42", "54", "#REF!", "#REF!", "108", "0", "108"])


class TheCameo(unittest.TestCase):
    def test_lamp_5_comes_from_a_real_exhibit_and_is_still_dark_there(self):
        scene = os.path.join(REPO, "projects", "lamp-budget", "UnityProject", "Assets", "Scenes", "CouncilChamber.unity")
        self.assertTrue(os.path.exists(scene), "the Moth Council's chamber (Gallery CCVI) must exist")
        with open(scene, encoding="utf-8") as fh:
            text = fh.read()
        self.assertIn("m_Name: Lamp_5", text)
        bulb = text.index("m_Name: Bulb (awaiting funding)")
        light = text.index("Light:", bulb)
        self.assertRegex(text[light:light + 400], r"m_Enabled: 0")
        with open(os.path.join(REPO, "index.html"), encoding="utf-8") as fh:
            self.assertIn("<h2>lamp-budget</h2>", fh.read())
        with open(os.path.join(HERE, "ledger.sheet"), encoding="utf-8") as fh:
            self.assertIn("Lamp_5 (dark)", fh.read())


if __name__ == "__main__":
    unittest.main()

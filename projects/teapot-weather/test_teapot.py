"""Tests for the Teapot Met Office.  python3 -m unittest discover -s projects/teapot-weather

There is no Graphviz here, so this is a tidy moth's rough DOT reader: it checks
the braces balance, every edge joins declared nodes, and nobody is left alone
(except the Handle, where nobody lives). CI then asks the real `dot`.
"""

import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import forecast as f  # noqa: E402

DOT_FILES = ("synoptic.dot", "forecast-flow.dot")
KEYWORDS = {"graph", "node", "edge", "digraph", "subgraph", "strict"}
STRING = re.compile(r'"(?:\\.|[^"\\])*"')


def read(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as fh:
        return fh.read()


def strip(text):
    """Remove comments and string contents, so braces in labels don't count."""
    text = "\n".join(line for line in text.splitlines() if not line.lstrip().startswith("//"))
    return STRING.sub('""', text)


def strip_attrs(text):
    """Also drop [ ... ] attribute lists and label=...; statements."""
    text = re.sub(r"\[[^\]]*\]", "", text)
    return re.sub(r"\b\w+\s*=\s*(?:\"\"|[\w.#-]+)\s*;", "", text)


def parse(text):
    body = strip_attrs(strip(text))
    edges = re.findall(r"(\w+)\s*->\s*(\w+)", body)
    body_no_edges = re.sub(r"\w+\s*->\s*\w+\s*;", "", body)
    declared = set()
    for word in re.findall(r"^\s*(\w+)\s*;", body_no_edges, re.M):
        declared.add(word)
    return declared - KEYWORDS, edges


class DotFiles(unittest.TestCase):
    def test_files_match_the_generator(self):
        self.assertEqual(read("synoptic.dot"), f.synoptic_dot(), "run: python3 forecast.py --write")
        self.assertEqual(read("forecast-flow.dot"), f.flow_dot(), "run: python3 forecast.py --write")

    def test_braces_and_brackets_balance(self):
        for name in DOT_FILES:
            s = strip(read(name))
            for o, c in ("{}", "[]"):
                depth = 0
                for ch in s:
                    depth += (ch == o) - (ch == c)
                    self.assertGreaterEqual(depth, 0, f"{name}: stray {c}")
                self.assertEqual(depth, 0, f"{name}: unbalanced {o}{c}")

    def test_quotes_are_closed(self):
        for name in DOT_FILES:
            s = "\n".join(l for l in read(name).splitlines() if not l.lstrip().startswith("//"))
            self.assertNotIn('"', STRING.sub("", s), name)

    def test_every_edge_joins_declared_nodes(self):
        for name in DOT_FILES:
            declared, edges = parse(read(name))
            self.assertTrue(edges, name)
            for a, b in edges:
                self.assertIn(a, declared, f"{name}: {a} is not declared")
                self.assertIn(b, declared, f"{name}: {b} is not declared")

    def test_no_orphans_except_the_handle(self):
        lonely = {"synoptic.dot": {"handle"}, "forecast-flow.dot": set()}
        for name in DOT_FILES:
            declared, edges = parse(read(name))
            used = {n for e in edges for n in e}
            self.assertEqual(declared - used, lonely[name], name)

    def test_it_is_a_digraph(self):
        for name in DOT_FILES:
            self.assertRegex(strip(read(name)), r"^\s*digraph \w+ \{", name)


class Weather(unittest.TestCase):
    def test_the_seed_systems_are_on_the_chart(self):
        chart = f.synoptic_dot()
        for words in ("High Pressure\\nover the Spout", "Tea-Leaf Depression", "Steam Front", "Milk Cloud"):
            self.assertIn(words, chart)

    def test_every_area_has_a_forecast_and_systems_live_in_areas(self):
        keys = [k for k, _, _ in f.AREAS]
        self.assertEqual([k for k, *_ in f.FORECAST], keys)
        for s in f.SYSTEMS:
            self.assertIn(s[3], keys)
            self.assertIn(s[2], f.KIND_STYLE)

    def test_the_high_is_higher_than_the_low(self):
        mb = {s[0]: s[4] for s in f.SYSTEMS}
        self.assertGreater(mb["high"], mb["low"])

    def test_lid_on_means_humid(self):
        self.assertIn(("lid_on", "steaming", "yes"), f.FLOW_EDGES)
        self.assertIn(("steaming", "humid", "yes"), f.FLOW_EDGES)


class Report(unittest.TestCase):
    def setUp(self):
        self.text = f.report()

    def test_fits_in_80_columns(self):
        for line in self.text.splitlines():
            self.assertLessEqual(len(line), 80, line)

    def test_reads_every_area_in_order(self):
        pos = [self.text.index("\n" + name + ".\n") for _, name, _ in f.AREAS]
        self.assertEqual(pos, sorted(pos))

    def test_gerald_is_mentioned_briefly_as_a_warning(self):
        self.assertEqual(self.text.count("Gerald"), 1)
        line_with = [l for l in self.text.splitlines() if "advisory" in l]
        self.assertTrue(line_with)
        self.assertEqual(f.synoptic_dot().count("Gerald"), 1)
        self.assertLess(len(f.GERALD), 160, "briefly, the dice said")

    def test_cli(self):
        import io
        import contextlib
        for args, want in (([], "THE TEAPOT MET OFFICE"), (["--chart"], "digraph synoptic"),
                           (["--flow"], "digraph forecast_flow")):
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                self.assertEqual(f.main(["forecast.py"] + args), 0)
            self.assertIn(want, buf.getvalue())
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(f.main(["forecast.py", "--kettle"]), 2)


if __name__ == "__main__":
    unittest.main()

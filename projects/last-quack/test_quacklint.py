"""Last Quack, examined: the hand-written diagram, the checker, and the lipogram.

    python3 -m unittest discover -s projects/last-quack

There is no Graphviz here, so these tests read party.dot with quacklint (stdlib only).
The GitHub workflow draws it with real `dot` and checks the SVG for the letter too.
"""

import io
import os
import re
import subprocess
import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import quacklint as q  # noqa: E402

PARTY = os.path.join(HERE, "party.dot")
WORKFLOW = os.path.join(ROOT, ".github", "workflows", "last-quack.yml")


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


def run(*argv):
    out, err = io.StringIO(), io.StringIO()
    with redirect_stdout(out), redirect_stderr(err):
        code = q.main(list(argv))
    return code, out.getvalue(), err.getvalue()


def labels_by_hand(text):
    """An independent look at every label="..." in a DOT file (not using quacklint's parser)."""
    return re.findall(r'\b(?:x|head|tail)?label\s*=\s*"((?:[^"\\]|\\.)*)"', text)


class TheParty(unittest.TestCase):
    def setUp(self):
        self.text = read(PARTY)
        self.d = q.lint(self.text)

    def test_it_is_in_good_order(self):
        self.assertEqual(self.d.name, "last_quack")
        self.assertIn("duck", self.d.nodes)
        self.assertGreaterEqual(len(self.d.nodes), 20)
        self.assertGreaterEqual(len(self.d.arrows), 20)

    def test_every_label_has_no_e(self):
        found = labels_by_hand(self.text)
        self.assertGreaterEqual(len(found), 30)
        for label in found:
            self.assertNotIn("e", label.lower(), label)

    def test_every_drawn_word_has_no_e(self):
        for what, text, row in self.d.visible:
            self.assertFalse(set(text) & set("eE"), f"row {row}, {what}: {text}")
        for name in list(self.d.nodes) + self.d.groups + [self.d.name]:
            self.assertNotIn("e", name.lower(), name)

    def test_every_arrow_lands_on_a_declared_box(self):
        for tail, head, _, _ in self.d.arrows:
            self.assertIn(tail, self.d.nodes)
            self.assertIn(head, self.d.nodes)

    def test_every_box_has_a_caption_and_is_used(self):
        used = {n for a in self.d.arrows for n in a[:2]}
        for n, attrs in self.d.nodes.items():
            self.assertTrue(attrs.get("label"), n)
            self.assertIn(n, used, f"{n} floats alone")

    def test_no_clusters(self):
        # Graphviz insists cluster IDs start with "cluster", and puts the ID in a tooltip.
        self.assertNotIn("subgraph cluster", self.text)

    def test_who_came(self):
        captions = " ".join(t for w, t, _ in self.d.visible if w.startswith("caption"))
        for guest in ("Wick", "Dusty", "Moth F.", "Sir B.", "Baron G.", "Mayor M.", "Bloop", "Mom", "Atlas & Luna"):
            self.assertIn(guest, captions)
        self.assertIn("porch light", captions)
        self.assertIn("HONK", captions)


class TheChecker(unittest.TestCase):
    def trouble(self, text):
        with self.assertRaises(q.Trouble) as cm:
            q.lint(text)
        msg = str(cm.exception)
        self.assertNotIn("e", msg.lower(), msg)   # complaints obey the rule too
        return msg

    def test_catches_unbalanced_and_unclosed(self):
        self.assertIn("not shut", self.trouble('digraph x { a [label="a"];'))
        self.assertIn("stray", self.trouble('digraph x { a [label="a"]; } }'))
        self.assertIn("string is not shut", self.trouble('digraph x { a [label="oops]; }'))
        self.assertIn("block is not shut", self.trouble('digraph x { /* a }'))
        self.assertIn("stray", self.trouble('digraph x { a [label="a"]] }'))

    def test_catches_undeclared_and_unlabelled(self):
        self.assertIn("no box of its own", self.trouble('digraph x { a [label="a"]; a -> b; }'))
        self.assertIn("no caption", self.trouble('digraph x { a; }'))
        self.assertIn("drawn again", self.trouble('digraph x { a [label="a"]; a [label="b"]; }'))

    def test_catches_the_fifth_glyph_everywhere(self):
        ok = '[label="a"]'
        self.assertIn("fifth glyph", self.trouble('digraph x { a [label="Gerald"]; }'))
        self.assertIn("fifth glyph", self.trouble(f'digraph x {{ a {ok}; b {ok}; a -> b [label="hello"]; }}'))
        self.assertIn("fifth glyph", self.trouble(f'digraph x {{ a [xlabel="E", label="a"]; }}'))
        self.assertIn("fifth glyph", self.trouble(f'digraph x {{ a [label="a", tooltip="yes"]; }}'))
        self.assertIn("fifth glyph", self.trouble(f'digraph x {{ cake {ok}; }}'))
        self.assertIn("fifth glyph", self.trouble(f'digraph party {{ subgraph cluster_a {{ a {ok}; }} }}'))
        self.assertIn("fifth glyph", self.trouble(f'digraph cheers {{ a {ok}; }}'))
        self.assertIn("fifth glyph", self.trouble(f'digraph x {{ graph [label="Farewell"]; a {ok}; }}'))
        self.assertIn("fifth glyph", self.trouble(f'digraph x {{ subgraph a {{ label="Guests"; b {ok}; }} }}'))
        # but attribute names and invisible values may have it
        q.lint('digraph x { node [shape=ellipse, fillcolor="yellow", style=filled]; a [label="a"]; }')

    def test_complaints_hide_the_letter(self):
        msg = self.trouble('digraph x { a [label="Gerald"]; }')
        self.assertIn("G_rald", msg)

    def test_only_digraphs_and_arrows(self):
        self.assertIn("only a digraph", self.trouble('graph x { a [label="a"]; }'))
        self.assertIn("try '->'", self.trouble('digraph x { a [label="a"]; b [label="b"]; a -- b; }'))
        self.assertIn("into a {group}", self.trouble('digraph x { a [label="a"]; a -> { b [label="b"] } }'))
        self.assertIn("ports", self.trouble('digraph x { a [label="a"]; a:n -> a; }'))
        self.assertIn("blank", self.trouble("// nothing\n"))
        self.assertIn("past its final", self.trouble('digraph x { a [label="a"]; } a'))

    def test_strict_digraph_and_comments_are_fine(self):
        d = q.lint('strict digraph x {\n# a hash comment\n// a slash comment\n/* a block */ a [label="a"]; }')
        self.assertEqual(list(d.nodes), ["a"])

    def test_svg_check(self):
        good = ('<svg><g><title>last_quack</title><text x="1">Last Quack</text>'
                '<g><title>arrival&#45;&gt;toast</title></g><text>Atlas &amp; Luna</text></g></svg>')
        self.assertEqual(q.lint_svg(good), 4)
        with self.assertRaises(q.Trouble):
            q.lint_svg('<svg><text>Gerald</text></svg>')
        with self.assertRaises(q.Trouble):
            q.lint_svg('<svg><title>clust&#101;r_a</title></svg>')   # &#101; is that letter
        with self.assertRaises(q.Trouble):
            q.lint_svg('<svg></svg>')


class WhatItPrints(unittest.TestCase):
    """Everything quacklint prints, on every path, is free of the letter."""

    def check_quiet(self, code, out, err, want):
        self.assertEqual(code, want, out + err)
        self.assertNotIn("e", (out + err).lower(), out + err)

    def test_every_path(self):
        import tempfile
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            bad = os.path.join(tmp, "bad.dot")
            with open(bad, "w", encoding="utf-8") as fh:
                fh.write('digraph x { a [label="Gerald"]; }')
            svg = os.path.join(tmp, "ok.svg")
            with open(svg, "w", encoding="utf-8") as fh:
                fh.write("<svg><text>Quack</text></svg>")
            self.check_quiet(*run(), 0)
            self.check_quiet(*run(PARTY), 0)
            self.check_quiet(*run(bad), 1)
            self.check_quiet(*run("--svg", svg), 0)
            self.check_quiet(*run("--svg", bad), 1)
            self.check_quiet(*run("--svg"), 1)
            self.check_quiet(*run(os.path.join(tmp, "nowhere.dot")), 1)
            self.check_quiet(*run("a.dot", "b.dot"), 1)
            self.check_quiet(*run("--help"), 0)

    def test_the_verdict(self):
        code, out, _ = run()
        self.assertIn("party.dot: all good.", out)
        self.assertIn("0 fifth glyphs", out)
        self.assertIn("Quack.", out)

    def test_as_a_real_process(self):
        p = subprocess.run([sys.executable, os.path.join(HERE, "quacklint.py")], capture_output=True, text=True, timeout=20)
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertNotIn("e", (p.stdout + p.stderr).lower())


class TheWorkflowAndTheReadme(unittest.TestCase):
    def test_workflow_draws_it_with_graphviz(self):
        wf = read(WORKFLOW)
        self.assertIn("projects/last-quack/**", wf)
        self.assertIn("apt-get install -y --no-install-recommends graphviz", wf)
        self.assertIn("dot -Tsvg party.dot", wf)
        self.assertIn("python3 quacklint.py --svg", wf)
        self.assertIn("actions/upload-artifact@v4", wf)
        self.assertIn("permissions:\n  contents: read", wf)

    def test_readme_prose_has_no_e(self):
        """The README's prose avoids it too. Allowed: its 'Gallery CCI. By Dusty.' line, and code."""
        text = read(os.path.join(HERE, "README.md"))
        self.assertIn("Gallery CCI. By Dusty.", text)
        text = re.sub(r"```.*?```", "", text, flags=re.DOTALL)
        text = re.sub(r"`[^`]*`", "", text)
        text = re.sub(r"\]\([^)]*\)", "]", text)            # link targets are paths
        text = text.replace("Gallery CCI. By Dusty.", "")
        for n, line in enumerate(text.splitlines(), 1):
            self.assertNotIn("e", line.lower(), f"README prose, line {n}: {line}")


if __name__ == "__main__":
    unittest.main()

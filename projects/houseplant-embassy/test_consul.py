"""Inspections for the Embassy's Diplomatic Dossier (Gallery CLXXIX). Stdlib unittest, no TeX.

    python3 -m unittest projects/houseplant-embassy/test_consul.py
"""
import io
import os
import re
import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import consul  # noqa: E402

with open(consul.TEX, encoding="utf-8") as _f:
    TEX = _f.read()

WORKFLOW = os.path.join(consul.HERE, "..", "..", ".github", "workflows", "houseplant-embassy.yml")


def run(*argv):
    buf = io.StringIO()
    with redirect_stdout(buf):
        code = consul.main(list(argv))
    return code, buf.getvalue()


class TheEar(unittest.TestCase):
    def test_keys(self):
        for word, key in [("light", "ight"), ("shade", "ad"), ("trade", "ad"), ("pot", "ot"),
                          ("day", "ay"), ("nights", "ight"), ("lily", "y"), ("frost", "ost")]:
            self.assertEqual(consul.rhyme_key(word), key, word)

    def test_rhymes_and_does_not(self):
        self.assertTrue(consul.rhymes("by the light", "quite right"))
        self.assertTrue(consul.rhymes("a cat on the stairs", "a neighbour who stares"))
        self.assertFalse(consul.rhymes("the Ambassador", "a cheese"))
        self.assertFalse(consul.rhymes("in ink;", "in prose."))

    def test_the_ear_is_consulted_sparingly(self):
        self.assertLessEqual(len(consul.EAR), 3)

    def test_last_word_ignores_tex(self):
        self.assertEqual(consul.last_word(r"the \textit{Kitchen}, \label{x}"), "kitchen")
        self.assertEqual(consul.last_word(r"the Attach\'e"), "attaché")


class TheTwist(unittest.TestCase):
    def test_the_dossier_passes_inspection(self):
        self.assertEqual(consul.check(TEX), [])

    def test_it_rhymes_in_every_wrong_place(self):
        found = consul.couplets(TEX)
        for where, need in consul.QUOTA.items():
            self.assertGreaterEqual(sum(1 for c in found if c[0] == where), need, where)
        for where, title, one, two in found:
            self.assertTrue(consul.rhymes(one, two), (where, title, one, two))

    def test_every_treaty_article_rhymes_and_is_numbered_in_order(self):
        titles = [t for w, t, *_ in consul.couplets(TEX) if w == "treaty"]
        order = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"]
        self.assertEqual([t.split(",")[0] for t in titles], [f"Article {n}" for n in order])

    def test_the_prose_parts_are_prose(self):
        # the Note Verbale's own sentences (outside its footnote) do not end in a rhyme
        b = consul.body(TEX)
        note = b[b.index("Note Verbale"):b.index("Presentation of Credentials")]
        note = consul.replace_calls(note, "footnote", 1, lambda x: "")
        ends = [consul.last_word(s) for s in re.split(r"(?<=[.])\s", consul.one_line(note))
                if re.search(r"[a-z]", s)]
        keys = [consul.rhyme_key(w) for w in ends]
        pairs = list(zip(keys, keys[1:]))
        self.assertFalse(any(a == b for a, b in pairs), list(zip(ends, ends[1:])))

    def test_a_broken_rhyme_is_refused(self):
        bad = TEX.replace("into the\nshade.", "into the\ncupboard.")
        self.assertNotEqual(bad, TEX)
        self.assertTrue(any("footnote" in p and "cupboard" in p for p in consul.check(bad)))

    def test_missing_quota_is_refused(self):
        b = TEX.replace(r"\treaty{Article Eight", r"\notatreaty{Article Eight")
        self.assertTrue(any("treaty" in p for p in consul.check(b)))


class ThePaperwork(unittest.TestCase):
    def test_only_permitted_packages(self):
        self.assertEqual(consul.check(TEX.replace(r"\usepackage{array}",
                                                  r"\usepackage{array}" "\n" r"\usepackage{tikz}"))[-1:],
                         ["package tikz is not in the cloud's TeX (not permitted)"])

    def test_dangling_reference_is_refused(self):
        bad = TEX.replace(r"\label{sec:passport}", "")
        self.assertTrue(any("sec:passport" in p for p in consul.check(bad)))

    def test_unbalanced_braces_are_refused(self):
        bad = TEX.replace(r"\section*{Index}", r"\section*{Index")
        self.assertTrue(consul.check(bad))

    def test_the_index_is_alphabetical(self):
        bad = TEX.replace("Ambassador, credentials", "Zebra, credentials")
        self.assertIn("the Index is not in alphabetical order", consul.check(bad))

    def test_the_last_page_is_labelled(self):
        self.assertIn(r"\pageref{embassy-last}", TEX)
        self.assertLess(TEX.index(r"\label{embassy-last}"), TEX.index(r"\end{document}"))

    def test_cameos(self):
        for name in ("Mayor Mittens", "Gerald", "Bloop", "Monstera Deliciosa", "Colonel Prickles"):
            self.assertIn(name, TEX)


class TheConsulsDesk(unittest.TestCase):
    def test_check(self):
        code, out = run("--check")
        self.assertEqual(code, 0)
        self.assertIn("every one of them in the wrong place", out)

    def test_read_aloud_has_no_tex_left(self):
        code, out = run()
        self.assertEqual(code, 0)
        self.assertNotIn("\\", out)
        self.assertNotIn("{", out)
        for bit in ("== Treaty concerning the Rights to Sunlight ==", "Article Six, Geese.",
                    "a shallot?", "[footnote:", "Colonel", "== Index =="):
            self.assertIn(bit, out)

    def test_rhymes_listing(self):
        code, out = run("--rhymes")
        self.assertEqual(code, 0)
        self.assertIn("...stares / ...stairs   (by the ear)", out)
        self.assertIn("...right / ...light   (-ight)", out)

    def test_verify_pdf(self):
        text = consul.read_aloud(TEX).replace("shallot", "shal-\nlot").replace("fi", "ﬁ")
        self.assertEqual(consul.verify_pdf(text, TEX), [])
        missing = consul.verify_pdf(text.replace("wink", "blink"), TEX)
        self.assertEqual(len(missing), 1)
        self.assertIn("wink", missing[0])

    def test_unknown_flag(self):
        with redirect_stderr(io.StringIO()) as err:
            self.assertEqual(consul.main(["--honk"]), 2)
        self.assertIn("--rhymes", err.getvalue())


class TheWorkflow(unittest.TestCase):
    def test_workflow_shape(self):
        with open(WORKFLOW, encoding="utf-8") as f:
            wf = f.read()
        for bit in ("texlive-latex-base", "texlive-latex-recommended", "-halt-on-error",
                    "consul.py --check", "--verify-pdf", "actions/upload-artifact@v4",
                    "There were undefined references"):
            self.assertIn(bit, wf)


if __name__ == "__main__":
    unittest.main()

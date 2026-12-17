"""Tests for the Wardrobe Next Door (Flutter's rival Wardrobe Wiki).

    python3 -m unittest discover -s projects/wardrobe-wiki/RIVAL

Read the way a moth reads it: from the Markdown, following the links. There is
no data file to compare with: the mirror on each page is the only record of
who you are.
"""

import contextlib
import io
import os
import re
import shutil
import sys
import tempfile
import unittest
from collections import deque

HERE = os.path.dirname(os.path.abspath(__file__))
FIRST = os.path.dirname(HERE)                       # Dusty's wardrobe, next door
REPO = os.path.abspath(os.path.join(FIRST, "..", ".."))
START = "README.md"
LINK_RE = re.compile(r"\[([^\]]*)\]\(([^)\s]+)\)")

TRAITS = {
    "colour": {"grey": "**grey**", "lemon": "**lemon yellow**", "tartan": "**tartan**"},
    "antennae": {"feathery": "**feathery**", "curly": "**curly**"},
    "size": {"small": "**moth-sized**", "big": "**the size of a sparrow**"},
}
HOME = {"colour": "grey", "antennae": "feathery", "size": "small"}
DOORS = {"keyhole shaped like a moth": "colour", "behind the dressing gown": "antennae",
         "colour of porridge": "size"}
WARDROBE = ["- The top button of the tweed coat is made of horn.",
            "- The hook of the hanger faces the back wall.",
            "- In a saucer on the floor: three mothballs.",
            "- In the corner, a single sock, striped."]


def pages():
    out = []
    for dirpath, dirnames, filenames in os.walk(HERE):
        dirnames[:] = [d for d in dirnames if d != "__pycache__"]
        out += [os.path.relpath(os.path.join(dirpath, f), HERE).replace(os.sep, "/")
                for f in filenames if f.endswith(".md")]
    return sorted(out)


def read(rel):
    with open(os.path.join(HERE, rel), encoding="utf-8") as f:
        return f.read()


def links(rel):
    """(text, target) for every link, the target resolved relative to RIVAL/ ('../' for outside it)."""
    out = []
    for text, href in LINK_RE.findall(read(rel)):
        target = os.path.normpath(os.path.join(os.path.dirname(rel), href)).replace(os.sep, "/")
        out.append((text, target))
    return out


def inside(target):
    return not target.startswith("..")


def mirror(rel):
    section = read(rel).split("## In the mirror", 1)[1].split("\n## ", 1)[0]
    seen = {}
    for trait, values in TRAITS.items():
        hits = [v for v, words in values.items() if words in section]
        seen[trait] = hits
    return seen


def state_pages():
    return [p for p in pages() if "## In the mirror" in read(p)]


def state_of(rel):
    return {t: v[0] for t, v in mirror(rel).items()}


class Wiki(unittest.TestCase):
    def test_every_link_lands(self):
        for p in pages():
            for text, target in links(p):
                path = os.path.join(HERE, target)
                self.assertTrue(os.path.isfile(path), f"{p}: [{text}] goes nowhere ({target})")

    def test_only_one_link_leaves_the_wardrobe_and_it_goes_next_door(self):
        outside = [(p, t) for p in pages() for _, t in links(p) if not inside(t)]
        self.assertEqual(outside, [("out.md", "../README.md")])

    def graph(self):
        return {p: [t for _, t in links(p) if inside(t)] for p in pages()}

    def test_every_page_can_be_reached_from_the_start(self):
        g, seen, todo = self.graph(), {START}, deque([START])
        while todo:
            for t in g[todo.popleft()]:
                if t not in seen:
                    seen.add(t)
                    todo.append(t)
        self.assertEqual(sorted(seen), pages())

    def test_the_way_out_can_be_reached_from_everywhere(self):
        endings = [p for p in pages() if "**The End.**" in read(p)]
        self.assertEqual(endings, ["out.md"])
        g = self.graph()
        for p in pages():
            seen, todo = {p}, deque([p])
            while todo:
                for t in g[todo.popleft()]:
                    if t not in seen:
                        seen.add(t)
                        todo.append(t)
            self.assertIn("out.md", seen, f"stuck forever from {p}")

    def test_no_raw_html(self):
        for p in pages():
            self.assertIsNone(re.search(r"<[a-zA-Z/!]", read(p)), p)

    def test_the_reply_is_under_the_mothball(self):
        text = read("reply-under-the-mothball.md")
        self.assertIn("Dear Dusty,", text)
        self.assertIn("pretend mothball", text)
        self.assertIn("reply-under-the-mothball.md", read(START))


class Mirrors(unittest.TestCase):
    def test_twelve_moths_one_each(self):
        states = state_pages()
        self.assertEqual(len(states), 12)
        for p in states:
            for trait, hits in mirror(p).items():
                self.assertEqual(len(hits), 1, f"{p}: {trait} {hits}")
        self.assertEqual(len({tuple(sorted(state_of(p).items())) for p in states}), 12)

    def test_you_start_as_the_opposite_of_yourself(self):
        start = state_of(START)
        self.assertTrue(all(start[t] != HOME[t] for t in HOME))

    def test_the_wardrobe_never_changes(self):
        for p in state_pages():
            section = read(p).split("## What is in here", 1)[1].split("\n## ", 1)[0]
            self.assertEqual([l for l in section.splitlines() if l.startswith("- ")], WARDROBE, p)
            doors = [text for text, _ in links(p) if text.startswith("Go through")]
            self.assertEqual(len(doors), 3, p)
            self.assertEqual(doors, [text for text, _ in links(START) if text.startswith("Go through")], p)

    def test_each_door_changes_one_thing_about_you_always_the_same_thing(self):
        for p in state_pages():
            here = state_of(p)
            for text, target in links(p):
                if not text.startswith("Go through"):
                    continue
                trait = next(t for words, t in DOORS.items() if words in text)
                there = state_of(target)
                changed = [t for t in here if here[t] != there[t]]
                self.assertEqual(changed, [trait], f"{p} -> {target}")
                if trait == "colour":   # the keyhole goes round: grey, lemon, tartan, grey
                    ring = ["grey", "lemon", "tartan"]
                    self.assertEqual(ring.index(there["colour"]), (ring.index(here["colour"]) + 1) % 3)

    def test_the_cat_only_gets_up_for_you(self):
        for p in state_pages():
            out = [t for _, t in links(p) if t == "out.md"]
            if state_of(p) == HOME:
                self.assertEqual(out, ["out.md"], p)
                self.assertIn("It knows you.", read(p))
            else:
                self.assertEqual(out, [], p)
                self.assertIn("The front door stays shut.", read(p))


class Pressed(unittest.TestCase):
    """The README Press, run on a copy of both wardrobes, with the door to this one hung on Dusty's README."""

    def setUp(self):
        sys.path.insert(0, os.path.join(REPO, ".github", "scripts"))
        import readme_press
        self.tmp = tempfile.mkdtemp(prefix="rival-press-")
        self.site = os.path.join(self.tmp, "site")
        self.wiki = os.path.join(self.site, "projects", "wardrobe-wiki")
        shutil.copytree(FIRST, self.wiki, ignore=shutil.ignore_patterns("__pycache__"))
        with open(os.path.join(self.wiki, "README.md"), "a", encoding="utf-8") as f:
            f.write("\n[The rival's wardrobe](RIVAL/README.md)\n")
        with open(os.path.join(self.site, "index.html"), "w") as f:
            f.write('<a href="projects/wardrobe-wiki/README.md">wardrobes</a>\n')
        with contextlib.redirect_stdout(io.StringIO()):
            readme_press.press(self.site)
        self.rival = os.path.join(self.wiki, "RIVAL")

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def test_every_page_is_pressed_and_every_link_works(self):
        for p in pages():
            path = os.path.join(self.rival, p[:-3] + ".html")
            self.assertTrue(os.path.isfile(path), p)
            with open(path, encoding="utf-8") as f:
                html = f.read()
            body = html.split('<article class="plaque">')[1].split("</article>")[0]
            self.assertNotIn('.md"', body, p)
            for href in re.findall(r'href="([^"]+)"', html):
                if href.startswith(("http", "#")):
                    continue
                target = os.path.normpath(os.path.join(os.path.dirname(path), href.partition("#")[0]))
                self.assertTrue(os.path.exists(target), f"{p}: {href}")


if __name__ == "__main__":
    unittest.main()

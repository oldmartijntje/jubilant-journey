"""Tests for the Wardrobe Wiki. Run: python3 -m unittest projects/wardrobe-wiki/test_wiki.py

The pages are read back as Markdown, the way a player meets them, and only then
compared with wardrobes.json. Pages in RIVAL/ belong to the rival and are not read.
"""

import contextlib
import io
import json
import os
import re
import shutil
import sys
import tempfile
import unittest
from collections import deque

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, ".github", "scripts"))
import build_wiki  # noqa: E402
import readme_press  # noqa: E402

START = "README.md"
LINK_RE = re.compile(r"\[([^\]]*)\]\(([^)\s]+)\)")


def my_pages():
    pages = [n for n in os.listdir(HERE) if n.endswith(".md")]
    pages += [os.path.join("wardrobes", n) for n in os.listdir(os.path.join(HERE, "wardrobes"))
              if n.endswith(".md")]
    return sorted(pages)


def read(rel):
    with open(os.path.join(HERE, rel), encoding="utf-8") as f:
        return f.read()


def prose(text):
    """The text outside code (fenced blocks and inline spans), where links are links."""
    text = re.sub(r"^```.*?^```", "", text, flags=re.S | re.M)
    return re.sub(r"`[^`\n]*`", "", text)


def links(rel):
    """(label, target page relative to the wiki) for every link on a page."""
    out = []
    for label, href in LINK_RE.findall(prose(read(rel))):
        path = href.partition("#")[0]
        target = os.path.normpath(os.path.join(os.path.dirname(rel), path))
        out.append((label, target))
    return out


def graph():
    return {p: [t for _, t in links(p)] for p in my_pages()}


def reachable(g, start):
    seen, todo = {start}, deque([start])
    while todo:
        for t in g.get(todo.popleft(), []):
            if t not in seen:
                seen.add(t)
                todo.append(t)
    return seen


def section(text, heading):
    m = re.search(r"^## " + re.escape(heading) + r"\n(.*?)(?=^## |^---|\Z)", text, re.S | re.M)
    return m.group(1) if m else ""


def details_on(rel, data):
    """The details a page says its wardrobe has, read from its sentences."""
    found = {}
    body = section(read(rel), "What is in here")
    for key, values in data["details"].items():
        said = [v for v, sentence in values.items() if sentence in body]
        found[key] = said
    return found


def number_of(rel):
    m = re.match(r"wardrobes/(\d+)\.md$", rel.replace(os.sep, "/"))
    return int(m.group(1)) if m else None


class Data:
    data = json.load(open(os.path.join(HERE, "wardrobes.json"), encoding="utf-8"))


class Links(unittest.TestCase, Data):
    def test_every_link_lands_on_a_page(self):
        for page in my_pages():
            for label, target in links(page):
                self.assertTrue(target.endswith(".md"), (page, label, target))
                self.assertTrue(os.path.isfile(os.path.join(HERE, target)),
                                "{}: [{}] leads to {}, which isn't there".format(page, label, target))

    def test_no_link_goes_outside_the_wiki(self):
        for page in my_pages():
            for _, target in links(page):
                self.assertFalse(target.startswith(".."), (page, target))

    def test_every_page_is_reachable_from_the_start(self):
        self.assertEqual(set(my_pages()) - reachable(graph(), START), set())

    def test_there_is_a_way_out_and_it_can_be_reached_from_everywhere(self):
        g = graph()
        endings = {p for p in my_pages() if "**The End.**" in read(p)}
        self.assertEqual(endings, {"bedroom.md"})
        for page in my_pages():
            self.assertTrue(reachable(g, page) & endings, page + " is a wardrobe you can never leave")

    def test_the_almost_bedroom_is_not_an_ending(self):
        self.assertNotIn("The End", read("almost-bedroom.md"))
        self.assertEqual([t for _, t in links("almost-bedroom.md")], [os.path.join("wardrobes", "08.md")])

    def test_no_raw_html(self):
        for page in my_pages():
            text = prose(read(page))
            self.assertIsNone(re.search(r"</?[a-zA-Z][^>\n]*>|<!--|&[a-z]+;", text), page)


class Wardrobes(unittest.TestCase, Data):
    def wardrobe_pages(self):
        return [p for p in my_pages() if number_of(p) is not None]

    def test_one_page_for_every_wardrobe(self):
        self.assertEqual(sorted(number_of(p) for p in self.wardrobe_pages()),
                         sorted(int(k) for k in self.data["wardrobes"]))

    def test_each_page_says_exactly_one_of_each_detail_and_the_right_one(self):
        for page in self.wardrobe_pages() + [START]:
            said = details_on(page, self.data)
            for key, values in said.items():
                self.assertEqual(len(values), 1, (page, key, values))
            if page != START:
                want = self.data["wardrobes"][str(number_of(page))]["details"]
                self.assertEqual({k: v[0] for k, v in said.items()}, want, page)

    def test_no_two_wardrobes_are_identical(self):
        seen = [tuple(sorted(w["details"].items())) for w in self.data["wardrobes"].values()]
        self.assertEqual(len(seen), len(set(seen)))

    def test_every_door_differs_by_exactly_one_detail(self):
        for page in self.wardrobe_pages() + [START]:
            here = {k: v[0] for k, v in details_on(page, self.data).items()}
            for label, target in links(page):
                if number_of(target) is None:
                    continue
                there = {k: v[0] for k, v in details_on(target, self.data).items()}
                diff = [k for k in here if here[k] != there[k]]
                self.assertEqual(len(diff), 1, "{} -> {} ({}) differs in {}".format(page, target, label, diff))

    def test_the_data_agrees(self):
        ws = self.data["wardrobes"]
        for d in self.data["doors"]:
            a, b = (ws[str(x)]["details"] for x in d["between"])
            self.assertEqual(sum(a[k] != b[k] for k in a), 1, d)

    def test_the_start_is_home(self):
        home = os.path.join("wardrobes", "{:02d}.md".format(self.data["home"]))
        self.assertEqual(details_on(START, self.data), details_on(home, self.data))
        self.assertEqual(section(read(START), "The doors at the back"),
                         section(read(home), "The doors at the back").replace("](./", "](wardrobes/"))

    def test_front_doors(self):
        g = graph()
        for page in self.wardrobe_pages():
            front = section(read(page), "The front door")
            w = self.data["wardrobes"][str(number_of(page))]
            if w["front"]:
                self.assertIn(w["front"] + ".md", front)
            else:
                self.assertIn("no handle", front)
                self.assertNotIn("](", front)
        self.assertIn("bedroom.md", g[os.path.join("wardrobes", "{:02d}.md".format(self.data["home"]))])
        self.assertNotIn("](", section(read(START), "The front door"))  # the cat

    def test_one_way_doors_have_no_handle_on_the_far_side(self):
        g = graph()
        one_way = [d for d in self.data["doors"] if d.get("one_way")]
        self.assertGreaterEqual(len(one_way), 1)
        for d in one_way:
            a, b = ("wardrobes/{:02d}.md".format(x).replace("/", os.sep) for x in d["between"])
            self.assertIn(b, g[a])
            self.assertNotIn(a, g[b])
            self.assertIn(d["door"] + ", but it has no handle on this side", read(b))

    def test_there_are_loops(self):
        self.assertTrue(build_wiki.squares(self.data))

    def test_generated_pages_are_up_to_date(self):
        for rel, text in build_wiki.pages(self.data).items():
            self.assertEqual(read(rel), text, rel + " is stale: run python3 build_wiki.py")


class Pressed(unittest.TestCase):
    """The README Press, run on a copy of the wiki in a throwaway site folder."""

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="wardrobe-press-")
        self.site = os.path.join(self.tmp, "site")
        self.wiki = os.path.join(self.site, "projects", "wardrobe-wiki")
        shutil.copytree(HERE, self.wiki, ignore=shutil.ignore_patterns("RIVAL", "__pycache__"))
        with open(os.path.join(self.site, "index.html"), "w") as f:
            f.write('<a href="projects/wardrobe-wiki/README.md">wardrobes</a>\n')
        with contextlib.redirect_stdout(io.StringIO()):
            readme_press.press(self.site)

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def test_every_page_is_pressed(self):
        for page in my_pages():
            self.assertTrue(os.path.isfile(os.path.join(self.wiki, page[:-3] + ".html")), page)

    def test_every_pressed_link_works(self):
        for page in my_pages():
            path = os.path.join(self.wiki, page[:-3] + ".html")
            with open(path, encoding="utf-8") as f:
                html = f.read()
            hrefs = re.findall(r'href="([^"]+)"', html)
            body = html.split('<article class="plaque">')[1].split("</article>")[0]
            self.assertNotIn(".md\"", body, page)
            for href in hrefs:
                if href.startswith(("http", "#", "RIVAL/")):
                    continue  # the rival's pages are the rival's business (its own test presses them)
                target = os.path.normpath(os.path.join(os.path.dirname(path), href.partition("#")[0]))
                self.assertTrue(os.path.exists(target), "{}: {}".format(page, href))
            self.assertIn("../../index.html" if os.sep not in page else "../../../index.html", hrefs)

    def test_the_museum_links_to_the_pressed_start(self):
        with open(os.path.join(self.site, "index.html")) as f:
            self.assertIn("projects/wardrobe-wiki/README.html", f.read())


if __name__ == "__main__":
    unittest.main()

"""python3 -m unittest discover -s projects/biscuit-parade"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import uuid
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import twee  # noqa: E402

# The museum's usual residents. Tonight's parade is all new faces, so none of these may turn up,
# in any case, as a whole word (a "wickerwork" float would be fine; a crumb called Wick would not).
RESIDENTS = ["moth", "moths", "Wick", "Dusty", "Flutter", "Sir Bartholomew", "Bartholomew", "Wigglesworth",
             "Gerald", "Bloop", "Mayor Mittens", "Mittens", "Mom", "Atlas", "Luna"]
WALK = "1,0,0,1,0,0,2,0"  # under the liner, the Departed, on foot, Pip, the rim, the cupboard, Not Last


def read(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        return f.read()


def residents_in(text):
    return [r for r in RESIDENTS if re.search(rf"\b{re.escape(r)}\b", text, re.IGNORECASE)]


class StoryData(HTMLParser):
    def __init__(self):
        super().__init__()
        self.story, self.passages, self.current = None, {}, None

    def handle_starttag(self, tag, attrs):
        if tag == "tw-storydata":
            self.story = dict(attrs)
        elif tag == "tw-passagedata":
            self.current = dict(attrs)
            self.current["text"] = ""

    def handle_data(self, data):
        if self.current is not None:
            self.current["text"] += data

    def handle_endtag(self, tag):
        if tag == "tw-passagedata":
            self.passages[self.current["name"]] = self.current
            self.current = None


class TestParade(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.story = twee.parse(read("story.twee"))
        cls.passages = {p["name"]: p for p in cls.story["passages"]}

    def test_every_link_goes_somewhere(self):
        for p in self.story["passages"]:
            for label, target in twee.links(p["text"]):
                self.assertIn(target, self.passages, f"{p['name']}: [[{label}]] leads nowhere")

    def test_every_passage_is_reachable_from_the_start(self):
        start = self.story["data"]["start"]
        seen, todo = {start}, [start]
        while todo:
            for _, target in twee.links(self.passages[todo.pop()]["text"]):
                if target not in seen:
                    seen.add(target)
                    todo.append(target)
        self.assertEqual(seen, set(self.passages))

    def test_there_are_endings_and_they_end(self):
        endings = [p for p in self.story["passages"] if "ending" in p["tags"]]
        self.assertGreaterEqual(len(endings), 1)
        for p in endings:
            self.assertEqual(twee.links(p["text"]), [], p["name"])
            self.assertIn("THE END.", p["text"])
        # and every passage that is not an ending has a way on
        for p in self.story["passages"]:
            if "ending" not in p["tags"]:
                self.assertTrue(twee.links(p["text"]), f"{p['name']} is a dead end without a tag")

    def test_all_three_link_shapes_are_understood(self):
        self.assertEqual(twee.split_link("Accept the parade->Muster"), ("Accept the parade", "Muster"))
        self.assertEqual(twee.split_link("Muster<-Climb out"), ("Climb out", "Muster"))
        self.assertEqual(twee.split_link("Wave|The Rim"), ("Wave", "The Rim"))
        self.assertEqual(twee.split_link("The Rim"), ("The Rim", "The Rim"))
        self.assertEqual(twee.split_link("a->b->c"), ("a->b", "c"))
        used = read("story.twee")
        self.assertIn("->", used)
        self.assertRegex(used, r"\[\[[^\]]*<-[^\]]*\]\]")

    def test_the_ifid_is_a_uuid_v4(self):
        ifid = self.story["data"]["ifid"]
        u = uuid.UUID(ifid)
        self.assertEqual(u.version, 4)
        self.assertEqual(u.variant, uuid.RFC_4122)
        self.assertEqual(ifid, ifid.upper(), "Twine writes IFIDs in capitals")

    def test_the_page_is_what_the_source_compiles_to(self):
        page = read("parade.html")
        self.assertEqual(twee.build(read("story.twee")), page, "run: python3 projects/biscuit-parade/twee.py")
        self.assertEqual(twee.build(read("story.twee")), twee.build(read("story.twee")))

    def test_the_page_holds_the_story_as_twine_keeps_it(self):
        sd = StoryData()
        sd.feed(read("parade.html"))
        self.assertEqual(sd.story["name"], self.story["title"])
        self.assertEqual(sd.story["ifid"], self.story["data"]["ifid"])
        self.assertIn("hidden", sd.story)
        self.assertEqual(set(sd.passages), set(self.passages))
        for name, p in self.passages.items():
            self.assertEqual(sd.passages[name]["text"], p["text"], name)
            self.assertEqual(sd.passages[name]["tags"], " ".join(p["tags"]))
        start = [p for p in sd.passages.values() if p["pid"] == sd.story["startnode"]]
        self.assertEqual(start[0]["name"], self.story["data"]["start"])

    def test_no_resident_turns_up(self):
        for r in ("Wick", "a moth", "MITTENS", "Sir Bartholomew"):  # the check itself can see them
            self.assertTrue(residents_in(f"and then {r} arrived"), r)
        self.assertEqual(residents_in("wickerwork, a mother, a dusting of sugar, moments"), [])
        for name in os.listdir(HERE):
            if name.endswith((".twee", ".html", ".js", ".css", ".py")) and name != "test_parade.py":
                self.assertEqual(residents_in(read(name)), [], f"a resident wandered into {name}")

    def test_the_terminal_walk_reaches_an_ending(self):
        out = subprocess.run([sys.executable, os.path.join(HERE, "play.py"), "--walk", WALK],
                             capture_output=True, text=True, check=True).stdout
        self.assertIn("~~ Not Last ~~", out)
        self.assertIn("Now I suppose I'm the first.", " ".join(out.split()))
        self.assertIn("(The tin is quiet now.)", out)
        self.assertNotIn("[[", out)
        self.assertNotIn("''", out)

    def test_the_page_plays_in_a_headless_browser(self):
        chromium = next(filter(None, map(shutil.which, ("chromium", "chromium-browser", "google-chrome"))), None)
        if not chromium:
            self.skipTest("no chromium here")
        url = "file://" + os.path.join(HERE, "parade.html")
        os.makedirs(os.path.join(HERE, "work"), exist_ok=True)  # gitignored; chromium keeps its profile here
        profile = tempfile.mkdtemp(dir=os.path.join(HERE, "work"))
        self.addCleanup(shutil.rmtree, profile, True)

        def dom(walk):
            return subprocess.run([chromium, "--headless", "--mute-audio", "--disable-gpu", "--no-first-run",
                                   "--no-default-browser-check", f"--user-data-dir={profile}", "--virtual-time-budget=2000",
                                   "--dump-dom", f"{url}#walk={walk}"],
                                  capture_output=True, text=True, timeout=60).stdout
        end = dom(WALK)
        self.assertIn("<h2>Not Last</h2>", end)
        self.assertIn('class="passage ending"', end)
        self.assertIn("<strong>THE END.</strong>", end)
        backed = dom(WALK + ",b")
        self.assertIn("<h2>The Cupboard</h2>", backed)
        self.assertIn('<button type="button" class="link">Welcome them</button>', backed)
        start = dom("")
        self.assertIn("<h2>The Tin</h2>", start)
        self.assertRegex(start, r'id="back" disabled')


if __name__ == "__main__":
    unittest.main()

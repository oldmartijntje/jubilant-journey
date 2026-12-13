"""Tests for The Guest Book, Read by the Guests (Gallery CCXXVI).

python3 -m unittest discover -s projects/guestbook-robots

Standard library only. xmllint and xsltproc are used when they are installed (CI
installs them), and the tests that need them say so and skip when they are not.
"""
import os
import re
import shutil
import subprocess
import sys
import unittest
import xml.etree.ElementTree as ET
from datetime import datetime
from urllib import robotparser

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import crawl  # noqa: E402

NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
SITE = "https://museum.example"
STORY_FILES = ("robots.txt", "sitemap.xml", "guestbook.xsl", "reading.html", "crawl.py", "sitemap.xsd")


def read(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        return f.read()


def rules():
    rp = robotparser.RobotFileParser(SITE + "/robots.txt")
    rp.parse(read("robots.txt").splitlines())
    return rp


class Rfc9309:
    """A second reader of robots.txt, the way RFC 9309 (and Google) reads it: a crawler obeys
    the one group whose user-agent matches its product token exactly (case aside), or "*",
    and the longest matching path wins, Allow winning a tie. robotparser instead takes the
    first rule that matches; the rules on the lectern are written so that the two agree."""

    def __init__(self, text):
        self.groups = []           # [(agents, [(allow, path)], crawl_delay)]
        agents, ruleset, in_rules = [], [], False
        for raw in text.splitlines():
            line = raw.split("#", 1)[0].strip()
            if not line or ":" not in line:
                continue
            key, value = (s.strip() for s in line.split(":", 1))
            key = key.lower()
            if key == "user-agent":
                if in_rules:
                    self.groups.append((agents, ruleset))
                    agents, ruleset, in_rules = [], [], False
                agents.append(value.lower())
            elif key in ("allow", "disallow"):
                in_rules = True
                if value:
                    ruleset.append((key == "allow", value))
            elif key == "crawl-delay":
                in_rules = True
        if agents:
            self.groups.append((agents, ruleset))

    def can_fetch(self, agent, url):
        path = url[len(SITE):] if url.startswith(SITE) else url
        mine = [r for a, r in self.groups if agent.lower() in a] or [r for a, r in self.groups if "*" in a]
        best = None
        for allow, rule in (mine[0] if mine else []):
            if path.startswith(rule):
                key = (len(rule), allow)
                if best is None or key > best:
                    best = key
        return True if best is None else best[1]


class TheRulesOnTheLectern(unittest.TestCase):
    def setUp(self):
        self.rp = rules()

    def can(self, agent, path):
        return self.rp.can_fetch(agent, SITE + path)

    def test_everybody_may_read_the_book_but_not_the_building(self):
        self.assertTrue(self.can("a-visiting-crawler", "/guestbook/"))
        self.assertTrue(self.can("a-visiting-crawler", "/guestbook/page/1/"))
        self.assertFalse(self.can("a-visiting-crawler", "/gift-shop/"))
        self.assertFalse(self.can("a-visiting-crawler", "/"))
        self.assertFalse(self.can("a-visiting-crawler", "/guestbook/wet-ink/"))
        self.assertFalse(self.can("a-visiting-crawler", "/guestbook/torn-out/page-11/"))
        self.assertEqual(self.rp.crawl_delay("a-visiting-crawler"), 2)

    def test_bloop_reads_his_review_but_keeps_away_from_the_pen_pot(self):
        self.assertTrue(self.can("Bloop", "/guestbook/page/1/"))
        self.assertFalse(self.can("Bloop", "/guestbook/lectern/pen/"))
        self.assertTrue(self.can("a-visiting-crawler", "/guestbook/lectern/pen/"), "only Bloop is kept from the pen")
        self.assertEqual(self.rp.crawl_delay("Bloop"), 1)

    def test_excuse_o_matic_was_never_here(self):
        for path in ("/", "/guestbook/", "/guestbook/page/5/", "/guestbook/wet-ink/"):
            self.assertFalse(self.can("excuse-o-matic", path), path)

    def test_the_keeper_may_not_read_his_own_entry_but_the_other_moths_may(self):
        self.assertFalse(self.can("SirBartholomewWigglesworthIII", "/guestbook/page/9/"))
        self.assertTrue(self.can("SirBartholomewWigglesworthIII", "/guestbook/page/8/"))
        for moth in ("Dusty", "Flutter"):
            self.assertTrue(self.can(moth, "/guestbook/page/9/"), moth)

    def test_gerald_and_slurp_are_turned_away_at_the_door(self):
        for agent in ("Gerald", "Slurp"):
            self.assertFalse(self.can(agent, "/guestbook/"), agent)

    def test_the_night_guard_reads_the_wet_ink_and_not_the_torn_out_pages(self):
        self.assertTrue(self.can("NightGuard", "/guestbook/wet-ink/"))
        self.assertTrue(self.can("NightGuard", "/boiler-room/"))
        self.assertFalse(self.can("NightGuard", "/guestbook/torn-out/"))
        self.assertEqual(self.rp.crawl_delay("NightGuard"), 3600)

    def test_the_pigeon_comes_with_the_archivist_and_commit_haiku_counts_syllables(self):
        self.assertTrue(self.can("pigeon", "/guestbook/page/7/"))
        self.assertEqual(self.rp.crawl_delay("pigeon"), self.rp.crawl_delay("rune-push-archivist"))
        self.assertEqual(self.rp.crawl_delay("commit-haiku"), 5 + 7 + 5)
        self.assertEqual(self.rp.crawl_delay("repo-weather"), 45)

    def test_nobody_reads_the_torn_out_pages(self):
        _, cast = crawl.read_rules()
        for agent in cast + ["a-visiting-crawler"]:
            self.assertFalse(self.can(agent, "/guestbook/torn-out/"), agent)

    def test_the_sitemap_line(self):
        self.assertEqual(self.rp.site_maps(), [SITE + "/sitemap.xml"])

    def test_robotparser_and_rfc_9309_agree_on_every_question(self):
        rfc = Rfc9309(read("robots.txt"))
        _, cast = crawl.read_rules()
        paths = [p["loc"][len(SITE):] for p in crawl.read_night()] + [
            "/", "/guestbook", "/guestbook/torn-out/", "/guestbook/torn-out/page-11/", "/guestbook/wet-ink/",
            "/guestbook/lectern/pen/", "/guestbook/page/9/", "/gift-shop/", "/boiler-room/"]
        asked = 0
        for agent in cast + ["a-visiting-crawler"]:
            for path in paths:
                self.assertEqual(self.can(agent, path), rfc.can_fetch(agent, SITE + path), (agent, path))
                asked += 1
        self.assertGreater(asked, 200)

    def test_no_agent_name_hides_inside_another(self):
        # robotparser matches a group by substring, RFC 9309 by the whole token: the cast keeps them the same.
        _, cast = crawl.read_rules()
        for a in cast:
            for b in cast:
                if a != b:
                    self.assertNotIn(a.lower(), b.lower(), (a, b))
            self.assertRegex(a, r"^[A-Za-z_-]+$", "RFC 9309 product tokens are letters, _ and -")

    def test_every_line_is_under_73_columns_for_sigh_lint(self):
        for n, line in enumerate(read("robots.txt").splitlines(), 1):
            self.assertLessEqual(len(line), 72, "line %d" % n)

    def test_the_chapters_are_in_order(self):
        numerals = re.findall(r"^# ([IVX]+)\. ", read("robots.txt"), re.M)
        self.assertEqual(numerals, "I II III IV V VI VII VIII IX X XI XII".split())


class TheNight(unittest.TestCase):
    def setUp(self):
        self.root = ET.parse(os.path.join(HERE, "sitemap.xml")).getroot()
        self.pages = crawl.read_night()

    def test_it_is_a_sitemaps_org_urlset(self):
        self.assertEqual(self.root.tag, NS + "urlset")
        for url in self.root:
            self.assertEqual(url.tag, NS + "url")
            self.assertEqual([c.tag for c in url], [NS + t for t in ("loc", "lastmod", "changefreq", "priority")])

    def test_every_loc_is_on_museum_example_and_only_once(self):
        locs = [p["loc"] for p in self.pages]
        self.assertEqual(len(locs), len(set(locs)))
        for loc in locs:
            self.assertRegex(loc, r"^https://museum\.example/[a-z0-9/-]*$")
            self.assertLessEqual(len(loc), 2048)

    def test_dates_are_w3c_datetimes(self):
        for p in self.pages:
            self.assertRegex(p["lastmod"], r"^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$")
            datetime.fromisoformat(p["lastmod"].replace("Z", "+00:00"))

    def test_priorities_and_changefreqs_are_legal_and_every_character_appears(self):
        legal = ["always", "hourly", "daily", "weekly", "monthly", "yearly", "never"]
        for p in self.pages:
            self.assertRegex(p["priority"], r"^(0\.\d|1\.0)$")
            self.assertTrue(0.0 <= float(p["priority"]) <= 1.0)
            self.assertIn(p["changefreq"], legal)
        self.assertEqual(sorted({p["changefreq"] for p in self.pages}), sorted(legal))

    def test_the_story_reads_in_order(self):
        times = [datetime.fromisoformat(p["lastmod"]) for p in self.pages]
        self.assertEqual(times, sorted(times))
        self.assertEqual(len(set(times)), len(times), "one thing at a time")
        self.assertEqual(self.pages[0]["loc"], SITE + "/guestbook/")
        self.assertTrue(self.pages[0]["story"].startswith("The museum closes."))
        self.assertEqual(self.pages[-1]["loc"], SITE + "/guestbook/page/6/")
        self.assertIn('"All quiet. One new entry."', self.pages[-1]["story"])
        self.assertTrue(self.pages[-1]["story"].endswith("says he wasn't asleep."))
        # midnight in Belgium comes after 22:40 in London and before 00:30
        belgium = next(p for p in self.pages if p["lastmod"].endswith("+01:00"))
        self.assertEqual(belgium["loc"], SITE + "/guestbook/page/5/")
        self.assertEqual(belgium["changefreq"], "never")

    def test_every_page_has_its_story_and_somebody_who_may_read_it(self):
        rp, cast = crawl.read_rules()
        for p in self.pages:
            self.assertGreater(len(p["story"]), 100, p["loc"])
            allowed, _ = crawl.readers(rp, cast, p["loc"])
            self.assertTrue(allowed, p["loc"])
        wet = next(p for p in self.pages if p["loc"].endswith("/wet-ink/"))
        self.assertEqual(crawl.readers(rp, cast, wet["loc"])[0], ["NightGuard"])
        self.assertIn('"I was here."', wet["story"])

    def test_the_keeper_turned_his_own_page_down(self):
        nine = next(p for p in self.pages if p["loc"].endswith("/page/9/"))
        self.assertEqual(nine["priority"], "0.1")
        self.assertEqual(min(float(p["priority"]) for p in self.pages), 0.1)

    def test_no_comment_says_double_hyphen_and_no_url_lacks_a_comment(self):
        # XML forbids "--" in a comment; ElementTree would have refused already, this is belt and braces
        for m in re.finditer(r"<!--(.*?)-->", read("sitemap.xml"), re.S):
            self.assertNotIn("--", m.group(1))
        self.assertEqual(read("sitemap.xml").count("<url>"), len([p for p in self.pages if p["story"]]))


class ExactlyOneSoupJoke(unittest.TestCase):
    """Mayor Mittens banned soup once. There is exactly one joke about it, and it is in robots.txt."""

    def test_soup_is_mentioned_exactly_once(self):
        mentions = [(name, line) for name in STORY_FILES for line in read(name).splitlines() if "soup" in line.lower()]
        self.assertEqual(len(mentions), 1, mentions)
        name, line = mentions[0]
        self.assertEqual(name, "robots.txt")
        self.assertIn("Mayor Mittens has banned soup", line)

    def test_and_it_is_the_slurp_joke(self):
        text = read("robots.txt")
        group = text[text.index("# XI. SLURP"):text.index("# XII.")]
        self.assertIn("soup", group)
        self.assertIn("User-agent: Slurp\nDisallow: /\n", group)
        self.assertFalse(rules().can_fetch("Slurp", SITE + "/guestbook/"))

    def test_no_soup_by_any_other_name(self):
        others = re.compile(r"broth|bisque|chowder|consomm|gazpacho|minestrone|bouillon|ladle|potage|vichyssoise", re.I)
        for name in STORY_FILES:
            self.assertIsNone(others.search(read(name)), name)
        slurps = [(n, l) for n in STORY_FILES for l in read(n).splitlines() if "slurp" in l.lower()]
        self.assertTrue(all(n == "robots.txt" for n, _ in slurps), slurps)


class OnlyTheFictionalDomain(unittest.TestCase):
    def test_every_absolute_url_is_museum_example_or_a_namespace(self):
        allowed = ("https://museum.example/", "http://www.sitemaps.org/schemas/sitemap/0.9",
                   "http://www.w3.org/1999/XSL/Transform", "http://www.w3.org/2001/XMLSchema")
        for name in STORY_FILES + ("README.md",):
            for url in re.findall(r"https?://[^\s\"'<>)]+", read(name).replace("\\.", ".")):
                self.assertTrue(url.startswith(allowed) or url == "https://museum.example", (name, url))

    def test_nobody_says_where_the_museum_is_hosted(self):
        for name in STORY_FILES + ("README.md",):
            self.assertNotRegex(read(name).lower(), r"github|gitlab|\.io\b", name)


class TheReadingAndTheTools(unittest.TestCase):
    def test_the_crawler_reads_the_night_aloud(self):
        out = crawl.tell()
        text = "\n".join(out)
        self.assertEqual(out[0], "THE GUEST BOOK, READ BY THE GUESTS")
        self.assertIn("00:00 (UTC+01:00)  Page 5, /guestbook/page/5/", text)
        self.assertIn("05:55  The last page (wet ink), /guestbook/wet-ink/\n       readers: only NightGuard.", text)
        self.assertIn("readers: everybody but excuse-o-matic,\n       SirBartholomewWigglesworthIII, Gerald, Slurp.", text)
        self.assertTrue(out[-1].startswith("12 pages, in order. Sitemap: https://museum.example/sitemap.xml"))
        self.assertTrue(all(len(line) <= 80 for line in out))
        self.assertNotIn("soup", text.lower())

    def test_the_stylesheet_is_asked_for_and_is_well_formed(self):
        self.assertIn('<?xml-stylesheet type="text/xsl" href="guestbook.xsl"?>', read("sitemap.xml"))
        ET.parse(os.path.join(HERE, "guestbook.xsl"))
        ET.parse(os.path.join(HERE, "sitemap.xsd"))

    @unittest.skipUnless(shutil.which("xsltproc"), "xsltproc is not installed (CI has it)")
    def test_reading_html_is_what_xsltproc_makes_of_the_sitemap(self):
        made = subprocess.run(["xsltproc", "guestbook.xsl", "sitemap.xml"], cwd=HERE,
                              capture_output=True, text=True, check=True).stdout
        self.assertEqual(made, read("reading.html"), "run: xsltproc -o reading.html guestbook.xsl sitemap.xml")
        for p in crawl.read_night():
            self.assertIn(p["story"], made.replace("&quot;", '"'))

    @unittest.skipUnless(shutil.which("xmllint"), "xmllint is not installed (CI has it)")
    def test_the_sitemap_validates_against_the_little_schema_and_a_bad_one_does_not(self):
        ok = subprocess.run(["xmllint", "--noout", "--schema", "sitemap.xsd", "sitemap.xml"], cwd=HERE,
                            capture_output=True, text=True)
        self.assertEqual(ok.returncode, 0, ok.stderr)
        bad = read("sitemap.xml").replace("<priority>0.9</priority>", "<priority>1.5</priority>", 1) \
                                 .replace("<changefreq>never</changefreq>", "<changefreq>sometimes</changefreq>", 1)
        res = subprocess.run(["xmllint", "--noout", "--schema", os.path.join(HERE, "sitemap.xsd"), "-"],
                             input=bad, capture_output=True, text=True)
        self.assertNotEqual(res.returncode, 0)
        self.assertIn("priority", res.stderr)
        self.assertIn("changefreq", res.stderr)


if __name__ == "__main__":
    unittest.main()

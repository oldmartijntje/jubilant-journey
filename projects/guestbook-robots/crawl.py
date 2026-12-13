#!/usr/bin/env python3
"""The Guest Book, read by the guests: the night, read aloud by a well-mannered crawler.

python3 projects/guestbook-robots/crawl.py

It reads robots.txt with urllib.robotparser, as any polite robot would, then walks
sitemap.xml in order and, for every page, says who may read it and what happened
to it tonight. It fetches nothing: museum.example is a reserved, fictional domain,
and the Guest Book lives only in these two files. Crawl-delays are observed in
spirit (the night guard's is an hour). Standard library only.
By Sir Bartholomew Wigglesworth III, Keeper of the Book.
"""
import os
import textwrap
import xml.etree.ElementTree as ET
from datetime import datetime
from urllib import robotparser

HERE = os.path.dirname(os.path.abspath(__file__))
NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
SITE = "https://museum.example"
WIDTH = 72


def read_rules(path=os.path.join(HERE, "robots.txt")):
    """The rules on the lectern, and the cast: every User-agent named in them, in order."""
    with open(path, encoding="utf-8") as f:
        lines = f.read().splitlines()
    rp = robotparser.RobotFileParser(SITE + "/robots.txt")
    rp.parse(lines)
    cast = []
    for line in lines:
        key, _, value = line.split("#", 1)[0].partition(":")
        if key.strip().lower() == "user-agent" and value.strip() != "*" and value.strip() not in cast:
            cast.append(value.strip())
    return rp, cast


def read_night(path=os.path.join(HERE, "sitemap.xml")):
    """The pages of sitemap.xml in order: dicts of loc, lastmod, changefreq, priority and story."""
    parser = ET.XMLParser(target=ET.TreeBuilder(insert_comments=True))
    root = ET.parse(path, parser).getroot()
    pages = []
    for url in root.iter(NS + "url"):
        story = " ".join(" ".join(c.text.split()) for c in url if c.tag is ET.Comment)
        pages.append({
            "loc": url.findtext(NS + "loc"),
            "lastmod": url.findtext(NS + "lastmod"),
            "changefreq": url.findtext(NS + "changefreq"),
            "priority": url.findtext(NS + "priority"),
            "story": story,
        })
    return pages


def readers(rp, cast, loc):
    """Who may read this page: (allowed, kept out), both in the order of the rules."""
    allowed = [g for g in cast if rp.can_fetch(g, loc)]
    return allowed, [g for g in cast if g not in allowed]


def who(allowed, kept_out):
    if not allowed:
        return "nobody"
    if not kept_out:
        return "everybody"
    if len(allowed) > len(kept_out):
        return "everybody but " + ", ".join(kept_out)
    return "only " + ", ".join(allowed)


def name(loc):
    path = loc[len(SITE):]
    if path == "/guestbook/":
        return "The cover"
    if path == "/guestbook/wet-ink/":
        return "The last page (wet ink)"
    return "Page " + path.rstrip("/").rsplit("/", 1)[-1]


def clock(lastmod):
    t = datetime.fromisoformat(lastmod)
    off = t.strftime("%z")
    return t.strftime("%H:%M") + ("" if off == "+0000" else " (UTC" + off[:3] + ":" + off[3:] + ")")


def tell(rp=None, cast=None, pages=None):
    if rp is None:
        rp, cast = read_rules()
    if pages is None:
        pages = read_night()
    out = ["THE GUEST BOOK, READ BY THE GUESTS",
           "The night of 12 December 2026, read aloud by a polite crawler.",
           "",
           "The rules on the lectern (robots.txt) name %d guests. Crawl-delays," % len(cast),
           "observed in spirit:"]
    delays = ["%s %ss" % (g, rp.crawl_delay(g)) for g in cast if rp.crawl_delay(g)]
    out += textwrap.wrap(", ".join(delays) + ".", WIDTH, initial_indent="  ", subsequent_indent="  ")
    out.append("")
    for p in pages:
        allowed, kept_out = readers(rp, cast, p["loc"])
        out.append("%s  %s, %s" % (clock(p["lastmod"]), name(p["loc"]), p["loc"][len(SITE):]))
        out += textwrap.wrap("readers: %s." % who(allowed, kept_out), WIDTH,
                             initial_indent="       ", subsequent_indent="       ")
        out += textwrap.wrap(p["story"], WIDTH, initial_indent="       ", subsequent_indent="       ")
        out.append("       (character: %s; ink: %s)" % (p["changefreq"], p["priority"]))
        out.append("")
    out.append("%d pages, in order. Sitemap: %s" % (len(pages), ", ".join(rp.site_maps() or [])))
    return out


if __name__ == "__main__":
    print("\n".join(tell()))

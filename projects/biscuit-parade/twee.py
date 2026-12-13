#!/usr/bin/env python3
"""Twee 3 in, a published Twine 2 story out. Standard library only.

    python3 twee.py            ->  compiles story.twee into parade.html
    python3 twee.py --check    ->  exits 1 if parade.html is not what story.twee compiles to

parade.html holds the story as Twine 2 keeps it, a <tw-storydata> full of <tw-passagedata>,
so Twine 2 can import it (Library > Import). It also carries its own tiny story format,
Tin Lid 1.0.0, a few dozen lines of plain JavaScript that play the <tw-storydata> in place.
"""
import html
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(HERE, "story.twee")
OUTPUT = os.path.join(HERE, "parade.html")
PLAYER = os.path.join(HERE, "tin-lid.js")
STYLE = os.path.join(HERE, "tin-lid.css")

HEADER = re.compile(r"^::\s*(?P<name>(?:\\.|[^\\\[\{])+?)\s*(?:\[(?P<tags>[^\]]*)\])?\s*(?P<meta>\{.*\})?\s*$")
LINK = re.compile(r"\[\[(.*?)\]\]")


def unescape_name(name):
    return re.sub(r"\\(.)", r"\1", name)


def parse(text):
    """Twee 3 source -> {"title", "data", "passages": [{"name", "tags", "meta", "text"}]}."""
    passages, current = [], None
    for line in text.replace("\r\n", "\n").split("\n"):
        m = HEADER.match(line) if line.startswith("::") else None
        if m:
            current = {"name": unescape_name(m["name"]), "tags": (m["tags"] or "").split(),
                       "meta": json.loads(m["meta"]) if m["meta"] else {}, "lines": []}
            passages.append(current)
        elif current is not None:
            current["lines"].append(line)
    for p in passages:
        p["text"] = "\n".join(p.pop("lines")).strip("\n")
    special = {p["name"]: p for p in passages if p["name"] in ("StoryTitle", "StoryData")}
    names = [p["name"] for p in passages]
    dupes = sorted({n for n in names if names.count(n) > 1})
    if dupes:
        raise ValueError(f"passages named twice: {dupes}")
    return {"title": special["StoryTitle"]["text"].strip(),
            "data": json.loads(special["StoryData"]["text"]),
            "passages": [p for p in passages if p["name"] not in special]}


def split_link(inner):
    """The inside of [[...]] -> (label, target). Same rules as tin-lid.js: the last ->,
    else the first <-, else the first |, else the label is the target."""
    if "->" in inner:
        i = inner.rindex("->")
        return inner[:i], inner[i + 2:]
    if "<-" in inner:
        i = inner.index("<-")
        return inner[i + 2:], inner[:i]
    if "|" in inner:
        i = inner.index("|")
        return inner[:i], inner[i + 1:]
    return inner, inner


def links(text):
    return [split_link(m) for m in LINK.findall(text)]


def plain(text):
    """Passage text with the markup taken off (links become their labels), for terminals."""
    text = LINK.sub(lambda m: split_link(m[1])[0], text)
    return text.replace("''", "").replace("//", "")


def esc(s):
    return html.escape(s, quote=True)


def storydata(story):
    data = story["data"]
    start = data["start"]
    pid = {p["name"]: i for i, p in enumerate(story["passages"], 1)}
    out = [f'<tw-storydata name="{esc(story["title"])}" startnode="{pid[start]}" creator="twee.py"'
           f' creator-version="1.0.0" format="{esc(data["format"])}" format-version="{esc(data["format-version"])}"'
           f' ifid="{esc(data["ifid"])}" options="" tags="" zoom="{data.get("zoom", 1)}" hidden>'
           '<style role="stylesheet" id="twine-user-stylesheet" type="text/twine-css"></style>'
           '<script role="script" id="twine-user-script" type="text/twine-javascript"></script>']
    for i, p in enumerate(story["passages"], 1):
        pos = p["meta"].get("position") or f"{100 + (i - 1) % 5 * 175},{100 + (i - 1) // 5 * 175}"
        size = p["meta"].get("size", "100,100")
        out.append(f'<tw-passagedata pid="{i}" name="{esc(p["name"])}" tags="{esc(" ".join(p["tags"]))}"'
                   f' position="{esc(pos)}" size="{esc(size)}">{esc(p["text"])}</tw-passagedata>')
    out.append("</tw-storydata>")
    return "\n".join(out)


def build(source_text):
    story = parse(source_text)
    with open(PLAYER, encoding="utf-8") as f:
        player = f.read()
    with open(STYLE, encoding="utf-8") as f:
        style = f.read()
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(story["title"])}</title>
<style>
{style}</style>
</head>
<body>
<div class="tin">
  <header class="lid"><p class="kicker">an interactive parade</p><h1>{esc(story["title"])}</h1></header>
  <main id="passage" class="passage" aria-live="polite" tabindex="-1">
    <noscript><p>This story is played by a few lines of JavaScript. Without them, the whole of it is in <code>story.twee</code>, next to this page, in plain text.</p></noscript>
  </main>
  <nav class="controls" aria-label="Story controls">
    <button type="button" id="back" disabled>&larr; Back</button>
    <button type="button" id="restart">Start again</button>
  </nav>
</div>
<!-- The story, as Twine 2 keeps it. Twine 2 can import this file: Library > Import. -->
{storydata(story)}
<script>
{player}</script>
</body>
</html>
"""


def main(argv):
    with open(SOURCE, encoding="utf-8") as f:
        page = build(f.read())
    if "--check" in argv:
        with open(OUTPUT, encoding="utf-8") as f:
            same = f.read() == page
        print("parade.html matches story.twee." if same else "parade.html is stale. Run: python3 twee.py")
        return 0 if same else 1
    with open(OUTPUT, "w", encoding="utf-8") as f:
        f.write(page)
    print(f"Built {os.path.relpath(OUTPUT)} from {os.path.relpath(SOURCE)}.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

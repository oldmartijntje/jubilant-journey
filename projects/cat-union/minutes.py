#!/usr/bin/env python3
"""The minutes of the Kitchen Accord, read from cat-union.ly. Help: --help."""
import re
import sys
from pathlib import Path

HERE = Path(__file__).parent
SINGERS = [("mittens", "Mayor Mittens (General Secretary)"), ("members", "The Rank and File")]


def block(name, text=None):
    text = re.sub(r'%[^"\n]*$', "", text or (HERE / "cat-union.ly").read_text(), flags=re.M)
    return re.search(r"^%s = (?:\\lyricmode )?\{(.*?)^\}" % name, text, re.M | re.S).group(1)


def bars(name):
    return block(name).replace('"|."', "").split("|")[:-1]


def notes(bar):
    bar = re.sub(r'"[^"]*"|\\(?:clef|key)\s+\S+|\\[A-Za-z]+', " ", bar)
    return re.findall(r"(?<![\w'])[a-g](?:is|es)*[',]*\d", bar)


def syllables(name):
    return block(name + "Words").replace(" -- ", "-- ").split()


def minutes():
    sung = {}
    for voice, _ in SINGERS:
        left = syllables(voice)
        sung[voice] = [[left.pop(0) for _ in notes(bar)] for bar in bars(voice)]
    items = []
    for n, bar in enumerate(bars("proceedings")):
        mark = re.search(r'\\box "([^"]*)"', bar)
        if mark:
            items.append({"title": mark.group(1), "lines": [], **{v: [] for v, _ in SINGERS}})
        items[-1]["lines"] += [f"(the pace: {t})" for t in re.findall(r'\\tempo "([^"]*)"', bar)]
        items[-1]["lines"] += [f"The Fridge: {t}. Hmmm." for t in re.findall(r'"([^"]*)"', bars("fridge")[n])]
        for voice, _ in SINGERS:
            items[-1][voice] += sung[voice][n]
    out = ["MINUTES OF THE KITCHEN ACCORD", "the Amalgamated Union of Cats and the Fridge (in B flat)"]
    for item in items:
        out += ["", item["title"][0].upper() + item["title"][1:]] + ["  " + t for t in item["lines"]]
        out += [f"  {who}: {' '.join(item[v]).replace('-- ', '')}" for v, who in SINGERS if item[v]]
    return out + ["", "Carried. The meeting closed with a nap."]


if __name__ == "__main__":
    if "--help" in sys.argv[1:] or "-h" in sys.argv[1:]:
        print((HERE / "rulebook.txt").read_text(), end="")
    else:
        print("\n".join(minutes()))

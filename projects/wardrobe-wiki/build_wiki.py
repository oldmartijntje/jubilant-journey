#!/usr/bin/env python3
"""Writes the wardrobes of the Wardrobe Wiki from wardrobes.json.

    python3 build_wiki.py          # writes wardrobes/NN.md and map.md
    python3 build_wiki.py --check  # writes nothing, fails if a page is out of date

README.md, bedroom.md, almost-bedroom.md and a-note-to-the-rival.md are written
by hand (by a moth). Standard library only.
"""

import itertools
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ORDER = ["button", "hook", "mothballs", "sock"]

OPENERS = [
    "You are in a wardrobe. It is dark and coat-scented and almost exactly like the last one.",
    "You are in a wardrobe. You are fairly sure you have been in it before. You are fairly sure you haven't.",
    "You are in a wardrobe. It is the same wardrobe. It is not the same wardrobe.",
    "You are in a wardrobe, which is where you were a moment ago, in a different wardrobe.",
]


def load():
    with open(os.path.join(HERE, "wardrobes.json"), encoding="utf-8") as f:
        return json.load(f)


def page_name(n):
    return "{:02d}.md".format(int(n))


def doors_of(data, n):
    """(door description, other wardrobe) you can go through from wardrobe n, and
    the one-way doors that only let you in."""
    out, handleless = [], []
    for d in data["doors"]:
        a, b = d["between"]
        if a == n:
            out.append((d["door"], b))
        elif b == n:
            if d.get("one_way"):
                handleless.append(d["door"])
            else:
                out.append((d["door"], a))
    return sorted(out, key=lambda t: t[1]), handleless


def detail_lines(data, details):
    return ["- " + data["details"][k][details[k]] for k in ORDER]


def wardrobe_page(data, n):
    w = data["wardrobes"][str(n)]
    doors, handleless = doors_of(data, n)
    lines = [
        "# Wardrobe {}".format(n),
        "",
        "*Somebody has scratched {} {} on the inside of the door, low down, at moth height.*".format(
            "an" if n in (8, 11, 18) else "a", n),
        "",
        OPENERS[n % len(OPENERS)],
        "",
        w["flavour"],
        "",
        "## What is in here",
        "",
    ]
    lines += detail_lines(data, w["details"])
    lines += ["", "## The front door", ""]
    if w["front"] == "bedroom":
        lines.append("It has a handle on this side. [Open the front door](../bedroom.md)")
    elif w["front"]:
        lines.append("It has a handle on this side. [Open the front door](../{}.md)".format(w["front"]))
    else:
        lines.append("It has no handle on this side. It never does, in a wardrobe that isn't yours.")
    lines += ["", "## The doors at the back", ""]
    for desc, other in doors:
        lines.append("- [Go through {}](./{})".format(desc, page_name(other)))
    for desc in handleless:
        lines.append("- There is also {}, but it has no handle on this side. It let you in. "
                     "It is not letting you out.".format(desc))
    lines += [
        "",
        "---",
        "",
        "Very lost? [Go back to the very first wardrobe and start again](../README.md).",
        "",
    ]
    return "\n".join(lines)


def edges(data):
    return {frozenset(d["between"]) for d in data["doors"]}


def squares(data):
    """Little loops: four wardrobes, round and back where you started."""
    es = edges(data)
    nums = sorted(int(k) for k in data["wardrobes"])
    found = set()
    for a, b, c, d in itertools.permutations(nums, 4):
        if a != min(a, b, c, d) or b > d:
            continue
        if all(frozenset(p) in es for p in ((a, b), (b, c), (c, d), (d, a))):
            found.add((a, b, c, d))
    return sorted(found)


def map_page(data):
    lines = [
        "# The map of the wardrobes",
        "",
        "*Found under the bed, drawn in fluff by a previous moth. For next time.*",
        "",
        "Every wardrobe differs from the wardrobes behind its back doors by exactly one thing:",
        "a button, a hook, a mothball, or a sock. Home is wardrobe {}.".format(data["home"]),
        "",
        "| Wardrobe | Top button | Hanger hook faces | Mothballs | Sock | Back doors lead to | Front door |",
        "|---:|---|---|---|---|---|---|",
    ]
    for k in sorted(data["wardrobes"], key=int):
        w = data["wardrobes"][k]
        doors, _ = doors_of(data, int(k))
        det = w["details"]
        front = {"bedroom": "your bedroom", "almost-bedroom": "a bedroom (not yours)", None: "no handle"}[w["front"]]
        lines.append("| [{0}](wardrobes/{1}) | {2} | {3} | {4} | {5} | {6} | {7} |".format(
            k, page_name(k), det["button"], "the wall" if det["hook"] == "wall" else "you",
            det["mothballs"], det["sock"], ", ".join(str(o) for _, o in doors), front))
    lines += ["", "## Little loops", "",
              "Four wardrobes, round and back to where you started, which is how a moth gets dizzy:", ""]
    for loop in squares(data):
        lines.append("- " + " → ".join(str(x) for x in loop + (loop[0],)))
    lines += ["", "## One-way doors", ""]
    for d in data["doors"]:
        if d.get("one_way"):
            a, b = d["between"]
            lines.append("- From {} to {}, through {}. There is no coming back that way.".format(a, b, d["door"]))
    lines += ["", "---", "", "[Play again](README.md)", ""]
    return "\n".join(lines)


def pages(data):
    out = {"map.md": map_page(data)}
    for k in data["wardrobes"]:
        out[os.path.join("wardrobes", page_name(k))] = wardrobe_page(data, int(k))
    return out


def main(argv):
    check = "--check" in argv
    stale = []
    for rel, text in sorted(pages(load()).items()):
        path = os.path.join(HERE, rel)
        old = open(path, encoding="utf-8").read() if os.path.exists(path) else None
        if old != text:
            stale.append(rel)
            if not check:
                with open(path, "w", encoding="utf-8") as f:
                    f.write(text)
    if check and stale:
        print("out of date: " + ", ".join(stale))
        return 1
    print("{} page(s) {}".format(len(stale), "would change" if check else "written"))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

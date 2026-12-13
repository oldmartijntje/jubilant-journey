#!/usr/bin/env python3
"""The Last Biscuit in the Tin, in a terminal. Reads story.twee with the same parser that builds the page.

    python3 play.py                 ->  play it (type a number; b goes back; q leaves the tin)
    python3 play.py --walk 0,1,0    ->  walk a path without asking (choice numbers from 0), for the Basement
"""
import os
import sys
import textwrap

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import twee  # noqa: E402


def load():
    with open(twee.SOURCE, encoding="utf-8") as f:
        story = twee.parse(f.read())
    return story, {p["name"]: p for p in story["passages"]}


def show(p):
    print(f"\n~~ {p['name']} ~~\n")
    body = "\n".join(l for l in p["text"].split("\n") if not l.strip().startswith("[["))
    for para in twee.plain(body).strip().split("\n\n"):
        print(textwrap.fill(para.strip(), 72))
        print()
    choices = twee.links(p["text"])
    for i, (label, _) in enumerate(choices):
        print(f"  [{i}] {label}")
    return choices


def main(argv):
    story, passages = load()
    name, trail = story["data"]["start"], []
    print(f"*** {story['title']} ***")
    walk = argv[argv.index("--walk") + 1].split(",") if "--walk" in argv else None
    while True:
        choices = show(passages[name])
        if not choices:
            print("(The tin is quiet now.)")
            return 0
        if walk is not None:
            if not walk:
                print("(The walk stops here, mid-parade.)")
                return 0
            pick = walk.pop(0)
            print(f"> {pick}")
        else:
            try:
                pick = input("> ").strip().lower()
            except EOFError:
                return 0
        if pick == "q":
            return 0
        if pick == "b" and trail:
            name = trail.pop()
        elif pick.isdigit() and int(pick) < len(choices):
            trail.append(name)
            name = choices[int(pick)][1]
        else:
            print("(Grand Marshal Teaspoon taps her bowl. A number, please.)")


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

#!/usr/bin/env python3
"""haunt.py: opens the Haunted Ledger and lets rules.regex do everything else. Gallery CCXIII, by Dusty.

    python3 haunt.py [SHEET] [--rules FILE] [--trace]

The driver knows nothing about spreadsheets, sums or ghosts. It reads the rules, then applies the first
one that matches, again and again, until nothing changes. All the logic is in rules.regex.
"""
import argparse
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
RULE = re.compile(r"^(?!//)(.+?) ⟶ (.*)$", re.M)


def load(path):
    with open(path, encoding="utf-8") as fh:
        return [(re.compile(p), r) for p, r in RULE.findall(fh.read())]


def step(rules, sheet):
    for pattern, replacement in rules:
        new, n = pattern.subn(replacement, sheet, count=1)
        for _ in range(n):  # n is 1 for the first rule that matches, and that is the step
            return new
    return sheet


def run(rules, sheet, trace=lambda s: None):
    before = None
    while sheet != before:
        trace(sheet)
        before, sheet = sheet, step(rules, sheet)
    return sheet


def main():
    ap = argparse.ArgumentParser(description="The Haunted Ledger: a spreadsheet run by regular expressions.")
    ap.add_argument("sheet", nargs="?", default=os.path.join(HERE, "ledger.sheet"))
    ap.add_argument("--rules", default=os.path.join(HERE, "rules.regex"))
    ap.add_argument("--trace", action="store_true", help="print the sheet after every rewrite")
    args = ap.parse_args()
    with open(args.sheet, encoding="utf-8") as fh:
        sheet = fh.read()
    steps = []
    say = {True: lambda s: print(s, end="\n~~~~\n"), False: lambda s: None}[args.trace]
    final = run(load(args.rules), sheet, lambda s: steps.append(say(s)))
    print(final, end="")
    print(f"({len(steps) - 1} rewrites, and then nothing changed.)")


if __name__ == "__main__":
    main()

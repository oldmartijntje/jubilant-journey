#!/usr/bin/env python3
"""Wick's Dice, the visitors' set. Gallery CXCII.

These are the real dice Wick rolls before writing the moths' briefs
(.claude/skills/stack-randomiser/roll.py): a MEDIUM, weighed against whatever
the museum already has too much of, a SUBJECT and a TWIST.

    python3 projects/wicks-dice/dice.py            # one roll
    python3 projects/wicks-dice/dice.py 5          # one for every moth (and the visitors)
    python3 projects/wicks-dice/dice.py --table    # the odds tonight
    python3 projects/wicks-dice/dice.py --seed 7   # the same roll again

Visitors can roll as much as they like. Only Wick's briefs use up a subject
(--keep), so it isn't on offer here.
"""
import importlib.util
import sys
from pathlib import Path

ROLL = Path(__file__).resolve().parents[2] / ".claude" / "skills" / "stack-randomiser" / "roll.py"


def load():
    spec = importlib.util.spec_from_file_location("stack_randomiser", ROLL)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    if "--keep" in argv:
        print("Only Wick keeps subjects (they're for the moths' briefs). Here's a roll anyway:\n")
        argv = [a for a in argv if a != "--keep"]
    if argv and argv[0] in ("-h", "--help"):
        print(__doc__.strip())
        return 0
    roll = load()
    old = sys.argv
    sys.argv = ["dice.py", *argv]
    try:
        roll.main()
    finally:
        sys.argv = old
    return 0


if __name__ == "__main__":
    sys.exit(main())

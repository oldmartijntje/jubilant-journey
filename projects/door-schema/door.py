#!/usr/bin/env python3
"""Please Don't Look at the Door (Gallery CCXXI): a game played by editing a JSON document.

    python3 door.py                  validate save.json: take a turn
    python3 door.py my-save.json     take a turn with another save
    python3 door.py walk             the walkthrough, step by step, as the door tells it
    python3 door.py --verdict FILE   just "valid" or "invalid" (for CI)
    python3 door.py --errors FILE    the errors as JSON, [pointer, keyword] pairs (for CI)

The schema is door.schema.json. The door's lines are its descriptions; the stage
directions are its titles. The door opens when the save is valid.
By Sir Bartholomew Wigglesworth III.
"""

import json
import sys
import textwrap
from pathlib import Path

import doorkeeper

HERE = Path(__file__).resolve().parent
SCHEMA = HERE / "door.schema.json"
SAVE = HERE / "save.json"
WALKTHROUGH = HERE / "walkthrough"
WIDTH = 76


def load_schema():
    return doorkeeper.check_schema(json.loads(SCHEMA.read_text(encoding="utf-8")))


def say(text, indent="  "):
    return textwrap.fill(text, WIDTH, initial_indent=indent, subsequent_indent=indent)


def turn(schema, path):
    """One turn: returns (opened, lines)."""
    try:
        doc = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        return False, [say("[The door squints]"),
                       say("“I can't read that. It isn't JSON; it's a smudge. Doors can't read smudges.”"),
                       say(f"({e})", "     ")]
    errors = doorkeeper.validate(schema, doc)
    if not errors:
        opened = schema["$defs"]["opened"]
        return True, [say(f"[{opened['title']}]"), say(f"“{opened['description']}”")]
    lines, heard = [], set()
    for err in errors:
        if err.line in heard:
            continue
        heard.add(err.line)
        if lines:
            lines.append("")
        if err.title:
            lines.append(say(f"[{err.title}]"))
        lines.append(say(f"“{err.line}”"))
        lines.append(say(f"({err.pointer or '/'}: {err.keyword}: {err.message})", "     "))
    return False, lines


def intro(schema):
    return [say(schema["title"].upper(), ""), "", say(schema["description"], "")]


def walk(schema):
    out = intro(schema)
    steps = sorted(WALKTHROUGH.glob("*.json"))
    opened = False
    for step in steps:
        doc = step.read_text(encoding="utf-8").strip()
        out += ["", f"--- {step.name} " + "-" * max(0, WIDTH - 5 - len(step.name)),
                textwrap.indent(doc, "  | "), ""]
        opened, lines = turn(schema, step)
        out += lines
    out += ["", "(The door is open.)" if opened else "(The door is still shut.)"]
    return opened, out


def main(argv):
    schema = load_schema()
    if argv[:1] in (["--verdict"], ["--errors"]) and len(argv) == 2:
        errors = doorkeeper.validate(schema, json.loads(Path(argv[1]).read_text(encoding="utf-8")))
        if argv[0] == "--verdict":
            print("invalid" if errors else "valid")
        else:
            print(json.dumps(sorted([e.pointer, e.keyword] for e in errors)))
        return 0
    if argv == ["walk"]:
        opened, out = walk(schema)
        print("\n".join(out))
        return 0 if opened else 1
    if len(argv) > 1 or (argv and argv[0].startswith("-")):
        print(__doc__.strip(), file=sys.stderr)
        return 2
    path = Path(argv[0]) if argv else SAVE
    out = []
    try:
        if json.loads(path.read_text(encoding="utf-8")) == {}:
            out += intro(schema) + [""]
    except (OSError, ValueError):
        pass
    opened, lines = turn(schema, path)
    print("\n".join(out + lines))
    if not opened:
        print(f"\n(Edit {path.name} and run this again. That's a turn.)")
    return 0 if opened else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

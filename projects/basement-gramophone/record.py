#!/usr/bin/env python3
"""The Basement Gramophone: cut a record of every Basement room, for upstairs.

    python3 projects/basement-gramophone/record.py            # record every room
    python3 projects/basement-gramophone/record.py haiku sigh # just these rooms (merged in)
    python3 projects/basement-gramophone/record.py --list     # which rooms would be recorded

Upstairs (on GitHub Pages) a browser can't run a terminal exhibit, so Dusty
goes down to the Basement with a wax cylinder, opens every door that isn't a
game, and writes what comes out into records.json. index.html plays it back.

Python 3 standard library only. The Basement's own rules apply (a whitelist,
no shell, timeouts, no colour). The visitor's ledger is never touched: we point
BASEMENT_LEDGER at a throwaway file before the Basement is even imported.
"""

import atexit
import datetime
import json
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(HERE, "records.json")
FIELDS = ("key", "title", "maker", "gallery", "wing", "blurb", "tags", "command",
          "status", "lines", "seconds", "date")

os.makedirs(os.path.join(HERE, "work"), exist_ok=True)      # git-ignored, like every projects/*/work/
_LEDGER_DIR = tempfile.mkdtemp(prefix="ledger-", dir=os.path.join(HERE, "work"))
atexit.register(shutil.rmtree, _LEDGER_DIR, ignore_errors=True)
os.environ["BASEMENT_LEDGER"] = os.path.join(_LEDGER_DIR, "ledger.json")
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(REPO, "projects", "basement"))
import basement  # noqa: E402
import frontdesk  # noqa: E402


def recordable(rooms=None):
    """Rooms you can read (not games), whose lights are on tonight."""
    rooms = basement.all_rooms() if rooms is None else rooms
    return [r for r in rooms if not r.live_only and basement.availability(r) == "ready"]


def tidy(line):
    """Keep this machine's paths off the public website."""
    line = line.replace(REPO + os.sep, "").replace(REPO, ".")
    home = os.path.expanduser("~")
    if home and home != "/":
        line = line.replace(home, "~")
    return line


def cut(room, today=None):
    """Play one room and press it into a record (a dict)."""
    result = basement.run_room(room)
    lines = [tidy(l) for l in result.lines]
    while lines and not lines[-1].strip():
        lines.pop()
    return {
        "key": room.key,
        "title": room.title,
        "maker": frontdesk.maker_name(room),
        "gallery": room.gallery,
        "wing": room.wing,
        "blurb": room.blurb,
        "tags": sorted(frontdesk.room_tags(room)),
        "command": basement.command_text(room),
        "status": result.status,
        "lines": lines,
        "seconds": round(result.seconds, 3),
        "date": today or datetime.date.today().isoformat(),
    }


def load(path=OUT):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {"records": []}


def main(argv):
    rooms = recordable()
    if "--list" in argv:
        for r in rooms:
            print(f"{r.key:16} {r.title}")
        return 0
    wanted = [a for a in argv if not a.startswith("-")]
    if wanted:
        picked = [r for r in rooms if r.key in wanted]
        unknown = set(wanted) - {r.key for r in picked}
        if unknown:
            print("No such room (or it's a game, or its lights are off): "
                  + ", ".join(sorted(unknown)), file=sys.stderr)
            return 2
    else:
        picked = rooms
    old = {r["key"]: r for r in load().get("records", [])} if wanted else {}
    order = [r.key for r in rooms]
    for room in picked:
        print(f"  cutting {room.key:16}", end="", flush=True)
        rec = cut(room)
        old[room.key] = rec
        print(f" {rec['status']:8} {len(rec['lines']):4} lines  {rec['seconds']:6.2f} s")
    records = [old[k] for k in order if k in old]
    doc = {"title": "The Basement Gramophone", "recorded": datetime.date.today().isoformat(),
           "fields": list(FIELDS), "records": records}
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    print(f"{len(records)} records on the shelf: {os.path.relpath(OUT, REPO)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

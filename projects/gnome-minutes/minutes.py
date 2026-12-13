#!/usr/bin/env python3
"""python3 minutes.py: the Secretary reads the minutes aloud, from the fixtures, with no MongoDB.

The tallies and the appendix come from the same pipelines CI runs in mongo:7, worked here by the
pocket evaluator. The minutes say what the minutes say. The appendix says what the figures say.
"""
import os
import sys
import textwrap

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check  # noqa: E402
import pocket_mongo  # noqa: E402


def wrap(text, indent="    "):
    return textwrap.fill(text, width=78, initial_indent=indent, subsequent_indent=indent)


def read_minutes():
    db = check.load_db()
    pipes = check.load_pipelines()

    def run(name):
        coll, pipeline = pipes[name]
        return pocket_mongo.aggregate(db, coll, pipeline)

    names = {g["_id"]: g["name"] for g in db["gnomes"]}
    offices = {g["_id"]: g["office"] for g in db["gnomes"]}
    meeting = db["meeting"][0]
    out = [meeting["association"].upper(), meeting["title"], "held " + meeting["held"], ""]
    present = [a["gnome"] for a in db["attendance"] if a["status"] == "present"]
    apologies = [a["gnome"] for a in db["attendance"] if a["status"] == "apologies"]
    out.append(wrap("Present: " + "; ".join(f"{names[g]} ({offices[g]})" for g in present) + ".", ""))
    out.append(wrap("Apologies: " + "; ".join(names[g] for g in apologies) + ".", ""))
    out.append(wrap("In attendance: " + "; ".join(meeting["observers"]) + ".", ""))
    out.append("")
    motions = {m["_id"]: m for m in run("motions")}
    for item in db["minutes"]:
        out.append(f"{item['_id']}. {item['heading'].upper()}  ({item['time']})")
        out.append(wrap(item["minute"]))
        for m in db["motions"]:
            if m["item"] == item["_id"]:
                r = motions[m["_id"]]
                out.append(wrap(f"{m['_id']}. {m['text']} Proposed {names[m['proposer']]}, "
                                f"seconded {names[m['seconder']]}. For {r['for']}, against {r['against']}, "
                                f"abstained {r['abstained']}. {'CARRIED' if r['carried'] else 'FELL'}.", "      "))
        out.append("")
    out.append(wrap(f"Signed: {names[meeting['secretary']]}, Secretary. "
                    f"Approved as a true record: {names[meeting['chair']]}, Chair.", ""))
    out.append("")
    out.append("APPENDIX: FIGURES (computed by the pipelines; upstairs, by MongoDB in CI)")
    for a in run("attendance"):
        out.append(f"    attendance   {a['_id']:<10} {a['gnomes']} gnome(s), {a['laps_of_the_pond']} laps of the pond")
    for s in run("speakers"):
        out.append(f"    spoke        {s['name']:<29} {s['seconds']:>3} s, {s['loudest_decibels']} dB, "
                   f"{s['metres_while_speaking']} m while speaking")
    for s in run("stampede"):
        out.append(f"    went to      {s['destination']}: {s['gnomes']} gnomes, {s['metres']} m, "
                   f"fastest {s['fastest_seconds']} s ({s['minuted_as']})")
    for s in run("stillness"):
        out.append(f"    moved        {s['moves']} times, {s['metres_moved']} m in {s['seconds_spent_moving']} s "
                   f"(minuted as: {s['minuted_as']})")
    for r in run("register"):
        if r["fishing_rods_held"] == 0:
            out.append(f"    rods held    {r['name']}, {r['office']}: {r['fishing_rods_held']}")
    return "\n".join(out)


if __name__ == "__main__":
    print(read_minutes())

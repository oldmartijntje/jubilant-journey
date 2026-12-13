#!/usr/bin/env python3
"""The Secretary's checker. No MongoDB needed (there isn't one here).

    python3 check.py            validate the fixtures and pipelines, then run every pipeline through
                                the pocket evaluator and compare it with expected/ (exit 1 on any problem)
    python3 check.py --write    the same, but (re)write expected/ from the pocket evaluator first

The real database only exists in CI, where mongo:7 runs the same pipelines and must agree with expected/.
"""
import json
import os
import sys

import pocket_mongo

HERE = os.path.dirname(os.path.abspath(__file__))
COLLECTIONS = ("gnomes", "meeting", "attendance", "speeches", "movements", "motions", "minutes")

# Every aggregation stage MongoDB 7 knows by name (the pocket evaluator only does some of them).
MONGO_STAGES = {
    "$addFields", "$bucket", "$bucketAuto", "$changeStream", "$changeStreamSplitLargeEvent", "$collStats",
    "$count", "$currentOp", "$densify", "$documents", "$facet", "$fill", "$geoNear", "$graphLookup", "$group",
    "$indexStats", "$limit", "$listLocalSessions", "$listSampledQueries", "$listSearchIndexes",
    "$listSessions", "$lookup", "$match", "$merge", "$out", "$planCacheStats", "$project", "$redact",
    "$replaceRoot", "$replaceWith", "$sample", "$search", "$searchMeta", "$set", "$setWindowFields",
    "$shardedDataDistribution", "$skip", "$sort", "$sortByCount", "$unionWith", "$unset", "$unwind",
    "$vectorSearch",
}


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def load_db(here=HERE):
    return {c: load_json(os.path.join(here, "fixtures", c + ".json")) for c in COLLECTIONS}


def load_pipelines(here=HERE):
    index = load_json(os.path.join(here, "pipelines", "index.json"))
    return {name: (coll, load_json(os.path.join(here, "pipelines", name + ".json"))) for name, coll in index.items()}


def fixture_problems(db):
    """Everything wrong with the Association's records (an empty list, one hopes)."""
    problems = []
    for c in COLLECTIONS:
        docs = db.get(c)
        if not isinstance(docs, list) or not all(isinstance(d, dict) for d in docs):
            problems.append(f"{c}: must be a JSON array of documents")
            continue
        ids = [d.get("_id") for d in docs]
        if None in ids:
            problems.append(f"{c}: every document needs an _id")
        if len(set(map(json.dumps, ids))) != len(ids):
            problems.append(f"{c}: duplicate _id")
    if problems:
        return problems
    gnomes = {g["_id"] for g in db["gnomes"]}
    items = {m["_id"] for m in db["minutes"]}

    def gnome(where, gid):
        if gid not in gnomes:
            problems.append(f"{where}: no such gnome {gid!r}")

    for m in db["meeting"]:
        gnome(f"meeting {m['_id']} chair", m.get("chair"))
        gnome(f"meeting {m['_id']} secretary", m.get("secretary"))
    seen = set()
    for a in db["attendance"]:
        gnome(f"attendance {a['_id']}", a.get("gnome"))
        if a.get("gnome") in seen:
            problems.append(f"attendance: {a.get('gnome')} is recorded twice")
        seen.add(a.get("gnome"))
        if a.get("status") not in ("present", "apologies"):
            problems.append(f"attendance {a['_id']}: status must be present or apologies")
    if seen != gnomes:
        problems.append("attendance: every gnome must be recorded, present or with apologies")
    for c in ("speeches", "movements"):
        for d in db[c]:
            gnome(f"{c} {d['_id']}", d.get("gnome"))
            if d.get("item") not in items:
                problems.append(f"{c} {d['_id']}: no such agenda item {d.get('item')!r}")
            for k in ("seconds", "metres") + (("decibels",) if c == "speeches" else ()):
                if not isinstance(d.get(k), int) or isinstance(d.get(k), bool) or d[k] < 0:
                    problems.append(f"{c} {d['_id']}: {k} must be a whole number")
    for m in db["motions"]:
        gnome(f"motion {m['_id']} proposer", m.get("proposer"))
        gnome(f"motion {m['_id']} seconder", m.get("seconder"))
        if m.get("item") not in items:
            problems.append(f"motion {m['_id']}: no such agenda item")
        voters = [v.get("gnome") for v in m.get("votes", [])]
        for v in m.get("votes", []):
            gnome(f"motion {m['_id']} vote", v.get("gnome"))
            if v.get("vote") not in ("for", "against", "abstain"):
                problems.append(f"motion {m['_id']}: a vote must be for, against or abstain")
        if len(voters) != len(set(voters)):
            problems.append(f"motion {m['_id']}: a gnome voted twice")
    return problems


def pipeline_problems(pipelines, db):
    problems = []
    for name, (coll, pipeline) in pipelines.items():
        if coll not in db:
            problems.append(f"{name}: no such collection {coll!r}")
        if not isinstance(pipeline, list) or not pipeline:
            problems.append(f"{name}: a pipeline is a non-empty list of stages")
            continue
        for i, stage in enumerate(pipeline):
            if not isinstance(stage, dict) or len(stage) != 1:
                problems.append(f"{name}: stage {i} must be a document with exactly one key")
                continue
            (op,) = stage
            if op not in MONGO_STAGES:
                problems.append(f"{name}: stage {i} {op!r} is not a MongoDB stage")
            elif op not in pocket_mongo.STAGES:
                problems.append(f"{name}: stage {i} {op} is real, but the pocket evaluator cannot check it")
            if op == "$lookup" and stage[op].get("from") not in db:
                problems.append(f"{name}: stage {i} looks up a collection that is not there")
    return problems


def main(argv):
    db = load_db()
    pipelines = load_pipelines()
    problems = fixture_problems(db) + pipeline_problems(pipelines, db)
    if not problems:
        for name, (coll, pipeline) in pipelines.items():
            path = os.path.join(HERE, "expected", name + ".json")
            try:
                got = pocket_mongo.aggregate(db, coll, pipeline)
            except pocket_mongo.Unsupported as e:
                problems.append(f"{name}: {e}")
                continue
            if "--write" in argv:
                text = json.dumps(got, indent=2, ensure_ascii=False) + "\n"
                with open(path, "w", encoding="utf-8") as f:
                    f.write(text)
            want = load_json(path) if os.path.exists(path) else None
            ok = want is not None and pocket_mongo.canonical(got) == pocket_mongo.canonical(want)
            print(f"  {name:<11} {coll:<11} {len(pipeline)} stages  {'agrees with expected' if ok else 'DIFFERS'}")
            if not ok:
                problems.append(f"{name}: the pocket evaluator disagrees with expected/{name}.json")
    for p in problems:
        print("PROBLEM:", p)
    print("The Secretary is satisfied." if not problems else f"{len(problems)} problem(s). The Secretary is not satisfied.")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

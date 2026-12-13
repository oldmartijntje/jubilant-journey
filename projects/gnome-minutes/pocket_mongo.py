"""A pocket MongoDB: just enough of the aggregation framework to check the Association's figures.

There is no MongoDB in the museum. The real database lives in CI (see the gnome-minutes workflow),
where mongo:7 runs every pipeline in pipelines/ and compares it with expected/. This file does the
same arithmetic here, in plain Python, for the handful of stages and operators the pipelines use:

    stages        $match $group $sort $project $lookup $unwind $limit $skip $count $addFields $set
    accumulators  $sum $first $last $min $max $push
    expressions   "$field.path" $literal $eq $ne $gt $gte $lt $lte $cond $size $add
    queries       equality, $eq $ne $gt $gte $lt $lte $in $exists

Anything else raises Unsupported, so a pipeline can never quietly mean something different here.
"""
import copy
import json

MISSING = object()


class Unsupported(ValueError):
    pass


STAGES = ("$match", "$group", "$sort", "$project", "$lookup", "$unwind", "$limit", "$skip",
          "$count", "$addFields", "$set")
ACCUMULATORS = ("$sum", "$first", "$last", "$min", "$max", "$push")


def get(doc, path):
    """A dotted path, the MongoDB way: through an array, it collects that field from each element."""
    cur = doc
    for part in path.split("."):
        if isinstance(cur, dict):
            cur = cur.get(part, MISSING)
        elif isinstance(cur, list):
            cur = [x[part] for x in cur if isinstance(x, dict) and part in x]
        else:
            return MISSING
        if cur is MISSING:
            return MISSING
    return cur


def _order(v):
    """Something sortable, in MongoDB's order of types: null, numbers, strings, objects, arrays, booleans."""
    if v is None or v is MISSING:
        return (0,)
    if isinstance(v, bool):
        return (5, v)
    if isinstance(v, (int, float)):
        return (1, v)
    if isinstance(v, str):
        return (2, v)
    if isinstance(v, dict):
        return (3, json.dumps(v, sort_keys=True))
    return (4, [_order(x) for x in v])


def _cmp(op, a, b):
    a, b = _order(a), _order(b)
    return {"$eq": a == b, "$ne": a != b, "$gt": a > b, "$gte": a >= b, "$lt": a < b, "$lte": a <= b}[op]


def expr(e, doc):
    """Evaluate an aggregation expression against one document."""
    if isinstance(e, str) and e.startswith("$"):
        v = get(doc, e[1:])
        return None if v is MISSING else v
    if isinstance(e, list):
        return [expr(x, doc) for x in e]
    if isinstance(e, dict):
        if len(e) == 1 and next(iter(e)).startswith("$"):
            op, arg = next(iter(e.items()))
            if op == "$literal":
                return arg
            if op in ("$eq", "$ne", "$gt", "$gte", "$lt", "$lte"):
                a, b = (expr(x, doc) for x in arg)
                return _cmp(op, a, b)
            if op == "$cond":
                if isinstance(arg, dict):
                    arg = [arg["if"], arg["then"], arg["else"]]
                return expr(arg[1], doc) if expr(arg[0], doc) else expr(arg[2], doc)
            if op == "$size":
                v = expr(arg, doc)
                if not isinstance(v, list):
                    raise Unsupported("$size needs an array")
                return len(v)
            if op == "$add":
                return sum(expr(x, doc) for x in arg)
            raise Unsupported("expression " + op)
        return {k: expr(v, doc) for k, v in e.items()}
    return e


def matches(query, doc):
    for field, want in query.items():
        if field.startswith("$"):
            raise Unsupported("query operator " + field)
        have = get(doc, field)
        if isinstance(want, dict) and want and all(k.startswith("$") for k in want):
            for op, arg in want.items():
                if op == "$exists":
                    if (have is not MISSING) != bool(arg):
                        return False
                elif op == "$in":
                    if not any(_cmp("$eq", have, x) for x in arg):
                        return False
                elif op in ("$eq", "$ne", "$gt", "$gte", "$lt", "$lte"):
                    if have is MISSING and op != "$ne":
                        return False
                    if not _cmp(op, have, arg):
                        return False
                else:
                    raise Unsupported("query operator " + op)
        else:
            if isinstance(have, list) and not isinstance(want, list):
                if not any(_cmp("$eq", x, want) for x in have):
                    return False
            elif not _cmp("$eq", None if have is MISSING else have, want):
                return False
    return True


def _group(docs, spec):
    groups, order = {}, []
    for d in docs:
        key = expr(spec["_id"], d)
        h = json.dumps(key, sort_keys=True)
        if h not in groups:
            groups[h] = {"_id": key, "__seen": {}}
            order.append(h)
        g = groups[h]
        for field, acc in spec.items():
            if field == "_id":
                continue
            (op, arg), = acc.items()
            v = expr(arg, d)
            first = field not in g["__seen"]
            g["__seen"][field] = True
            if op == "$sum":
                g[field] = g.get(field, 0) + (v if isinstance(v, (int, float)) and not isinstance(v, bool) else 0)
            elif op == "$first":
                if first:
                    g[field] = v
            elif op == "$last":
                g[field] = v
            elif op in ("$min", "$max"):
                if v is None:
                    g.setdefault(field, None)
                elif g.get(field) is None or _cmp("$lt" if op == "$min" else "$gt", v, g[field]):
                    g[field] = v
            elif op == "$push":
                g.setdefault(field, []).append(v)
            else:
                raise Unsupported("accumulator " + op)
    out = []
    for h in order:
        g = groups[h]
        del g["__seen"]
        out.append(g)
    return out


def _sort(docs, spec):
    docs = list(docs)
    for field, direction in reversed(list(spec.items())):
        docs.sort(key=lambda d: _order(get(d, field)), reverse=direction == -1)
    return docs


def _project(docs, spec):
    excluding = [k for k, v in spec.items() if k != "_id" and v in (0, False) and not isinstance(v, dict)]
    out = []
    for d in docs:
        if excluding:
            p = {k: v for k, v in d.items() if k not in excluding}
            if spec.get("_id") in (0, False):
                p.pop("_id", None)
            out.append(p)
            continue
        p = {}
        if spec.get("_id", 1) not in (0, False) and "_id" in d and "_id" not in spec:
            p["_id"] = d["_id"]
        for k, v in spec.items():
            if k == "_id" and v in (0, False):
                continue
            if v is True or (v == 1 and not isinstance(v, bool) and isinstance(v, int)):
                found = get(d, k)
                if found is not MISSING:
                    p[k] = found
            else:
                p[k] = expr(v, d)
        out.append(p)
    return out


def _lookup(docs, spec, db):
    foreign = db.get(spec["from"], [])
    out = []
    for d in docs:
        local = get(d, spec["localField"])
        locals_ = local if isinstance(local, list) else [None if local is MISSING else local]
        found = []
        for f in foreign:
            fv = get(f, spec["foreignField"])
            fvs = fv if isinstance(fv, list) else [None if fv is MISSING else fv]
            if any(_cmp("$eq", a, b) for a in locals_ for b in fvs):
                found.append(copy.deepcopy(f))
        d = dict(d)
        d[spec["as"]] = found
        out.append(d)
    return out


def _unwind(docs, spec):
    path = spec if isinstance(spec, str) else spec["path"]
    if not path.startswith("$") or "." in path:
        raise Unsupported("$unwind of " + path)
    field = path[1:]
    out = []
    for d in docs:
        v = d.get(field, MISSING)
        if isinstance(v, list):
            for x in v:
                e = dict(d)
                e[field] = x
                out.append(e)
        elif v is not MISSING and v is not None:
            out.append(d)
    return out


def aggregate(db, collection, pipeline):
    """Run a pipeline over db[collection] (db is a dict of lists of documents). Returns new documents."""
    docs = copy.deepcopy(db.get(collection, []))
    for stage in pipeline:
        if not isinstance(stage, dict) or len(stage) != 1:
            raise Unsupported("a stage must be a document with exactly one key")
        (name, spec), = stage.items()
        if name == "$match":
            docs = [d for d in docs if matches(spec, d)]
        elif name == "$group":
            docs = _group(docs, spec)
        elif name == "$sort":
            docs = _sort(docs, spec)
        elif name == "$project":
            docs = _project(docs, spec)
        elif name == "$lookup":
            docs = _lookup(docs, spec, db)
        elif name == "$unwind":
            docs = _unwind(docs, spec)
        elif name == "$limit":
            docs = docs[:spec]
        elif name == "$skip":
            docs = docs[spec:]
        elif name == "$count":
            docs = [{spec: len(docs)}] if docs else []
        elif name in ("$addFields", "$set"):
            docs = [{**d, **{k: expr(v, d) for k, v in spec.items()}} for d in docs]
        else:
            raise Unsupported("stage " + name)
    return docs


def canonical(value):
    """The form both sides are compared in: keys sorted (MongoDB's field order is not ours), arrays kept in order."""
    return json.dumps(value, sort_keys=True, ensure_ascii=False)

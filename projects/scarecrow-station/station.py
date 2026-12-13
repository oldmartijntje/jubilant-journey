#!/usr/bin/env python3
"""The Scarecrow Weather Station (Gallery CXCIX): a Minecraft datapack, checked and read out without Minecraft.

    python3 station.py check                       # the inspector: JSON, references, tags, commands, ASCII
    python3 station.py bulletin                    # a bulletin, as the chat would show it
    python3 station.py bulletin --sky rain --wind 4 --time 13000
    python3 station.py run scarecrow:crows --wind 2   # any function, after a reading
    python3 station.py build                       # zip the pack into work/scarecrow-station.zip

Python 3 standard library only. Nothing here starts Minecraft, downloads anything or plays a sound.
The bulletin is worked out by a very small reader of the commands this pack uses (tellraw, scoreboard,
execute if/unless/store/run, function, random, time query), not by the game: it is a rehearsal.
Kept by Sir Bartholomew Wigglesworth III, Clerk of the Weather.
"""

import argparse
import json
import os
import random
import re
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
PACK = os.path.join(HERE, "pack")
WORK = os.path.join(HERE, "work")
PACK_FORMAT = 48          # Minecraft 1.21 and 1.21.1: the singular folder names (function/, predicate/)
SPONSOR = "Thistlecombe's Weatherproof Straw"
COMMANDS = {"tellraw", "scoreboard", "execute", "function", "schedule", "say", "random", "time"}
FUNC_ID = re.compile(r"^[a-z0-9_.-]+:[a-z0-9_./-]+$")
SKIES = {"clear": 0, "rain": 1, "thunder": 2}


# --------------------------------------------------------------------------
# Finding things in the pack
# --------------------------------------------------------------------------

def rel(path, pack):
    return os.path.relpath(path, pack).replace(os.sep, "/")


def resources(pack, kind, ext):
    """{'ns:path': file} for data/<ns>/<kind>/<path>.<ext>."""
    out = {}
    data = os.path.join(pack, "data")
    if not os.path.isdir(data):
        return out
    for ns in sorted(os.listdir(data)):
        root = os.path.join(data, ns, kind)
        for d, _, files in os.walk(root):
            for f in files:
                if f.endswith(ext):
                    p = os.path.join(d, f)
                    out[f"{ns}:{rel(p, root)[:-len(ext)]}"] = p
    return out


def functions(pack=PACK):
    return resources(pack, "function", ".mcfunction")


def predicates(pack=PACK):
    return resources(pack, "predicate", ".json")


def function_tags(pack=PACK):
    return resources(pack, os.path.join("tags", "function"), ".json")


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def lines_of(path):
    """(line number, command) for every command line, skipping comments and blanks."""
    with open(path, encoding="utf-8") as f:
        for n, line in enumerate(f.read().splitlines(), 1):
            s = line.strip()
            if s and not s.startswith("#"):
                yield n, s


# --------------------------------------------------------------------------
# The inspector
# --------------------------------------------------------------------------

def check(pack=PACK):
    """Returns a list of problems. An empty list means the pack is fit for the field."""
    problems = []
    mcmeta = os.path.join(pack, "pack.mcmeta")
    try:
        with open(mcmeta, encoding="utf-8") as f:
            meta = json.load(f)
        fmt = meta["pack"]["pack_format"]
        if not isinstance(fmt, int):
            problems.append("pack.mcmeta: pack_format is not a whole number")
        elif fmt != PACK_FORMAT:
            problems.append(f"pack.mcmeta: pack_format is {fmt}, but the README promises {PACK_FORMAT}")
        if not isinstance(meta["pack"].get("description"), str) or SPONSOR not in meta["pack"]["description"]:
            problems.append("pack.mcmeta: the description must credit the sponsor")
    except FileNotFoundError:
        problems.append("pack.mcmeta is missing")
    except (ValueError, KeyError, TypeError) as e:
        problems.append(f"pack.mcmeta: not a valid pack ({e.__class__.__name__})")

    for d, dirs, files in os.walk(pack):
        for name in dirs:
            if name in ("functions", "predicates"):   # the pre-1.21 plural folders would be ignored
                problems.append(f"{rel(os.path.join(d, name), pack)}: plural folder; 1.21 calls it {name[:-1]}/")
        for name in files:
            p = os.path.join(d, name)
            with open(p, "rb") as f:
                raw = f.read()
            try:
                raw.decode("ascii")
            except UnicodeDecodeError:
                problems.append(f"{rel(p, pack)}: not plain ASCII")
            if name.endswith(".json"):
                try:
                    json.loads(raw)
                except ValueError:
                    problems.append(f"{rel(p, pack)}: not valid JSON")

    funcs, preds = functions(pack), predicates(pack)
    if not funcs:
        problems.append("no functions at all (expected data/<namespace>/function/*.mcfunction)")
    for tag, path in function_tags(pack).items():
        try:
            with open(path, encoding="utf-8") as f:
                values = json.load(f)["values"]
        except (ValueError, KeyError, TypeError):
            continue  # already reported as bad JSON, or has no values
        for v in values:
            v = v["id"] if isinstance(v, dict) else v
            if v.lstrip("#") not in funcs and not v.startswith("#"):
                problems.append(f"tag #{tag} points at {v}, which does not exist")
    tags = function_tags(pack)
    for need in ("minecraft:load", "minecraft:tick"):
        if need not in tags:
            problems.append(f"no #{need} tag (data/minecraft/tags/function/{need.split(':')[1]}.json)")

    for fid, path in funcs.items():
        where = rel(path, pack)
        for n, cmd in lines_of(path):
            at = f"{where}:{n}"
            if cmd.startswith("$"):
                problems.append(f"{at}: macro lines are not used in this pack")
                continue
            if cmd.startswith("/"):
                problems.append(f"{at}: commands in a function have no leading slash")
            word = cmd.split()[0].lstrip("/")
            if word not in COMMANDS:
                problems.append(f"{at}: unknown command '{word}'")
            for m in re.finditer(r"(?:^|\brun |\bschedule )function (\S+)", cmd):
                target = m.group(1)
                if not FUNC_ID.match(target):
                    problems.append(f"{at}: '{target}' is not a namespaced function id")
                elif target not in funcs:
                    problems.append(f"{at}: calls {target}, which does not exist")
            for m in re.finditer(r"\b(?:if|unless) predicate (\S+)", cmd):
                if m.group(1) not in preds:
                    problems.append(f"{at}: asks predicate {m.group(1)}, which does not exist")
            for m in re.finditer(r"(?:^|\brun )tellraw \S+ (.+)$", cmd):
                try:
                    json.loads(m.group(1))
                except ValueError:
                    problems.append(f"{at}: the tellraw text is not valid JSON")
    if funcs and not any(SPONSOR in read(p) for p in funcs.values()):
        problems.append("the sponsor is not credited in any function")
    return problems


# --------------------------------------------------------------------------
# The rehearsal: a tiny reader of this pack's own commands
# --------------------------------------------------------------------------

class Unsupported(Exception):
    pass


def flatten(component, scores):
    """A JSON text component as plain chat text."""
    if isinstance(component, str):
        return component
    if isinstance(component, list):
        return "".join(flatten(c, scores) for c in component)
    text = component.get("text", "")
    if "score" in component:
        s = component["score"]
        text = str(scores.get((s["name"], s["objective"]), 0))
    return text + "".join(flatten(c, scores) for c in component.get("extra", []))


def in_range(value, spec):
    lo, _, hi = spec.partition("..")
    if ".." not in spec:
        return value == int(spec)
    return (lo == "" or value >= int(lo)) and (hi == "" or value <= int(hi))


class Field:
    """One field, one scarecrow, one world's weather."""

    def __init__(self, pack=PACK, sky="clear", wind=None, time=6000, seed=None):
        self.pack, self.funcs, self.preds = pack, functions(pack), predicates(pack)
        self.sky, self.time = SKIES[sky], time
        self.rng = random.Random(seed)
        self.wind = wind
        self.scores, self.objectives, self.chat, self.depth = {}, set(), [], 0

    def predicate(self, pid):
        with open(self.preds[pid], encoding="utf-8") as f:
            p = json.load(f)
        if p.get("condition") != "minecraft:weather_check":
            raise Unsupported(f"predicate {pid}")
        raining, thundering = self.sky >= 1, self.sky == 2
        return all(want == {"raining": raining, "thundering": thundering}[k]
                   for k, want in p.items() if k in ("raining", "thundering"))

    def call(self, fid):
        self.depth += 1
        if self.depth > 64:
            raise Unsupported("functions calling each other forever")
        for _, cmd in lines_of(self.funcs[fid]):
            self.command(cmd)
        self.depth -= 1

    def command(self, cmd):
        """Runs one command; returns its result (a number) for execute store."""
        w = cmd.split()
        if w[0] == "tellraw":
            self.chat.append(flatten(json.loads(cmd.split(None, 2)[2]), self.scores))
            return 1
        if w[0] == "say":
            self.chat.append("[Server] " + cmd[4:])
            return 1
        if w[0] == "function":
            self.call(w[1])
            return 1
        if w[0] == "schedule":
            return 1   # the rehearsal does not wait
        if w[0] == "random" and w[1] == "value":
            lo, hi = (int(x) for x in w[2].split(".."))
            return self.wind if self.wind is not None and lo == 0 else self.rng.randint(lo, hi)
        if w[:3] == ["time", "query", "daytime"]:
            return self.time % 24000
        if w[0] == "scoreboard":
            return self.scoreboard(w[1:])
        if w[0] == "execute":
            return self.execute(cmd[len("execute "):])
        raise Unsupported(cmd)

    def scoreboard(self, w):
        if w[:2] == ["objectives", "add"]:
            self.objectives.add(w[2])
            return 1
        if w[:2] == ["objectives", "remove"]:
            self.objectives.discard(w[2])
            self.scores = {k: v for k, v in self.scores.items() if k[1] != w[2]}
            return 1
        if w[0] == "players":
            op, holder, obj = w[1], w[2], w[3]
            if obj not in self.objectives:
                raise Unsupported(f"objective {obj} used before it was added")
            key, cur = (holder, obj), self.scores.get((holder, obj), 0)
            if op == "set":
                self.scores[key] = int(w[4])
            elif op == "add":
                self.scores[key] = cur + int(w[4])
            elif op == "remove":
                self.scores[key] = cur - int(w[4])
            elif op == "operation":
                other = self.scores.get((w[5], w[6]), 0)
                ops = {"=": lambda a, b: b, "+=": lambda a, b: a + b, "-=": lambda a, b: a - b,
                       "*=": lambda a, b: a * b, "<": min, ">": max}
                if w[4] not in ops:
                    raise Unsupported("scoreboard operation " + w[4])
                self.scores[key] = ops[w[4]](cur, other)
            else:
                raise Unsupported("scoreboard players " + op)
            return self.scores[key]
        raise Unsupported("scoreboard " + " ".join(w))

    def execute(self, rest):
        w, store = rest.split(), None
        i = 0
        while i < len(w):
            if w[i] in ("if", "unless"):
                want = w[i] == "if"
                if w[i + 1] == "score" and w[i + 4] == "matches":
                    ok = in_range(self.scores.get((w[i + 2], w[i + 3]), 0), w[i + 5])
                    i += 6
                elif w[i + 1] == "predicate":
                    ok = self.predicate(w[i + 2])
                    i += 3
                else:
                    raise Unsupported("execute " + rest)
                if ok != want:
                    return 0
            elif w[i:i + 3] == ["store", "result", "score"]:
                store = (w[i + 3], w[i + 4])
                i += 5
            elif w[i] == "run":
                result = self.command(" ".join(w[i + 1:]))
                if store:
                    if store[1] not in self.objectives:
                        raise Unsupported(f"objective {store[1]} used before it was added")
                    self.scores[store] = result
                return result
            else:
                raise Unsupported("execute " + rest)
        return 1


def rehearse(fid="scarecrow:forecast", load=True, **weather):
    """The chat lines a function would print, after /reload (the load tag) if load is set."""
    field = Field(**weather)
    if load:
        with open(function_tags(field.pack)["minecraft:load"], encoding="utf-8") as f:
            for v in json.load(f)["values"]:
                field.call(v)
        field.chat.clear()
    if fid == "scarecrow:crows":
        field.call("scarecrow:observe")   # the roll call reads the last reading; take one first
    field.call(fid)
    return field.chat


# --------------------------------------------------------------------------
# The zip
# --------------------------------------------------------------------------

def build(pack=PACK, out=None):
    out = out or os.path.join(WORK, "scarecrow-station.zip")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for d, dirs, files in os.walk(pack):
            dirs.sort()
            for f in sorted(files):
                p = os.path.join(d, f)
                info = zipfile.ZipInfo(rel(p, pack), date_time=(2026, 12, 13, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                with open(p, "rb") as fh:
                    z.writestr(info, fh.read())
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description="The Scarecrow Weather Station, without Minecraft.")
    sub = ap.add_subparsers(dest="what")
    sub.add_parser("check", help="inspect the pack")
    for name in ("bulletin", "run"):
        p = sub.add_parser(name)
        if name == "run":
            p.add_argument("function")
        p.add_argument("--sky", choices=sorted(SKIES), default="clear")
        p.add_argument("--wind", type=int, choices=range(8), metavar="0-7", help="crows blown off (default: random)")
        p.add_argument("--time", type=int, default=6000, help="daytime ticks (0 sunrise, 6000 noon)")
        p.add_argument("--seed", type=int)
    sub.add_parser("build", help="zip the pack into work/")
    a = ap.parse_args(argv)

    if a.what in (None, "check"):
        problems = check()
        for p in problems:
            print("  x " + p)
        n = len(functions())
        if problems:
            print(f"The inspector is not satisfied ({len(problems)} problem{'s' * (len(problems) != 1)}).")
            return 1
        print(f"The inspector is satisfied: pack_format {PACK_FORMAT}, {n} functions, every call, tag and "
              f"predicate found, every command known, every byte ASCII, the sponsor credited.")
        if a.what is None:
            print()
            a = ap.parse_args(["bulletin", "--sky", "rain", "--wind", "4", "--time", "13000"])
        else:
            return 0
    if a.what == "build":
        print("Built " + os.path.relpath(build(), os.getcwd()))
        return 0
    fid = "scarecrow:forecast" if a.what == "bulletin" else a.function
    if fid not in functions():
        print(f"There is no function {fid}. The scarecrow shrugs (slowly, it is straw).", file=sys.stderr)
        return 2
    print(f"(A rehearsal: sky {a.sky}, {'random wind' if a.wind is None else f'{a.wind} crows blown off'}, "
          f"daytime {a.time}. In the game, type /function {fid}.)\n")
    print("\n".join(rehearse(fid, sky=a.sky, wind=a.wind, time=a.time, seed=a.seed)))
    return 0


if __name__ == "__main__":
    sys.exit(main())

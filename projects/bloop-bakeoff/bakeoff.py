#!/usr/bin/env python3
"""The Great Semicolon Bake-Off, judged by Bloop. Bakers enter by sending a Minecraft save over the LAN.

    python3 bakeoff.py host                          # terminal 1: put up the tent (127.0.0.1 only)
    python3 bakeoff.py submit level.dat --name Ada   # terminal 2: enter a bake
    python3 bakeoff.py scores                        # ask the tent for the leaderboard
    python3 bakeoff.py judge level.dat               # no network: Bloop tastes one file
    python3 bakeoff.py demo                          # one terminal: a whole bake-off with the fixtures

An entry is a Minecraft Java Edition save: a world's level.dat (the single player's inventory is
in Data.Player.Inventory, the bake's title is Data.LevelName) or a player's playerdata/<uuid>.dat.
nbt.py reads it. What counts as baking: cake, cookie, bread, pumpkin pie (and, generously, a
baked potato), wherever they are in the inventory or ender chest, inside shulker boxes and
bundles too, old saves (Count) and new (count, components) alike.

Bloop judges by eating. He marks three things:
  crumb factor   how crumbly the bake is (a cookie is a 9, a cake a 3), out of 10
  semicolons     every ; in the item names, the lore and the world's name: two marks each, up to 20
  clean plate    5 if there is nothing left after tasting. There is usually nothing left.
A bake with no semicolons in it at all: Bloop leaves one, as a protest.

By default the tent is on 127.0.0.1 and nowhere else. --lan opens it to the whole local network
(0.0.0.0): anyone on your network can then send it a file. Nothing here ever talks to the internet,
and the tent only ever reads what it is sent; it never writes a save anywhere.

The wire: the baker sends one line, BAKE <length> <name>, then exactly <length> bytes of the file;
the tent answers one line of JSON (Bloop's verdict). SCORES asks for the leaderboard.
Python 3 standard library only. By Flutter. Gallery CCXIX.
"""
import argparse
import ipaddress
import json
import os
import socket
import socketserver
import sys
import threading

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nbt  # noqa: E402

LOOPBACK = "127.0.0.1"
EVERYWHERE = "0.0.0.0"
PORT = 5959
MAX_ENTRY = 4 * 1024 * 1024
FIXTURES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures")

# How crumbly each bake is, out of 10. Nothing else is baking.
CRUMB = {"minecraft:cookie": 9, "minecraft:bread": 6, "minecraft:pumpkin_pie": 4, "minecraft:cake": 3,
         "minecraft:baked_potato": 2}
NICE = {"minecraft:cookie": "cookie", "minecraft:bread": "bread", "minecraft:pumpkin_pie": "pumpkin pie",
        "minecraft:cake": "cake", "minecraft:baked_potato": "baked potato"}
# Bloop never eats kale. There is no kale in Minecraft, so these are the nearest things to it.
KALE = ("minecraft:dried_kelp", "minecraft:kelp", "minecraft:seagrass")
# where items keep other items: shulker boxes and bundles, before and after 1.20.5
NESTED = ("Items", "minecraft:container", "minecraft:bundle_contents")


# ---------------------------------------------------------------- reading a bake

def strings_in(value):
    """Every string inside a tag (names and lore are JSON text in strings, or compounds of strings)."""
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for v in value.values():
            yield from strings_in(v)
    elif isinstance(value, nbt.List):
        for v in value:
            yield from strings_in(v)


def items_in(stack_list):
    """Every item stack in an inventory list, and in anything they carry."""
    for entry in stack_list:
        if not isinstance(entry, dict):
            continue
        stack = entry.get("item", entry) if "id" not in entry else entry   # 1.20.5 containers wrap each stack
        if isinstance(stack.get("id"), str):
            yield stack
        tag = stack.get("tag") if isinstance(stack.get("tag"), dict) else {}
        for holder in (tag.get("BlockEntityTag"), stack.get("components"), stack):
            if not isinstance(holder, dict):
                continue
            for key in NESTED:
                inner = holder.get(key)
                if isinstance(inner, list) and inner is not stack_list:
                    yield from items_in(inner)


def count_of(stack):
    n = stack.get("count", stack.get("Count", 1))
    return int(n) if isinstance(n, int) else 1


def entry(blob, baker="a baker"):
    """The bytes of a .dat file -> what was baked. Raises nbt.NBTError on anything that is not NBT."""
    root_name, root = nbt.read(blob)
    data = root.get("Data") if isinstance(root.get("Data"), dict) else None
    player = (data or {}).get("Player") if data else root
    if not isinstance(player, dict):
        player = {}
    title = data.get("LevelName") if data and isinstance(data.get("LevelName"), str) else None
    bakes, semis, kale = {}, 0, 0
    for where in ("Inventory", "EnderItems"):
        inv = player.get(where)
        if not isinstance(inv, list):
            continue
        for stack in items_in(inv):
            if count_of(stack) <= 0:        # an empty stack is air, however it is labelled
                continue
            if stack["id"] in KALE:
                kale += count_of(stack)
            elif stack["id"] in CRUMB:
                bakes[stack["id"]] = bakes.get(stack["id"], 0) + count_of(stack)
                semis += sum(s.count(";") for s in strings_in({k: v for k, v in stack.items() if k != "id"}))
    if title:
        semis += title.count(";")
    return {"baker": baker, "title": title or f"{baker}'s bake", "bakes": bakes, "semicolons": semis,
            "kale": kale, "kind": "level.dat" if data else "player .dat"}


def judge(bake):
    """Bloop tastes it. Returns the bake with his marks and his remarks."""
    v = _judge(bake)
    if bake.get("kale"):
        v["remark"] += (f" He pushes the {bake['kale']} bit{'s' * (bake['kale'] > 1)} of kelp to the edge of the plate "
                        "with one claw. It looks too much like kale. He does not eat kale.")
    return v


def _judge(bake):
    total = sum(bake["bakes"].values())
    v = dict(bake)
    if not total:
        v.update(crumb=0.0, semicolon_marks=min(20, 2 * bake["semicolons"]), clean_plate=0, eaten=0, left=0,
                 score=float(min(20, 2 * bake["semicolons"])),
                 remark="Bloop looks everywhere for something baked. There is nothing. He eats the semicolons out "
                        "of the world's name instead." if bake["semicolons"] else
                        "Bloop looks everywhere for something baked. There is nothing, not even a semicolon. "
                        "He eats the file's name tag, out of spite.")
        return v
    crumb = round(sum(n * CRUMB[i] for i, n in bake["bakes"].items()) / total, 1)
    left = 0 if bake["semicolons"] else 1
    marks = min(20, 2 * bake["semicolons"])
    clean = 5 if not left else 0
    v.update(crumb=crumb, semicolon_marks=marks, clean_plate=clean, eaten=total - left, left=left,
             score=round(crumb + marks + clean, 1))
    favourite = max(bake["bakes"], key=lambda i: (bake["bakes"][i] * CRUMB[i], i))
    if bake["semicolons"] >= 5:
        v["remark"] = f"Bloop eats all {total} without stopping, semicolons first. Then he licks the {NICE[favourite]} tin."
    elif bake["semicolons"]:
        v["remark"] = f"Bloop eats all {total}. He finds the semicolon{'s' * (bake['semicolons'] > 1)} and makes a happy noise."
    else:
        v["remark"] = (f"Bloop eats {total - 1} and leaves one {NICE[favourite]}, pointedly, in the middle of the plate. "
                       "There was not a single semicolon in it.")
    return v


def card(v):
    """Bloop's score card, for a terminal."""
    bakes = ", ".join(f"{n} {NICE[i]}" for i, n in sorted(v["bakes"].items())) or "nothing baked"
    return "\n".join([
        f"  {v['title']}  (by {v['baker']}, a {v['kind']})",
        f"    on the plate: {bakes}",
        f"    crumb factor {v['crumb']}/10 · semicolons {v['semicolons']} ({v['semicolon_marks']}/20) · "
        f"clean plate {v['clean_plate']}/5 · left after tasting: {v['left']}",
        f"    {v['remark']}",
        f"    BLOOP'S MARK: {v['score']}/35",
    ])


# ---------------------------------------------------------------- the tent (server)

class Tent(socketserver.ThreadingTCPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, host=LOOPBACK, port=PORT, quiet=False):
        self.entries, self.lock, self.quiet = [], threading.Lock(), quiet
        super().__init__((host, port), Baker)

    @property
    def port(self):
        return self.server_address[1]

    def leaderboard(self):
        with self.lock:
            return sorted(self.entries, key=lambda v: (-v["score"], v["baker"]))


class Baker(socketserver.StreamRequestHandler):
    timeout = 10

    def reply(self, obj):
        self.wfile.write((json.dumps(obj) + "\n").encode())

    def handle(self):
        try:
            line = self.rfile.readline(512).decode("utf-8", "replace").strip()
        except OSError:
            return
        if line == "SCORES":
            return self.reply({"scores": self.server.leaderboard()})
        parts = line.split(" ", 2)
        if len(parts) < 2 or parts[0] != "BAKE" or not parts[1].isdigit():
            return self.reply({"error": "Say BAKE <length> <name>, then send the file."})
        n, name = int(parts[1]), (parts[2] if len(parts) > 2 else "").strip()[:40] or "a baker"
        if not 0 < n <= MAX_ENTRY:
            return self.reply({"error": f"An entry is 1 byte to {MAX_ENTRY // 1024 // 1024} MiB. Bloop has a small mouth."})
        try:
            blob = self.rfile.read(n)
        except OSError:
            return
        if len(blob) != n:
            return self.reply({"error": f"The bake arrived half-eaten ({len(blob)} of {n} bytes)."})
        try:
            v = judge(entry(blob, name))
        except nbt.NBTError as e:
            return self.reply({"error": f"That is not a Minecraft save Bloop can read: {e}"})
        with self.server.lock:
            self.server.entries.append(v)
        if not self.server.quiet:
            print(card(v), flush=True)
        self.reply({"verdict": v})


# ---------------------------------------------------------------- the baker (client)

def is_loopback(host):
    try:
        return ipaddress.ip_address(socket.gethostbyname(host)).is_loopback
    except (OSError, ValueError):
        return False


def talk(host, port, first_line, body=b"", timeout=10):
    with socket.create_connection((host, port), timeout=timeout) as s:
        s.sendall(first_line.encode() + b"\n" + body)
        with s.makefile("rb") as f:
            answer = f.readline(1 << 20)
    if not answer:
        raise ConnectionError("the tent said nothing")
    return json.loads(answer)


def submit(host, port, blob, name, timeout=10):
    return talk(host, port, f"BAKE {len(blob)} {' '.join(name.split())}", blob, timeout)


def scores(host, port, timeout=10):
    return talk(host, port, "SCORES", timeout=timeout)["scores"]


# ---------------------------------------------------------------- the command line

DEMO = [("flutter-level.dat", "Flutter"), ("dusty-player.dat", "Dusty"),
        ("sir-bartholomew-level.dat", "Sir Bartholomew"), ("gerald-level.dat", "Gerald"),
        ("not-a-save.dat", "a stranger")]


def demo(out=print):
    tent = Tent(LOOPBACK, 0, quiet=True)
    threading.Thread(target=tent.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True).start()
    try:
        out(f"THE GREAT SEMICOLON BAKE-OFF. The tent is up on {LOOPBACK}:{tent.port} (this machine only).")
        out("Bloop is the judge. Bloop judges by eating.\n")
        for fname, baker in DEMO:
            with open(os.path.join(FIXTURES, fname), "rb") as f:
                blob = f.read()
            out(f"{baker} sends {fname} ({len(blob)} bytes) over the LAN...")
            answer = submit(LOOPBACK, tent.port, blob, baker)
            out(card(answer["verdict"]) if "verdict" in answer else f"  The tent says: {answer['error']}")
            out("")
        out("THE LEADERBOARD")
        for i, v in enumerate(scores(LOOPBACK, tent.port), 1):
            out(f"  {i}. {v['baker']:<16} {v['score']:>5}/35  {v['title']}")
        out("\nThere is nothing left in the tent. There is usually nothing left.")
    finally:
        tent.shutdown()
        tent.server_close()
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="The Great Semicolon Bake-Off, judged by Bloop, entered with Minecraft saves.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    h = sub.add_parser("host", help="put up the tent (the server)")
    h.add_argument("--port", type=int, default=PORT)
    h.add_argument("--lan", action="store_true",
                   help="open to the whole local network (0.0.0.0); anyone on your network can send a file")
    for name in ("submit", "scores"):
        c = sub.add_parser(name, help="enter a bake" if name == "submit" else "ask for the leaderboard")
        if name == "submit":
            c.add_argument("file", help="a level.dat or playerdata/<uuid>.dat")
            c.add_argument("--name", default="a baker")
        c.add_argument("--host", default=LOOPBACK)
        c.add_argument("--port", type=int, default=PORT)
        c.add_argument("--lan", action="store_true", help="allow a tent that is not on this machine")
    j = sub.add_parser("judge", help="Bloop tastes one file, no network")
    j.add_argument("file")
    sub.add_parser("demo", help="a whole bake-off in one terminal, on 127.0.0.1, with the fixtures")
    args = ap.parse_args(argv)

    if args.cmd == "demo":
        return demo()
    if args.cmd == "judge":
        with open(args.file, "rb") as f:
            blob = f.read()
        try:
            print(card(judge(entry(blob, os.path.basename(args.file)))))
        except nbt.NBTError as e:
            print(f"Bloop sniffs it and backs away: {e}")
            return 1
        return 0
    if args.cmd == "host":
        host = EVERYWHERE if args.lan else LOOPBACK
        if args.lan:
            print("LAN MODE: the tent is open on 0.0.0.0. Anyone on your local network can send it a file. "
                  "Ctrl-C takes the tent down.", flush=True)
        tent = Tent(host, args.port)
        print(f"The tent is up on {host}:{tent.port}. Bloop is waiting, fork in hand. Ctrl-C takes it down.", flush=True)
        try:
            tent.serve_forever(poll_interval=0.2)
        except KeyboardInterrupt:
            print("\nThe tent comes down. Bloop has eaten the bunting.")
        finally:
            tent.server_close()
        return 0

    if not args.lan and not is_loopback(args.host):
        print(f"{args.host} is not this machine. Bakers stay on 127.0.0.1 unless you add --lan.")
        return 2
    if args.cmd == "submit":
        with open(args.file, "rb") as f:
            blob = f.read()
    try:
        if args.cmd == "scores":
            for i, v in enumerate(scores(args.host, args.port), 1):
                print(f"  {i}. {v['baker']:<16} {v['score']:>5}/35  {v['title']}")
            return 0
        answer = submit(args.host, args.port, blob, args.name)
    except (ConnectionError, socket.timeout, OSError) as e:
        print(f"Nobody is at {args.host}:{args.port} ({e}). Put the tent up first: python3 bakeoff.py host")
        return 1
    if "error" in answer:
        print(f"The tent says: {answer['error']}")
        return 1
    print(card(answer["verdict"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())

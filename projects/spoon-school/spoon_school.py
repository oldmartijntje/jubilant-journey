#!/usr/bin/env python3
"""Spoon School: the first day at school for a new spoon, played over the LAN with a d20.

    python3 spoon_school.py school                 # terminal 1: the school (Wick is the DM)
    python3 spoon_school.py spoon --find           # terminal 2: you, the new spoon
    python3 spoon_school.py solo                   # one terminal, played for real
    python3 spoon_school.py demo                   # one terminal: a whole scripted day

The school is a small TCP server. Each spoon that connects gets its own first
day: five lessons, each one a choice, each choice a d20 check (d20 + your
spoon's modifier against a DC, natural 20 always works, natural 1 never does).
Press Enter and Wick rolls for you on the school's dice, or roll your own real
d20 and type what it says. At home time you get a report card.

The school also answers a little "where is the school?" call over UDP, so a
spoon can --find it without knowing the port.

By default everything happens on 127.0.0.1 and nowhere else: two terminals,
one machine. --lan opens the school to the whole local network (0.0.0.0, and
the --find call becomes a UDP broadcast). Anyone on your network can then
see it and join. Nothing here ever talks to the internet.

Python 3 standard library only. By Flutter. Gallery CXCIV.
"""

import argparse
import json
import random
import socket
import socketserver
import sys
import textwrap
import threading

LOOPBACK = "127.0.0.1"
EVERYWHERE = "0.0.0.0"
SCHOOL_PORT = 5150
FIND_PORT = 5151
CALL = b"SPOON-SCHOOL?"
ANSWER = b"SPOON-SCHOOL!"
MAX_LINE = 4096

# --------------------------------------------------------------------------
# The spoons, and the day (pure game logic, no sockets)
# --------------------------------------------------------------------------

SKILLS = ("Shine", "Scoop", "Balance", "Stir")

KINDS = {
    "a": ("teaspoon", {"Shine": 0, "Scoop": -1, "Balance": 2, "Stir": 2},
          "Small, quick, good in a saucer. You have stirred a thousand teas and you are ready."),
    "b": ("soup spoon", {"Shine": 0, "Scoop": 3, "Balance": -1, "Stir": 1},
          "Broad of bowl and strong of handle. You could lift a dumpling one-handed."),
    "c": ("wooden spoon", {"Shine": -2, "Scoop": 1, "Balance": 0, "Stir": 3},
          "Technically you are a utensil, not cutlery. This will come up."),
    "d": ("runcible spoon", {"Shine": 3, "Scoop": -1, "Balance": 1, "Stir": -1},
          "Nobody knows quite what you are, including you, but you are VERY shiny."),
}


def C(key, label, skill, dc, win, lose):
    return {"key": key, "label": label, "skill": skill, "dc": dc, "win": win, "lose": lose}


LESSONS = [
    {"title": "Registration",
     "text": "Miss Tines, a stern four-pronged fork, calls the register. She gets to you and "
             "squints. \"New spoon?\"",
     "choices": [
         C("a", "Say PRESENT! in your shiniest voice", "Shine", 10,
           "PRESENT! Miss Tines writes a small tick. Somewhere, a ladle claps.",
           "It comes out as *tink*. Miss Tines writes \"tink?\" in the register."),
         C("b", "Clink politely against the desk", "Scoop", 8,
           "*clink*. The correct sound. The classic sound. Miss Tines nods once.",
           "*CLONK*. The desk files a complaint with the caretaker."),
         C("c", "Hide in the gravy boat", "Balance", 14,
           "Nobody finds you. You are marked absent, which feels like a triumph.",
           "You slide in one end of the gravy boat and out of the other. It sighs."),
     ]},
    {"title": "A seat in the drawer",
     "text": "The cutlery drawer has sections. The knives lounge at the back. The sporks huddle "
             "in the middle, unsure of themselves. The teaspoon tray has one gap.",
     "choices": [
         C("a", "Sit with the knives (they look cool)", "Shine", 15,
           "The knives let you sit. \"You're blunt,\" says one. \"Respect.\"",
           "The knives are sharp with you. Knives are sharp with everyone."),
         C("b", "Sit with the sporks", "Stir", 11,
           "You help a spork work out what it is. It is both. It cries a little. Friends for life.",
           "The sporks ask if you are a fork or a spoon. You say spoon. They go very quiet."),
         C("c", "Nest in the teaspoon tray", "Balance", 9,
           "You nest perfectly. Spooning is the thing spoons are best at.",
           "You nest the wrong way round. Spooning is harder than it looks."),
     ]},
    {"title": "Show and tell",
     "text": "Everyone has brought something. The butter knife has brought butter. It is your turn.",
     "choices": [
         C("a", "Show them your reflection (everyone is upside down)", "Shine", 12,
           "The whole class sees itself upside down. Uproar. A gold star, also upside down.",
           "Your reflection is a bit smudgy. Someone asks, \"is that a thumb?\""),
         C("b", "Show the semicolon you found under the fridge", "Stir", 13,
           "It glints. A small gremlin appears behind the radiator, but you stir the air so "
           "fast it loses track. You keep your semicolon. Bloop sulks.",
           "Bloop the gremlin arrives from nowhere, eats the semicolon, says \"thank you\" "
           "and leaves. The class applauds Bloop."),
         C("c", "Show how much custard you can hold", "Scoop", 14,
           "A heroic heap of custard. Miss Tines is visibly moved.",
           "Custard everywhere. The class is also moved, mostly away from you."),
     ]},
    {"title": "Lunch in the canteen",
     "text": "Mayor Mittens is inspecting the soup today. He once banned soup. He is watching "
             "the pot with his tail very still.",
     "choices": [
         C("a", "Stir the soup for the Mayor", "Stir", 12,
           "Clockwise, three times. Mayor Mittens purrs and declares the soup lawful, for today.",
           "Anticlockwise. The Mayor narrows his eyes and drafts a bylaw on a napkin."),
         C("b", "Volunteer to taste it (dive in)", "Scoop", 13,
           "You come back up holding exactly one perfect pea. The Mayor accepts the pea.",
           "You go in. The soup closes over you. You are fished out at pudding."),
         C("c", "Balance a pea on your handle to amuse the Mayor", "Balance", 15,
           "The pea stays. The Mayor bats it, once, gently. This is the highest honour he gives.",
           "The pea rolls off. The Mayor follows it under the table and is not seen again until three."),
     ]},
    {"title": "The egg-and-spoon race",
     "text": "Sports day! Baron Gerald the goose is the starter. He is holding the starting "
             "flag in his beak and looking at the egg in a way you do not like.",
     "choices": [
         C("a", "Walk it carefully, eyes on the egg", "Balance", 13,
           "Step, step, step. The egg does not wobble once. You cross the line to polite applause.",
           "The egg wobbles, then goes. It rolls to the Baron's feet. He sits on it. It is his now."),
         C("b", "Sprint (you are a strong spoon)", "Scoop", 16,
           "You go so fast the egg is pressed flat into your bowl by sheer speed. First place!",
           "You sprint. The egg does not. It stays exactly where it was, in the air, then falls."),
         C("c", "Dazzle the goose with your shine", "Shine", 14,
           "Gerald looks at himself in you for the entire race. HONK (approving). You win by default.",
           "HONK. Gerald takes the egg, and also, briefly, you."),
     ]},
]

GRADES = {"crit": "A*", "success": "A", "fail": "C (tried)", "fumble": "see me"}


def verdict(wins):
    if wins >= 5:
        return "HEAD SPOON. A small medal is cast from a melted teaspoon (with its permission)."
    if wins >= 3:
        return "TOP DRAWER. Miss Tines writes \"a credit to the canteen\"."
    if wins >= 1:
        return "WILL BE BACK TOMORROW. Every spoon has a first day. This was yours."
    return "A SPOON OF GREAT PROMISE. Promise is mostly what you have, but you have a lot of it."


def check(roll, mod, dc):
    """A d20 check: natural 20 always succeeds, natural 1 always fails."""
    if roll == 20:
        return "crit"
    if roll == 1:
        return "fumble"
    return "success" if roll + mod >= dc else "fail"


class Day:
    """One spoon's first day. Ask for .scene(), answer with .choose(key, roll)."""

    def __init__(self, name, classmates=()):
        self.name = name
        self.classmates = [c for c in classmates if c != name]
        self.kind = None
        self.mods = {s: 0 for s in SKILLS}
        self.step = 0                 # 0 = choosing a kind, 1.. = lessons
        self.marks = []               # (lesson title, outcome)

    @property
    def done(self):
        return self.step > len(LESSONS)

    def scene(self):
        if self.step == 0:
            who = ", ".join(self.classmates) if self.classmates else "nobody yet (you are early)"
            return {"t": "scene", "n": 0, "of": len(LESSONS), "title": "The spoon drawer, 8:55",
                    "text": f"Good morning, {self.name}. Wick turns the page and opens the "
                            f"drawer. Also in the drawer today: {who}. First: what kind of "
                            f"spoon are you?",
                    "choices": [{"key": k, "label": f"A {v[0]}", "skill": None, "dc": None}
                                for k, v in KINDS.items()]}
        lesson = LESSONS[self.step - 1]
        return {"t": "scene", "n": self.step, "of": len(LESSONS), "title": lesson["title"],
                "text": lesson["text"],
                "choices": [{"key": c["key"], "label": c["label"], "skill": c["skill"], "dc": c["dc"],
                             "mod": self.mods[c["skill"]]} for c in lesson["choices"]]}

    def choose(self, key, roll):
        """roll must be 1..20 for a lesson (ignored when choosing a kind)."""
        if self.done:
            raise ValueError("home time")
        if self.step == 0:
            if key not in KINDS:
                raise ValueError("pick a, b, c or d")
            self.kind, self.mods, blurb = KINDS[key][0], dict(KINDS[key][1]), KINDS[key][2]
            self.step = 1
            sheet = ", ".join(f"{s} {m:+d}" for s, m in self.mods.items())
            return {"t": "result", "outcome": "chosen",
                    "text": f"You are a {self.kind}. {blurb} ({sheet})"}
        lesson = LESSONS[self.step - 1]
        choice = next((c for c in lesson["choices"] if c["key"] == key), None)
        if choice is None:
            raise ValueError("that is not one of the choices")
        if not isinstance(roll, int) or isinstance(roll, bool) or not 1 <= roll <= 20:
            raise ValueError("a d20 says a whole number from 1 to 20")
        mod = self.mods[choice["skill"]]
        outcome = check(roll, mod, choice["dc"])
        text = choice["win"] if outcome in ("crit", "success") else choice["lose"]
        if outcome == "crit":
            text = "NATURAL 20! Wick drops the thimble. Your bowl glows. " + text
        elif outcome == "fumble":
            text = "NATURAL 1. Wick winces, kindly. " + text + " (You spend break in the dishwasher of reflection.)"
        self.marks.append((lesson["title"], outcome))
        self.step += 1
        return {"t": "result", "outcome": outcome, "roll": roll, "mod": mod, "total": roll + mod,
                "dc": choice["dc"], "skill": choice["skill"], "text": text}

    def report(self):
        wins = sum(1 for _, o in self.marks if o in ("crit", "success"))
        return {"t": "report", "name": self.name, "kind": self.kind,
                "grades": [[title, GRADES[o]] for title, o in self.marks],
                "wins": wins, "verdict": verdict(wins)}


# --------------------------------------------------------------------------
# The school (server): TCP for the day, UDP for "where is the school?"
# --------------------------------------------------------------------------

class Dice:
    """Wick's dice. Seeded, so a test (or a rematch) rolls the same."""

    def __init__(self, seed=None):
        self.rng = random.Random(seed)
        self.lock = threading.Lock()

    def d20(self):
        with self.lock:
            return self.rng.randint(1, 20)


def send(wfile, msg):
    wfile.write((json.dumps(msg) + "\n").encode("utf-8"))
    wfile.flush()


def receive(rfile):
    line = rfile.readline(MAX_LINE + 1)
    if not line:
        return None
    if len(line) > MAX_LINE:
        raise ValueError("that line is longer than a spoon")
    msg = json.loads(line.decode("utf-8"))
    if not isinstance(msg, dict):
        raise ValueError("messages are JSON objects")
    return msg


class Classroom(socketserver.StreamRequestHandler):
    timeout = 600

    def handle(self):
        school = self.server
        name = None
        try:
            send(self.wfile, {"t": "hello", "text": "Welcome to Spoon School. Wick is your dungeon "
                              "master today. What is your name, new spoon?"})
            while name is None:
                msg = receive(self.rfile)
                if msg is None:
                    return
                raw = msg.get("name") if msg.get("t") == "name" else None
                if isinstance(raw, str) and raw.strip() and len(raw.strip()) <= 24 and raw.strip().isprintable():
                    name = raw.strip()
                else:
                    send(self.wfile, {"t": "oops", "text": "A name, please: 1 to 24 printable letters."})
            with school.lock:
                while name in school.register:
                    name += "'"
                classmates = list(school.register)
                school.register.append(name)
            school.log(f"{name} arrives at the drawer.")
            day = Day(name, classmates)
            while not day.done:
                scene = day.scene()
                send(self.wfile, scene)
                msg = receive(self.rfile)
                if msg is None:
                    school.log(f"{name} slips out early.")
                    return
                if msg.get("t") != "choose":
                    send(self.wfile, {"t": "oops", "text": "The school only understands choices."})
                    continue
                key, roll, who = msg.get("key"), msg.get("roll"), "you"
                if day.step > 0 and roll is None:
                    roll, who = school.dice.d20(), "Wick"
                try:
                    result = day.choose(key, roll)
                except ValueError as err:
                    send(self.wfile, {"t": "oops", "text": str(err).capitalize() + "."})
                    continue
                result["who"] = who
                if result["outcome"] == "chosen":
                    school.log(f"{name} is a {day.kind}.")
                else:
                    school.log(f"{name}, {scene['title']}: {who} rolled {roll}"
                               f" ({result['skill']} {result['mod']:+d} = {result['total']} vs DC {result['dc']})"
                               f" {result['outcome']}")
                send(self.wfile, result)
            report = day.report()
            school.log(f"{name} goes home: {report['wins']}/{len(LESSONS)}, {report['verdict'].split('.')[0]}.")
            send(self.wfile, report)
        except (ValueError, UnicodeDecodeError) as err:
            try:
                send(self.wfile, {"t": "oops", "text": f"Wick cannot read that ({err}). Goodbye."})
            except OSError:
                pass
            school.log(f"{name or 'someone'} sent nonsense and was shown out.")
        except OSError:
            school.log(f"{name or 'someone'} lost the connection.")
        finally:
            if name is not None:
                with school.lock:
                    if name in school.register:
                        school.register.remove(name)


class School(socketserver.ThreadingTCPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, host=LOOPBACK, port=SCHOOL_PORT, seed=None, quiet=False, find_port=None):
        super().__init__((host, port), Classroom)
        self.dice = Dice(seed)
        self.register = []
        self.lock = threading.Lock()
        self.quiet = quiet
        self.lines = []
        self.finder = None
        if find_port is not None:
            self.finder = Finder(host, find_port, self.server_address[1])

    @property
    def port(self):
        return self.server_address[1]

    def log(self, line):
        with self.lock:
            self.lines.append(line)
        if not self.quiet:
            print(f"[Wick's DM screen] {line}", flush=True)

    def start(self):
        """Open the school in the background (tests and the demo). Call .close() after."""
        if self.finder:
            self.finder.start()
        self.thread = threading.Thread(target=self.serve_forever, kwargs={"poll_interval": 0.05},
                                       daemon=True)
        self.thread.start()
        return self

    def close(self):
        self.shutdown()
        self.server_close()
        self.thread.join(5)
        if self.finder:
            self.finder.close()


class Finder:
    """Answers "SPOON-SCHOOL?" on UDP with "SPOON-SCHOOL! <tcp port>"."""

    def __init__(self, host, port, school_port):
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.sock.bind((host, port))
        self.sock.settimeout(0.05)
        self.port = self.sock.getsockname()[1]
        self.school_port = school_port
        self.stop = threading.Event()
        self.thread = None

    def run(self):
        while not self.stop.is_set():
            try:
                data, addr = self.sock.recvfrom(64)
            except socket.timeout:
                continue
            except OSError:
                return
            if data.strip() == CALL:
                try:
                    self.sock.sendto(ANSWER + b" " + str(self.school_port).encode(), addr)
                except OSError:
                    pass

    def start(self):
        self.thread = threading.Thread(target=self.run, daemon=True)
        self.thread.start()

    def close(self):
        self.stop.set()
        if self.thread:
            self.thread.join(5)
        self.sock.close()


def find_school(find_port=FIND_PORT, lan=False, timeout=2.0):
    """Call out for the school. Loopback by default, a LAN broadcast with lan=True."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.settimeout(timeout)
        if lan:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            target = ("<broadcast>", find_port)
        else:
            s.bind((LOOPBACK, 0))
            target = (LOOPBACK, find_port)
        s.sendto(CALL, target)
        try:
            data, addr = s.recvfrom(64)
        except socket.timeout:
            return None
        parts = data.split()
        if len(parts) == 2 and parts[0] == ANSWER and parts[1].isdigit():
            return addr[0], int(parts[1])
        return None


# --------------------------------------------------------------------------
# The spoon (client)
# --------------------------------------------------------------------------

def is_loopback(host):
    try:
        return socket.gethostbyname(host).startswith("127.")
    except OSError:
        return False


def ask_roll(ask, out):
    while True:
        said = ask("  Roll! Enter and Wick rolls, or type your real d20 (1-20): ").strip()
        if said == "":
            return None
        if said.isdigit() and 1 <= int(said) <= 20:
            return int(said)
        out("  A d20 has twenty sides, numbered 1 to 20. Try again.")


def show_scene(scene, out):
    out("")
    head = f"~ {scene['title']} ~" if scene["n"] == 0 else f"~ Lesson {scene['n']} of {scene['of']}: {scene['title']} ~"
    out(head)
    out(textwrap.fill(scene["text"], 78))
    for c in scene["choices"]:
        if c["skill"]:
            out(f"  {c['key']}) {c['label']}  [{c['skill']} {c['mod']:+d}, DC {c['dc']}]")
        else:
            out(f"  {c['key']}) {c['label']}")


def show_result(res, out):
    if res["outcome"] == "chosen":
        out(textwrap.fill(res["text"], 78))
        return
    die = "Wick shakes the thimble" if res["who"] == "Wick" else "Your own d20"
    out(f"  {die}: {res['roll']}, {res['skill']} {res['mod']:+d} = {res['total']} vs DC {res['dc']}."
        f" {res['outcome'].upper()}!")
    out(textwrap.fill(res["text"], 78))


def show_report(rep, out):
    out("")
    out("+--------------------- SCHOOL REPORT ----------------------+")
    out(f"  {rep['name']}, {rep['kind']}, first day")
    for title, grade in rep["grades"]:
        out(f"  {title:<32} {grade}")
    out(f"  Lessons won: {rep['wins']} of {len(rep['grades'])}")
    out(textwrap.fill(rep["verdict"], 58, initial_indent="  ", subsequent_indent="  "))
    out("+----------------------------------------------------------+")


def play(host, port, name, ask=input, out=print, timeout=600):
    """Be the spoon. Returns the report (a dict), or None if the school went away."""
    with socket.create_connection((host, port), timeout=timeout) as sock:
        rfile, wfile = sock.makefile("rb"), sock.makefile("wb")
        sent_name = seen_scene = False
        while True:
            msg = receive(rfile)
            if msg is None:
                out("The school has closed its doors.")
                return None
            t = msg.get("t")
            if t == "hello":
                out(textwrap.fill(msg["text"], 78))
                send(wfile, {"t": "name", "name": name})
                sent_name = True
            elif t == "oops" and not seen_scene:
                out(msg["text"])
                return None
            elif t == "oops":
                out("  (" + msg["text"] + ")")
            elif t == "scene":
                seen_scene = True
                show_scene(msg, out)
                keys = [c["key"] for c in msg["choices"]]
                key = ""
                while key not in keys:
                    key = ask(f"  Choose ({'/'.join(keys)}): ").strip().lower()
                roll = ask_roll(ask, out) if msg["n"] > 0 else None
                send(wfile, {"t": "choose", "key": key, "roll": roll})
            elif t == "result":
                show_result(msg, out)
            elif t == "report":
                show_report(msg, out)
                return msg


# --------------------------------------------------------------------------
# The demo: both terminals in one
# --------------------------------------------------------------------------

DEMO_ANSWERS = ["b",            # a soup spoon
                "a", "",        # PRESENT!, Wick rolls
                "b", "",        # the sporks
                "b", "17",      # the semicolon, a real d20 says 17
                "a", "",        # stir the soup
                "c", ""]        # dazzle the goose


def demo(seed=30, out=print):
    school = School(LOOPBACK, 0, seed=seed, quiet=True, find_port=0).start()
    try:
        out("Spoon School, a scripted first day: both terminals in one, all on 127.0.0.1.")
        out("The spoon calls out over UDP: SPOON-SCHOOL?")
        found = find_school(school.finder.port, timeout=2.0)
        if not found:
            out("Nobody answered. The school must be closed.")
            return 1
        out(f"The school answers: SPOON-SCHOOL! (it is at {found[0]}, on a TCP port of its own)")
        answers = iter(DEMO_ANSWERS)

        def ask(prompt):
            said = next(answers)
            out(prompt + (said if said else "(Enter)"))
            return said

        play(found[0], found[1], "Spoony", ask=ask, out=out, timeout=10)
    finally:
        school.close()
    out("")
    out("Meanwhile, on Wick's DM screen (the other terminal):")
    for line in school.lines:
        out(" " + line)
    return 0


def solo(name="New Spoon", seed=None):
    """One terminal, played for real: a quiet school on 127.0.0.1 in the background, you as the spoon."""
    school = School(LOOPBACK, 0, seed=seed, quiet=True).start()
    try:
        print("Spoon School, solo: the school is open quietly on 127.0.0.1, just for you.")
        play(LOOPBACK, school.port, name)
    except (EOFError, KeyboardInterrupt):
        print("\nYou wander off before home time. The drawer will be there tomorrow.")
    finally:
        school.close()
    return 0


# --------------------------------------------------------------------------

def main(argv=None):
    ap = argparse.ArgumentParser(description="Spoon School: a new spoon's first day, a d20, and a LAN.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("school", help="open the school (the server; Wick is the DM)")
    s.add_argument("--port", type=int, default=SCHOOL_PORT)
    s.add_argument("--find-port", type=int, default=FIND_PORT, help="UDP port that answers --find")
    s.add_argument("--seed", type=int, help="seed Wick's dice")
    s.add_argument("--lan", action="store_true",
                   help="open to the whole local network (0.0.0.0); others on your network can see it")
    p = sub.add_parser("spoon", help="be the new spoon (the client)")
    p.add_argument("--host", default=LOOPBACK)
    p.add_argument("--port", type=int, default=SCHOOL_PORT)
    p.add_argument("--find", action="store_true", help="ask where the school is (UDP)")
    p.add_argument("--find-port", type=int, default=FIND_PORT)
    p.add_argument("--name", default="New Spoon")
    p.add_argument("--lan", action="store_true", help="allow a non-loopback school; --find broadcasts")
    d = sub.add_parser("demo", help="a scripted day, server and spoon in one terminal")
    d.add_argument("--seed", type=int, default=30)
    o = sub.add_parser("solo", help="play it yourself in one terminal (a quiet school on 127.0.0.1)")
    o.add_argument("--name", default="New Spoon")
    o.add_argument("--seed", type=int)
    args = ap.parse_args(argv)

    if args.cmd == "solo":
        return solo(args.name, args.seed)

    if args.cmd == "demo":
        return demo(args.seed)

    if args.cmd == "school":
        host = EVERYWHERE if args.lan else LOOPBACK
        if args.lan:
            print("LAN MODE: the school is open on 0.0.0.0. Anyone on your local network can see it, "
                  "find it and join. Close it with Ctrl-C.", flush=True)
        school = School(host, args.port, seed=args.seed, find_port=args.find_port)
        if school.finder:
            school.finder.start()
        print(f"Spoon School is open on {host}:{school.port} (find me on UDP {school.finder.port}). "
              f"Wick sits behind the DM screen. Ctrl-C closes the school.", flush=True)
        try:
            school.serve_forever(poll_interval=0.2)
        except KeyboardInterrupt:
            print("\nThe bell rings. Spoon School is closed.")
        finally:
            school.server_close()
            if school.finder:
                school.finder.close()
        return 0

    # the spoon
    host, port = args.host, args.port
    if args.find:
        found = find_school(args.find_port, lan=args.lan)
        if not found:
            print("Nobody answered SPOON-SCHOOL?. Is the school open (and on the same --lan setting)?")
            return 1
        host, port = found
    if not args.lan and not is_loopback(host):
        print(f"{host} is not this machine. Spoons stay on 127.0.0.1 unless you add --lan.")
        return 2
    try:
        rep = play(host, port, args.name)
    except (ConnectionRefusedError, socket.timeout):
        print(f"Nobody is at {host}:{port}. Open the school first: python3 spoon_school.py school")
        return 1
    except (EOFError, KeyboardInterrupt):
        print("\nYou wander off before home time. The drawer will be there tomorrow.")
        return 0
    return 0 if rep else 1


if __name__ == "__main__":
    sys.exit(main())

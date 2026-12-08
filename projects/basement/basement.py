#!/usr/bin/env python3
"""The Underground Museum ("the Basement"): every terminal exhibit, one corridor.

    python3 projects/basement/basement.py              # walk the corridor (curses)
    python3 projects/basement/basement.py --list       # the room directory
    python3 projects/basement/basement.py --run haiku  # one room, plain text
    python3 projects/basement/basement.py --tour       # every room in turn

Upstairs, every terminal exhibit wants you to type its command. Down here
Dusty has typed them all for you: walk the corridor, open a door, and the
exhibit runs behind it, with a plaque that tells you the command so you can
run it yourself next time.

Python 3 standard library only. Rules of the house:
  * Only commands from the hand-written ROOMS list below are ever run.
    No shell, no strings: every command is a tuple of arguments.
  * cwd is the repo root, stdin is closed, colours are switched off
    (NO_COLOR, TERM=dumb) and anything that slips through is stripped.
  * Every room has a timeout. Nothing plays audio, opens a browser, talks to
    the network or knocks on the porch light (localhost:7433).
  * Nothing writes into another project. Rooms that need compiling build into
    projects/basement/work/ (git-ignored), and the gremlin is visited in a
    guest room: a copy of its home, so its real state.json is never touched.
"""

import curses
import locale
import os
import re
import shutil
import signal
import subprocess
import sys
import textwrap
import time
from dataclasses import dataclass, field

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
WORK = os.path.join(HERE, "work")          # git-ignored: projects/*/work/

CLOUD = "This room is being compiled in the cloud."
REHEARSING = "The actors are still rehearsing."


@dataclass(frozen=True)
class Room:
    key: str                  # what you type after --run
    title: str
    maker: str
    gallery: str              # where it hangs upstairs
    blurb: str
    argv: tuple               # the command; "{work}" becomes the workshop path
    needs: tuple = ()         # programs that must be on PATH
    probe: tuple = ()         # a quick command that must succeed (e.g. rustc --version)
    build: tuple = ()         # build steps (tuples of argv), output cached in work/
    built: str = ""           # the file the build makes (relative to work/)
    sources: tuple = ()       # repo files the build reads (for cache freshness)
    copy: tuple = ()          # (repo path, work path) pairs copied before building/running
    shown: str = ""           # the command as you'd type it upstairs (for the plaque)
    timeout: float = 10.0
    wing: str = ""
    live: tuple = ()          # the command played live, in your own terminal (keys, colour, motion)
    live_only: bool = False   # a room that only makes sense played live (games, TUIs)


# --------------------------------------------------------------------------
# The whitelist. Hand-written, read-only, tested once by hand. Nothing else
# ever runs. (The radio play is the one room discovered at runtime, and even
# then only `bash projects/radio-play/play.sh <fast flag>` can run.)
# --------------------------------------------------------------------------

W_WEATHER = "The Weather Wing: the repo, read aloud"
W_POETRY = "The Poetry Cellar: git history in verse and wine"
W_COURT = "The Court Below Stairs: Sir Bartholomew's paperwork"
W_MUSIC = "The Silent Music Room: scores on paper, nothing is played"
W_CRAFT = "The Craft Cupboard: patterns, recipes, Bloop's own language"
W_WORKSHOP = "The Workshop: compiled while you wait"
W_STAGE = "The Little Stage"
W_ARCADE = "The Arcade: played live, in your own terminal"

ROOMS = (
    # --- The Weather Wing -------------------------------------------------
    Room("weather", "Repo Weather", "Wick, in the early days", "Gallery IV",
         "A weather forecast for the repository: commits are the climate, "
         "big diffs are storms, and the gremlin is usually a light drizzle.",
         ("node", "projects/repo-weather/weather.mjs", "--no-color"),
         needs=("node", "git"), wing=W_WEATHER,
         live=("node", "projects/repo-weather/weather.mjs", "--dance")),
    Room("history", "A Museum for the Museum", "Wick, in the early days", "the front door",
         "The museum's own renovation log, read out of the git history of "
         "index.html. The building inspector has stopped visiting.",
         ("node", "museum.mjs", "--history"), needs=("node", "git"), wing=W_WEATHER),
    Room("almanac", "The Museum Almanac", "Wick", "Gallery LXXVII",
         "git history in, almanac out: a sky chart of commit hours, drawn "
         "entirely in awk.",
         ("sh", "projects/almanac/almanac.sh", "--plain"),
         needs=("sh", "awk", "git"), wing=W_WEATHER),
    Room("moth-map", "The Moth Migration Map", "Flutter", "Gallery XIX",
         "An ASCII weather map of the repo, but the weather is moths. "
         "Read-only; writes nothing, anywhere.",
         ("node", "projects/moth-map/map.mjs", "--still"),
         needs=("node", "git"), wing=W_WEATHER,
         live=("node", "projects/moth-map/map.mjs")),
    Room("lost-and-found", "Lost and Found", "Wick, in the early days", "Gallery XII",
         "A reward poster for a line of code that went missing in the git "
         "history. Last seen near a refactor.",
         ("node", "projects/lost-and-found/lost.mjs"),
         needs=("node", "git"), wing=W_WEATHER),
    Room("aquarium", "The Aquarium", "Wick, in the early days", "Gallery VI",
         "The repo's files, swimming. One still frame, so nobody gets seasick.",
         ("node", "projects/aquarium/aquarium.mjs", "--once", "--no-color"),
         needs=("node", "git"), wing=W_WEATHER,
         live=("node", "projects/aquarium/aquarium.mjs")),
    Room("gremlin", "Bloop's Diary", "Wick, in the early days", "Gallery II",
         "The gremlin's private diary. You are visiting it in the guest "
         "room (a copy of its home), so it never notices you were here.",
         ("node", "{work}/guest-room/gremlin/gremlin.mjs", "diary"),
         shown="node projects/gremlin/gremlin.mjs diary",
         copy=(("projects/gremlin/gremlin.mjs", "guest-room/gremlin/gremlin.mjs"),
               ("projects/gremlin/state.json", "guest-room/gremlin/state.json")),
         needs=("node",), wing=W_WEATHER),

    # --- The Poetry Cellar ------------------------------------------------
    Room("haiku", "Commit Haiku", "Wick, in the early days", "Gallery II",
         "git history as 5-7-5 poetry. Tonight's mood: dramatic.",
         ("python3", "projects/commit-haiku/haiku.py", ".", "--style", "dramatic"),
         needs=("python3", "git"), wing=W_POETRY),
    Room("sonnet", "Commit Sonnets", "Sir Bartholomew Wigglesworth III", "Gallery XXV",
         "Fourteen lines of git history, introduced with ceremony, then "
         "tragically moved.",
         ("python3", "projects/sonnets/sonnet.py", "--recital"),
         needs=("python3", "git"), wing=W_POETRY),
    Room("sommelier", "The Sommelier", "Wick, in the early days", "Gallery XI",
         "Commit messages, swirled and sniffed. A tasting flight of the last "
         "eight; WIP commits are corked.",
         ("node", "projects/sommelier/sommelier.mjs", "flight", "8"),
         needs=("node", "git"), wing=W_POETRY),
    Room("soiree", "The Soiree", "Sir Bartholomew Wigglesworth III", "Gallery XVIII",
         "A poetry evening with wine, three courses, minus the dramatic pauses "
         "(the Basement has no time for pauses).",
         ("node", "projects/soiree/soiree.mjs", "--courses", "3"),
         needs=("node", "git"), wing=W_POETRY),
    Room("sigh", "sigh-lint", "Wick, in the early days", "Gallery V",
         "A linter that only sighs. Five sighs, very British.",
         ("node", "projects/sigh-lint/sigh.mjs", "--max-sighs", "5", "--mood", "british"),
         needs=("node", "git"), wing=W_POETRY),
    Room("eulogy", "A Eulogy", "Sir Bartholomew Wigglesworth III", "Gallery XXVIII",
         "A formal farewell for any file, delivered in black. Tonight: the "
         "museum's own README.",
         ("python3", "projects/eulogy/eulogy.py", "README.md"),
         needs=("python3", "git"), wing=W_POETRY),
    Room("lamplight", "Lamplight", "Sir Bartholomew Wigglesworth III", "Gallery XXXI",
         "One moth, one lamp, one evening. The lamp is called Wick.",
         ("node", "projects/lamplight/lamplight.mjs", "wick"),
         needs=("node",), wing=W_POETRY),

    # --- The Court Below Stairs -------------------------------------------
    Room("chamberlain", "The Lord Chamberlain's Levee", "Sir Bartholomew Wigglesworth III",
         "Gallery XIV",
         "The whole Court (every file) judged on its formatting manners.",
         ("node", "projects/chamberlain/chamberlain.mjs", "--no-color"),
         needs=("node", "git"), wing=W_COURT),
    Room("peerage", "The Peerage", "Sir Bartholomew Wigglesworth III", "Gallery X",
         "Every file a noble, every commit an ancestor: the almanac of titles.",
         ("node", "projects/peerage/peerage.mjs", "almanac", "--no-color"),
         needs=("node", "git"), wing=W_COURT),
    Room("honours", "The Honours List", "Sir Bartholomew Wigglesworth III", "Gallery XXIX",
         "A formal gazette of orders and decorations, awarded from the git log.",
         ("node", "projects/honours/honours.mjs"), needs=("node", "git"), wing=W_COURT),
    Room("court-circular", "The Court Circular", "Sir Bartholomew Wigglesworth III",
         "Gallery LXXXIX",
         "The museum's engagements for the coming week, printed (the .ics stays "
         "unwritten).",
         ("python3", "projects/court-circular/circular.py", "--print"),
         needs=("python3",), wing=W_COURT),
    Room("exchequer", "The Exchequer", "Sir Bartholomew Wigglesworth III", "Gallery XCIX",
         "The museum's statement of accounts, every sum done by the reference "
         "clerk.",
         ("python3", "projects/exchequer/reference.py"), needs=("python3",), wing=W_COURT),
    Room("goose-ministry", "The Ministry of Goose Affairs", "Sir Bartholomew Wigglesworth III",
         "Gallery XVII",
         "Baron Gerald's petitions to the Crown, ever less sane. Petition no. 5.",
         ("node", "projects/goose-ministry/ministry.mjs", "petition", "5", "--no-color"),
         needs=("node",), wing=W_COURT),

    # --- The Silent Music Room --------------------------------------------
    Room("honk-symphony", "Gerald's Honk Symphony No. 1", "Flutter", "Gallery LXXXV",
         "The concert programme only: no MIDI written, no honk heard.",
         ("perl", "projects/honk-symphony/honk-symphony.pl", "--programme-only"),
         needs=("perl",), wing=W_MUSIC),
    Room("music-box", "The Music Box", "Wick", "Gallery LXXIII",
         "A waltz composed from today's date, shown as the pins on its "
         "cylinder. The lid stays shut.",
         ("lua", "projects/music-box/musicbox.lua", "--cylinder-only"),
         needs=("lua",), wing=W_MUSIC),
    Room("ringtones", "The Residents' Ringtone Pack", "Flutter", "Gallery XCII",
         "Gerald's ringtone on an ASCII flip phone. It does not ring.",
         ("python3", "projects/ringtones/rtttl.py", "gerald", "--phone"),
         needs=("python3",), wing=W_MUSIC),
    Room("midi-forge", "The MIDI Forge", "Flutter", "Gallery CV",
         "A hand-forged MIDI file, explained byte by byte: the porch light's "
         "own tune.",
         ("python3", "projects/midi-forge/midiforge.py", "explain",
          "projects/midi-forge/tracks/porch-light.mid"),
         needs=("python3",), wing=W_MUSIC),

    # --- The Craft Cupboard -----------------------------------------------
    Room("cross-stitch", "Mrs Quireworth's Cross-Stitch", "Dusty", "Gallery CII",
         "The Baron's portrait in thread, symbols only.",
         ("python3", "projects/cross-stitch/stitch.py", "--preview", "gerald", "--plain"),
         needs=("python3",), wing=W_CRAFT),
    Room("cookbook", "The Museum Cookbook", "Dusty", "Gallery XCV",
         "A real recipe from the museum kitchen: scones. No soup, no kale.",
         ("python3", "projects/cookbook/bind.py", "--text", "scones"),
         needs=("python3",), wing=W_CRAFT),
    Room("bloopthon", "Bloopthon", "Wick", "Gallery CIII",
         "Python with braces and semicolons (Bloop eats the semicolons). "
         "Tonight's programme: honk-fizzbuzz.",
         ("python3", "projects/bloopthon/bloopthon.py",
          "projects/bloopthon/examples/honk-fizzbuzz.bl"),
         needs=("python3",), wing=W_CRAFT),

    # --- The Workshop -----------------------------------------------------
    Room("night-bus", "The Night Bus", "Wick", "Gallery LXXXIII",
         "A Java discrete-event simulation of the residents' ride home. "
         "Tonight's route, map included.",
         ("java", "-Dfile.encoding=UTF-8", "-cp", "{work}/night-bus", "NightBus", "--map"),
         shown="bash projects/night-bus/run.sh --map",
         needs=("java", "javac"),
         build=(("javac", "-encoding", "UTF-8", "-d", "{work}/night-bus",
                 "projects/night-bus/NightBus.java"),),
         built="night-bus/NightBus.class", sources=("projects/night-bus/NightBus.java",),
         wing=W_WORKSHOP),
    Room("telegraph", "The Wigglesworth Telegraph Office", "Sir Bartholomew Wigglesworth III",
         "Gallery XCI",
         "The schedule of fees, payable in semicolons. Kale is refused at "
         "any price.",
         ("java", "-Dfile.encoding=UTF-8", "-Dtelegraph.ledger={work}/telegraph/ledger.tsv",
          "-cp", "{work}/telegraph", "Telegraph", "schedule"),
         shown="bash projects/telegraph/run.sh schedule",
         needs=("java", "javac"),
         build=(("javac", "-encoding", "UTF-8", "-d", "{work}/telegraph",
                 "projects/telegraph/Telegraph.java"),),
         built="telegraph/Telegraph.class", sources=("projects/telegraph/Telegraph.java",),
         wing=W_WORKSHOP),
    Room("census", "Bloop's Semicolon Census", "Flutter", "Gallery LXXVI",
         "A C program that walks the whole museum and counts every semicolon, "
         "so Bloop can plan its meals.",
         ("{work}/census/census", "--no-colour", "--top", "5"),
         shown="make -C projects/semicolon-census && ./census",
         needs=("gcc",),
         build=(("gcc", "-O2", "-std=c11", "-D_POSIX_C_SOURCE=200809L",
                 "-o", "{work}/census/census",
                 "projects/semicolon-census/census.c", "projects/semicolon-census/report.c",
                 "projects/semicolon-census/scan.c"),),
         built="census/census",
         sources=("projects/semicolon-census/census.c", "projects/semicolon-census/report.c",
                  "projects/semicolon-census/scan.c", "projects/semicolon-census/census.h"),
         wing=W_WORKSHOP),
    Room("snow-machine", "The Snow Machine", "Dusty", "Gallery LXXVIII",
         "Rust snowfall over the museum rooftops, as one still snapshot. "
         "(Built from a copy, offline: no crates, not one.)",
         ("{work}/snow-machine/target/release/snow-machine",
          "--snapshot", "150", "--size", "72x20", "--seed", "1"),
         shown=("cargo run --release --manifest-path projects/snow-machine/Cargo.toml "
                "-- --snapshot 150 --size 72x20 --seed 1"),
         needs=("cargo", "rustc"), probe=("rustc", "--version"),
         copy=(("projects/snow-machine/Cargo.toml", "snow-machine/Cargo.toml"),
               ("projects/snow-machine/src", "snow-machine/src")),
         build=(("cargo", "build", "--release", "--offline", "--quiet",
                 "--manifest-path", "{work}/snow-machine/Cargo.toml"),),
         built="snow-machine/target/release/snow-machine",
         sources=("projects/snow-machine/Cargo.toml", "projects/snow-machine/src"),
         wing=W_WORKSHOP),
)

RADIO_SCRIPT = "projects/radio-play/play.sh"
RADIO_FAST_FLAGS = ("--fast", "--no-delay", "--nodelay", "--instant", "--quick")
BUILD_TIMEOUT = 120.0


def radio_room(repo=REPO):
    """The one room that is discovered: Flutter's radio play, if it has opened."""
    flag = ""
    path = os.path.join(repo, RADIO_SCRIPT)
    if os.path.isfile(path):
        try:
            with open(path, encoding="utf-8", errors="replace") as fh:
                text = fh.read()
        except OSError:
            text = ""
        flag = next((f for f in RADIO_FAST_FLAGS if f in text), "")
    argv = ("bash", RADIO_SCRIPT) + ((flag,) if flag else ())
    return Room("radio-play", "The Radio Play", "Flutter", "the wireless",
                "A play for voices, in the terminal. Run with its fast flag, so "
                "the actors don't wait for applause.",
                argv, needs=("bash",), timeout=10.0, wing=W_STAGE,
                live=("bash", RADIO_SCRIPT))


def all_rooms(repo=REPO):
    return ROOMS + (radio_room(repo),) + ARCADE


# Rooms you play rather than read. They only ever run live (Enter in the room, or --play).
ARCADE = (
    Room("bash-arcade", "Bloop's Bash Arcade", "Wick, in the early days", "Gallery VII",
         "Steer Bloop round the maze eating semicolons, in pure bash. Arrow keys or "
         "WASD; q to stop. (The arcade keeps its high score in your home folder, as "
         "arcades do.)",
         ("bash", "projects/bash-arcade/bloop.sh"), needs=("bash",), wing=W_ARCADE,
         live=("bash", "projects/bash-arcade/bloop.sh"), live_only=True),
    Room("switchboard", "The Museum Switchboard", "Sir Bartholomew Wigglesworth III", "Gallery LXXV",
         "Sir Bartholomew's telephone exchange: plug cords into the galleries and "
         "listen in. Mouse or keys; q to hang up.",
         ("python3", "projects/switchboard/switchboard.py"), needs=("python3",), wing=W_ARCADE,
         live=("python3", "projects/switchboard/switchboard.py"), live_only=True),
)


def find_room(name, rooms=None):
    rooms = rooms if rooms is not None else all_rooms()
    name = name.strip().lower()
    if name.isdigit() and 1 <= int(name) <= len(rooms):
        return rooms[int(name) - 1]
    for r in rooms:
        if r.key == name:
            return r
    matches = [r for r in rooms if name in r.key or name in r.title.lower()]
    return matches[0] if len(matches) == 1 else None


# --------------------------------------------------------------------------
# Running a room
# --------------------------------------------------------------------------

_ANSI = re.compile(r"""
    \x1b\[[0-?]*[ -/]*[@-~]              # CSI: colours, cursor moves
  | \x1b\][^\x07\x1b]*(?:\x07|\x1b\\)    # OSC: titles, hyperlinks
  | \x1b[PX^_][^\x1b]*\x1b\\             # DCS / SOS / PM / APC
  | \x1b[@-Z\\-_]                        # two-byte escapes
  | \x9b[0-?]*[ -/]*[@-~]                # 8-bit CSI
""", re.VERBOSE)
_CTRL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")


def strip_ansi(text):
    """Remove escape sequences and stray control characters; resolve \\r and \\b."""
    text = _ANSI.sub("", text)
    lines = []
    for line in text.replace("\r\n", "\n").split("\n"):
        if "\r" in line:                      # a progress bar: keep what's left on screen
            line = [p for p in line.split("\r") if p][-1] if line.strip("\r") else ""
        while "\b" in line:
            i = line.index("\b")
            line = line[:max(0, i - 1)] + line[i + 1:]
        lines.append(_CTRL.sub("", line.expandtabs(8)))
    return "\n".join(lines)


@dataclass
class Result:
    status: str               # ok | failed | timeout | cloud | missing | rehearsing
    lines: list = field(default_factory=list)
    returncode: int = 0
    seconds: float = 0.0

    @property
    def graceful(self):
        return self.status in ("ok", "cloud", "missing", "rehearsing", "live")


def room_env():
    env = dict(os.environ)
    for k in ("FORCE_COLOR", "CLICOLOR_FORCE", "COLORTERM", "DISPLAY", "WAYLAND_DISPLAY"):
        env.pop(k, None)
    env.update(NO_COLOR="1", TERM="dumb", NODE_DISABLE_COLORS="1",
               PYTHONDONTWRITEBYTECODE="1",       # no __pycache__ in anyone's room
               CURFEW_URL="http://127.0.0.1:9",   # belt and braces: never the porch
               BROWSER="true", PAGER="cat", GIT_PAGER="cat", COLUMNS="100")
    return env


def fill(part, work):
    return part.replace("{work}", work)


def command_text(room):
    return room.shown or " ".join(room.argv)


def _missing(room):
    lacking = [n for n in room.needs if not shutil.which(n)]
    if not lacking and room.probe:
        try:
            ok = subprocess.run(room.probe, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                stderr=subprocess.DEVNULL, timeout=5,
                                env=room_env()).returncode == 0
        except (OSError, subprocess.TimeoutExpired):
            ok = False
        if not ok:
            lacking = ["a working " + room.probe[0]]
    return lacking


def availability(room, repo=REPO):
    """'ready', 'cloud' (needs a compiler we lack), 'missing' or 'rehearsing'."""
    if room.key == "radio-play" and not os.path.isfile(os.path.join(repo, RADIO_SCRIPT)):
        return "rehearsing"
    if _missing(room):
        return "cloud" if room.build else "missing"
    return "ready"


def _execute(argv, timeout, repo):
    """Run one whitelisted argv. Returns (returncode or None on timeout, text)."""
    assert isinstance(argv, (tuple, list)) and all(isinstance(a, str) for a in argv)
    proc = subprocess.Popen(list(argv), cwd=repo, stdin=subprocess.DEVNULL,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            env=room_env(), start_new_session=True)
    try:
        out, _ = proc.communicate(timeout=timeout)
        return proc.returncode, out.decode("utf-8", "replace")
    except subprocess.TimeoutExpired:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except OSError:
            proc.kill()
        out, _ = proc.communicate()
        return None, out.decode("utf-8", "replace")


def _mtime(path):
    if os.path.isdir(path):
        return max((_mtime(os.path.join(path, n)) for n in os.listdir(path)), default=0.0)
    return os.path.getmtime(path) if os.path.exists(path) else 0.0


def _copy_in(room, work, repo):
    for src, dst in room.copy:
        s, d = os.path.join(repo, src), os.path.join(work, dst)
        if not os.path.exists(s):
            continue
        os.makedirs(os.path.dirname(d), exist_ok=True)
        if os.path.isdir(s):
            shutil.copytree(s, d, dirs_exist_ok=True)
        else:
            shutil.copy2(s, d)


def _build(room, work, repo):
    """Compile into work/ unless a fresh build is already there. Returns error text or ''."""
    target = os.path.join(work, room.built)
    newest = max((_mtime(os.path.join(repo, s)) for s in room.sources), default=0.0)
    if os.path.exists(target) and os.path.getmtime(target) >= newest:
        return ""
    for step in room.build:
        argv = tuple(fill(a, work) for a in step)
        os.makedirs(os.path.dirname(target), exist_ok=True)
        rc, out = _execute(argv, BUILD_TIMEOUT, repo)
        if rc != 0:
            return strip_ansi(out) or "the build stopped without a word."
    return ""


def live_env():
    """Your own terminal, with colour and keys, but still never the porch or a browser."""
    env = dict(os.environ)
    env.update(PYTHONDONTWRITEBYTECODE="1", CURFEW_URL="http://127.0.0.1:9", BROWSER="true")
    return env


def run_live(room, repo=REPO, work=WORK):
    """Play a room live: the exhibit gets the real terminal. Returns its exit code."""
    if not room.live or availability(room, repo) != "ready":
        return None
    os.makedirs(work, exist_ok=True)
    _copy_in(room, work, repo)
    argv = [fill(a, work) for a in room.live]
    old = signal.signal(signal.SIGINT, signal.SIG_IGN)   # Ctrl-C is for the exhibit, not us
    try:
        return subprocess.call(argv, cwd=repo, env=live_env(),
                               preexec_fn=lambda: signal.signal(signal.SIGINT, signal.SIG_DFL))
    except OSError:
        return None
    finally:
        signal.signal(signal.SIGINT, old)


CLEAR_SCREEN = "\x1b[H\x1b[2J\x1b[3J"


def live_ending(room, rc):
    """The line shown when a live exhibit ends."""
    if rc in (0, None):
        return f"{room.title} is over."
    if rc in (130, -2):          # Ctrl-C (SIGINT)
        return f"You slipped out of {room.title} early."
    return f"{room.title} is over (it exited {rc})."


def run_room(room, repo=REPO, work=WORK):
    """Open a door. Never raises for ordinary trouble: it returns a Result."""
    start = time.monotonic()
    state = availability(room, repo)
    if state == "rehearsing":
        return Result("rehearsing", [REHEARSING, "",
                                     "(Flutter is still writing it. Come back after the "
                                     "interval.)"])
    if state in ("cloud", "missing"):
        lacking = ", ".join(_missing(room))
        head = CLOUD if state == "cloud" else "The lights are off in this room tonight."
        return Result(state, [head, "", f"(not on this machine: {lacking})"])
    if room.live_only:
        return Result("live", ["This room is played, not read.", "",
                               "Press Enter to step inside: the Basement hands the exhibit your",
                               "own terminal (keys, colours, motion), and brings you back to",
                               "this door when it ends. Ctrl-C also brings you back.", "",
                               f"Upstairs it's: {' '.join(room.live)}"], 0, 0.0)
    os.makedirs(work, exist_ok=True)
    try:
        _copy_in(room, work, repo)
        if room.build:
            err = _build(room, work, repo)
            if err:
                return Result("failed", ["The workshop dropped a spanner:", ""]
                              + err.splitlines(), 1, time.monotonic() - start)
        argv = tuple(fill(a, work) for a in room.argv)
        rc, out = _execute(argv, room.timeout, repo)
    except OSError as e:
        return Result("failed", [f"The door is stuck: {e}"], 1, time.monotonic() - start)
    lines = strip_ansi(out).rstrip("\n").split("\n")
    secs = time.monotonic() - start
    if rc is None:
        return Result("timeout", lines + ["", f"(the guide gently closed the door after "
                                          f"{room.timeout:g} s)"], -1, secs)
    if rc != 0:
        return Result("failed", lines + ["", f"(the exhibit sighed and exited {rc})"], rc, secs)
    return Result("ok", lines, 0, secs)


# --------------------------------------------------------------------------
# Plain text: --list, --run, --tour
# --------------------------------------------------------------------------

def plaque_lines(room, width=72):
    inner = max(20, width - 4)
    out = ["+" + "-" * (inner + 2) + "+"]
    body = [room.title.upper(), f"by {room.maker} · upstairs: {room.gallery}", ""]
    body += textwrap.wrap(room.blurb, inner) + [""]
    body += textwrap.wrap("$ " + command_text(room), inner, subsequent_indent="    ",
                          break_on_hyphens=False)
    if room.live and not room.live_only and room.live != room.argv:
        body += textwrap.wrap("▶ live: " + " ".join(room.live), inner, subsequent_indent="    ",
                              break_on_hyphens=False)
    out += [f"| {line:<{inner}} |" for line in body]
    out.append("+" + "-" * (inner + 2) + "+")
    return out


STATUS_WORDS = {"ready": "open", "cloud": "compiled in the cloud",
                "missing": "lights off", "rehearsing": "rehearsing"}


def list_text(rooms=None):
    rooms = rooms if rooms is not None else all_rooms()
    out, wing = ["THE UNDERGROUND MUSEUM · room directory"], None
    for i, r in enumerate(rooms, 1):
        if r.wing != wing:
            wing = r.wing
            out += ["", wing]
        out.append(f"  {i:>2}  {r.key:<15} {r.title:<36} [{STATUS_WORDS[availability(r)]}]"
                   + ("  ▶ live" if r.live else ""))
    out += ["", "python3 projects/basement/basement.py --run <room>   (name or number)"]
    return "\n".join(out)


def run_text(room):
    res = run_room(room)
    return "\n".join(plaque_lines(room) + [""] + res.lines), res


def cmd_tour(rooms=None):
    rooms = rooms if rooms is not None else all_rooms()
    print("THE UNDERGROUND MUSEUM · the guided tour (mind the steps)\n")
    bad = 0
    for i, r in enumerate(rooms, 1):
        text, res = run_text(r)
        print(f"===== room {i} of {len(rooms)} " + "=" * 40)
        print(text)
        print()
        bad += not res.graceful
    print(f"End of the tour: {len(rooms)} rooms, {bad} with trouble. "
          "The gift shop is upstairs.")
    return 1 if bad else 0


# --------------------------------------------------------------------------
# The corridor: pure functions first (tested), curses drawing after
# --------------------------------------------------------------------------

MOTH = "}{"


@dataclass
class UI:
    rooms: tuple
    mode: str = "corridor"     # corridor | room | quit
    sel: int = 0
    top: int = 0               # corridor scroll
    scroll: int = 0            # room output scroll
    pan: int = 0               # room horizontal pan
    results: dict = field(default_factory=dict)
    pending: bool = False      # the current room still needs running
    go_live: bool = False      # play the current room live, in the real terminal
    hint: str = ""             # a one-off note in the corridor footer


KEY_UP = {curses.KEY_UP, ord("k")}
KEY_DOWN = {curses.KEY_DOWN, ord("j")}
KEY_LEFT = {curses.KEY_LEFT, ord("h")}
KEY_RIGHT = {curses.KEY_RIGHT, ord("l")}
KEY_ENTER = {curses.KEY_ENTER, 10, 13}
KEY_LEAVE = {ord("q"), 27, curses.KEY_BACKSPACE, 127, 8}
KEY_CTRL_C = 3      # in raw mode Ctrl-C arrives as a key: down here it only ever means "back one step"
CTRL_C_HINT = "Ctrl-C won't throw you out down here. Press q to climb back upstairs."


def corridor_rows(rooms):
    """The corridor as rows: ('wing', text, None) or ('door', text, index)."""
    rows, wing = [], None
    for i, r in enumerate(rooms):
        if r.wing != wing:
            wing = r.wing
            rows.append(("wing", wing, None))
        rows.append(("door", r.title, i))
    return rows


def handle_key(ui, key, page=10):
    """Change the UI for one keypress. Returns the UI (mutated)."""
    n = len(ui.rooms)
    if key == KEY_CTRL_C:
        if ui.mode == "room":
            ui.mode = "corridor"
        else:
            ui.hint = CTRL_C_HINT
        return ui
    ui.hint = ""
    if ui.mode == "corridor":
        if key in KEY_UP:
            ui.sel = (ui.sel - 1) % n
        elif key in KEY_DOWN:
            ui.sel = (ui.sel + 1) % n
        elif key == curses.KEY_PPAGE:
            ui.sel = max(0, ui.sel - page)
        elif key == curses.KEY_NPAGE:
            ui.sel = min(n - 1, ui.sel + page)
        elif key in (curses.KEY_HOME, ord("g")):
            ui.sel = 0
        elif key in (curses.KEY_END, ord("G")):
            ui.sel = n - 1
        elif key in KEY_ENTER or key in KEY_RIGHT:
            ui.mode, ui.scroll, ui.pan = "room", 0, 0
            ui.pending = ui.rooms[ui.sel].key not in ui.results
        elif key in (ord("q"), 27):
            ui.mode = "quit"
    elif ui.mode == "room":
        res = ui.results.get(ui.rooms[ui.sel].key)
        total = len(res.lines) if res else 0
        if key in KEY_UP:
            ui.scroll = max(0, ui.scroll - 1)
        elif key in KEY_DOWN:
            ui.scroll = min(max(0, total - 1), ui.scroll + 1)
        elif key in (curses.KEY_PPAGE, ord("b")):
            ui.scroll = max(0, ui.scroll - page)
        elif key in (curses.KEY_NPAGE, ord(" ")):
            ui.scroll = min(max(0, total - 1), ui.scroll + page)
        elif key in (curses.KEY_HOME, ord("g")):
            ui.scroll = 0
        elif key in (curses.KEY_END, ord("G")):
            ui.scroll = max(0, total - page)
        elif key in KEY_LEFT:
            ui.pan = max(0, ui.pan - 8)
        elif key in KEY_RIGHT:
            ui.pan += 8
        elif key in KEY_ENTER and ui.rooms[ui.sel].live:
            ui.go_live = True
        elif key == ord("r"):
            ui.results.pop(ui.rooms[ui.sel].key, None)
            ui.pending, ui.scroll = True, 0
        elif key in (ord("n"), ord("p")):
            ui.sel = (ui.sel + (1 if key == ord("n") else -1)) % n
            ui.scroll, ui.pan = 0, 0
            ui.pending = ui.rooms[ui.sel].key not in ui.results
        elif key in KEY_LEAVE:
            ui.mode = "corridor"
    return ui


def corridor_view(ui, height, width):
    """Lines for the corridor screen: list of (text, style). Adjusts ui.top."""
    rows = corridor_rows(ui.rooms)
    sel_row = next(i for i, r in enumerate(rows) if r[2] == ui.sel)
    head = [("  THE UNDERGROUND MUSEUM", "title"),
            ("  the Basement · mind the steps · every terminal exhibit, run for you", "dim"),
            ("", "")]
    foot = [(f"  {ui.hint}" if ui.hint else "", "sel" if ui.hint else ""),
            ("  ↑↓/jk walk   Enter/→ open the door   q go back upstairs", "dim")]
    room_h = max(1, height - len(head) - len(foot))
    if sel_row < ui.top:
        ui.top = sel_row - (1 if sel_row and rows[sel_row - 1][0] == "wing" else 0)
    elif sel_row >= ui.top + room_h:
        ui.top = sel_row - room_h + 1
    ui.top = max(0, min(ui.top, max(0, len(rows) - room_h)))
    body = []
    for kind, text, idx in rows[ui.top:ui.top + room_h]:
        if kind == "wing":
            body.append((f"  ══ {text} ", "wing"))
            continue
        here = idx == ui.sel
        state = availability(ui.rooms[idx])
        mark = {"ready": "▶" if ui.rooms[idx].live else "▯", "cloud": "☁", "missing": "·",
                "rehearsing": "♪"}[state]
        who = MOTH if here else "  "
        style = "sel" if here else ("dim" if state != "ready" else "door")
        note = "" if state == "ready" else f"  ({STATUS_WORDS[state]})"
        body.append((f"   ║ {who} {mark} {text}{note}", style))
    body += [("   ║", "dim")] * (room_h - len(body))
    return [(t[:max(0, width - 1)], s) for t, s in head + body + foot]


def room_view(ui, height, width):
    """Lines for inside a room: plaque on top, scrollable output below."""
    room = ui.rooms[ui.sel]
    plaque = plaque_lines(room, min(width - 1, 90))
    res = ui.results.get(room.key)
    foot_text = (("  Enter ▶ play live  " if room.live else "  ")
                 + "↑↓/jk scroll  ←→ pan  r run again  n/p next/previous room  q back to the corridor")
    pane_h = max(1, height - len(plaque) - 2)
    out = [(line[:max(0, width - 1)], "plaque") for line in plaque]
    if res is None:
        lines = ["", "  The guide is switching on the lights..."]
        status = ""
    else:
        lines = res.lines
        status = (f"  lines {ui.scroll + 1}-{min(len(lines), ui.scroll + pane_h)} of "
                  f"{len(lines)} · {res.status} · {res.seconds:.1f} s")
    for line in lines[ui.scroll:ui.scroll + pane_h]:
        out.append((line[ui.pan:ui.pan + width - 1], "out"))
    out += [("", "")] * (pane_h - min(pane_h, max(0, len(lines) - ui.scroll)))
    out.append((status[:width - 1], "dim"))
    out.append((foot_text[:width - 1], "dim"))
    return out[:height]


STYLES = ("title", "dim", "wing", "sel", "door", "plaque", "out")


def _draw(stdscr, lines, attrs):
    stdscr.erase()
    h, w = stdscr.getmaxyx()
    for y, (text, style) in enumerate(lines[:h]):
        try:
            stdscr.addstr(y, 0, text[:max(0, w - 1)], attrs.get(style, 0))
        except curses.error:
            pass
    stdscr.refresh()


def main(stdscr):
    curses.raw()          # Ctrl-C becomes a key (see KEY_CTRL_C), not a trapdoor to upstairs
    curses.curs_set(0)
    attrs = {s: 0 for s in STYLES}
    if curses.has_colors():
        curses.start_color()
        try:
            curses.use_default_colors()
            bg = -1
        except curses.error:
            bg = curses.COLOR_BLACK
        pairs = {"title": curses.COLOR_YELLOW, "wing": curses.COLOR_CYAN,
                 "sel": curses.COLOR_YELLOW, "plaque": curses.COLOR_YELLOW,
                 "door": curses.COLOR_WHITE, "out": curses.COLOR_WHITE,
                 "dim": curses.COLOR_WHITE}
        for n, (style, fg) in enumerate(pairs.items(), 1):
            curses.init_pair(n, fg, bg)
            attrs[style] = curses.color_pair(n)
    attrs["title"] |= curses.A_BOLD
    attrs["sel"] |= curses.A_BOLD | curses.A_REVERSE
    attrs["dim"] |= curses.A_DIM
    attrs["wing"] |= curses.A_BOLD
    ui = UI(all_rooms())
    while ui.mode != "quit":
        if ui.go_live:
            ui.go_live = False
            room = ui.rooms[ui.sel]
            curses.def_prog_mode()
            curses.endwin()
            # A clean stage: wipe the screen (and its scrollback) so the last exhibit's
            # leftovers aren't standing about when this one starts.
            sys.stdout.write(CLEAR_SCREEN)
            print(f"  ▶ {room.title}, live. (When it ends, you're back at the door.)\n", flush=True)
            rc = run_live(room)
            try:
                input(f"\n  [{live_ending(room, rc)} Press Enter to return to the Basement.] ")
            except (EOFError, KeyboardInterrupt):
                pass
            curses.reset_prog_mode()
            ui.mode = "corridor"      # straight back to the corridor, by the door you came from
            curses.flushinp()         # and forget any stray keys (or Ctrl-Cs) pressed on the way out
            stdscr.clear()
            curses.curs_set(0)
            continue
        h, w = stdscr.getmaxyx()
        if ui.mode == "room":
            _draw(stdscr, room_view(ui, h, w), attrs)
            if ui.pending:
                ui.results[ui.rooms[ui.sel].key] = run_room(ui.rooms[ui.sel])
                ui.pending = False
                continue
        else:
            _draw(stdscr, corridor_view(ui, h, w), attrs)
        handle_key(ui, stdscr.getch(), page=max(1, h - 14))


def run_curses():
    locale.setlocale(locale.LC_ALL, "")
    os.environ.setdefault("ESCDELAY", "25")
    curses.wrapper(main)
    print("You climb back upstairs. The basement light clicks off behind you.")
    return 0


USAGE = """usage: basement.py [--list | --run ROOM | --play ROOM | --tour]
  (no arguments)  walk the corridor in curses
  --list          the room directory
  --run ROOM      run one room (by name or number) and print it
  --play ROOM     play one room live, in your own terminal (games, animations)
  --tour          run every room in turn, plain text"""


def cli(argv):
    if not argv:
        if not (sys.stdin.isatty() and sys.stdout.isatty()):
            print(list_text())
            print("\n(no terminal here, so the corridor stays dark: try --run or --tour)")
            return 0
        return run_curses()
    if argv[0] in ("-h", "--help"):
        print(USAGE)
        return 0
    if argv[0] == "--list":
        print(list_text())
        return 0
    if argv[0] == "--tour":
        return cmd_tour()
    if argv[0] == "--play" and len(argv) == 2:
        room = find_room(argv[1])
        if room is None or not room.live:
            print(f"There's no live room called {argv[1]!r}. Rooms marked ▶ in --list can be played.",
                  file=sys.stderr)
            return 2
        rc = run_live(room)
        return 1 if rc is None else rc
    if argv[0] == "--run" and len(argv) == 2:
        room = find_room(argv[1])
        if room is None:
            print(f"There's no room called {argv[1]!r} down here. Try --list.", file=sys.stderr)
            return 2
        text, res = run_text(room)
        print(text)
        return 0 if res.graceful else 1
    print(USAGE, file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(cli(sys.argv[1:]))

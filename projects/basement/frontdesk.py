"""The Basement's front desk: the visitor's ledger, the room tags, the finder.

Everything here is plain logic (no curses), so the corridor, the reader mode
and --list can all share it, and the tests can poke at it without a terminal.

The ledger remembers, per room, how often you opened it, when you last did,
and whether you starred it. It also keeps your settings (theme, ASCII glyphs,
spacing, calm mode...). It lives in projects/basement/work/ledger.json, which
git ignores, so it never leaves this machine. Set BASEMENT_LEDGER to put it
somewhere else (the tests do).
"""

import json
import os
import re
import tempfile
import time
from dataclasses import dataclass, field

HERE = os.path.dirname(os.path.abspath(__file__))
LEDGER_PATH = os.environ.get("BASEMENT_LEDGER") or os.path.join(HERE, "work", "ledger.json")


# --------------------------------------------------------------------------
# Settings (the accessibility cupboard)
# --------------------------------------------------------------------------

# name -> (choices, default, what it does). The first choice is not always the default.
SETTINGS = {
    "theme":   (("lamplight", "high contrast", "monochrome"), "lamplight",
                "Colours. High contrast drops all dim text; monochrome uses no colour at all "
                "(it's also what you get when NO_COLOR is set)."),
    "glyphs":  (("fancy", "ascii"), "fancy",
                "Fancy uses ★ ▶ ☁ ║. ASCII uses only plain keyboard characters, for "
                "fonts that lack them and screen readers that read them out oddly."),
    "spacing": (("compact", "roomy"), "compact",
                "Roomy puts a blank line between doors, so they're easier to tell apart."),
    "wrap":    (("off", "on"), "off",
                "Wrap long exhibit lines instead of panning sideways with ← →. "
                "(Wide ASCII art looks best with wrap off.)"),
    "calm":    (("off", "on"), "off",
                "Reduced motion. Rooms that move are marked ~, and the Basement asks first "
                "before playing them live (or plays a still version if there is one)."),
    "mouse":   (("on", "off"), "on",
                "Click a door to walk to it, click it again to open it, and scroll with the "
                "wheel. Turn this off to select text in your terminal the usual way."),
    "sort":    (None, "wing", "The order of the corridor; s changes it."),
}


def default_settings():
    out = {k: v[1] for k, v in SETTINGS.items()}
    if os.environ.get("NO_COLOR"):
        out["theme"] = "monochrome"
    return out


def cycle_setting(settings, name, step=1):
    choices = SETTINGS[name][0]
    i = choices.index(settings.get(name, SETTINGS[name][1])) if settings.get(name) in choices else 0
    settings[name] = choices[(i + step) % len(choices)]
    return settings[name]


# --------------------------------------------------------------------------
# The visitor's ledger
# --------------------------------------------------------------------------

@dataclass
class Ledger:
    rooms: dict = field(default_factory=dict)      # key -> {"visits", "plays", "last", "star"}
    settings: dict = field(default_factory=default_settings)
    last_room: str = ""
    known: list = None                             # rooms that existed at your last visit
    arrivals: set = field(default_factory=set)     # rooms new since then (this visit only)
    path: str = ""                                 # "" = never written (tests, --run)

    def entry(self, key):
        return self.rooms.get(key, {})

    def visits(self, key):
        """Times you opened the door. Playing it live once you're inside is not a second
        visit (the human noticed it counted twice, 2026-12-09); a play alone still counts."""
        e = self.entry(key)
        return int(e.get("visits", 0)) or int(e.get("plays", 0))

    def plays(self, key):
        return int(self.entry(key).get("plays", 0))

    def starred(self, key):
        return bool(self.entry(key).get("star"))

    def last(self, key):
        return float(self.entry(key).get("last", 0) or 0)

    def record(self, key, live=False, now=None):
        e = self.rooms.setdefault(key, {})
        e["plays" if live else "visits"] = int(e.get("plays" if live else "visits", 0)) + 1
        e["last"] = now if now is not None else time.time()
        self.last_room = key
        self.save()

    def toggle_star(self, key):
        e = self.rooms.setdefault(key, {})
        e["star"] = not e.get("star")
        self.save()
        return e["star"]

    def save(self):
        if not self.path:
            return
        data = {"rooms": self.rooms, "settings": self.settings, "last_room": self.last_room,
                "known": self.known,
                "note": "The Basement's visitor's ledger. Delete it to forget everything."}
        try:
            os.makedirs(os.path.dirname(self.path), exist_ok=True)
            fd, tmp = tempfile.mkstemp(dir=os.path.dirname(self.path), prefix=".ledger-")
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                json.dump(data, fh, indent=1, sort_keys=True)
            os.replace(tmp, self.path)
        except OSError:
            pass            # a read-only basement still works, it just forgets


def load_ledger(path=None):
    path = path or LEDGER_PATH
    led = Ledger(path=path)
    try:
        with open(path, encoding="utf-8") as fh:
            data = json.load(fh)
    except (OSError, ValueError):
        return led
    if isinstance(data.get("rooms"), dict):
        led.rooms = {k: v for k, v in data["rooms"].items() if isinstance(v, dict)}
    if isinstance(data.get("settings"), dict):
        for k, v in data["settings"].items():
            choices = SETTINGS.get(k, (None,))[0]
            if k in SETTINGS and (choices is None or v in choices):
                led.settings[k] = v
    led.last_room = str(data.get("last_room", ""))
    if isinstance(data.get("known"), list):
        led.known = [k for k in data["known"] if isinstance(k, str)]
    return led


def ago(ts, now=None):
    """'just now', '5 min ago', '3 h ago', 'yesterday', '4 days ago', or '' for never."""
    if not ts:
        return ""
    s = max(0, (now if now is not None else time.time()) - ts)
    if s < 90:
        return "just now"
    if s < 3600:
        return f"{int(s // 60)} min ago"
    if s < 86400:
        return f"{int(s // 3600)} h ago"
    if s < 2 * 86400:
        return "yesterday"
    return f"{int(s // 86400)} days ago"


# --------------------------------------------------------------------------
# Tags: worked out from each room's whitelist entry, like the museum's chips
# --------------------------------------------------------------------------

MAKERS = (("wick", "by:wick"), ("dusty", "by:dusty"), ("flutter", "by:flutter"),
          ("bartholomew", "by:sir-bartholomew"), ("atlas", "by:atlas"), ("luna", "by:luna"))
FORMATS = {"node": "js", "python3": "python", "python": "python", "java": "java",
           "lua": "lua", "lua5.4": "lua", "perl": "perl", "bash": "shell", "sh": "shell",
           "gcc": "c", "cargo": "rust", "go": "go", "deno": "typescript", "sqlite3": "sql", "ruby": "ruby", "dotnet": "csharp"}
RESIDENTS = (("gerald", "gerald"), ("goose", "gerald"), ("bloop", "bloop"),
             ("gremlin", "bloop"), ("semicolon", ";"), ("mittens", "mittens"),
             ("soup", "soup"), ("kale", "kale"), ("moth", "moths"), ("trifle", "trifle"))
# Rooms whose live version moves about (calm mode asks first).
MOTION = {"ansi-art", "karaoke", "weather", "moth-map", "aquarium", "bash-arcade", "snow-machine", "drum-machine"}

TAG_FAMILIES = (
    ("your ledger", ("starred", "arrivals", "visited", "new to you")),
    ("how it runs", ("live", "game", "compiled", "moves", "still")),
    ("made by", tuple(t for _, t in MAKERS)),
    ("language", ()),          # filled from the rooms
    ("residents", tuple(dict.fromkeys(t for _, t in RESIDENTS))),
)


def room_tags(room):
    """The tags a room carries (not counting the ledger ones, which change)."""
    tags = set(getattr(room, "tags", ()) or ())
    who = room.maker.lower()
    tags.update(t for name, t in MAKERS if name in who)
    for argv in (room.argv, room.live) + tuple(room.build):
        if argv:
            prog = os.path.basename(argv[0])
            if prog in FORMATS:
                tags.add(FORMATS[prog])
    if "awk" in room.needs:
        tags.add("awk")
    if room.argv and "{work}/census" in room.argv[0]:
        tags.add("c")
    if room.argv and "snow-machine" in room.argv[0]:
        tags.add("rust")
    text = f"{room.title} {room.blurb}".lower()
    tags.update(t for word, t in RESIDENTS if word in text)
    if room.live:
        tags.add("live")
    if room.live_only:
        tags.add("game")
    else:
        tags.add("still")
    if room.build:
        tags.add("compiled")
    if room.key in MOTION:
        tags.add("moves")
    return tags


def ledger_tags(room, ledger):
    tags = set()
    if ledger.starred(room.key):
        tags.add("starred")
    if room.key in ledger.arrivals:
        tags.add("arrivals")
    tags.add("visited" if ledger.visits(room.key) else "new to you")
    return tags


def all_tags(room, ledger):
    return room_tags(room) | ledger_tags(room, ledger)


def tag_families(rooms):
    """The tag picker's groups, with the languages that actually occur."""
    present = set().union(*(room_tags(r) for r in rooms)) if rooms else set()
    out = []
    langs = tuple(sorted(set(FORMATS.values()) | {"awk"}))
    for name, tags in TAG_FAMILIES:
        if name == "language":
            tags = langs
        if name not in ("your ledger",):
            tags = tuple(t for t in tags if t in present)
        if tags:
            out.append((name, tags))
    return out


# --------------------------------------------------------------------------
# Gallery numbers (Roman, because the museum is like that)
# --------------------------------------------------------------------------

ROMAN = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000}


def roman_to_int(text):
    total, prev = 0, 0
    for ch in reversed(text.upper()):
        v = ROMAN.get(ch)
        if v is None:
            return 0
        total = total - v if v < prev else total + v
        prev = max(prev, v)
    return total


def gallery_number(room):
    """'Gallery CXLII' -> 142. Rooms with no gallery (the front door) are 0."""
    m = re.search(r"Gallery\s+([IVXLCDM]+)\b", room.gallery)
    return roman_to_int(m.group(1)) if m else 0


# --------------------------------------------------------------------------
# The finder: search + tags + sort
# --------------------------------------------------------------------------

SORTS = ("wing", "newest", "oldest", "a-z", "maker", "most visited", "recently visited",
         "starred first")
SORT_WORDS = {"wing": "by wing (the corridor)", "newest": "newest gallery first",
              "oldest": "oldest gallery first", "a-z": "A to Z", "maker": "by maker",
              "most visited": "most visited first", "recently visited": "most recently visited first",
              "starred first": "starred first"}


def maker_name(room):
    who = room.maker.lower()
    for name, tag in MAKERS:
        if name in who:
            return {"bartholomew": "Sir Bartholomew Wigglesworth III"}.get(name, name.title())
    return room.maker


def matches(room, ledger, query="", tags=()):
    if tags and not set(tags) <= all_tags(room, ledger):
        return False
    if query:
        hay = " ".join((room.key, room.title, room.maker, room.gallery, room.blurb, room.wing,
                        " ".join(room.argv), room.shown,
                        " ".join(sorted(all_tags(room, ledger))))).lower()
        return all(word in hay for word in query.lower().split())
    return True


def arrange(rooms, ledger, query="", tags=(), sort="wing"):
    """Indices of the rooms to show, filtered and in order."""
    idx = [i for i, r in enumerate(rooms) if matches(r, ledger, query, tags)]
    r = rooms
    if sort == "newest":
        idx.sort(key=lambda i: (-gallery_number(r[i]), i))
    elif sort == "oldest":
        idx.sort(key=lambda i: (gallery_number(r[i]) or 10**6, i))
    elif sort == "a-z":
        idx.sort(key=lambda i: re.sub(r"^(the|a|an)\s+", "", r[i].title.lower()))
    elif sort == "maker":
        idx.sort(key=lambda i: (maker_name(r[i]).lower(), i))
    elif sort == "most visited":
        idx.sort(key=lambda i: (-ledger.visits(r[i].key), i))
    elif sort == "recently visited":
        idx.sort(key=lambda i: (-ledger.last(r[i].key), i))
    elif sort == "starred first":
        idx.sort(key=lambda i: (not ledger.starred(r[i].key), i))
    return idx


def group_of(room, sort):
    """The heading a room sits under in this order ('' = no headings)."""
    if sort == "wing":
        return room.wing
    if sort == "maker":
        return "Made by " + maker_name(room)
    return ""


def describe(shown, total, query="", tags=(), sort="wing"):
    """One sentence about what the corridor is showing (for the status line and the reader)."""
    bits = [f"Showing {shown} of {total} rooms" if (query or tags) else f"All {total} rooms",
            SORT_WORDS.get(sort, sort)]
    if query:
        bits.append(f'matching "{query}"')
    if tags:
        bits.append("tagged " + " + ".join(sorted(tags)))
    return ", ".join(bits) + "."


def visitor_card(rooms, ledger, now=None, star="*"):
    """Your Basement, summed up: stars, favourites, where you've not been yet."""
    seen = [r for r in rooms if ledger.visits(r.key)]
    fresh = [r for r in rooms if not ledger.visits(r.key)]
    out = ["YOUR VISITOR'S CARD", f"You've been in {len(seen)} of {len(rooms)} rooms."]
    starred = [r for r in rooms if ledger.starred(r.key)]
    out += ["", f"{star} Starred ({len(starred)}):"]
    out += [f"    {r.title}" for r in starred] or ["    none yet (press f in a room)"]
    top = sorted(seen, key=lambda r: (-ledger.visits(r.key), r.title))[:5]
    if top:
        out += ["", "Most visited:"]
        out += [f"    {ledger.visits(r.key):>3}x  {r.title}"
                + (f"  (played live {ledger.plays(r.key)}x)" if ledger.plays(r.key) else "")
                for r in top]
        last = max(seen, key=lambda r: ledger.last(r.key))
        out += ["", f"Last visit: {last.title}, {ago(ledger.last(last.key), now)}."]
        wings = {}
        for r in seen:
            wings[r.wing] = wings.get(r.wing, 0) + ledger.visits(r.key)
        fav = max(wings, key=wings.get)
        out.append(f"Your favourite wing: {fav.split(':')[0]}.")
    if fresh:
        out += ["", f"Not yet visited ({len(fresh)}):"]
        out += [f"    {r.title}" for r in fresh[:12]]
        if len(fresh) > 12:
            out.append(f"    ...and {len(fresh) - 12} more (press u in the corridor)")
    else:
        out += ["", "You've been in every room. The boiler hums approvingly."]
    return out


def note_arrivals(rooms, ledger):
    """Which rooms opened since your last visit? Remembers today's rooms for next time.

    The very first visit has no arrivals (everything is new, and 'new to you' says so)."""
    keys = [r.key for r in rooms]
    ledger.arrivals = set(keys) - set(ledger.known) if ledger.known is not None else set()
    ledger.known = keys
    ledger.save()
    return [r for r in rooms if r.key in ledger.arrivals]


def arrivals_sentence(arrived):
    if not arrived:
        return ""
    names = [r.title for r in arrived]
    if len(names) == 1:
        return f"A new room has opened since your last visit: {names[0]}. (A shows arrivals.)"
    shown = ", ".join(names[:3]) + (f" and {len(names) - 3} more" if len(names) > 3 else "")
    return f"{len(names)} new rooms since your last visit: {shown}. (A shows only the arrivals.)"

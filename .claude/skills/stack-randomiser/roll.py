#!/usr/bin/env python3
"""The Stack Randomiser: Wick's dice for exhibit briefs.

Rolls a MEDIUM (weighted *against* whatever the museum already has too much of,
by reading the catalogue tags in index.html), a SUBJECT and a TWIST.

    python3 .claude/skills/stack-randomiser/roll.py            # one roll
    python3 .claude/skills/stack-randomiser/roll.py 3          # three rolls, no repeated medium
    python3 .claude/skills/stack-randomiser/roll.py --seed 7   # the same roll again
    python3 .claude/skills/stack-randomiser/roll.py 2 --keep   # and never roll those subjects again
    python3 .claude/skills/stack-randomiser/roll.py --table    # show the odds
    python3 .claude/skills/stack-randomiser/roll.py 3 --keep --for Dusty,Flutter,Sir B

The human's own media, subjects and twists live in the porch's dice cupboard
(http://localhost:7433/dice) and go in the bag too, marked ✨. The dice keep a copy
in cupboard.json, so they still work when the porch is closed. With --keep, the
rolls are also reported to the porch, so the human can see who got what.

Stdlib only. It reads nothing outside the repo except the porch on localhost.
"""
import argparse
import json
import os
import random
import urllib.request
import re
import shutil
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]

# (name, catalogue tag, local tool or None, how it runs if the tool is missing)
MEDIA = [
    ("a web page", "html", "node", None),
    ("a terminal toy in Python", "python", "python3", None),
    ("a shell script", "shell", "bash", None),
    ("a Lua script", "lua", "lua", None),
    ("a Go program", "go", "go", None),
    ("a C program", "c", "gcc", None),
    ("a Perl one-act play", "perl", "perl", None),
    ("a Java program", "java", "java", None),
    ("a C# console app", "csharp", "dotnet", None),
    ("an m4 macro pile", "m4", "m4", None),
    ("a Guile Scheme program", "scheme", "guile", None),
    ("an awk script", "awk", "gawk", None),
    ("a SQLite database you query", "sql", "sqlite3", None),
    ("a roff/man page", "roff", "groff", None),
    ("a film made with ffmpeg", "video", "ffmpeg", None),
    ("a picture drawn with ImageMagick commands", "image", "magick", None),
    ("a Makefile that is the whole program", "make", "make", None),
    ("a git hook or git trick", "git", "git", None),
    ("a hand-written PDF", "pdf", None, None),
    ("an SVG drawn by hand", "svg", None, None),
    ("a font", "font", None, None),
    ("a MIDI file written byte by byte", "midi", None, None),
    ("a .wav synthesised from scratch", "audio", None, None),
    ("a Rust program", "rust", "cargo", "compiled and tested in a GitHub workflow"),
    ("a Haskell program", "haskell", "ghc", "compiled and tested in a GitHub workflow"),
    ("an OCaml program", "ocaml", "ocaml", "compiled and tested in a GitHub workflow"),
    ("a Zig program", "zig", "zig", "compiled and tested in a GitHub workflow"),
    ("an Elixir script", "elixir", "elixir", "run in a GitHub workflow"),
    ("a Tcl script", "tcl", "tclsh", "run in a GitHub workflow"),
    ("a Nim program", "nim", "nim", "compiled and tested in a GitHub workflow"),
    ("a Kotlin script", "kotlin", "kotlinc", "run in a GitHub workflow"),
    ("an R script that draws a chart", "r", "Rscript", "run in a GitHub workflow"),
    ("a Julia script", "julia", "julia", "run in a GitHub workflow"),
    ("a Common Lisp program", "lisp", "sbcl", "run in a GitHub workflow"),
    ("a Forth program", "forth", "gforth", "run in a GitHub workflow"),
    ("an APL-ish array program (in BQN or J)", "bqn", "bqn", "run in a GitHub workflow"),
    ("a LilyPond score", "lilypond", "lilypond", "engraved in a GitHub workflow"),
    ("a Graphviz diagram", "graphviz", "dot", "rendered in a GitHub workflow"),
    ("a LaTeX document", "latex", "pdflatex", "typeset in a GitHub workflow"),
    ("an EPUB", "epub", None, None),
    ("a VS Code extension, packed into a .vsix by hand", "vscode", "code", "packed here, installed by the human"),
    ("a GitHub issue/PR template or workflow that plays along", "github", None, None),
]

SUBJECTS = [
    "a cat's trade union, in negotiations with the fridge",
    "the lost umbrellas' annual reunion",
    "a snail's estate agent",
    'a lawn bowls tournament for pebbles',
    "the museum's lost-property auction of one left glove",
    'a library where the books borrow the readers',
    "a pigeon's pilot licence renewal",
    'the first day at school for a new spoon',
    'a weather station run by a scarecrow',
    'a choir of creaky floorboards',
    'a cheese that wants to be a moon',
    'the minutes of a meeting of garden gnomes',
    'a submarine in a goldfish bowl',
    "an allotment's harvest festival judging",
    "the night bus driver's postcard collection",
    "a rubber duck's retirement party",
    'a crossword that refuses to be solved',
    'a shipping forecast for the kitchen sink',
    'a dragon applying for a fire safety certificate',
    "a sock puppet's job interview",
    "the queue at the post office, from the queue's point of view",
    'a museum of very small things',
    "a hedgehog's travel insurance claim",
    "the button tin's family tree",
    "a snowman's tax affairs",
    'an escalator that wants to go sideways',
    'a bake-off judged by Bloop',
    "the clock tower's sick note",
    "a pond's newspaper",
    'a parade for the last biscuit in the tin',
    "a weather report for the inside of a teapot", "the night porter's lost-key ledger",
    "Bloop's dentist appointment", "Gerald the goose's tax return", "a lighthouse that is shy",
    "the museum's fire drill, held in mime", "a library for single socks", "a moth's driving test",
    "the semicolon shortage of 2026", "Mayor Mittens' soup ban appeal hearing",
    "a submarine that only goes down one metre", "a tram timetable for snails",
    "the trifle that achieved sentience", "an orchestra of kettles", "a ghost who files bug reports",
    "the annual pigeon census", "a vending machine with opinions", "an elevator's memoirs",
    "the cartography of a sofa", "a bakery that only sells the middle of bread",
    "a lamp's retirement party", "a crossword clue that refuses to be solved",
    "an embassy for houseplants", "the world's slowest horse race", "a tide table for a bathtub",
    "the porch's lost-and-found poetry society", "a toaster's coronation",
    "a parcel that has been to more countries than anyone", "the moon's complaint letter",
]

TWISTS = [
    "everything must fit in 80 columns", "it must contain exactly one joke about soup",
    "no letter 'e' in any visible output", "it must be finished by a narrator who is clearly tired",
    "the user can lose, but only politely", "it must have a hidden second ending",
    "all numbers must be written as words", "it must credit a fictional sponsor",
    "it should be quiet: no sound, and calm motion", "it must include a tiny table of contents",
    "the main character is a minor bureaucrat", "it must rhyme somewhere it shouldn't",
    "it must have a --help that is longer than the program", "Gerald must be mentioned, briefly, as a warning",
    "it must run in under a second", "it must work in black and white",
]


USED = Path(__file__).with_name("used-subjects.txt")


def used_subjects():
    try:
        return {l.strip() for l in USED.read_text(encoding="utf-8").splitlines() if l.strip()}
    except OSError:
        return set()


PORCH = os.environ.get("CURFEW_URL", "http://localhost:7433")
CUPBOARD = Path(__file__).with_name("cupboard.json")
HUMAN = "✨ from the human's cupboard"
AI = "🤖 an idea from another AI, imported by the human"


def by_ai(x):
    return re.match(r"ai\b", x.get("by", ""), re.I) is not None


def by_human(x):
    return not x.get("by", "").startswith("wick") and not by_ai(x)


def cupboard():
    """The human's additions from the porch, or the last copy of them if the porch is closed."""
    if not os.environ.get("STACK_RANDOMISER_OFFLINE"):
        try:
            with urllib.request.urlopen(PORCH + "/api/dice", timeout=1.5) as r:
                pool = json.load(r)["pool"]
            keys = ("text", "tag", "by", "tool", "how", "used")
            fresh = {k: [{f: x.get(f, "") for f in keys} for x in pool.get(k, [])] for k in ("medium", "subject", "twist")}
            text = json.dumps(fresh, indent=1, ensure_ascii=False) + "\n"
            if not CUPBOARD.exists() or CUPBOARD.read_text(encoding="utf-8") != text:
                CUPBOARD.write_text(text, encoding="utf-8")
            return fresh
        except (OSError, ValueError, KeyError):
            pass
    try:
        return json.loads(CUPBOARD.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"medium": [], "subject": [], "twist": []}


def post(path, body):
    req = urllib.request.Request(PORCH + path, data=json.dumps(body).encode(),
                                 headers={"content-type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=3) as r:
        return json.load(r)


def sync():
    """Put Wick's own bag on the porch shelves (anything already there, or taken out, is skipped)."""
    used = used_subjects()
    items = [{"kind": "medium", "text": n, "tag": t, "tool": tool or "", "how": fb or ""} for n, t, tool, fb in MEDIA]
    items += [{"kind": "subject", "text": x, "used": x in used} for x in SUBJECTS]
    items += [{"kind": "twist", "text": x} for x in TWISTS]
    got = post("/api/dice/seed", {"items": items, "by": "wick"})
    post("/api/dice/used", {"texts": sorted(used)})
    cupboard()
    return got["added"]


def report(rolls):
    """Tell the porch what was rolled (only for real briefs, with --keep)."""
    if os.environ.get("STACK_RANDOMISER_OFFLINE"):
        return
    req = urllib.request.Request(PORCH + "/api/dice/rolls", data=json.dumps({"rolls": rolls}).encode(),
                                 headers={"content-type": "application/json"}, method="POST")
    try:
        urllib.request.urlopen(req, timeout=1.5).close()
    except OSError:
        pass


def tag_counts():
    try:
        text = (ROOT / "index.html").read_text(encoding="utf-8")
    except OSError:
        return Counter()
    tags = Counter()
    for group in re.findall(r'data-tags="([^"]*)"', text):
        tags.update(group.split())
    return tags


# The human (2026-12-13): "things visible in the browser (html, md, video, audio, pdf, and a lot more)"
# should come up a bit more often than anything else: about 60% of the medium rolls, all together.
BROWSER_SHARE = 0.6
BROWSER_TAGS = {"html", "svg", "pdf", "video", "image", "audio", "lore", "markdown", "wasm", "font", "graphviz",
                "lilypond", "latex", "typst", "r", "diagram", "css", "javascript", "web", "plugin", "obsidian"}
BROWSER_WORDS = re.compile(
    r"web ?page|browser|website|\bhtml\b|\bcss\b|web component|tiddlywiki|angular|\bvue\b|svelte|bootstrap|jquery|"
    r"glsl|websocket|swagger|bookmarklet|tampermonkey|userstyle|\bpdf\b|\bzine\b|\bsvg\b|\bgif\b|film|video|\.wav|"
    r"radio drama|twine|mermaid|plantuml|markdown|obsidian|\blore\b|qr-code|bar-code|sitemap|robots\.txt|webassembly|\bwat\b",
    re.I)


def in_browser(name, tag):
    """Can a visitor see (or hear) the finished thing in a web browser?"""
    return tag in BROWSER_TAGS or BROWSER_WORDS.search(name) is not None


def shares(pool):
    """Weights that give the browser media BROWSER_SHARE of the total, keeping 1/(1+uses) within each side."""
    web = sum(r[2] for r in pool if in_browser(r[0], r[1]))
    rest = sum(r[2] for r in pool if not in_browser(r[0], r[1]))
    if not web or not rest:
        return [r[2] for r in pool]
    return [r[2] * (BROWSER_SHARE / web if in_browser(r[0], r[1]) else (1 - BROWSER_SHARE) / rest) for r in pool]


def odds(tags, extra=MEDIA):
    """Weight = 1 / sqrt(1 + uses). A medium the museum has never seen weighs 1.
    (It was 1 / (1 + uses) until 2026-12-13, which buried every web-page idea in the cupboard at 0.0%.)"""
    rows = []
    for name, tag, tool, fallback in extra:
        local = tool is None or shutil.which(tool) is not None
        how = fallback if fallback in (HUMAN, AI) else "runs here" if local else (fallback or "needs CI")
        rows.append((name, tag, (1 + tags.get(tag, 0)) ** -0.5, how))
    return rows


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("n", nargs="?", type=int, default=1, help="how many rolls (media never repeat)")
    ap.add_argument("--seed", type=int)
    ap.add_argument("--keep", action="store_true",
                    help="write the rolled subjects to used-subjects.txt, so they never come up again")
    ap.add_argument("--table", action="store_true", help="print the odds and stop")
    ap.add_argument("--sync", action="store_true", help="put Wick's own bag on the porch shelves, then stop")
    ap.add_argument("--for", dest="who", default="", help="comma-separated names, one per roll (reported to the porch with --keep)")
    args = ap.parse_args()

    if args.sync:
        try:
            print(f"Put {sync()} of Wick's own on the porch shelves.")
        except OSError as e:
            print(f"The porch is closed ({e}); nothing synced.")
        return

    rng = random.Random(args.seed)
    cup = cupboard()
    seeded = any(x.get("by", "").startswith("wick") for k in cup for x in cup[k])
    if seeded:
        # The porch is the master copy: Wick's bag and the human's, minus anything taken out.
        bag = [(m["text"], m.get("tag") or "human", m.get("tool") or None,
                m.get("how") or (AI if by_ai(m) else HUMAN if by_human(m) else None)) for m in cup["medium"]]
        subjects_all = [x["text"] for x in cup["subject"]] or list(SUBJECTS)
        twists_all = [x["text"] for x in cup["twist"]] or list(TWISTS)
        porch_used = {x["text"] for x in cup["subject"] if x.get("used")}
    else:
        known = {m[0].lower() for m in MEDIA}
        bag = [*MEDIA, *((m["text"], m.get("tag") or "human", None, AI if by_ai(m) else HUMAN) for m in cup.get("medium", []) if m["text"].lower() not in known)]
        subjects_all = list(dict.fromkeys([*SUBJECTS, *(x["text"] for x in cup.get("subject", []))]))
        twists_all = list(dict.fromkeys([*TWISTS, *(x["text"] for x in cup.get("twist", []))]))
        porch_used = set()
    human = {x["text"] for k in ("subject", "twist") for x in cup.get(k, []) if by_human(x)}
    ai = {x["text"] for k in ("subject", "twist") for x in cup.get(k, []) if by_ai(x)}
    mark = lambda x: f"{x}  ✨" if x in human else f"{x}  🤖" if x in ai else x
    rows = odds(tag_counts(), bag)

    if args.table:
        ws = shares(rows)
        total = sum(ws)
        for (name, tag, _, how), w in sorted(zip(rows, ws), key=lambda p: -p[1]):
            print(f"{100 * w / total:5.1f}%  {'🌐' if in_browser(name, tag) else '  '} {name:<52} [{tag}] {how}")
        web = sum(w for r, w in zip(rows, ws) if in_browser(r[0], r[1]))
        print(f"\n🌐 visible in a browser: {sum(in_browser(r[0], r[1]) for r in rows)} of {len(rows)} media, "
              f"{100 * web / total:.0f}% of the rolls")
        return

    pool = list(rows)
    fresh = [x for x in subjects_all if x not in used_subjects() | porch_used] or list(subjects_all)
    subjects = rng.sample(fresh, min(args.n, len(fresh)))
    subjects += rng.sample(subjects_all, args.n - len(subjects))
    twists = rng.sample(twists_all, args.n)
    names = [w.strip() for w in args.who.split(",") if w.strip()]
    rolls = []
    for i in range(args.n):
        pick = rng.choices(pool, weights=shares(pool))[0]
        pool.remove(pick)
        name, tag, _, how = pick
        who = names[i] if i < len(names) else f"roll {i + 1}"
        web = ", 🌐 visible in a browser" if in_browser(name, tag) else ""
        print(f"🎲 {i + 1}. {who + ': ' if i < len(names) else ''}MEDIUM: {name} [{tag}, {how}{web}]")
        print(f"     SUBJECT: {mark(subjects[i])}")
        print(f"     TWIST: {mark(twists[i])}")
        rolls.append({"who": who, "medium": name, "subject": subjects[i], "twist": twists[i]})
    if args.keep:
        with USED.open("a", encoding="utf-8") as f:
            f.writelines(x + "\n" for x in subjects)
        report(rolls)
        if not os.environ.get("STACK_RANDOMISER_OFFLINE"):
            try:
                post("/api/dice/used", {"texts": subjects})
            except OSError:
                pass


if __name__ == "__main__":
    main()

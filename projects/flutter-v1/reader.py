#!/usr/bin/env python3
"""The Archivist's reader for FLUTTER-V1 (Gallery CXCVII).

    python3 reader.py                    # read the whole history aloud, in order (as text)
    python3 reader.py --chapter 4        # one chapter
    python3 reader.py --contents         # chapters, authors, and the pages still kept blank
    python3 reader.py --ledger           # the phoneme ledger, totted up
    python3 reader.py --check [--strict] # links, contents, the chain of pages; --strict: every moth wrote

Python 3 standard library only. Reads lore/*.md and README.md; writes nothing, plays nothing.
Kept by Sir Bartholomew Wigglesworth III, who reads aloud with the greatest dignity.
"""

import argparse
import os
import re
import sys
import textwrap

HERE = os.path.dirname(os.path.abspath(__file__))
MOTHS = ("Sir Bartholomew Wigglesworth III", "Flutter", "Dusty", "Wick")
WITNESSES = {"sir-bartholomew": MOTHS[0], "flutter": "Flutter", "dusty": "Dusty", "wick": "Wick"}
LEDGER_FILE = "03-the-phoneme-ledger.md"
SLOT_START, SLOT_END = "<!-- slot:start", "<!-- slot:end -->"
LINK = re.compile(r"\[([^\]]*)\]\(([^)\s]+)\)")
WIDTH = 76


class Chapter:
    def __init__(self, path):
        self.path = path
        self.name = os.path.basename(path)
        self.number = int(self.name.split("-", 1)[0])
        with open(path, encoding="utf-8") as f:
            self.text = f.read()
        m = re.search(r"^# (.+)$", self.text, re.M)
        self.title = m.group(1).strip() if m else self.name
        m = re.search(r"^\*Written by: (.+?)\*\s*$", self.text, re.M)
        self.author = m.group(1).strip() if m else None
        self.awaiting = SLOT_START in self.text

    @property
    def is_testimony(self):
        return "-testimony-" in self.name

    def witness(self):
        """The moth a testimony page is kept for, from its file name (06-testimony-dusty.md: Dusty)."""
        stem = self.name[:-3].split("-testimony-", 1)[1]
        return WITNESSES.get(stem, stem.capitalize())

    def body(self):
        """The words of the page, without the title, the byline and the links at the bottom."""
        text = self.text.split("\n---\n")[0] if "\n---\n" in self.text else self.text
        text = re.sub(r"^# .+$", "", text, count=1, flags=re.M)
        text = re.sub(r"^\*Written by: .+\*\s*$", "", text, count=1, flags=re.M)
        return text.strip()


def chapters(root=HERE):
    lore = os.path.join(root, "lore")
    names = sorted((n for n in os.listdir(lore) if re.match(r"^\d+-.+\.md$", n)),
                   key=lambda n: int(n.split("-", 1)[0]))
    return [Chapter(os.path.join(lore, n)) for n in names]


def contributed(chs):
    """Moths who have written at least one page that is not still blank."""
    return {c.author for c in chs if c.author and not c.awaiting}


# --------------------------------------------------------------------------
# The check
# --------------------------------------------------------------------------

def links_in(path):
    with open(path, encoding="utf-8") as f:
        text = re.sub(r"`[^`\n]*`", "", f.read())   # code is not a link
    return [m.group(2) for m in LINK.finditer(text)]


def check(root=HERE, strict=False):
    """Returns a list of problems (empty if the archive is in order)."""
    problems = []
    chs = chapters(root)
    readme = os.path.join(root, "README.md")
    pages = [readme] + [c.path for c in chs]
    for page in pages:
        for target in links_in(page):
            if re.match(r"^[a-z]+:", target) or target.startswith("#"):
                continue
            dest = os.path.normpath(os.path.join(os.path.dirname(page), target.split("#")[0]))
            if not os.path.exists(dest):
                problems.append(f"{os.path.relpath(page, root)}: the link to {target} leads nowhere")
    listed = set(links_in(readme))
    for i, c in enumerate(chs):
        here = f"lore/{c.name}"
        if here not in listed:
            problems.append(f"{here} is not in the README's contents")
        own = set(links_in(c.path))
        if i + 1 < len(chs) and chs[i + 1].name not in own:
            problems.append(f"{here} does not link on to {chs[i + 1].name}")
        if i > 0 and chs[i - 1].name not in own:
            problems.append(f"{here} does not link back to {chs[i - 1].name}")
        if "../README.md" not in own:
            problems.append(f"{here} does not link to the contents")
        if c.author not in MOTHS:
            problems.append(f"{here}: written by {c.author or 'nobody'}, who is not one of the moths")
        if c.text.count(SLOT_START) != c.text.count(SLOT_END):
            problems.append(f"{here}: a slot is opened and not closed (or closed and not opened)")
        if c.is_testimony and c.author != c.witness():
            problems.append(f"{here}: kept for {c.witness()}, but signed by {c.author}")
        if not c.awaiting and not c.body():
            problems.append(f"{here}: the slot was emptied but nothing was written")
    if strict:
        for moth in MOTHS:
            if moth not in contributed(chs):
                problems.append(f"{moth} has not written a page yet")
    if not any(c.name == LEDGER_FILE for c in chs):
        problems.append(f"lore/{LEDGER_FILE} is missing")
    else:
        problems += ledger(root)[2]
    return problems


# --------------------------------------------------------------------------
# The ledger
# --------------------------------------------------------------------------

def ledger(root=HERE):
    """Returns (rows, total, problems). A row is (family, cards, kept, lost)."""
    with open(os.path.join(root, "lore", LEDGER_FILE), encoding="utf-8") as f:
        text = f.read()
    rows, total, problems = [], None, []
    for line in text.splitlines():
        cells = [c.strip().strip("*").strip() for c in line.strip().strip("|").split("|")]
        if len(cells) < 5 or not all(re.fullmatch(r"\d+", x) for x in cells[2:5]):
            continue
        row = (cells[0], int(cells[2]), int(cells[3]), int(cells[4]))
        if row[0] == "total":
            total = row
        else:
            rows.append(row)
            if row[2] + row[3] != row[1]:
                problems.append(f"ledger: {row[0]} has {row[1]} cards, but {row[2]} kept and {row[3]} lost")
    if total is None:
        problems.append("ledger: there is no total row")
    else:
        for i, what in ((1, "cards"), (2, "kept"), (3, "lost")):
            s = sum(r[i] for r in rows)
            if s != total[i]:
                problems.append(f"ledger: the {what} add up to {s}, but the total says {total[i]}")
    return rows, total, problems


# --------------------------------------------------------------------------
# Reading aloud
# --------------------------------------------------------------------------

def plain(text):
    """Markdown into something one can read aloud in a terminal."""
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = LINK.sub(r"\1", text)
    text = re.sub(r"\*\*([^*]+)\*\*", r"\1", text)
    text = re.sub(r"(?<![\w*])\*([^*\n]+)\*(?![\w*])", r"\1", text)
    text = text.replace("`", "")
    out = []
    for para in re.split(r"\n\s*\n", text):
        lines = para.strip("\n").splitlines()
        if not lines or not "".join(lines).strip():
            continue
        first = lines[0]
        if first.startswith("#"):
            head = first.lstrip("#").strip()
            under = "=" if first.startswith("# ") else "-"
            out.append(head + "\n" + under * len(head))
        elif first.startswith("|"):
            rows = [[c.strip() for c in ln.strip().strip("|").split("|")] for ln in lines
                    if not re.match(r"^\|[\s|:-]+\|$", ln)]
            head, rows = rows[0], rows[1:]
            label = (lambda i, c: c) if len(head) <= 2 else (lambda i, c: f"{head[i]} {c}" if i < len(head) else c)
            out.append("\n".join(textwrap.fill(r[0] + ": " + "; ".join(label(i, c) for i, c in enumerate(r) if c and i), WIDTH,
                                                initial_indent="  ", subsequent_indent="      ")
                                  for r in rows))
        elif first.strip() == "---":
            continue
        elif first.startswith(("- ", "1. ", "> ")) or re.match(r"^\d+\. ", first):
            items, cur = [], None
            for ln in lines:
                if re.match(r"^(- |> |\d+\. )", ln):
                    if cur:
                        items.append(cur)
                    cur = ln
                else:
                    cur = (cur or "") + " " + ln.strip()
            items.append(cur)
            block = []
            for it in items:
                lead = re.match(r"^(- |> |\d+\. )", it).group(1)
                block.append(textwrap.fill(it[len(lead):], WIDTH, initial_indent="  " + lead,
                                           subsequent_indent="  " + " " * len(lead)))
            out.append("\n".join(block))
        elif first.startswith("    "):
            out.append("\n".join(lines))
        else:
            out.append(textwrap.fill(" ".join(ln.strip() for ln in lines), WIDTH))
    return "\n\n".join(out)


def read_chapter(c):
    words = plain(c.body())
    head = f"{c.title}\n{'=' * len(c.title)}\n(written by {c.author})"
    return head + "\n\n" + words


def read_all(root=HERE):
    chs = chapters(root)
    head = ("FLUTTER-V1: THE SECRET HISTORY OF A VOICEBANK\n"
            "Gallery CXCVII. Read aloud by the Archivist,\nSir Bartholomew Wigglesworth III.\n"
            "(Nothing is played. The voicebank is on its shelf.)")
    turn = "\n\n" + "~ " * 10 + "(the Archivist turns the page)\n\n"
    tail = "Here ends the history, so far. The Archivist closes the shoebox, gently."
    return turn.join([head] + [read_chapter(c) for c in chs] + [tail])


def contents(root=HERE):
    chs = chapters(root)
    lines = ["FLUTTER-V1, the contents (and who wrote what)", ""]
    for c in chs:
        state = f"blank, kept for {c.witness()}" if c.awaiting else f"by {c.author}"
        lines.append(f"  {c.number:>2}. {c.title:<40} {state}")
    done = contributed(chs)
    waiting = [m for m in MOTHS if m not in done]
    lines.append("")
    lines.append("Every moth has written a page." if not waiting
                 else "Still to write: " + ", ".join(waiting) + ".")
    return "\n".join(lines)


def ledger_report(root=HERE):
    rows, total, problems = ledger(root)
    lines = ["The phoneme ledger of FLUTTER-V1", "",
             f"  {'family':<20}{'cards':>6}{'kept':>6}{'lost':>6}"]
    for fam, n, k, l in rows:
        lines.append(f"  {fam:<20}{n:>6}{k:>6}{l:>6}")
    if total:
        lines.append(f"  {'total':<20}{total[1]:>6}{total[2]:>6}{total[3]:>6}")
    lines.append("")
    lines += problems or ["The ledger balances. The Archivist counted twice."]
    return "\n".join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser(description="The Archivist's reader for FLUTTER-V1.")
    ap.add_argument("--chapter", type=int, help="read one chapter, by number")
    ap.add_argument("--contents", action="store_true", help="chapters, authors and blank pages")
    ap.add_argument("--ledger", action="store_true", help="the phoneme ledger, totted up")
    ap.add_argument("--check", action="store_true", help="check the links, the contents and the chain")
    ap.add_argument("--strict", action="store_true", help="with --check: every moth must have written")
    ap.add_argument("--root", default=HERE, help=argparse.SUPPRESS)
    a = ap.parse_args(argv)
    if a.check:
        problems = check(a.root, a.strict)
        for p in problems:
            print("  x " + p)
        if problems:
            print(f"The archive is not in order ({len(problems)} problem{'s' * (len(problems) != 1)}).")
            return 1
        print("The archive is in order: every link leads somewhere, every page leads on to the next.")
        print(contents(a.root).splitlines()[-1])
        return 0
    if a.contents:
        print(contents(a.root))
    elif a.ledger:
        print(ledger_report(a.root))
    elif a.chapter is not None:
        found = [c for c in chapters(a.root) if c.number == a.chapter]
        if not found:
            print(f"There is no chapter {a.chapter}. The Archivist has looked twice.", file=sys.stderr)
            return 2
        print(read_chapter(found[0]))
    else:
        print(read_all(a.root))
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""The Compliments Clerk: checks that every comment is a compliment.

The rule, fair and public:

  * A comment is a Python '#' comment (found with tokenize, so a '#' inside a
    string is not one), a YAML '#' comment in the workflow, or a top-level
    '%' comment line in the PDFs (not the '%PDF-' header, the binary marker
    line under it, or '%%EOF', which are the format's own furniture). The
    '#!' line at the top of a script is an instruction to the shell, not a
    comment. Docstrings are strings, not comments.
  * Each comment line is judged on its own (a comment that runs over two
    lines needs two kindnesses), and must contain at least one KIND word
    (whole words, any case).
  * And none of the GRUMBLES.

    python3 projects/seagull-tribunal/compliments.py   # judge the whole exhibit
"""

import io
import os
import re
import sys
import tokenize

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WORKFLOW = os.path.join(ROOT, ".github", "workflows", "seagull-tribunal.yml")

KIND = set("""
    admirable admirably admire admiration beautiful beautifully best bold
    bravo brilliant charming clever cheers dashing delight delightful
    distinguished dignified elegance elegant excellent exemplary fair fairest
    faithful fine finest generous glorious good gorgeous graceful gracious
    handsome honest hooray kind kindly kindness lovely loveliest magnificent
    marvellous neat noble patience patient perfect polite praise saint sharp
    smart smartest splendid splendidly superb tasteful thank thanks tidy
    tidily tremendous wise wonderful
""".split())

GRUMBLES = set("""
    annoying awful bad broken bug buggy crap cursed damn dumb fixme gross hack
    hacky hate horrible kludge meh mess messy nasty sadly sigh stupid terrible
    todo ugh ugly unfortunately useless wtf xxx yuck worst
""".split())


def words(text):
    return re.findall(r"[a-z]+", text.lower())


def verdict(comment):
    """None if the comment is a compliment, else the reason it is not."""
    ws = set(words(comment))
    sour = sorted(ws & GRUMBLES)
    if sour:
        return "grumbles: " + ", ".join(sour)
    if not ws & KIND:
        return "no kind word in it"
    return None


def python_comments(source):
    """(line, text) for every '#' comment, as Python's own tokenizer sees it."""
    out = []
    for tok in tokenize.generate_tokens(io.StringIO(source).readline):
        if tok.type == tokenize.COMMENT:
            if tok.start[0] == 1 and tok.string.startswith("#!"):
                continue
            out.append((tok.start[0], tok.string.lstrip("#").strip()))
    return out


def yaml_comments(source):
    """(line, text) for YAML comments: whole-line ones and ' #' trailing ones
    outside quotes (enough for a workflow that keeps its quoting simple)."""
    out = []
    for n, line in enumerate(source.splitlines(), 1):
        quote = None
        for i, ch in enumerate(line):
            if quote:
                if ch == quote:
                    quote = None
            elif ch in "'\"":
                quote = ch
            elif ch == "#" and (i == 0 or line[i - 1] in " \t"):
                out.append((n, line[i + 1:].strip()))
                break
    return out


def pdf_comments(data):
    """(line, text) for '%' comment lines between objects in a PDF."""
    out = []
    in_stream = False
    for n, raw in enumerate(data.split(b"\n"), 1):
        if raw == b"stream" or raw.endswith(b"stream") and not raw.endswith(b"endstream"):
            in_stream = True
            continue
        if raw.startswith(b"endstream"):
            in_stream = False
            continue
        if in_stream or not raw.startswith(b"%"):
            continue
        if n <= 2 or raw == b"%%EOF":
            continue
        out.append((n, raw[1:].decode("latin-1").strip()))
    return out


def exhibit_files():
    """Every file in the exhibit that can hold a comment, plus its workflow."""
    found = []
    for name in sorted(os.listdir(HERE)):
        path = os.path.join(HERE, name)
        if name.endswith((".py", ".pdf")):
            found.append(path)
    if os.path.exists(WORKFLOW):
        found.append(WORKFLOW)
    return found


def comments_in(path):
    if path.endswith(".pdf"):
        with open(path, "rb") as f:
            return pdf_comments(f.read())
    with open(path, encoding="utf-8") as f:
        text = f.read()
    if path.endswith(".py"):
        return python_comments(text)
    return yaml_comments(text)


def judge():
    """[(path, line, comment, reason)] for every comment that is not kind."""
    bad = []
    for path in exhibit_files():
        for line, text in comments_in(path):
            why = verdict(text)
            if why:
                bad.append((path, line, text, why))
    return bad


def main():
    total = sum(len(comments_in(p)) for p in exhibit_files())
    bad = judge()
    for path, line, text, why in bad:
        print("%s:%d: %r (%s)" % (os.path.relpath(path, ROOT), line, text, why))
    if bad:
        print("%d of %d comments were not compliments." % (len(bad), total))
        return 1
    print("All %d comments are compliments. How lovely." % total)
    return 0


if __name__ == "__main__":
    sys.exit(main())

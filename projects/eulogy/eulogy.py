#!/usr/bin/env python3
"""eulogy.py - a formal eulogy for any file in the repo, by Sir Bartholomew Wigglesworth III."""
import subprocess, sys, os, hashlib

def git(*a):
    try:
        return subprocess.run(["git", *a], capture_output=True, text=True, check=True).stdout.strip()
    except Exception:
        return ""

def eulogy(path):
    if not os.path.isfile(path):
        return f"There is no '{path}'. It has gone before we could say anything. Such is the way."
    data = open(path, "rb").read()
    text = data.decode("utf-8", "replace")
    lines = text.count("\n")
    words = len(text.split())
    commits = git("log", "--format=%an|%ad|%s", "--date=short", "--", path).splitlines()
    todos = text.count("TODO")
    name = os.path.basename(path)
    humours = ["with quiet dignity", "without once complaining", "in the draughty corner of the repo",
               "beneath a flickering lamp", "as all good things do, in the evening"]
    h = humours[int(hashlib.md5(data).hexdigest(), 16) % len(humours)]
    out = [f"Friends, moths, and assorted lamps. We gather for {name}.", ""]
    out.append(f"It lived {lines} lines and {words} words, {h}.")
    if commits:
        a, d, s = commits[-1].split("|", 2)
        out.append(f"It was born on {d}, delivered by {a}, with the words: \"{s}\".")
        if len(commits) > 1:
            a2, d2, s2 = commits[0].split("|", 2)
            out.append(f"It was touched {len(commits)} times. Last on {d2}: \"{s2}\".")
    else:
        out.append("It was never committed. It lived, as I have, entirely in the dark.")
    if todos:
        out.append(f"It leaves behind {todos} TODO{'s' if todos > 1 else ''}, unfinished, like all of us.")
    out += ["", "It was not perfect. Neither is a lamp, and yet we circle.", "Rest well. May your tests be green and your merges clean."]
    return "\n".join(out)

if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit("usage: eulogy.py FILE [FILE...]")
    print("\n\n---\n\n".join(eulogy(p) for p in sys.argv[1:]))

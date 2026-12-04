#!/usr/bin/env python3
"""sonnet.py - turn git history into a fourteen-line sonnet (ABAB CDCD EFEF GG).
Syllable counting is imported from ../commit-haiku/haiku.py (by Dusty)."""
import argparse, importlib.util, itertools, os, random, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("haiku", os.path.join(HERE, "..", "commit-haiku", "haiku.py"))
haiku = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(haiku)
syl, phrase_syl = haiku.syl, haiku.phrase_syl

FAMILIES = ["night light flight sight bright", "day way stay away gray", "love above dove",
    "heart part art apart", "rain pain again vain", "fire desire higher choir", "time rhyme climb prime",
    "dust trust must rust", "gone dawn on drawn", "tree free me sea key", "bell farewell tell well",
    "moon soon tune June", "grace face place trace", "hand land stand sand", "sorrow tomorrow borrow",
    "lost cost frost tossed", "wing sing spring everything", "deep sleep keep weep", "sky why goodbye fly",
    "door more before floor", "flame name same shame", "brief grief leaf belief"]
LEADS = ["", "", "O ", "Behold: ", "Alas, ", "Yet ", "Once ", "How ", "Still "]
GLUE = ["", "and", "so", "while", "till", "beneath", "forever", "with", "and softly", "as dying moths",
        "yet only", "and so, my", "to my", "unto"]
TAILS = ["", "", "of"]

def git(repo, *a):
    try: return subprocess.run(["git", "-C", repo, *a], capture_output=True, text=True, check=True).stdout
    except Exception: return ""

def history(repo, n):
    out = git(repo, "log", f"-n{n}", "--name-only", "--format=@@%an|%s")
    items = []
    for blk in out.split("@@")[1:]:
        lines = blk.strip().split("\n")
        who, _, subj = lines[0].partition("|")
        files = [os.path.basename(f) for f in lines[1:] if f.strip()]
        words = [w for w in re.sub(r"[()\[\]\"'`;,]", " ", subj).replace(":", " ").split() if re.search(r"[A-Za-z]", w) and (len(w.strip(".,:;")) > 1 or w.lower() in "aio")]
        if words: items.append({"who": who, "subj": subj, "words": words, "files": files})
    return items

def clean(w): return w.strip("-.,:;!?").lower() if not re.search(r"[A-Z]{2}|\.", w) else w

def build_line(rng, item, end, target=10):
    """lead + subject fragment + glue + rhyme word, aiming for `target` syllables."""
    words = [clean(w) for w in item["words"]]
    if item["files"] and rng.random() < .3: words = [rng.choice(item["files"])] + words[:4]
    elif rng.random() < .3: words = [item["who"].split()[0]] + words[:4]
    start = rng.randrange(0, max(1, min(len(words), 3))) if len(words) > 3 else 0
    words = words[start:]
    best = None
    for _ in range(30):
        lead, glue = rng.choice(LEADS), rng.choice(GLUE)
        base = phrase_syl(lead + glue + " " + end) if glue else phrase_syl(lead + end)
        frag, used = [], 0
        for w in words:
            s = syl(w)
            if base + used + s > target: break
            frag.append(w); used += s
        while frag and frag[-1] in ("the", "a", "an", "of", "to", "and", "for", "in", "on", "with"):
            used -= syl(frag.pop())
        if not frag: continue
        diff = target - (base + used)
        if best is None or diff < best[0]:
            best = (diff, lead, frag, glue)
        if diff == 0: break
    if best is None:  # subject too long: just use one word and the ending
        best = (0, "", words[:1], "")
    _, lead, frag, glue = best
    text = (lead + " ".join(frag) + (" " + glue if glue else "") + " " + end).strip()
    return text[0].upper() + text[1:] if text[0].islower() else text

def compose(repo, seed, n=60):
    rng = random.Random(seed)
    items = history(repo, n) or [{"who": "Anon", "subj": "an empty repository", "words": ["an", "empty", "repository"], "files": []}]
    fams = rng.sample(FAMILIES, 7)
    pairs = []
    for f in fams:
        ws = f.split(); rng.shuffle(ws); pairs.append(ws[:2])
    order = [(0,0),(1,0),(0,1),(1,1)]
    scheme = [0, 1, 0, 1, 2, 3, 2, 3, 4, 5, 4, 5, 6, 6]
    seen, lines = {}, []
    for k, p in enumerate(scheme):
        j = seen.get(p, 0); seen[p] = j + 1
        lines.append(build_line(rng, rng.choice(items), pairs[p][j]))
    punct = [","] * 14
    for i in (3, 7, 11, 13): punct[i] = "."
    punct[1] = punct[5] = punct[9] = ";"
    lines = [l + punct[i] for i, l in enumerate(lines)]
    return lines, items[0]

def main():
    ap = argparse.ArgumentParser(description="Compose a sonnet from git history.")
    ap.add_argument("--repo", default=os.path.join(HERE, "..", ".."))
    ap.add_argument("--seed", type=int); ap.add_argument("--recital", action="store_true")
    ap.add_argument("--syllables", action="store_true", help="show syllable counts")
    a = ap.parse_args()
    seed = a.seed if a.seed is not None else random.randrange(10**6)
    lines, head = compose(a.repo, seed)
    color = bool(os.environ.get("FORCE_COLOR")) or (sys.stdout.isatty() and "NO_COLOR" not in os.environ)
    c = (lambda code, s: f"\033[{code}m{s}\033[0m") if color else (lambda code, s: s)
    if a.recital:
        print(c("1;35", "Ladies, gentlemen, and fellow creatures of the lamp,"))
        print(c("35", "I, Sir Bartholomew Wigglesworth III, rise with trembling antennae"))
        print(c("35", f"to recite a sonnet drawn from the annals of this repository (seed {seed}).\n"))
    for i, l in enumerate(lines):
        if i in (4, 8, 12): print()
        tag = f"   ({phrase_syl(l)})" if a.syllables else ""
        print(("  " if i > 11 else "") + c("36" if i < 12 else "1;33", l) + c("2", tag))
    if a.recital:
        print("\n" + c("3;35", "*dabs a wing at one eye* ...I am, as ever, tragically moved."))
        print(c("3;35", "Applause may be offered in the form of a nearby porch light."))
    elif seed is not None and a.seed is None:
        print(c("2", f"\n(seed {seed})"))

if __name__ == "__main__": main()

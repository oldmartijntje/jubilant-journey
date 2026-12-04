#!/usr/bin/env python3
"""commit-haiku: compose 5-7-5 haiku from a git repo's history (read-only)."""
import argparse, random, re, subprocess, sys

EXC = {
    # acronyms / file-ish bits (spoken letter by letter)
    "json": 2, "api": 3, "css": 3, "html": 4, "git": 1, "readme": 2, "svg": 3, "png": 3, "src": 3,
    "js": 2, "py": 2, "md": 2, "txt": 3, "ui": 2, "io": 2, "cli": 3, "sql": 3, "yaml": 2, "mjs": 3,
    "omp": 3, "fa": 2, "ok": 2, "tty": 3, "url": 3, "ascii": 3, "cpu": 3, "tbd": 3, "wip": 3,
    # oddballs, and words common in this repo
    "the": 1, "fire": 1, "hour": 1, "every": 2, "area": 3, "idea": 3, "sandbox": 2, "icon": 2,
    "pack": 1, "lion": 2, "poem": 2, "being": 2, "business": 2, "different": 3, "evening": 2,
    "whole": 1, "people": 2, "gremlin": 2, "museum": 3, "porch": 1, "moth": 1, "kazoo": 2,
    "semicolon": 4, "sommelier": 3, "chamberlain": 3, "bartholomew": 4, "wigglesworth": 4, "dusty": 2, "flutter": 2, "bloop": 1, "wick": 1, "doorbell": 2,
    "notebook": 2, "aquarium": 4, "soiree": 2, "soirée": 2, "haiku": 2, "kale": 1, "quiet": 2,
    "science": 2, "rhythm": 2, "create": 2, "creates": 2, "created": 3, "creating": 3, "creation": 3,
    "queue": 1, "bouquet": 2, "gallery": 3, "curfew": 2, "opera": 3, "radio": 3, "video": 3,
    "usually": 4, "really": 2, "scary": 2, "wiggle": 2, "vibe": 1, "lazy": 2, "ghost": 1,
    "ocean": 2, "chaos": 2, "guinea": 3, "once": 1, "one": 1, "two": 1, "eye": 1, "eyes": 1,
    "are": 1, "were": 1, "where": 1, "there": 1, "here": 1, "some": 1, "come": 1, "done": 1,
    "give": 1, "live": 1, "have": 1, "love": 1, "move": 1, "does": 1, "doesn": 2, "isn": 2,
    "wasn": 2, "didn": 2, "aren": 2, "couldn": 2, "wouldn": 2, "shouldn": 3, "tiny": 2,
}
DIGIT = {"0": 2, "7": 2}  # zero, seven; the other digits are one syllable
SPLIT = ("ia", "io", "eo", "uo", "ua", "iu", "ae", "oa", "ie")  # pairs that may be two syllables
NOSPLIT = re.compile(r"(?:tia|tio|cia|cio|sio|gio|xio|qua|gua|que|cie|lia|nio|iou|sia)")

def vowel_groups(w):
    # y is a vowel unless it starts a word or sits right before a vowel (yellow, beyond)
    v = [c in "aeiou" or (c == "y" and i > 0 and not (i + 1 < len(w) and w[i + 1] in "aeiou"))
         for i, c in enumerate(w)]
    groups, cur = [], ""
    for c, isv in zip(w, v):
        if isv: cur += c
        elif cur: groups.append(cur); cur = ""
    if cur: groups.append(cur)
    return groups

def word_syl(w):
    """Syllables in one lowercase alphabetic word."""
    if w in EXC: return EXC[w]
    if w.endswith("s") and w[:-1] in EXC and not w.endswith(("ss", "us")): return EXC[w[:-1]]
    if not re.search(r"[aeiouy]", w): return len(w)  # acronyms: one per letter
    gs = vowel_groups(w)
    n = len(gs)
    for g in gs:  # two-syllable vowel pairs, unless inside a -tion/-cious style cluster
        i = w.find(g)
        if any(p in g for p in SPLIT[:-1]) and not NOSPLIT.search(w[max(0, i - 1):i + len(g) + 1]):
            n += 1
    if w.endswith("ism") and len(w) > 4: n += 1
    if w.endswith("e") and n > 1 and not w.endswith(("ee", "ie", "ye", "oe", "ue")):
        if w.endswith("le") and len(w) > 2 and w[-3] not in "aeiouy": pass  # table, simple: -le counts
        else: n -= 1
    if w.endswith("ed") and len(w) > 3 and w[-3] not in "td" and n > 1: n -= 1
    elif w.endswith("es") and len(w) > 3 and n > 1 and not re.search(r"(?:[sxz]|[cs]h|[cg])es$|ies$", w): n -= 1
    return max(n, 1)

def syl(token):
    """Syllables in any token: words, numbers, hyphen/slash/dot joined bits, camelCase, file names."""
    t = re.sub(r"(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])", " ", token)  # camelCase, HTMLParser
    total = 0
    for part in re.findall(r"[A-Za-z]+|\d", t):
        total += DIGIT.get(part, 1) if part.isdigit() else word_syl(part.lower())
    return total

def phrase_syl(p): return sum(syl(w) for w in p.split())

TESTS = {"gremlin": 2, "museum": 3, "sandbox": 2, "porch": 1, "moth": 1, "kazoo": 2, "semicolon": 4,
    "sommelier": 3, "chamberlain": 3, "bartholomew": 4, "table": 2, "little": 2, "simple": 2,
    "jumped": 1, "wanted": 2, "baked": 1, "boxes": 2, "makes": 1, "houses": 2, "horses": 2,
    "create": 2, "created": 3, "beautiful": 3, "quiet": 2, "science": 2, "giant": 2, "yellow": 2,
    "rhythm": 2, "fly": 1, "happy": 2, "every": 2, "fire": 1, "people": 2, "aquarium": 4,
    "poem": 2, "idea": 3, "orange": 2, "cheese": 1, "coffee": 2, "index.html": 6, "fix-typo": 3,
    "1999": 4, "v2": 2, "camelCase": 3, "src/app": 4, "cursor": 2, "diary": 3, "area": 3,
    "bouquet": 2, "queue": 1, "notebook": 2, "doorbell": 2, "snow": 1, "globe": 1, "gallery": 3,
    "nation": 2, "delicious": 3, "radio": 3, "played": 1, "tried": 1, "stories": 2, "wishes": 2,
    "package": 2, "commit": 2, "repository": 5, "README.md": 4, "HTMLParser": 6}

def run_tests():
    bad = [(w, syl(w), c) for w, c in TESTS.items() if syl(w) != c]
    for w, got, want in bad: print(f"  miss: {w!r} gave {got}, wanted {want}")
    ok = len(TESTS) - len(bad)
    print(f"syllable score: {ok}/{len(TESTS)}")
    return 0 if ok >= len(TESTS) * 0.9 else 1

BANKS = {"zen": ("— Bashō, probably",), "dramatic": ("— The Compiler, weeping",),
         "corporate": ("— The Board of Directors",)}
PH = {
 "zen": "autumn|dew|moonlight|silence|a crow|old pond|the frost|cold wind|fading light|a single leaf|the river|quiet mist|pine snow|empty bowl|one more bug|the merge conflict|drifting clouds|a lone cricket|cherry blossom|the cursor blinks|a segfault falls|rain|moss|deep night|tea steam|stillness|the bamboo bends|a null pointer|the cache is cold|unmerged branch|the old repo",
 "dramatic": "thunder crashes|the last build|betrayal|a segfault|in the night|blood-red sky|darkness falls|the server burns|forever lost|the merge conflict screams|oh cruel fate|the heap overflows|doom awaits|we rise again|a null pointer stares|silent ruin|the pipeline shatters|alas|production dies|rollback|storm|ashes",
 "corporate": "synergy|deliverables|per my last email|circle back|the quarterly roadmap|stakeholders align|a pivot to scale|low hanging fruit|the merge conflict|ship it Friday|touch base|agile sprint|leverage assets|bandwidth is thin|a paradigm shift|KPIs are up|action items|let us sync|offsite|actually|ROI|stand-up",
}
FILL1 = {"zen": "dew moss rain frost mist crow snow", "dramatic": "doom storm ashes alas fire night",
         "corporate": "synergy sync scale pivot ROI KPIs"}

def git(repo, *a):
    try:
        return subprocess.run(["git", "-C", repo, *a], capture_output=True, text=True, check=True).stdout
    except (subprocess.CalledProcessError, FileNotFoundError):
        sys.exit(f"commit-haiku: '{repo}' is not a readable git repo")

def split_words(s):
    s = re.sub(r"([a-z])([A-Z])", r"\1 \2", s)
    return [w.lower() for w in re.split(r"[^A-Za-z]+", s) if len(w) > 1]

def harvest(repo):
    pool = set()
    for subj in git(repo, "log", "--pretty=%s", "-n", "200").splitlines():
        pool.update(split_words(subj))
    for f in git(repo, "ls-files").splitlines()[:2000]:
        pool.update(split_words(f))
    stat = git(repo, "log", "--shortstat", "--pretty=format:", "-n", "50")
    ins = sum(int(x) for x in re.findall(r"(\d+) insertion", stat))
    dele = sum(int(x) for x in re.findall(r"(\d+) deletion", stat))
    mood = ["fresh lines bloom", "lines fall like leaves", "the diff grows long"] if ins >= dele else ["the diff runs thin"]
    return sorted(pool), mood

def make_line(rng, target, repo_words, fillers, one):
    for _ in range(300):
        left, parts = target, []
        while left > 0:
            src = repo_words if rng.random() < 0.45 else fillers
            c = rng.choice(src)
            s = phrase_syl(c)
            if c in parts: continue  # no "twin twin"
            if 0 < s <= left: parts.append(c); left -= s
            elif rng.random() < 0.1: break
        if left == 0: return " ".join(parts)
    return " ".join(rng.choice(one) for _ in range(target))

def haiku(rng, words, mood, style):
    fillers = PH[style].split("|") + mood
    one = FILL1[style].split()
    repo_words = [w for w in words if 1 <= syl(w) <= 4 and w.isalpha()]
    if len(repo_words) < 5: repo_words += one
    return [make_line(rng, t, repo_words, fillers, one) for t in (5, 7, 5)]

CAST = ["The Merge Conflict, a baritone", "HEAD, a soprano who keeps moving",
        "The Linter, a disappointed chorus", "The Intern, a tenor with force-push access",
        "The Build, a mezzo who is always red"]
STAGE = ["[a lone terminal glows; rain on the window]", "[the stage fills with fog and unpushed work]",
         "[a spotlight finds the diff; it flinches]", "[the chorus enters, carrying stack traces]",
         "[thunder; someone has touched main]"]

def opera(rng, repo, words, mood):
    subjects = git(repo, "log", "--pretty=%s", "-n", "5").splitlines()
    merges = set(git(repo, "log", "--merges", "--pretty=%s", "-n", "5").splitlines())
    n = max(1, min(5, len(subjects)))
    fillers = PH["dramatic"].split("|") + mood
    one = FILL1["dramatic"].split()
    rw = [w for w in words if 1 <= syl(w) <= 4 and w.isalpha()]
    if len(rw) < 5: rw += one
    out = [f"La Commitata, an opera in {n} acts", "", "CAST"]
    out += [f"  {c}" for c in CAST[:3]] + [""]
    for i, subj in enumerate(subjects[:n], 1):
        duet = subj in merges
        out.append(f"ACT {i}: \"{subj}\"" + (" (a duet)" if duet else ""))
        out.append("  " + rng.choice(STAGE))
        for who, t in (("HEAD", 7), ("The Merge Conflict" if duet else "The Linter", 5)):
            line = make_line(rng, t, rw, fillers, one)
            out.append(f"  {who + ':':<20}{line}" if not duet else f"  {'HEAD & ' + who.split()[-1] + ':':<20}{line}")
        out.append("")
    out += ["HEAD dies. HEAD gets better. HEAD is detached.", "", "— curtain —"]
    print("\n".join(out))

def main():
    ap = argparse.ArgumentParser(description="Compose haiku from git history.")
    ap.add_argument("repo", nargs="?", default=".")
    ap.add_argument("--count", type=int, default=1)
    ap.add_argument("--style", choices=PH, default="zen")
    ap.add_argument("--seed", type=int)
    ap.add_argument("--test", action="store_true", help="check the syllable counter and exit")
    ap.add_argument("--opera", action="store_true", help="tiny tragic opera instead of haiku")
    a = ap.parse_args()
    if a.test: sys.exit(run_tests())
    rng = random.Random(a.seed)
    words, mood = harvest(a.repo)
    if a.opera: return opera(rng, a.repo, words, mood)
    sig = BANKS[a.style][0]
    for _ in range(a.count):
        lines = haiku(rng, words, mood, a.style)
        w = max(len(l) for l in lines + [sig]) + 2
        print("   ✿" + "~" * (w + 2) + "✿")
        for l in lines: print(f"   | {l.center(w)} |")
        print(f"   | {sig.rjust(w)} |")
        print("   ✿" + "~" * (w + 2) + "✿\n")

if __name__ == "__main__":
    main()

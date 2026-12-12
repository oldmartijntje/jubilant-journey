#!/usr/bin/env python3
"""The Consul's desk at the Embassy of the Sovereign Republic of the Windowsill
(Gallery CLXXIX). Mr Nephrolepis Fernsby, a Boston fern, reads the Dossier for you.

There is no TeX in the building, so the Consul reads the .tex himself:

    python3 consul.py                  read the Dossier aloud, in plain words
    python3 consul.py --rhymes         list every place it rhymes where it should not,
                                       with the rhyming words side by side
    python3 consul.py --check          inspect the Dossier: every couplet really rhymes,
                                       there are enough of them in each wrong place, every
                                       page reference has a label, only the permitted
                                       packages are used, the Index is in order
    python3 consul.py --verify-pdf F   read F (pdftotext of the typeset PDF) and confirm
                                       every rhyming word made it onto the page (used in CI)

Stdlib only. The Consul does not rhyme. He would like that on the record.
"""
import os
import re
import sys
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, "embassy.tex")

# Packages the cloud's texlive-latex-base + texlive-latex-recommended provide.
PERMITTED = {"geometry", "fancyhdr", "array", "tabularx", "xcolor", "amssymb"}

# How many rhymes each wrong place must hold, at the least.
QUOTA = {"treaty": 8, "visa": 7, "index": 7, "footnote": 1}

# The Consul's ear. Pairs that rhyme aloud but not on paper. Consulted sparingly:
# a test makes sure it never grows past three.
EAR = {frozenset({"stares", "stairs"}), frozenset({"there", "heir"})}

VOWELS = set("aeiouy")


# ----------------------------------------------------------------- reading TeX
def strip_comments(tex):
    """Drop % comments (but not \\%)."""
    return "\n".join(re.sub(r"(?<!\\)%.*", "", line) for line in tex.split("\n"))


def body(tex):
    """The part between \\begin{document} and \\end{document}, without comments."""
    tex = strip_comments(tex)
    start = tex.find("\\begin{document}")
    end = tex.find("\\end{document}")
    if start < 0 or end < 0:
        raise ValueError("the Dossier has no document in it")
    return tex[start + len("\\begin{document}"):end]


def group(tex, i):
    """Read one {brace group} starting at or after i (whitespace allowed before it).
    Returns (contents, index after the closing brace), or None."""
    while i < len(tex) and tex[i] in " \t\n":
        i += 1
    if i >= len(tex) or tex[i] != "{":
        return None
    depth, j = 0, i
    while j < len(tex):
        c = tex[j]
        if c == "\\":
            j += 2
            continue
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return tex[i + 1:j], j + 1
        j += 1
    raise ValueError("an unclosed brace, somewhere after: " + tex[i:i + 40])


def calls(tex, name, n):
    """Every \\name{..}{..} with n brace arguments: list of (start, end, args)."""
    out = []
    for m in re.finditer(re.escape("\\" + name) + r"(?![a-zA-Z])", tex):
        i, args = m.end(), []
        for _ in range(n):
            g = group(tex, i)
            if g is None:
                break
            args.append(g[0])
            i = g[1]
        if len(args) == n:
            out.append((m.start(), i, args))
    return out


def replace_calls(tex, name, n, fn):
    """Replace every \\name with n arguments by fn(*args), innermost text untouched."""
    found = calls(tex, name, n)
    for start, end, args in reversed(found):
        tex = tex[:start] + fn(*args) + tex[end:]
    return tex


def plain(s):
    """A line of TeX, as you would say it."""
    s = s.replace("``", "\u201c").replace("''", "\u201d")
    s = re.sub(r"\\'\{?e\}?", "\u00e9", s)
    s = re.sub(r"\\label\{[^}]*\}", "", s)
    s = re.sub(r"\\pageref\{[^}]*\}", "page ?", s)
    s = re.sub(r"\$\\clubsuit\$", "\u2663", s)
    s = re.sub(r"\$\\square\$", "[ ]", s)
    s = re.sub(r"\\color\{[^}]*\}", "", s)
    s = re.sub(r"\\\\(\[[^\]]*\])?", "\n", s)
    s = re.sub(r"\\[a-zA-Z]+\*?", "", s)
    s = re.sub(r"\\.", " ", s)
    s = s.replace("~", " ").replace("$", "").replace("{", "").replace("}", "")
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in s.split("\n")]
    return "\n".join(lines).strip()


def one_line(s):
    return " ".join(plain(s).split())


# ----------------------------------------------------------------- the twist
def last_word(line):
    words = re.findall(r"[A-Za-z\u00e9]+", one_line(line))
    if not words:
        raise ValueError("a line with no words in it: " + repr(line))
    return words[-1].lower()


def rhyme_key(word):
    """Crude, but honest: the last vowel group and whatever follows it, after
    dropping a plural s and a silent e. 'light' -> 'ight', 'shade' -> 'ad'."""
    w = word.lower()
    if len(w) > 3 and w.endswith("s") and not w.endswith("ss"):
        w = w[:-1]
    if len(w) > 3 and w.endswith("e") and w[-2] not in VOWELS:
        w = w[:-1]
    i = len(w)
    while i > 0 and w[i - 1] not in VOWELS:
        i -= 1
    j = i
    while j > 0 and w[j - 1] in VOWELS:
        j -= 1
    return w[j:] if i else w


def rhymes(a, b):
    """Do two lines rhyme? By the eye, or failing that by the Consul's ear."""
    wa, wb = last_word(a), last_word(b)
    return rhyme_key(wa) == rhyme_key(wb) or frozenset({wa, wb}) in EAR


def couplets(tex):
    """Every place the Dossier rhymes: list of (where, title, line one, line two)."""
    b = body(tex)
    out = []
    for _, _, (title, one, two) in calls(b, "treaty", 3):
        out.append(("treaty", one_line(title), one, two))
    for _, _, (one, two) in calls(b, "visapair", 2):
        out.append(("visa", "", one, two))
    for _, _, (one, _l1, two, _l2) in calls(b, "indexpair", 4):
        out.append(("index", "", one, two))
    for _, _, (one, two) in calls(b, "couplet", 2):
        out.append(("footnote", "", one, two))
    return out


# ----------------------------------------------------------------- inspection
def check(tex):
    """Everything wrong with the Dossier, as a list of sentences. Empty is good."""
    problems = []
    try:
        b = body(tex)
    except ValueError as e:
        return [str(e)]
    depth = 0
    for c in re.sub(r"\\[{}]", "", b):
        depth += (c == "{") - (c == "}")
        if depth < 0:
            break
    if depth:
        return ["the braces do not balance (LaTeX would refuse the Dossier)"]
    found = couplets(tex)
    for where, title, one, two in found:
        if not rhymes(one, two):
            problems.append(f"{where} {title}: '{last_word(one)}' does not rhyme with "
                            f"'{last_word(two)}'".replace("  ", " "))
    for where, need in QUOTA.items():
        have = sum(1 for c in found if c[0] == where)
        if have < need:
            problems.append(f"only {have} rhyme(s) in the {where}; the Republic expects {need}")
    if not any(c[0] == "footnote" for c in found) or "\\footnote" not in b:
        problems.append("no rhyming footnote")
    for pkg in re.findall(r"\\usepackage(?:\[[^\]]*\])?\{([^}]*)\}", strip_comments(tex)):
        for p in pkg.split(","):
            if p.strip() not in PERMITTED:
                problems.append(f"package {p.strip()} is not in the cloud's TeX (not permitted)")
    labels = re.findall(r"\\label\{([^}#]*)\}", b)
    for lab in sorted({x for x in labels if labels.count(x) > 1}):
        problems.append(f"label {lab} is defined twice")
    refs = re.findall(r"\\(?:page)?ref\{([^}#]*)\}", b)
    refs += [a[1] for *_, a in calls(b, "indexpair", 4)]
    refs += [a[3] for *_, a in calls(b, "indexpair", 4)]
    for r in sorted(set(refs) - set(labels)):
        problems.append(f"reference to {r}, which has no label (LaTeX would say ??)")
    entries = []
    for *_, (one, _l1, two, _l2) in calls(b, "indexpair", 4):
        entries += [one_line(one), one_line(two)]
    if entries != sorted(entries, key=str.lower):
        problems.append("the Index is not in alphabetical order")
    if "\\today" in b:
        problems.append("\\today in the Dossier (CI would date it, the Embassy prefers not)")
    return problems


def verify_pdf(text, tex):
    """Given pdftotext output, the rhyming words that did NOT make it onto the page."""
    def letters(s):
        s = unicodedata.normalize("NFKC", s)
        s = unicodedata.normalize("NFKD", s)
        return "".join(c for c in s.lower() if "a" <= c <= "z")
    page = letters(text)
    missing = []
    for where, _t, one, two in couplets(tex):
        for line in (one, two):
            # the last three words, together, so a stray 'in' elsewhere does not count
            words = re.findall(r"[A-Za-z\u00e9]+", one_line(line))[-3:]
            if letters(" ".join(words)) not in page:
                missing.append(f"{where}: ...{' '.join(words)}")
    return missing


# ----------------------------------------------------------------- reading aloud
def read_aloud(tex):
    b = body(tex)
    b = replace_calls(b, "section*", 1, lambda t: f"\n\n== {t} ==\n\n")
    b = replace_calls(b, "treaty", 3, lambda t, x, y: f"\n\n{t}. {x} {y}\n\n")
    b = replace_calls(b, "visapair", 2, lambda x, y: f"{x}  ............\\\\{y}  ............\\\\")
    b = replace_calls(b, "indexpair", 4, lambda x, _a, y, _b: f"{x}, page ?\\\\{y}, page ?\\\\")
    b = replace_calls(b, "couplet", 2, lambda x, y: f"{x} {y}")
    b = replace_calls(b, "footnote", 1, lambda x: f" [footnote: {x}]")
    b = replace_calls(b, "stamp", 1, lambda x: f"[stamp: {x}]")
    b = replace_calls(b, "parbox", 1, lambda x: "")
    b = replace_calls(b, "vspace", 1, lambda x: "")
    b = replace_calls(b, "rule", 2, lambda x, y: "-" * 40)
    for env in ("tabularx", "tabular"):
        b = re.sub(r"\\begin\{" + env + r"\}", "\\\\tablestart", b)
        b = replace_calls(b, "tablestart", 2 if env == "tabularx" else 1, lambda *a: "")
        b = b.replace("\\tablestart", "")
    b = re.sub(r"\\(begin|end)\{[a-z]*\}", "", b)
    b = b.replace("\\leafprint", "(a leaf print)")
    b = b.replace("\\hline", "").replace("&", "  |  ")
    b = re.sub(r"\n\s*\n(\s*\n)+", "\n\n", b)
    paras = [" ".join(p.split()) if "\\\\" not in p else p for p in re.split(r"\n\s*\n", b)]
    out = "\n\n".join(plain(p) for p in paras if plain(p))
    return re.sub(r"\n{3,}", "\n\n", out).strip() + "\n"


def show_rhymes(tex):
    lines = ["Places where the Dossier rhymes, and should not:", ""]
    for where, title, one, two in couplets(tex):
        head = f"[{where}{', ' + title if title else ''}]"
        lines.append(head)
        wa, wb = last_word(one), last_word(two)
        how = "by the ear" if rhyme_key(wa) != rhyme_key(wb) else f"-{rhyme_key(wa)}"
        lines.append(f"    ...{wa} / ...{wb}   ({how})")
    lines += ["", f"{len(couplets(tex))} rhymes in all. The Consul did not write them."]
    return "\n".join(lines) + "\n"


def main(argv):
    with open(TEX, encoding="utf-8") as f:
        tex = f.read()
    if argv[:1] == ["--check"]:
        problems = check(tex)
        for p in problems:
            print("REFUSED:", p)
        if problems:
            return 1
        n = len(couplets(tex))
        print(f"The Dossier is in order: {n} rhymes, every one of them in the wrong place.")
        return 0
    if argv[:1] == ["--rhymes"]:
        sys.stdout.write(show_rhymes(tex))
        return 0
    if argv[:1] == ["--verify-pdf"] and len(argv) == 2:
        with open(argv[1], encoding="utf-8", errors="replace") as f:
            text = f.read()
        missing = verify_pdf(text, tex)
        for m in missing:
            print("NOT ON THE PAGE:", m)
        if missing:
            return 1
        print(f"Every rhyme made it onto the page ({len(couplets(tex))} couplets).")
        return 0
    if argv:
        sys.stderr.write(__doc__)
        return 2
    sys.stdout.write(read_aloud(tex))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except BrokenPipeError:
        sys.exit(0)

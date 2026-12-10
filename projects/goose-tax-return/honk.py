#!/usr/bin/env python3
"""The Revenue's clerk for Form HONK-One (Baron Gerald's tax return, Gallery CLXX).

There is no TeX on this machine, so the clerk reads the .tex itself:

    python3 honk.py            read the return aloud, box by box, in words
    python3 honk.py --check    inspect it: no digits outside lengths and LaTeX's
                               own plumbing, no numeral-printing commands, boxes in
                               order, and the sums add up (worked out from the words)
    python3 honk.py --letter   read Sir Bartholomew's letter querying the pond

Stdlib only. The clerk prints numbers in words too, out of respect for the form.
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, "form-honk-one.tex")

# ----------------------------------------------------------------- numbers in words
UNITS = ["nought", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
         "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
         "seventeen", "eighteen", "nineteen"]
TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]
VALUE = {w: i for i, w in enumerate(UNITS)}
VALUE.update(zero=0, none=0)
VALUE.update({w: i * 10 for i, w in enumerate(TENS) if w})


def words_to_number(text):
    """'Forty-Nine' -> 49, 'Two Thousand and Twenty-Six' -> 2026. Raises ValueError."""
    total = current = 0
    seen = False
    for w in re.split(r"[\s\-]+", text.strip().lower()):
        if not w or w == "and":
            continue
        if w in VALUE:
            current += VALUE[w]
        elif w == "hundred":
            current = (current or 1) * 100
        elif w == "thousand":
            total += (current or 1) * 1000
            current = 0
        else:
            raise ValueError(f"not a number in words: {text!r}")
        seen = True
    if not seen:
        raise ValueError(f"not a number in words: {text!r}")
    return total + current


def number_to_words(n):
    """49 -> 'Forty-Nine'. Enough for a goose (under a million)."""
    if n < 0:
        return "Minus " + number_to_words(-n)
    if n < 20:
        return UNITS[n].capitalize()
    if n < 100:
        t, u = divmod(n, 10)
        return TENS[t].capitalize() + ("-" + UNITS[u].capitalize() if u else "")
    if n < 1000:
        h, r = divmod(n, 100)
        return UNITS[h].capitalize() + " Hundred" + (" and " + number_to_words(r) if r else "")
    th, r = divmod(n, 1000)
    rest = "" if not r else (" and " if r < 100 else " ") + number_to_words(r)
    return number_to_words(th) + " Thousand" + rest


# ----------------------------------------------------------------- the twist
# Digits are allowed only as lengths (22mm, 0.4pt, -1mm, 2\fboxsep), as macro
# parameters (#1) and as a macro's argument count (\newcommand\x[3]).
LENGTH = re.compile(r"-?(\d+\.?\d*|\.\d+)\s*(pt|em|ex|mm|cm|in|bp|pc|dd|cc|sp|mu)(?![a-zA-Z])")
LENGTH_TIMES = re.compile(r"-?(\d+\.?\d*|\.\d+)\s*(?=\\[a-zA-Z]+)")
PARAM = re.compile(r"#\d")
ARGCOUNT = re.compile(r"(\\(?:re)?newcommand\*?\s*\{?\\[a-zA-Z]+\}?|\\newenvironment\s*\{[^}]*\})\s*\[\d\]")
BANNED = ("\\today", "\\arabic", "\\number", "\\roman", "\\Roman", "\\the\\", "\\the ")


def stray_digits(tex):
    """[(line number, offending line)] for every digit that isn't a length or LaTeX plumbing."""
    found = []
    for n, line in enumerate(tex.splitlines(), 1):
        s = ARGCOUNT.sub(lambda m: m.group(1), line)
        s = PARAM.sub("", s)
        s = LENGTH.sub("", s)
        s = LENGTH_TIMES.sub("", s)
        if re.search(r"\d", s):
            found.append((n, line.strip()))
    return found


def banned_commands(tex):
    return [c.strip() for c in BANNED if c in tex]


# ----------------------------------------------------------------- reading the boxes
def read_args(s, i, count):
    """Read `count` brace groups from s starting at i. Returns (args, end)."""
    args = []
    for _ in range(count):
        while s[i].isspace():
            i += 1
        if s[i] != "{":
            raise ValueError(f"expected an argument at {i}")
        depth, j = 0, i
        while True:
            if s[j] == "\\":
                j += 2
                continue
            if s[j] == "{":
                depth += 1
            elif s[j] == "}":
                depth -= 1
                if depth == 0:
                    break
            j += 1
        args.append(s[i + 1:j])
        i = j + 1
    return args, i


def body(tex):
    tex = "\n".join(re.sub(r"(?<!\\)%.*", "", l) for l in tex.splitlines())
    start = tex.index("\\begin{document}")
    return tex[start:tex.index("\\end{document}")]


def boxes(tex):
    """[(kind, box number, description, amount)] in the order they appear, by section."""
    out, section = [], None
    for m in re.finditer(r"\\section\{([^}]*)\}|\\(honkbox|honktotal)(?![a-zA-Z])", body(tex)):
        if m.group(1):
            section = m.group(1)
            continue
        (num, desc, amount), _ = read_args(m.string, m.end(), 3)
        out.append(dict(section=section, kind="total" if m.group(2) == "honktotal" else "box",
                        box=words_to_number(num), box_words=num, desc=desc,
                        amount=words_to_number(amount), amount_words=amount))
    return out


def plain(s):
    """LaTeX to read-aloud text, roughly. Gerald's remarks come out in capitals."""
    while True:
        m = re.search(r"\\gerald\{", s)
        if not m:
            break
        (inner,), end = read_args(s, m.end() - 1, 1)
        s = s[:m.start()] + "(Gerald, in the margin: " + plain(inner).upper() + ")" + s[end:]
    s = s.replace("``", '"').replace("''", '"').replace("---", " - ").replace("--", "-")
    s = re.sub(r"\\yes(?![a-zA-Z])", "[X]", s)
    s = re.sub(r"\\no(?![a-zA-Z])", "[ ]", s).replace("\\&", "&")
    s = re.sub(r"\\(begin|end|label|pageref)\{[^}]*\}(\{[^}]*\})?", " ", s)
    s = re.sub(r"\\parbox(\[[^\]]*\])*\{[^{}]*(\{[^}]*\}[^{}]*)*\}", " ", s)
    s = re.sub(r"\\dimexpr.*?\\relax", " ", s)
    s = re.sub(r"\\\\(\[[^\]]*\])?", " ", s)
    s = re.sub(r"\\(Huge|LARGE|Large|large|small|footnotesize|scriptsize|tiny|normalsize|"
               r"itshape|bfseries|scshape|upshape|slshape|centering|quad|medskip|bigskip|"
               r"noindent|par|item|hline)(?![a-zA-Z])", " ", s)
    s = re.sub(r"\\(vspace|rule)\{[^}]*\}(\{[^}]*\})?", " ", s)
    s = re.sub(r"\\(textbf|textit|revenue|emph|mbox)\{", "{", s)
    s = re.sub(r"\\[a-zA-Z]+\*?", "", s)
    s = s.replace("{", "").replace("}", "").replace("~", " ").replace("\\ ", " ")
    return re.sub(r"\s+", " ", s).strip()


# ----------------------------------------------------------------- inspection
def problems(tex):
    out = []
    for n, line in stray_digits(tex):
        out.append(f"a numeral on line {number_to_words(n)}: {line}")
    for c in banned_commands(tex):
        out.append(f"{c} prints numerals and is not accepted by this office")
    bx = boxes(tex)
    for want, b in enumerate(bx, 1):
        if b["box"] != want:
            out.append(f"Box {b['box_words']} is out of order (expected Box {number_to_words(want)})")
    sections = {}
    for b in bx:
        sections.setdefault(b["section"], []).append(b)
    totals = []
    for name, rows in sections.items():
        if rows[-1]["kind"] != "total":
            continue
        got = sum(r["amount"] for r in rows[:-1])
        totals.append(rows[-1]["amount"])
        if got != rows[-1]["amount"]:
            out.append(f"{name}: the boxes add up to {number_to_words(got)}, "
                       f"not {rows[-1]['amount_words']}")
    calc = [r["amount"] for r in sections.get("The Calculation", [])]
    if len(calc) != 6 or len(totals) != 3:
        out.append("the Calculation should have six boxes and follow three totals")
    else:
        income, expenses, deductions = totals
        if calc[:3] != totals:
            out.append("the Calculation does not bring forward the three totals")
        if calc[3] != income - expenses - deductions:
            out.append(f"taxable bread should be {number_to_words(income - expenses - deductions)}")
        if calc[4] != calc[3] // 5:
            out.append(f"tax at the Goose Rate should be {number_to_words(calc[3] // 5)}")
    return out


def check(tex):
    found = problems(tex)
    if found:
        print("Form HONK-One is REJECTED by the Royal Revenue:")
        for p in found:
            print("  -", p)
        return 1
    bx = boxes(tex)
    print(f"Form HONK-One inspected: {number_to_words(len(bx))} boxes, every number in words, "
          "every sum correct. Accepted, with a sigh. (The Baron still owes one slice.)")
    return 0


def read_aloud(tex):
    print("FORM HONK-ONE. Self-Assessment Return for the Tax Year Two Thousand and Twenty-Six.")
    print("Taxpayer: Baron Gerald (of the Pond). Read aloud by the clerk of the Royal Revenue.\n")
    section = None
    for b in boxes(tex):
        if b["section"] != section:
            section = b["section"]
            print(f"  {section.upper()}")
        star = "  =" if b["kind"] == "total" else "   "
        print(f"  {star} Box {b['box_words']:<10} {plain(b['desc'])}")
        print(f"         {'':<10}     ... {b['amount_words']} slice{'' if b['amount'] == 1 else 's'}")
    m = re.search(r"explain\s+why in the space below\.(.*?)\\section", body(tex), re.S)
    if m:
        print("\n  THE TAXPAYER'S EXPLANATION:")
        print("   ", plain(m.group(1)).replace("(Gerald, in the margin: ", "").rstrip(")"))
    print("\n  Signed: one footprint (left foot, in pond mud). Witnessed by Bloop, who did not want to.")
    print("  Dated the Tenth of December, Two Thousand and Twenty-Six.")


def read_letter(tex):
    b = body(tex)
    letter = b[b.index("% ---") if "% ---" in b else b.index("\\begin{flushright}"):]
    letter = letter[letter.index("My Lord Baron"):]
    for para in re.split(r"\n\s*\n", letter):
        items = re.split(r"\\item", para)
        text = plain(items[0])
        if text:
            print(text + "\n")
        for it in items[1:]:
            print("  * " + plain(it) + "\n")


def main(argv):
    with open(TEX, encoding="utf-8") as f:
        tex = f.read()
    if "--check" in argv:
        return check(tex)
    if "--letter" in argv:
        read_letter(tex)
        return 0
    read_aloud(tex)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

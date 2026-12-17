#!/usr/bin/env python3
"""The milliner: checks the hat's score without LilyPond (which only lives in CI).

Standard library only.

    python3 milliner.py                  # read the score: each head, and the hat's verdict
    python3 milliner.py --check          # every rule below; exit 1 if any is broken
    python3 milliner.py --codepoints     # every non-ASCII character the page needs, in hex
    python3 milliner.py --fonts F.txt    # CI: judge `pdffonts` output (only the music font and Symbola)
    python3 milliner.py --text T.txt     # CI: report what `pdftotext` read back from the page

The rules:
  * braces, << >> and quotes balance, and every bar of every voice fills its time signature;
  * the hat sings exactly one symbol per note;
  * the twist: nothing engraved is a word. Every printed string (header, marks,
    instrument names, markups, lyrics) has no letters and no digits; every \\markup
    is `\\markup \\emoji "..."`; \\emoji only changes the font; the tagline is off,
    page numbers and bar numbers are off; no \\tempo text, no \\mark \\default
    (that would print A, B, C), and no command that prints words (cresc., Ped., 8va).
    Dynamics are only the standard glyphs (p, f and friends), which are music.
"""
import re
import sys
import unicodedata
from fractions import Fraction
from pathlib import Path

LY_PATH = Path(__file__).parent / "hat-opinions.ly"
FONT = "Symbola"
VOICES = ("marks", "hat", "heads")
DYNAMICS = {"ppppp", "pppp", "ppp", "pp", "p", "mp", "mf", "f", "ff", "fff", "ffff", "fffff",
            "fp", "sf", "sff", "sp", "spp", "sfz", "rfz", "n"}
# Commands that would print words, letters or other text of LilyPond's own.
WORDY = {"cresc", "decresc", "dim", "crescTextCresc", "dimTextDim", "dimTextDecresc",
         "dimTextDecr", "sustainOn", "sustainOff", "sostenutoOn", "sostenutoOff", "unaCorda",
         "treCorde", "ottava", "startTextSpan", "stopTextSpan", "markuplist", "chordmode",
         "figuremode", "chords", "figures", "textMark", "textEndMark", "jump", "segnoMark",
         "codaMark", "sectionLabel", "fine", "dynamic", "tempo", "mark", "markup",
         "instrumentName", "shortInstrumentName", "lyricmode", "lyricsto", "addlyrics"}
# Strings that are never engraved: what they are, and the pattern that finds them.
UNPRINTED = [
    ("the LilyPond version", r'\\version\s*$'),
    ("the font's name", r"font-name\s*\.\s*$|font-name\s*=\s*$"),
    ("a context's name", r'\\new\s+\w+\s*=\s*$|\\lyricsto\s*$'),
    ("a bar line's shape", r'\\bar\s*$'),
]
NOTE = re.compile(
    r"\||(?P<pitch>[a-g](?:isis|eses|is|es)?[',]*|[rRsq])(?P<dur>\d+)?(?P<dots>\.*)(?:\*(?P<mul>\d+))?"
)


def read(path=LY_PATH):
    return Path(path).read_text(encoding="utf-8")


def strip_comments(text):
    """Drop %{ block %} and % line comments (the score has no % inside strings)."""
    text = re.sub(r"%\{.*?%\}", " ", text, flags=re.S)
    return "\n".join(re.sub(r"%.*$", "", line) for line in text.splitlines())


def strings(code):
    """Every quoted string, with what comes before it on its line."""
    for m in re.finditer(r'"((?:[^"\\]|\\.)*)"', code):
        line_start = code.rfind("\n", 0, m.start()) + 1
        yield code[line_start:m.start()], m.group(1)


def printed_strings(code):
    """The strings that end up on the page (everything not in UNPRINTED)."""
    for before, s in strings(code):
        if not any(re.search(pat, before) for _, pat in UNPRINTED):
            yield s


def wordy(s):
    """The characters in s that make it a word: letters (any script) or digits."""
    return [c for c in s if unicodedata.category(c)[0] in "LN"]


def block(code, name):
    """The braced body of `name = { ... }` or `name = \\lyricmode { ... }`."""
    if name.startswith("\\"):
        m = re.search(r"^\s*%s\s*\{" % re.escape(name), code, re.M)
    else:
        m = re.search(r"^%s\s*=\s*(?:\\lyricmode\s*)?\{" % re.escape(name), code, re.M)
    if not m:
        raise ValueError(f"no variable {name}")
    depth, i = 1, m.end()
    while depth:
        if code[i] == '"':
            i = code.index('"', i + 1)
        depth += {"{": 1, "}": -1}.get(code[i], 0)
        i += 1
    return code[m.end():i - 1]


def bar_lengths(code):
    """The length of every bar, read from the global block's \\time and bar checks."""
    body = re.sub(r'"[^"]*"', '""', block(code, "global"))
    lengths, bar, pos = [], None, 0
    for m in re.finditer(r"\\time\s+(\d+)/(\d+)|\|", body):
        if m.group(0) == "|":
            if bar is None:
                raise ValueError("a bar before any \\time")
            lengths.append(bar)
        else:
            bar = Fraction(int(m.group(1)), int(m.group(2)))
    return lengths


def bars(code, name):
    """The bars of one voice: lists of (pitch, length, tied), split on bar checks."""
    body = block(code, name)
    for pat in (r'\\markup\s+\\emoji\s+"[^"]*"', r"\\clef\s+\w+", r"\\key\s+\w+\s+\\\w+",
                r"\\time\s+\d+/\d+", r'\\bar\s+"[^"]*"', r"\\[A-Za-z]+",
                r"-[.>^_!-]", r"[\^_{}()\[\]]"):
        body = re.sub(pat, " ", body)
    body = re.sub(r"<[^<>]*>", "q", body)       # a chord counts as one note
    out, current, length, pos = [], [], 4, 0
    for m in re.finditer(NOTE.pattern + r"(?P<tie>\s*~)?", body):
        gap = body[pos:m.start()]
        if gap.strip():
            raise ValueError(f"{name}: cannot read {gap.strip()!r}")
        pos = m.end()
        if m.group() == "|":
            out.append(current)
            current = []
            continue
        if m.group("dur"):
            length = int(m.group("dur"))
        d = Fraction(1, length) * (2 - Fraction(1, 2 ** len(m.group("dots")))) * int(m.group("mul") or 1)
        current.append((m.group("pitch"), d, bool(m.group("tie"))))
    if body[pos:].strip():
        raise ValueError(f"{name}: cannot read {body[pos:].strip()!r}")
    if current:
        raise ValueError(f"{name}: the last bar has no bar check")
    return out


def syllables(code):
    body = block(code, "hatSays")
    tokens = re.findall(r'"[^"]*"|\S+', body)
    bad = [t for t in tokens if not t.startswith('"') and t not in ("--", "__", "_")]
    if bad:
        raise ValueError(f"lyrics must be quoted symbols, not {bad!r}")
    return [t[1:-1] for t in tokens if t.startswith('"')]


def sung_notes(code):
    """The hat's notes that take a syllable (rests and tied-to notes do not)."""
    notes, tied = [], False
    for bar in bars(code, "hat"):
        for pitch, _, tie in bar:
            if pitch in "rRs":
                tied = False
                continue
            if not tied:
                notes.append(pitch)
            tied = tie
    return notes


def sections(code):
    """[(the mark, the bar it starts at)] from the marks voice."""
    body = block(code, "marks")
    out = []
    for i, chunk in enumerate(re.split(r"\|", body)):
        m = re.search(r'\\mark\s+\\markup\s+\\emoji\s+"([^"]*)"', chunk)
        if m:
            out.append((m.group(1), i))
    return out


def verdicts(code):
    """Each head, and the last thing the hat sings while it is on."""
    secs = sections(code)
    words = syllables(code)
    lengths = bar_lengths(code)
    per_bar = []
    for bar in bars(code, "hat"):
        per_bar.append(sum(1 for p, _, _ in bar if p not in "rRs"))
    out, w = [], 0
    for n, (mark, start) in enumerate(secs):
        end = secs[n + 1][1] if n + 1 < len(secs) else len(lengths)
        sung = words[w:w + sum(per_bar[start:end])]
        w += len(sung)
        out.append((mark.split()[-1], sung))
    return out


def problems(text):
    """Every broken rule, as a list of sentences (empty when the hat is satisfied)."""
    found = []
    code = strip_comments(text)
    if code.count('"') % 2:
        return ["the quotes do not balance"]
    bare = re.sub(r'"[^"]*"', '""', code)
    for a, b in (("{", "}"), ("<<", ">>")):
        if bare.count(a) != bare.count(b):
            found.append(f"{a} and {b} do not balance")
    if not re.search(r'\\version\s+"2\.24', code):
        found.append("the score should say \\version \"2.24...\"")

    # The bars.
    try:
        lengths = bar_lengths(code)
        for name in VOICES:
            got = [sum(d for _, d, _ in bar) for bar in bars(code, name)]
            if len(got) != len(lengths):
                found.append(f"{name} has {len(got)} bars, the time signatures have {len(lengths)}")
            for i, (g, want) in enumerate(zip(got, lengths), 1):
                if g != want:
                    found.append(f"{name}, bar {i}: {g} where the time signature says {want}")
        if len(syllables(code)) != len(sung_notes(code)):
            found.append(f"the hat has {len(sung_notes(code))} notes and {len(syllables(code))} symbols to sing")
    except ValueError as e:
        found.append(str(e))

    # The twist: no words on the page.
    for s in printed_strings(code):
        if wordy(s):
            found.append(f"{s!r} would print a word ({''.join(wordy(s))})")
    for m in re.finditer(r"\\markup\b", code):
        if not re.match(r'\\markup\s+\\emoji\s+"[^"]*"', code[m.start():]):
            found.append("every \\markup must be \\markup \\emoji \"...\": " + code[m.start():m.start() + 40].split("\n")[0])
    definition = re.search(r"#\(define-markup-command\s+\(emoji\s+layout\s+props\s+arg\)\s+\(markup\?\)"
                           r"\s+\(interpret-markup\s+layout\s+props\s+\(make-override-markup\s+"
                           r"'\(font-name\s+\.\s+\"%s\"\)\s+arg\)\)\)" % FONT, code)
    if not definition:
        found.append("\\emoji must be defined, and only change the font to " + FONT)
    if code.count("#(") != 2 or "#(set-global-staff-size" not in code:
        found.append("no Scheme but the staff size and \\emoji, please (Scheme could print anything)")
    font_names = re.findall(r'font-name\s*[.=]\s*"([^"]*)"', code)
    if set(font_names) != {FONT}:
        found.append(f"the only font for words-that-are-not-words is {FONT}, not {font_names}")
    header = block(code, "\\header") if re.search(r"^\\header\s*\{", code, re.M) else None
    if header is None:
        found.append("no \\header")
    else:
        if not re.search(r"^\s*tagline\s*=\s*##f\s*$", header, re.M):
            found.append("the tagline is words: it must be tagline = ##f")
        for field, value in re.findall(r"^\s*(\w+)\s*=\s*(.*)$", header, re.M):
            if field != "tagline" and not value.startswith("\\markup \\emoji"):
                found.append(f"header {field} must be \\markup \\emoji")
    paper = block(code, "\\paper") if re.search(r"^\\paper\s*\{", code, re.M) else ""
    for setting in ("print-page-number", "print-first-page-number"):
        if not re.search(setting + r"\s*=\s*##f", paper):
            found.append(f"{setting} must be ##f (page numbers are digits)")
    if not re.search(r"\\Score\s+\\omit\s+BarNumber", code):
        found.append("bar numbers must be omitted")
    if not re.search(r"\\Lyrics\s+\\override\s+LyricText\.font-name\s*=\s*\"%s\"" % FONT, code):
        found.append(f"the lyrics must be set in {FONT}")
    for cmd in re.findall(r"\\([A-Za-z]+)", code):
        if cmd in DYNAMICS or cmd not in WORDY:
            continue
        if cmd in ("mark", "markup", "instrumentName", "lyricmode", "lyricsto", "tempo"):
            continue
        found.append(f"\\{cmd} prints words")
    for m in re.finditer(r"\\mark\b(?!up)", code):
        if not code[m.end():].lstrip().startswith("\\markup \\emoji"):
            found.append("a \\mark must be \\markup \\emoji (\\mark \\default prints letters)")
    midi = block(code, "\\midi") if re.search(r"^\s*\\midi\s*\{", code, re.M) else ""
    outside_midi = code.replace(midi, "")
    if re.search(r"\\tempo", outside_midi):
        found.append("\\tempo prints on the page: keep it inside \\midi")
    if re.search(r"\\tempo\s*\"", code):
        found.append("\\tempo text is words")
    if re.search(r"(?<![\w-])(instrumentName|shortInstrumentName)\s*=\s*\"", code):
        found.append("instrument names must be \\markup \\emoji")
    if re.search(r"\\(new|context)\s+(ChordNames|FiguredBass|FretBoards|TabStaff|Dynamics)\b", code):
        found.append("chord names, figures, fret boards and tab print letters and digits")
    return found


def codepoints(text):
    """The non-ASCII characters the page needs, as fontconfig charset hex."""
    seen = []
    for s in printed_strings(strip_comments(text)):
        for c in s:
            if ord(c) > 127 and f"{ord(c):x}" not in seen:
                seen.append(f"{ord(c):x}")
    return seen


def judge_fonts(pdffonts_output):
    """pdffonts' table: only Emmentaler (the music) and Symbola (everything else)."""
    names = [line.split()[0] for line in pdffonts_output.splitlines()[2:] if line.strip()]
    plain = [n.split("+", 1)[-1] for n in names]
    found = []
    if not any(FONT.lower() in n.lower() for n in plain):
        found.append(f"{FONT} is not on the page, so the emoji went somewhere else")
    for n in plain:
        if not any(ok in n.lower() for ok in ("emmentaler", FONT.lower())):
            found.append(f"{n} is on the page, and only the music font and {FONT} are allowed")
    return found


def read_text(pdftotext_output):
    """What pdftotext read back: letters that are not dynamics, and the symbols that came through."""
    letters = [w for w in re.findall(r"[^\W\d_]+", pdftotext_output) if w not in DYNAMICS]
    needed = [chr(int(h, 16)) for h in codepoints(read())]
    missing = [c for c in needed if c not in pdftotext_output]
    return letters, missing


def main(argv):
    text = read()
    if "--check" in argv:
        found = problems(text)
        for p in found:
            print("✗", p)
        if not found:
            print("✓ the hat is satisfied: every bar is whole, one symbol per note, and not one word on the page")
        return 1 if found else 0
    if "--codepoints" in argv:
        print(" ".join(codepoints(text)))
        return 0
    if "--fonts" in argv:
        found = judge_fonts(Path(argv[argv.index("--fonts") + 1]).read_text(encoding="utf-8"))
        for p in found:
            print(f"::error::{p}")
        if not found:
            print(f"✓ only the music font and {FONT} are on the page")
        return 1 if found else 0
    if "--text" in argv:
        letters, missing = read_text(Path(argv[argv.index("--text") + 1]).read_text(encoding="utf-8"))
        print(f"pdftotext found these letter runs that are not dynamics: {letters or 'none'}")
        print(f"symbols pdftotext could not read back: {' '.join(missing) or 'none'}")
        if letters:
            print("::notice::pdftotext read letters off the page; the fonts check says they are not in a text font (music glyph names, most likely)")
        if missing:
            print("::notice::some symbols were engraved without a way back to text (no ToUnicode); pdffonts is the judge")
        return 0
    for head, sung in verdicts(text):
        print(f"{head}  {' '.join(sung)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

#!/usr/bin/env python3
"""Bloopthon: Python with braces and semicolons. Bloop eats the semicolons.

    python3 projects/bloopthon/bloopthon.py program.bl          # run it
    python3 projects/bloopthon/bloopthon.py --show program.bl   # print the Python it becomes

A tribute to Bython (Python with braces), written from scratch for the museum by Wick.
The rules:
  - A block opens with `{` after a statement that starts with a block keyword
    (if, elif, else, for, while, def, class, try, except, finally, with, match, case,
    async). No colon needed. `}` closes it. `} else {` works, and so do one-liners:
    `def hi() { print("hi"); }`.
  - Statements end with `;` or a newline. Bloop eats every semicolon (and counts them).
  - Any other brace is just Python: `{"a": 1}` stays a dict, `{1, 2}` stays a set,
    f"{x}" stays an f-string. Braces inside strings and comments are left alone.
  - Indentation means nothing. Indent however you like. Bloop doesn't care.
"""
import re
import sys

# A brace after one of these is a value (a dict or set), not a block: `x = {`, `for k in {1, 2} {`.
EXPECTS_VALUE = re.compile(r'(?:[=<>!+\-*/%&|^~,:(\[]|\b(?:in|not|and|or|is|return|yield|lambda|await|else|if|elif|while|for|with|assert|del|print))$')
BLOCK = re.compile(r'(?:async\s+)?(?:if|elif|else|for|while|def|class|try|except|finally|with|match|case)\b')


class BloopthonError(SyntaxError):
    pass


def transpile(src, filename='<bloopthon>'):
    """Return (python_source, semicolons_eaten)."""
    out = []            # finished Python lines
    level = 0           # block depth
    stack = []          # 'block' or 'brace' (a dict/set/f-string brace at statement level)
    parens = 0          # depth of (), [] and non-block {}
    cur = []            # the statement being built
    eaten = 0
    filled = [True]     # does each open block have a statement yet?
    line_no = 1
    i, n = 0, len(src)

    def stmt():
        text = ''.join(cur).strip()
        cur.clear()
        if text:
            out.append('    ' * level + text)
            filled[-1] = True

    def rest_of_line_blank(j):
        while j < n and src[j] in ' \t\r':
            j += 1
        return j >= n or src[j] in '\n#'

    while i < n:
        c = src[i]
        # --- strings: copy verbatim, braces and semicolons inside are safe ---
        if c in '"\'':
            q = src[i:i + 3] if src[i:i + 3] in ('"""', "'''") else c
            j = i + len(q)
            while j < n and src[j:j + len(q)] != q:
                if src[j] == '\\':
                    j += 1
                if src[j] == '\n':
                    line_no += 1
                j += 1
            if j >= n:
                raise BloopthonError(f'{filename}:{line_no}: a string that never ends (Bloop is still waiting)')
            cur.append(src[i:j + len(q)])
            i = j + len(q)
            continue
        # --- comments vanish ---
        if c == '#':
            while i < n and src[i] != '\n':
                i += 1
            continue
        if c == '\n':
            line_no += 1
            if parens:
                cur.append(' ')
            else:
                stmt()
            i += 1
            continue
        if c in '([':
            parens += 1
        elif c in ')]':
            parens -= 1
        elif c == ';' and not parens:
            eaten += 1
            stmt()
            i += 1
            continue
        elif c == '{':
            head = ''.join(cur).strip()
            bare = head in ('else', 'try', 'finally', 'except')  # complete on their own: `else {`, `try {`
            if not parens and BLOCK.match(head) and (bare or not EXPECTS_VALUE.search(head)):
                cur.clear()
                out.append('    ' * level + head + ':')
                filled[-1] = True
                level += 1
                stack.append('block')
                filled.append(False)
                i += 1
                continue
            parens += 1
            stack.append('brace')
        elif c == '}':
            if not stack:
                raise BloopthonError(f'{filename}:{line_no}: a closing brace with nothing to close')
            kind = stack.pop()
            if kind == 'block':
                stmt()
                if not filled.pop():
                    out.append('    ' * level + 'pass')
                level -= 1
                i += 1
                continue
            parens -= 1
        cur.append(c)
        i += 1
    stmt()
    if any(k == 'block' for k in stack):
        raise BloopthonError(f'{filename}: {stack.count("block")} block(s) never closed. Missing a }}')
    return '\n'.join(out) + '\n', eaten


def main(argv):
    show = '--show' in argv
    quiet = '--quiet' in argv
    files = [a for a in argv if not a.startswith('--')]
    if len(files) != 1:
        print(__doc__.strip().split('\n\n')[1], file=sys.stderr)
        return 2
    path = files[0]
    if 'kale' in path.lower():
        print("Bloop won't open that file.", file=sys.stderr)
        return 59
    with open(path, encoding='utf-8') as f:
        src = f.read()
    try:
        py, eaten = transpile(src, path)
    except BloopthonError as e:
        print(f'bloopthon: {e}', file=sys.stderr)
        return 1
    if show:
        sys.stdout.write(py)
    else:
        code = compile(py, path + ' (as Python)', 'exec')
        exec(code, {'__name__': '__main__', '__file__': path})
    if not quiet and eaten:
        print(f"(Bloop ate {eaten} semicolon{'s' if eaten != 1 else ''}. crunch.)", file=sys.stderr)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

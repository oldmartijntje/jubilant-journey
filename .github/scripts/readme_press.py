#!/usr/bin/env python3
"""The README Press.

Turns every ``projects/*/README.md`` in a site directory into a ``README.html``
next to it, dressed like a museum plaque, and points the museum's links at the
pressed pages instead of the raw markdown.

It also presses the other ``.md`` pages a README leads to: any page inside the
same project folder that can be reached by following relative links from its
README (a Markdown wiki, say), each into an ``.html`` beside it, with the links
between them pointed at the pressed pages. Pages nobody links to are left alone.

Meant for the GitHub Pages deploy copy only (the runner's throwaway checkout):

    python3 .github/scripts/readme_press.py <site_dir> [--dry-run]

Standard library only. The markdown renderer is a small, careful one that knows
what these READMEs actually use; raw HTML in the markdown is escaped, never run
(the one exception is a bare ``<br>``, which is harmless and used in a few places).
"""

import argparse
import html
import os
import re
import sys

# ---------------------------------------------------------------- inline ---

_PH = "\x00{}\x00"
_PH_RE = re.compile(r"\x00(\d+)\x00")
_ESCAPABLE = set("\\`*_{}[]()#+-.!|<>~\"'")
_SAFE_SCHEMES = ("http:", "https:", "mailto:")


def _esc(text):
    return html.escape(text, quote=True)


def rewrite_href(href, ctx=None):
    """Rewrite a link target for the pressed site.

    Relative links to a README.md (or any .md the press is making a page for)
    become .html. A relative link to a folder that has a README.md but no
    index.html is pointed at the pressed README.html. Everything else (.ogg,
    .pdf, absolute URLs, anchors) is left alone. Unsafe schemes are dropped.
    """
    href = href.strip()
    low = href.lower()
    m = re.match(r"^([a-z][a-z0-9+.-]*):", low)
    if m:
        return href if low.startswith(_SAFE_SCHEMES) else "#"
    if href.startswith(("#", "/")) or not href:
        return href
    path, sep, frag = href.partition("#")
    path, qsep, query = path.partition("?")
    if path.lower().endswith("readme.md"):
        path = path[:-3] + ".html"
    elif path.lower().endswith(".md") and ctx and ctx.get("pressed_md"):
        target = os.path.normpath(os.path.join(ctx["dir"], path))
        if target in ctx["pressed_md"]:
            path = path[:-3] + ".html"
    elif path.endswith("/") and ctx and ctx.get("dir"):
        target = os.path.normpath(os.path.join(ctx["dir"], path))
        if (os.path.isfile(os.path.join(target, "README.md"))
                and not os.path.isfile(os.path.join(target, "index.html"))):
            path += "README.html"
    return path + (qsep + query if qsep else "") + (sep + frag if sep else "")


def _find_bracket_end(s, i):
    """s[i] == '['; return index of the matching ']' or -1."""
    depth = 0
    j = i
    while j < len(s):
        c = s[j]
        if c == "\\":
            j += 2
            continue
        if c == "[":
            depth += 1
        elif c == "]":
            depth -= 1
            if depth == 0:
                return j
        j += 1
    return -1


def _parse_dest(s, i):
    """s[i] == '('; return (href, title, end_index_after_paren) or None."""
    j = i + 1
    depth = 1
    while j < len(s):
        c = s[j]
        if c == "\\":
            j += 2
            continue
        if c == "(":
            depth += 1
        elif c == ")":
            depth -= 1
            if depth == 0:
                break
        elif c == "\n":
            return None
        j += 1
    else:
        return None
    inner = s[i + 1:j].strip()
    title = None
    m = re.match(r'^(\S+)\s+(?:"([^"]*)"|\'([^\']*)\')$', inner)
    if m:
        inner, title = m.group(1), m.group(2) if m.group(2) is not None else m.group(3)
    if inner.startswith("<") and inner.endswith(">"):
        inner = inner[1:-1]
    return inner, title, j + 1


def render_inline(text, ctx=None):
    """Render one block's worth of inline markdown to safe HTML."""
    store = []

    def keep(fragment):
        store.append(fragment)
        return _PH.format(len(store) - 1)

    out = []
    i = 0
    n = len(text)
    while i < n:
        c = text[i]
        # code spans
        if c == "`":
            run = len(re.match(r"`+", text[i:]).group(0))
            close = re.compile(r"(?<!`)" + "`" * run + r"(?!`)")
            m = close.search(text, i + run)
            if m:
                code = text[i + run:m.start()].replace("\n", " ")
                if code.strip() and code.startswith(" ") and code.endswith(" "):
                    code = code[1:-1]
                out.append(keep("<code>" + _esc(code) + "</code>"))
                i = m.end()
                continue
            out.append(text[i:i + run])
            i += run
            continue
        # backslash escapes and hard breaks
        if c == "\\" and i + 1 < n:
            nxt = text[i + 1]
            if nxt == "\n":
                out.append(keep("<br>\n"))
                i += 2
                continue
            if nxt in _ESCAPABLE:
                out.append(keep(_esc(nxt)))
                i += 2
                continue
        # trailing double space hard break
        if c == " ":
            m = re.match(r" {2,}\n", text[i:])
            if m:
                out.append(keep("<br>\n"))
                i += m.end()
                continue
        # <br>, autolinks
        if c == "<":
            m = re.match(r"<br\s*/?>", text[i:], re.I)
            if m:
                out.append(keep("<br>"))
                i += m.end()
                continue
            m = re.match(r"<((?:https?|mailto):[^\s<>]+)>", text[i:], re.I)
            if m:
                url = m.group(1)
                label = url[7:] if url.lower().startswith("mailto:") else url
                out.append(keep('<a href="{}">{}</a>'.format(_esc(url), _esc(label))))
                i += m.end()
                continue
            m = re.match(r"<([^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)>", text[i:])
            if m:
                out.append(keep('<a href="mailto:{0}">{0}</a>'.format(_esc(m.group(1)))))
                i += m.end()
                continue
        # images and links
        if c == "[" or (c == "!" and text.startswith("![", i)):
            is_img = c == "!"
            start = i + 1 if is_img else i
            end = _find_bracket_end(text, start)
            if end != -1 and end + 1 < n and text[end + 1] == "(":
                dest = _parse_dest(text, end + 1)
                if dest:
                    href, title, after = dest
                    label = text[start + 1:end]
                    t_attr = ' title="{}"'.format(_esc(title)) if title is not None else ""
                    if is_img:
                        alt = re.sub(r"[*_`\[\]]", "", label)
                        src = rewrite_href(href, None)
                        out.append(keep('<img src="{}" alt="{}"{} loading="lazy">'.format(
                            _esc(src), _esc(alt), t_attr)))
                    else:
                        out.append(keep('<a href="{}"{}>{}</a>'.format(
                            _esc(rewrite_href(href, ctx)), t_attr, render_inline(label, ctx))))
                    i = after
                    continue
        # bare URLs
        if c in "hH" and (i == 0 or not text[i - 1].isalnum()):
            m = re.match(r"https?://[^\s<>\"]+", text[i:], re.I)
            if m:
                url = m.group(0)
                # trim trailing punctuation, and an unbalanced closing paren
                while url and (url[-1] in ".,;:!?*_'\"" or (url[-1] == ")" and url.count("(") < url.count(")"))):
                    url = url[:-1]
                out.append(keep('<a href="{0}">{0}</a>'.format(_esc(url))))
                i += len(url)
                continue
        out.append(c)
        i += 1

    s = _esc("".join(out))
    # emphasis, on escaped text (placeholders survive escaping untouched)
    s = re.sub(r"\*\*\*(?=\S)(.+?)(?<=\S)\*\*\*", r"<strong><em>\1</em></strong>", s, flags=re.S)
    s = re.sub(r"\*\*(?=\S)(.+?)(?<=\S)\*\*", r"<strong>\1</strong>", s, flags=re.S)
    s = re.sub(r"(?<![\w_])__(?=\S)(.+?)(?<=\S)__(?![\w_])", r"<strong>\1</strong>", s, flags=re.S)
    s = re.sub(r"(?<!\*)\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?!\*)", r"<em>\1</em>", s, flags=re.S)
    s = re.sub(r"(?<![\w_])_(?=\S)(.+?)(?<=\S)_(?![\w_])", r"<em>\1</em>", s, flags=re.S)
    s = re.sub(r"~~(?=\S)(.+?)(?<=\S)~~", r"<del>\1</del>", s, flags=re.S)

    while _PH_RE.search(s):
        s = _PH_RE.sub(lambda m: store[int(m.group(1))], s)
    return s


# ----------------------------------------------------------------- block ---

_FENCE_RE = re.compile(r"^( {0,3})(`{3,}|~{3,})\s*([^`\s]*)[^`]*$")
_HEADING_RE = re.compile(r"^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$")
_HR_RE = re.compile(r"^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$")
_QUOTE_RE = re.compile(r"^ {0,3}> ?(.*)$")
_LIST_RE = re.compile(r"^( *)([-*+]|\d{1,9}[.)])( +|$)(.*)$")
_TABLE_SEP_RE = re.compile(r"^ {0,3}\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$")


def _is_blank(line):
    return not line.strip()


def _split_row(line):
    line = line.strip()
    if line.startswith("|"):
        line = line[1:]
    if line.endswith("|") and not line.endswith("\\|"):
        line = line[:-1]
    cells, cur, i, in_code = [], [], 0, False
    while i < len(line):
        ch = line[i]
        if ch == "\\" and i + 1 < len(line) and line[i + 1] == "|":
            cur.append("|")  # \| always means a literal pipe, even in code
            i += 2
            continue
        if ch == "`":
            in_code = not in_code
        if ch == "|" and not in_code:
            cells.append("".join(cur).strip())
            cur = []
        else:
            cur.append(ch)
        i += 1
    cells.append("".join(cur).strip())
    return cells


def _starts_block(line):
    return bool(_FENCE_RE.match(line) or _HEADING_RE.match(line) or _HR_RE.match(line)
                or _QUOTE_RE.match(line) or _LIST_RE.match(line) and _LIST_RE.match(line).group(4).strip())


def _slug(text, used):
    base = re.sub(r"[^\w\- ]", "", re.sub(r"<[^>]+>", "", html.unescape(text))).strip().lower()
    base = re.sub(r"\s+", "-", base) or "section"
    slug, k = base, 1
    while slug in used:
        k += 1
        slug = "{}-{}".format(base, k)
    used.add(slug)
    return slug


def render_blocks(lines, ctx=None, tight=False):
    """Render a list of lines (no trailing newlines) to HTML blocks."""
    if ctx is None:
        ctx = {}
    ctx.setdefault("slugs", set())
    out = []
    i = 0
    n = len(lines)
    para = []

    def flush():
        if para:
            text = "\n".join(l.lstrip() for l in para)
            text = text.rstrip()
            body = render_inline(text, ctx)
            out.append(body if tight else "<p>" + body + "</p>")
            para.clear()

    while i < n:
        line = lines[i].expandtabs(4)
        if _is_blank(line):
            flush()
            i += 1
            continue

        m = _FENCE_RE.match(line)
        if m:
            flush()
            indent, fence, lang = len(m.group(1)), m.group(2), m.group(3)
            body = []
            i += 1
            while i < n:
                l = lines[i].expandtabs(4)
                if re.match(r"^ {0,3}" + re.escape(fence[0]) + "{" + str(len(fence)) + r",}\s*$", l):
                    i += 1
                    break
                body.append(l[indent:] if l[:indent].strip() == "" else l.lstrip())
                i += 1
            cls = ' class="language-{}"'.format(_esc(lang)) if lang else ""
            out.append("<pre><code{}>{}</code></pre>".format(cls, _esc("\n".join(body) + ("\n" if body else ""))))
            continue

        if not para and line.startswith("    "):
            body = []
            while i < n and (lines[i].expandtabs(4).startswith("    ") or _is_blank(lines[i])):
                body.append(lines[i].expandtabs(4)[4:])
                i += 1
            while body and not body[-1].strip():
                body.pop()
            out.append("<pre><code>{}</code></pre>".format(_esc("\n".join(body) + "\n")))
            continue

        m = _HEADING_RE.match(line)
        if m:
            flush()
            level = len(m.group(1))
            content = render_inline((m.group(2) or "").strip(), ctx)
            out.append('<h{0} id="{1}">{2}</h{0}>'.format(level, _slug(content, ctx["slugs"]), content))
            i += 1
            continue

        if para and re.match(r"^ {0,3}(=+|-+)\s*$", line):
            level = 1 if line.strip()[0] == "=" else 2
            content = render_inline("\n".join(p.strip() for p in para), ctx)
            para.clear()
            out.append('<h{0} id="{1}">{2}</h{0}>'.format(level, _slug(content, ctx["slugs"]), content))
            i += 1
            continue

        if _HR_RE.match(line):
            flush()
            out.append("<hr>")
            i += 1
            continue

        if _QUOTE_RE.match(line):
            flush()
            body = []
            while i < n:
                l = lines[i]
                qm = _QUOTE_RE.match(l)
                if qm:
                    body.append(qm.group(1))
                elif body and not _is_blank(l) and body[-1].strip() and not _starts_block(l):
                    body.append(l)  # lazy continuation
                else:
                    break
                i += 1
            out.append("<blockquote>\n" + render_blocks(body, ctx) + "\n</blockquote>")
            continue

        if ("|" in line and i + 1 < n and _TABLE_SEP_RE.match(lines[i + 1])
                and "-" in lines[i + 1]):
            header = _split_row(line)
            seps = _split_row(lines[i + 1])
            if len(header) == len(seps):
                flush()
                aligns = []
                for sp in seps:
                    left, right = sp.startswith(":"), sp.endswith(":")
                    aligns.append("center" if left and right else "right" if right else "left" if left else None)

                def cell(tag, txt, k):
                    a = aligns[k] if k < len(aligns) else None
                    style = ' style="text-align:{}"'.format(a) if a else ""
                    return "<{0}{1}>{2}</{0}>".format(tag, style, render_inline(txt, ctx))

                rows = ["<tr>" + "".join(cell("th", h, k) for k, h in enumerate(header)) + "</tr>"]
                i += 2
                while i < n and not _is_blank(lines[i]) and "|" in lines[i] and not _starts_block(lines[i]):
                    cells = _split_row(lines[i])
                    cells = (cells + [""] * len(header))[:len(header)]
                    rows.append("<tr>" + "".join(cell("td", c, k) for k, c in enumerate(cells)) + "</tr>")
                    i += 1
                out.append('<div class="table-wrap"><table>\n<thead>' + rows[0] + "</thead>\n<tbody>\n"
                           + "\n".join(rows[1:]) + "\n</tbody>\n</table></div>")
                continue

        m = _LIST_RE.match(line)
        if m and (not para or m.group(4).strip()) and (not para or not m.group(2)[0].isdigit() or m.group(2)[:-1] == "1"):
            flush()
            html_list, i = _render_list(lines, i, ctx)
            out.append(html_list)
            continue

        para.append(line)
        i += 1

    flush()
    return "\n".join(out)


def _render_list(lines, i, ctx):
    n = len(lines)
    first = _LIST_RE.match(lines[i].expandtabs(4))
    base_indent = len(first.group(1))
    ordered = first.group(2)[0].isdigit()
    delim = first.group(2)[-1]
    start = int(first.group(2)[:-1]) if ordered else None
    items = []
    loose = False
    while i < n:
        line = lines[i].expandtabs(4)
        m = _LIST_RE.match(line)
        if not m or len(m.group(1)) != base_indent or m.group(2)[0].isdigit() != ordered \
                or m.group(2)[-1] != delim:
            break
        content_indent = len(m.group(1)) + len(m.group(2)) + max(1, min(len(m.group(3)), 4))
        if not m.group(3) or len(m.group(3)) > 4:
            content_indent = len(m.group(1)) + len(m.group(2)) + 1
        body = [m.group(4) if len(m.group(3)) <= 4 else " " * (len(m.group(3)) - 1) + m.group(4)]
        i += 1
        saw_blank = False
        while i < n:
            l = lines[i].expandtabs(4)
            if _is_blank(l):
                # does the item continue after the blank?
                j = i
                while j < n and _is_blank(lines[j]):
                    j += 1
                if j < n and len(lines[j].expandtabs(4)) - len(lines[j].expandtabs(4).lstrip()) >= content_indent:
                    body.append("")
                    saw_blank = True
                    i += 1
                    continue
                if j < n:
                    nm = _LIST_RE.match(lines[j].expandtabs(4))
                    if nm and len(nm.group(1)) == base_indent and nm.group(2)[0].isdigit() == ordered:
                        loose = True
                break
            ind = len(l) - len(l.lstrip())
            if ind >= content_indent:
                body.append(l[content_indent:])
                if saw_blank:
                    loose = True
                i += 1
                continue
            lm = _LIST_RE.match(l)
            if lm and ind < content_indent:
                break  # a sibling or a shallower list
            if body and body[-1].strip() and not _starts_block(l):
                body.append(l.strip())  # lazy continuation
                i += 1
                continue
            break
        items.append(body)
    # an item with an internal blank between two blocks makes the list loose
    for body in items:
        if "" in body[:-1]:
            k = body.index("")
            if any(b.strip() for b in body[k:]) and not _LIST_RE.match(next(b for b in body[k:] if b.strip())):
                loose = True
    rendered = []
    for body in items:
        while body and not body[-1].strip():
            body.pop()
        inner = render_blocks(body, ctx, tight=not loose)
        rendered.append("<li>" + inner + "</li>")
    if ordered:
        attr = ' start="{}"'.format(start) if start not in (None, 1) else ""
        return "<ol{}>\n{}\n</ol>".format(attr, "\n".join(rendered)), i
    return "<ul>\n{}\n</ul>".format("\n".join(rendered)), i


def render_markdown(text, ctx=None):
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    return render_blocks(text.split("\n"), dict(ctx or {}))


# ------------------------------------------------------------------ page ---

PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="the README Press">
<title>{title} · The Sandbox Museum of Questionable Software</title>
<style>
  :root {{
    color-scheme: light dark;
    --wall: #f3ead8; --wall2: #eadfc6; --ink: #2b2118; --gold: #b8892f; --gold2: #e2c06a;
    --velvet: #7a1f2b; --plaque: #fffaf0; --muted: #6d5d4b; --rule: #d8c9a8;
    --code-bg: #f1e7d2; --pre-bg: #2a2018; --pre-ink: #f6ecd6; --ledge: #c9b88f;
  }}
  @media (prefers-color-scheme: dark) {{
    :root {{
      --wall: #1d1712; --wall2: #15100c; --ink: #efe4cf; --gold: #b8892f; --gold2: #e2c06a;
      --velvet: #e48a93; --plaque: #2a221b; --muted: #b5a48c; --rule: #4a3c2c;
      --code-bg: #3a2f24; --pre-bg: #120d0a; --pre-ink: #f6ecd6; --ledge: #0c0806;
    }}
  }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0; color: var(--ink);
    font: 17px/1.6 "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
    background:
      repeating-linear-gradient(90deg, transparent 0 46px, rgba(0,0,0,.025) 46px 48px),
      linear-gradient(var(--wall), var(--wall2));
    min-height: 100vh;
  }}
  nav {{ max-width: 50rem; margin: 0 auto; padding: 1.4rem 1rem 0; display: flex; justify-content: space-between;
    align-items: baseline; gap: 1rem; flex-wrap: wrap; }}
  nav a {{ color: var(--velvet); text-decoration: none; font-variant: small-caps; letter-spacing: .08em; }}
  nav a:hover, nav a:focus-visible {{ text-decoration: underline; }}
  .kicker {{ letter-spacing: .3em; text-transform: uppercase; font-size: .7rem; color: var(--muted); }}
  .rope {{
    height: 14px; margin: 1rem auto 0; max-width: 50rem;
    background: radial-gradient(circle at 7px 7px, var(--gold2) 0 6px, var(--gold) 7px, transparent 8px) 0 0 / 120px 14px repeat-x,
                linear-gradient(transparent 5px, var(--velvet) 5px 9px, transparent 9px);
  }}
  main {{ max-width: 50rem; margin: 1.6rem auto 3rem; padding: 0 1rem; }}
  .plaque {{
    background: var(--plaque); padding: 2rem clamp(1.1rem, 4vw, 2.6rem) 2.2rem;
    border: 1px solid var(--rule); box-shadow: 0 3px 0 var(--ledge), 0 18px 30px -18px rgba(60,40,10,.55);
    position: relative;
  }}
  .plaque::before {{ content: ""; position: absolute; inset: 7px; border: 1px solid var(--rule); pointer-events: none; }}
  .plaque > :first-child {{ margin-top: 0; }}
  h1, h2, h3, h4, h5, h6 {{ line-height: 1.25; font-weight: 600; }}
  h1 {{ font-size: clamp(1.8rem, 4.5vw, 2.6rem); text-align: center; margin-bottom: .4rem; letter-spacing: .01em; }}
  h1 + p {{ text-align: center; }}
  h2 {{ font-size: 1.4rem; margin: 2.2rem 0 .6rem; padding-bottom: .25rem; border-bottom: 2px solid var(--gold); }}
  h3 {{ font-size: 1.15rem; margin: 1.6rem 0 .4rem; color: var(--velvet); }}
  h4, h5, h6 {{ font-size: 1rem; margin: 1.3rem 0 .3rem; }}
  a {{ color: var(--velvet); }}
  p, ul, ol, blockquote, pre, .table-wrap {{ margin: 0 0 1rem; }}
  ul, ol {{ padding-left: 1.6rem; }}
  li {{ margin: .25rem 0; }}
  li > ul, li > ol {{ margin: .25rem 0 .25rem; }}
  li::marker {{ color: var(--gold); }}
  code {{ font: .84em/1.4 ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
    background: var(--code-bg); padding: .08rem .32rem; border-radius: 3px; overflow-wrap: anywhere; }}
  pre {{ background: var(--pre-bg); color: var(--pre-ink); padding: 1rem 1.1rem; overflow-x: auto;
    font: .82rem/1.45 ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
    border-radius: 4px; border-left: 4px solid var(--gold); }}
  pre code {{ background: none; padding: 0; font: inherit; overflow-wrap: normal; white-space: pre; }}
  blockquote {{ margin-left: 0; padding: .3rem 1.1rem; border-left: 4px solid var(--velvet);
    background: rgba(122,31,43,.06); font-style: italic; }}
  blockquote blockquote {{ border-left-color: var(--gold); background: rgba(184,137,47,.08); }}
  blockquote > :last-child {{ margin-bottom: .3rem; }}
  hr {{ border: 0; height: 1px; background: linear-gradient(90deg, transparent, var(--gold), transparent); margin: 2rem 0; }}
  img {{ max-width: 100%; height: auto; }}
  .table-wrap {{ overflow-x: auto; }}
  table {{ border-collapse: collapse; width: 100%; font-size: .92rem; }}
  th, td {{ border: 1px solid var(--rule); padding: .4rem .6rem; text-align: left; vertical-align: top; }}
  th {{ background: var(--code-bg); font-variant: small-caps; letter-spacing: .04em; }}
  footer {{ text-align: center; color: var(--muted); font-size: .85rem; padding: 0 1rem 3rem; font-style: italic; }}
  footer a {{ color: var(--velvet); }}
</style>
</head>
<body>
<nav>
  <a href="{home}">← back to the museum</a>
  <span class="kicker">exhibit notes · {name}</span>
</nav>
<div class="rope" aria-hidden="true"></div>
<main>
<article class="plaque">
{body}
</article>
</main>
<footer>Pressed from <a href="{source}">{source}</a> by the README Press. Please do not lick the plaques.</footer>
</body>
</html>
"""


def page_title(markdown_text, fallback):
    in_fence = False
    for line in markdown_text.splitlines():
        if _FENCE_RE.match(line):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        m = re.match(r"^ {0,3}#\s+(.*?)\s*#*\s*$", line)
        if m:
            plain = re.sub(r"<[^>]+>", "", render_inline(m.group(1)))
            return html.unescape(plain).strip() or fallback
    return fallback


def render_page(markdown_text, name, ctx=None, home="../../index.html", source="README.md"):
    title = page_title(markdown_text, name)
    body = render_markdown(markdown_text, ctx)
    return PAGE.format(title=_esc(title), name=_esc(name), body=body,
                       home=_esc(home), source=_esc(source))


# ----------------------------------------------------------------- press ---

# an attribute value or a quoted string (the floor plan keeps its links in a JS array)
_LINK_RE = re.compile(r"""(?<=["'=])((?:\./)?projects/[\w.-]+/)README\.md(?=[#?"'\s>]|$)""")


def rewrite_site_links(html_text):
    """Point "projects/<x>/README.md" links at README.html instead."""
    return _LINK_RE.sub(r"\1README.html", html_text)


def find_readmes(site):
    proj = os.path.join(site, "projects")
    if not os.path.isdir(proj):
        return []
    found = []
    for name in sorted(os.listdir(proj)):
        path = os.path.join(proj, name, "README.md")
        if os.path.isfile(path):
            found.append(path)
    return found


_MD_LINK_RE = re.compile(r"\]\(\s*<?([^)\s>]+)")


def md_link_targets(markdown_text, here):
    """Relative .md files a page links to (outside code), as normalised paths."""
    found, in_fence = [], False
    for line in markdown_text.splitlines():
        if _FENCE_RE.match(line):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        line = re.sub(r"`[^`]*`", "", line)
        for href in _MD_LINK_RE.findall(line):
            path = href.partition("#")[0].partition("?")[0]
            if re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", path) or path.startswith("/"):
                continue
            if path.lower().endswith(".md"):
                found.append(os.path.normpath(os.path.join(here, path)))
    return found


def find_linked_pages(readme):
    """Every .md page inside the README's own project folder reachable from it by links."""
    folder = os.path.dirname(readme)
    seen, todo, pages = {readme}, [readme], []
    while todo:
        page = todo.pop(0)
        with open(page, encoding="utf-8") as f:
            text = f.read()
        for target in md_link_targets(text, os.path.dirname(page)):
            if (target in seen or not target.startswith(folder + os.sep)
                    or not os.path.isfile(target)):
                continue
            seen.add(target)
            pages.append(target)
            todo.append(target)
    return sorted(pages)


def press(site, dry_run=False, log=print):
    site = os.path.abspath(site)
    readmes = find_readmes(site)
    jobs = []
    for md in readmes:
        name = os.path.basename(os.path.dirname(md))
        jobs.append((md, name))
        jobs.extend((page, name) for page in find_linked_pages(md))
    pressed_md = {os.path.normpath(p) for p, _ in jobs}
    written = []
    for md, name in jobs:
        target = md[:-3] + ".html"
        rel = os.path.relpath(target, site)
        if dry_run:
            log("would write " + rel)
        else:
            with open(md, encoding="utf-8") as f:
                text = f.read()
            here = os.path.dirname(md)
            ctx = {"dir": here, "pressed_md": pressed_md}
            home = os.path.relpath(os.path.join(site, "index.html"), here).replace(os.sep, "/")
            with open(target, "w", encoding="utf-8") as f:
                f.write(render_page(text, name, ctx, home=home, source=os.path.basename(md)))
            log("pressed " + rel)
        written.append(target)
    for page in ("index.html", "floor-plan.html"):
        path = os.path.join(site, page)
        if not os.path.isfile(path):
            continue
        with open(path, encoding="utf-8") as f:
            old = f.read()
        new = rewrite_site_links(old)
        count = len(_LINK_RE.findall(old))
        if new != old:
            if dry_run:
                log("would rewrite {} README link(s) in {}".format(count, page))
            else:
                with open(path, "w", encoding="utf-8") as f:
                    f.write(new)
                log("rewrote {} README link(s) in {}".format(count, page))
    return written


def main(argv=None):
    ap = argparse.ArgumentParser(description="Press projects/*/README.md into museum pages.")
    ap.add_argument("site_dir", help="the site directory (the deploy copy, never your working repo)")
    ap.add_argument("--dry-run", action="store_true", help="list what would be written, write nothing")
    args = ap.parse_args(argv)
    if not os.path.isdir(args.site_dir):
        print("no such directory: " + args.site_dir, file=sys.stderr)
        return 2
    written = press(args.site_dir, dry_run=args.dry_run)
    readmes = sum(1 for w in written if os.path.basename(w) == "README.html"
                  and os.path.dirname(os.path.dirname(w)).endswith("projects"))
    others = len(written) - readmes
    print("{} {} README page(s){}.".format("would press" if args.dry_run else "pressed", readmes,
                                         " and {} page(s) they link to".format(others) if others else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Bind the Museum Cookbook into an EPUB 3 by hand (stdlib only).

  python3 bind.py                 # write museum-cookbook.epub next to this file
  python3 bind.py --out x.epub    # somewhere else
  python3 bind.py --list          # list the recipes
  python3 bind.py --text pretzel  # print a recipe in the terminal
"""
import argparse
import os
import sys
import textwrap
import zipfile
from xml.sax.saxutils import escape

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from recipes import (BOOK, FOREWORD, KITCHEN_NOTES, SECTIONS, SOUP_DECREE, KALE,  # noqa: E402
                     RESIDENTS, COLOPHON)

HERE = os.path.dirname(os.path.abspath(__file__))
ZIP_TIME = (2026, 12, 5, 0, 0, 0)
LANG = BOOK["language"]


def e(s):
    return escape(s, {'"': "&quot;"})


def page(title, body, body_type=None):
    bt = f' epub:type="{body_type}"' if body_type else ""
    return f"""<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="{LANG}" lang="{LANG}">
<head>
<meta charset="utf-8"/>
<title>{e(title)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body{bt}>
{body}
</body>
</html>
"""


def paras(ps, cls=None):
    c = f' class="{cls}"' if cls else ""
    return "\n".join(f"<p{c}>{e(p)}</p>" for p in ps)


def recipe_html(r):
    out = [f'<section class="recipe" id="{r["id"]}" epub:type="chapter">', f"<h2>{e(r['title'])}</h2>"]
    facts = [("Makes", r["serves"]), ("Time", r["time"])]
    if r.get("oven"):
        facts.append(("Oven", r["oven"]))
    out.append('<dl class="facts">' + "".join(f"<dt>{k}</dt><dd>{e(v)}</dd>" for k, v in facts) + "</dl>")
    out.append(f'<p class="intro">{e(r["intro"])}</p>')
    out.append("<h3>Ingredients</h3>")
    ul = []
    for item in r["ingredients"]:
        if item.startswith("## "):
            if ul:
                out.append("<ul>" + "".join(ul) + "</ul>")
                ul = []
            out.append(f'<h4>{e(item[3:])}</h4>')
        else:
            ul.append(f"<li>{e(item)}</li>")
    if ul:
        out.append("<ul>" + "".join(ul) + "</ul>")
    out.append("<h3>Method</h3>")
    out.append("<ol>" + "".join(f"<li>{e(s)}</li>" for s in r["method"]) + "</ol>")
    who, said = r["note"]
    out.append(f'<aside class="note" epub:type="note"><p><strong>A note from {e(who)}:</strong> {e(said)}</p></aside>')
    out.append("</section>")
    return "\n".join(out)


COVER_SVG = """<?xml version="1.0" encoding="utf-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900" width="600" height="900">
<title>The Museum Cookbook</title>
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141a3a"/><stop offset="1" stop-color="#2b2350"/></linearGradient>
<radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffe9a8" stop-opacity="0.85"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
<linearGradient id="bowl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9d8c4"/><stop offset="1" stop-color="#b98f6b"/></linearGradient>
</defs>
<rect width="600" height="900" fill="url(#sky)"/>
<g fill="#fff7d6"><circle cx="70" cy="90" r="2"/><circle cx="520" cy="60" r="2.5"/><circle cx="460" cy="160" r="1.5"/><circle cx="120" cy="230" r="1.5"/><circle cx="540" cy="300" r="2"/><circle cx="40" cy="360" r="1.5"/></g>
<rect x="0" y="690" width="600" height="210" fill="#5a3b2a"/>
<g stroke="#4a2f21" stroke-width="3"><line x1="0" y1="740" x2="600" y2="740"/><line x1="0" y1="800" x2="600" y2="800"/><line x1="0" y1="860" x2="600" y2="860"/></g>
<circle cx="300" cy="420" r="260" fill="url(#glow)"/>
<rect x="296" y="250" width="8" height="110" fill="#2a2a2a"/>
<path d="M262 360 h76 l-12 26 h-52 z" fill="#3a3a3a"/>
<path d="M274 386 h52 a26 30 0 0 1 -52 0 z" fill="#fff1b8"/>
<g transform="translate(372 352) rotate(-18)">
<ellipse cx="-11" cy="-6" rx="13" ry="9" fill="#cdbfa8"/><ellipse cx="11" cy="-6" rx="13" ry="9" fill="#cdbfa8"/>
<ellipse cx="-8" cy="7" rx="8" ry="6" fill="#b6a68c"/><ellipse cx="8" cy="7" rx="8" ry="6" fill="#b6a68c"/>
<ellipse cx="0" cy="0" rx="3" ry="11" fill="#6b5a45"/>
<path d="M-1 -10 q-6 -10 -12 -10 M1 -10 q6 -10 12 -10" stroke="#6b5a45" stroke-width="1.5" fill="none"/>
</g>
<path d="M300 610 l90 -120" stroke="#c48a52" stroke-width="10" stroke-linecap="round"/>
<ellipse cx="392" cy="486" rx="12" ry="20" transform="rotate(37 392 486)" fill="#c48a52"/>
<path d="M160 600 h280 a140 120 0 0 1 -280 0 z" fill="url(#bowl)"/>
<ellipse cx="300" cy="600" rx="140" ry="22" fill="#f6ead6"/>
<ellipse cx="300" cy="600" rx="122" ry="15" fill="#f3e2b8"/>
<rect x="250" y="712" width="100" height="14" rx="7" fill="#9c7350"/>
<text x="300" y="110" text-anchor="middle" font-family="Georgia, serif" font-size="56" fill="#ffe9a8">The Museum</text>
<text x="300" y="175" text-anchor="middle" font-family="Georgia, serif" font-size="56" fill="#ffe9a8">Cookbook</text>
<text x="300" y="215" text-anchor="middle" font-family="Georgia, serif" font-size="18" font-style="italic" fill="#e8dcc0">bakery, café, tea trolley and porch</text>
<text x="300" y="800" text-anchor="middle" font-family="Georgia, serif" font-size="22" fill="#f3e2b8">gathered by Dusty</text>
<text x="300" y="840" text-anchor="middle" font-family="Georgia, serif" font-size="15" fill="#d9c7a6">no soup · no kale</text>
</svg>
"""

CSS = """body { font-family: Georgia, serif; line-height: 1.5; margin: 0 5%; }
h1 { text-align: center; margin-top: 2em; }
h2 { margin-top: 2em; border-bottom: 1px solid #c9b48f; padding-bottom: 0.2em; }
h3 { font-size: 1.05em; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 0.3em; }
h4 { font-size: 1em; font-style: italic; margin: 0.6em 0 0.2em; }
.recipe { page-break-before: always; break-before: page; }
dl.facts { font-size: 0.9em; margin: 0.5em 0; }
dl.facts dt { font-weight: bold; float: left; clear: left; width: 4.5em; }
dl.facts dd { margin-left: 5em; }
p.intro { font-style: italic; }
ol li, ul li { margin-bottom: 0.3em; }
aside.note { border-left: 3px solid #d9a441; background: #fbf4e4; padding: 0.4em 0.8em; margin: 1em 0; }
.centre { text-align: center; }
.decree p { text-align: center; font-variant: small-caps; }
.kale { text-align: center; font-size: 4em; margin-top: 30%; }
table { border-collapse: collapse; margin: 1em auto; }
td, th { border: 1px solid #c9b48f; padding: 0.2em 0.6em; text-align: center; }
div.cover { text-align: center; margin: 0; padding: 0; }
div.cover img { max-width: 100%; max-height: 100%; }
"""


def build_docs():
    """Return list of (filename, title, xhtml, nav_children) in reading order."""
    docs = []
    docs.append(("cover.xhtml", "Cover", page("Cover",
        '<div class="cover"><img src="cover.svg" alt="The Museum Cookbook: a mixing bowl under a porch light, with a little moth"/></div>',
        "cover"), []))
    docs.append(("title.xhtml", "Title page", page(BOOK["title"],
        f'<h1>{e(BOOK["title"])}</h1>\n<p class="centre"><em>{e(BOOK["subtitle"])}</em></p>\n'
        f'<p class="centre">Gathered by {e(BOOK["author"])}, with notes from the residents</p>\n'
        f'<p class="centre">{e(BOOK["publisher"])}</p>', "titlepage"), []))
    docs.append(("foreword.xhtml", "Foreword", page("Foreword",
        '<section epub:type="foreword"><h1>Foreword</h1>\n' + paras(FOREWORD) + "</section>"), []))
    rows = "".join(f"<tr><td>{e(a)}</td><td>{b}</td><td>{c}</td><td>{d}</td></tr>" for a, b, c, d in KITCHEN_NOTES["oven_table"])
    docs.append(("kitchen.xhtml", "Before You Start", page("Before You Start",
        '<section epub:type="preface"><h1>Before You Start</h1>\n' + paras(KITCHEN_NOTES["intro"]) +
        "<ul>" + "".join(f"<li>{e(p)}</li>" for p in KITCHEN_NOTES["points"]) + "</ul>"
        '<h2 id="oven-table">Oven temperatures</h2><table><tr><th>Heat</th><th>°C</th><th>Fan °C</th><th>Gas mark</th></tr>'
        + rows + "</table></section>"), []))
    for s in SECTIONS:
        body = f'<section epub:type="part"><h1>{e(s["title"])}</h1>\n' + paras(s["intro"]) + "\n" + \
            "\n".join(recipe_html(r) for r in s["recipes"]) + "</section>"
        docs.append((f'{s["id"]}.xhtml', s["title"], page(s["title"], body),
                     [(r["id"], r["title"]) for r in s["recipes"]]))
    docs.append(("soup.xhtml", "Soup", page("Soup",
        '<section epub:type="chapter"><h1>Soup</h1><div class="decree">' + paras(SOUP_DECREE) + "</div></section>"), []))
    docs.append(("kale.xhtml", "Kale", page("Kale",
        f'<section epub:type="chapter"><h1>Kale</h1><p class="kale">{e(KALE)}</p></section>'), []))
    docs.append(("residents.xhtml", "Who's Who", page("Who's Who",
        '<section epub:type="appendix"><h1>Who\'s Who in the Kitchen</h1><dl>' +
        "".join(f"<dt><strong>{e(n)}</strong></dt><dd>{e(d)}</dd>" for n, d in RESIDENTS) + "</dl></section>"), []))
    docs.append(("colophon.xhtml", "Colophon", page("Colophon",
        '<section epub:type="colophon"><h1>Colophon</h1>' + paras(COLOPHON) + "</section>"), []))
    return docs


def nav_xhtml(docs):
    items = []
    for fn, title, _, kids in docs:
        if fn == "cover.xhtml":
            continue
        sub = ""
        if kids:
            sub = "<ol>" + "".join(f'<li><a href="{fn}#{i}">{e(t)}</a></li>' for i, t in kids) + "</ol>"
        items.append(f'<li><a href="{fn}">{e(title)}</a>{sub}</li>')
    body = ('<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>' + "".join(items) + "</ol></nav>\n"
            '<nav epub:type="landmarks" id="landmarks" hidden="hidden"><h2>Landmarks</h2><ol>'
            '<li><a epub:type="cover" href="cover.xhtml">Cover</a></li>'
            '<li><a epub:type="toc" href="nav.xhtml">Contents</a></li>'
            '<li><a epub:type="bodymatter" href="foreword.xhtml">Start reading</a></li></ol></nav>')
    return page("Contents", body)


CONTAINER = """<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles>
<rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
</rootfiles>
</container>
"""


def opf(docs):
    meta = [
        f'<dc:identifier id="bookid">{BOOK["identifier"]}</dc:identifier>',
        f'<dc:title>{e(BOOK["title"])}</dc:title>',
        f'<dc:language>{LANG}</dc:language>',
        f'<dc:creator>{e(BOOK["author"])}</dc:creator>',
    ] + [f"<dc:contributor>{e(c)}</dc:contributor>" for c in BOOK["contributors"]] + [
        f'<dc:publisher>{e(BOOK["publisher"])}</dc:publisher>',
        f'<dc:date>{BOOK["date"]}</dc:date>',
        "<dc:subject>Cooking</dc:subject>",
        f'<dc:description>{e(BOOK["description"])}</dc:description>',
        f'<meta property="dcterms:modified">{BOOK["modified"]}</meta>',
        '<meta name="cover" content="cover-image"/>',
    ]
    man = ['<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
           '<item id="css" href="style.css" media-type="text/css"/>',
           '<item id="cover-image" href="cover.svg" media-type="image/svg+xml" properties="cover-image"/>']
    spine = []
    for fn, *_ in docs:
        i = fn[:-6]
        man.append(f'<item id="{i}" href="{fn}" media-type="application/xhtml+xml"/>')
        spine.append(f'<itemref idref="{i}"/>')
        if fn == "title.xhtml":
            spine.append('<itemref idref="nav"/>')
    return f"""<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="{LANG}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
{chr(10).join(meta)}
</metadata>
<manifest>
{chr(10).join(man)}
</manifest>
<spine>
{chr(10).join(spine)}
</spine>
</package>
"""


def files():
    docs = build_docs()
    out = {"META-INF/container.xml": CONTAINER, "OEBPS/content.opf": opf(docs),
           "OEBPS/nav.xhtml": nav_xhtml(docs), "OEBPS/style.css": CSS, "OEBPS/cover.svg": COVER_SVG}
    for fn, _, html, _ in docs:
        out["OEBPS/" + fn] = html
    return out


def _info(name, compress):
    zi = zipfile.ZipInfo(name, ZIP_TIME)
    zi.compress_type = compress
    zi.create_system = 3
    zi.external_attr = 0o644 << 16
    return zi


def bind(path):
    with zipfile.ZipFile(path, "w") as z:
        z.writestr(_info("mimetype", zipfile.ZIP_STORED), b"application/epub+zip")
        for name, text in sorted(files().items()):
            z.writestr(_info(name, zipfile.ZIP_DEFLATED), text.encode("utf-8"), compresslevel=9)
    return path


def all_recipes():
    for s in SECTIONS:
        for r in s["recipes"]:
            yield s, r


def find(query):
    q = query.lower().strip()
    rs = list(all_recipes())
    for s, r in rs:
        if q == r["id"]:
            return r
    for s, r in rs:
        if q in r["id"] or q in r["title"].lower():
            return r
    return None


def recipe_text(r, width=72):
    w = lambda s, ind="": textwrap.fill(s, width, initial_indent=ind, subsequent_indent=" " * len(ind))
    out = [r["title"].upper(), "=" * len(r["title"]), f"Makes: {r['serves']}", f"Time:  {r['time']}"]
    if r.get("oven"):
        out.append(w(r["oven"], "Oven:  "))
    out += ["", w(r["intro"]), "", "INGREDIENTS"]
    for i in r["ingredients"]:
        out.append(f"  {i[3:]}:" if i.startswith("## ") else w(i, "  - "))
    out += ["", "METHOD"]
    for n, step in enumerate(r["method"], 1):
        out.append(w(step, f"  {n}. "))
    who, said = r["note"]
    out += ["", w(f"A note from {who}: {said}", "  > ")]
    return "\n".join(out)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Bind the Museum Cookbook (EPUB 3).")
    ap.add_argument("--out", default=os.path.join(HERE, "museum-cookbook.epub"))
    ap.add_argument("--text", metavar="RECIPE", help="print a recipe in the terminal (soup, kale also answer)")
    ap.add_argument("--list", action="store_true", help="list the recipes")
    a = ap.parse_args(argv)
    if a.list:
        for s, r in all_recipes():
            print(f"{r['id']:32} {r['title']}  ({s['title']})")
        return 0
    if a.text is not None:
        q = a.text.lower()
        if "soup" in q and not find(q):
            print("\n".join(SOUP_DECREE))
            return 0
        if "kale" in q:
            print(KALE)
            return 0
        r = find(q)
        if not r:
            print(f"No recipe called {a.text!r}. Try --list.", file=sys.stderr)
            return 1
        print(recipe_text(r))
        return 0
    print("bound", bind(a.out))
    return 0


if __name__ == "__main__":
    sys.exit(main())

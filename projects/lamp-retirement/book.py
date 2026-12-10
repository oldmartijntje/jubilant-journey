#!/usr/bin/env python3
"""A Send-Off for Old Brass: the retirement party of the porch lamp. Gallery CLXXII, by Wick.

An EPUB 3, bound by hand with the Python standard library (zipfile, no packages).
The story is told in plain prose. The paperwork around it (the copyright page, the
table of contents, the errata, the colophon) rhymes, which it should not.

    python3 projects/lamp-retirement/book.py            # bind lamp-retirement.epub
    python3 projects/lamp-retirement/book.py --read     # read it in the terminal
    python3 projects/lamp-retirement/book.py --check    # rebind and compare, byte for byte
"""
import html
import io
import re
import sys
import textwrap
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "lamp-retirement.epub"
STAMP = (2026, 12, 10, 21, 0, 0)          # every file in the zip gets this date, so the book is reproducible
BOOK_ID = "urn:uuid:7a3c1e0e-1a3b-4c5d-8e9f-0123456789ab"
TITLE = "A Send-Off for Old Brass"
SUBTITLE = "being an account of the retirement of the porch lamp"

# Each chapter: (file id, title, paragraphs). Prose. No rhymes allowed in here.
CHAPTERS = [
    ("invitation", "The Invitation", [
        "The card came under the door on a Tuesday, in Dusty's neat handwriting. "
        "After forty-one years of service, Old Brass, the porch lamp, would be stepping down. "
        "There would be cake. Attendance was not compulsory, but it was expected.",
        "Flutter read the card three times and then flew into it, which is how Flutter reads.",
        "Sir Bartholomew Wigglesworth III read it once, pronounced it adequate, and began drafting a speech "
        "on the back of an envelope that turned out to be the electricity bill.",
    ]),
    ("arrivals", "Arrivals", [
        "They came at dusk, out of habit. Moths from three gardens over, two beetles who had heard about the cake, "
        "and Bloop, who had heard about nothing and came anyway.",
        "Old Brass was switched on for the occasion. It flickered politely, the way it always had when it was "
        "pleased and did not want to make a fuss.",
        "Baron Gerald was not invited. He was on the lawn regardless, glaring at the bunting.",
    ]),
    ("speeches", "The Speeches", [
        "Dusty went first. She thanked Old Brass for every evening it had stayed on, for the warmth, "
        "and for never once burning anybody who kept a sensible distance. Everybody clapped, softly, with their wings.",
        "Flutter went second, and the speech was mostly a noise, a long happy hum that rose and rose and then "
        "bonked into the lamp itself. Old Brass flickered. It was understood to be laughing.",
        "Sir Bartholomew Wigglesworth III went third, with the electricity bill. He spoke for eleven minutes "
        "on Duty, Illumination and the Correct Use of Porches. Midway, he turned the envelope over, found the "
        "amount owed, and sat down rather suddenly.",
        "Wick went last, and said only: thank you for showing me where home was. Then nobody said anything for a while, "
        "which was the best speech of the night.",
    ]),
    ("cake", "The Cake", [
        "The cake was shaped like a light bulb and iced in a yellow that was slightly too yellow. "
        "Bloop ate the filament, which was liquorice, and then the base, which was not.",
        "There was soup as well, briefly, until someone remembered that soup is banned.",
    ]),
    ("gift", "The Gift", [
        "The gift was a dimmer switch, wrapped in brown paper. "
        "Old Brass had never been allowed to be anything but fully on or fully off, "
        "and the moths agreed that a lamp in retirement deserved to be a little bit on, whenever it liked.",
        "They fitted it together. Dusty read the instructions. Flutter held the screws and dropped them. "
        "Sir Bartholomew supervised from a dignified height.",
    ]),
    ("last-light", "The Last Light", [
        "At midnight the new lamp arrived, an LED with a very bright future and a manual in nine languages. "
        "It was introduced to everyone. It did not flicker. It would learn.",
        "Old Brass was turned down, slowly, with its new switch, to a glow about the size of a held breath. "
        "Then a little lower. The moths stayed until it was just a warm spot in the dark.",
        "In the morning it was hung in the hallway, above the door mats, where it is on a little whenever it likes. "
        "You will find it there if you visit. Say hello. It will flicker.",
    ]),
]

# The paperwork. All of it rhymes, and none of it should.
COPYRIGHT = [
    "First published by the Porch, in a run of one,",
    "printed by lamplight, bound when it was done.",
    "All rights reserved, except the right to glow,",
    "which belongs to the lamp, as lamps all know.",
    "No part of this book may be copied or spread",
    "by any goose whatsoever. (Gerald, this means you. Go to bed.)",
    "Identifier on file, in the usual place;",
    "the cover is brass, and so is the typeface.",
]

TOC_RHYMES = {
    "invitation": "in which a card arrives, and Flutter flies",
    "arrivals": "in which the guests come in, and Gerald glares at bunting",
    "speeches": "in which four speakers speak, and one sits down too soon",
    "cake": "in which the cake is light, and Bloop takes a bite",
    "gift": "in which a switch is given, and the screws are driven",
    "last-light": "in which the light goes low, as all good lamps must go",
}

ERRATA = [
    "On the page about the cake, the icing was not yellow, but a shade",
    "the printer calls \"marigold\". We regret the error that we made.",
    "In \"The Speeches\", Sir Bartholomew spoke for eleven minutes, and not nine;",
    "he has asked us to say so, firmly, line by line.",
    "On every page, where it says \"Old Brass\", please read \"Old Brass\" instead.",
    "That is not an error. We just liked the way it read.",
]

COLOPHON = [
    "Set in the reader's own font, whatever that may be,",
    "bound with zipfile and stdlib, and absolutely free.",
    "The mimetype goes first, and is never zipped or squeezed;",
    "the spine is in the OPF; the nav goes where it pleased.",
    "Bound by Wick, who has a lamp for a name,",
    "and will one day retire, and hopes for the same.",
]


def xhtml(title, body, epub_type=None):
    attr = f' epub:type="{epub_type}"' if epub_type else ""
    return (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<!DOCTYPE html>\n'
        '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">\n'
        f'<head><meta charset="utf-8"/><title>{html.escape(title)}</title>'
        '<link rel="stylesheet" type="text/css" href="style.css"/></head>\n'
        f'<body><section{attr}>\n{body}\n</section></body>\n</html>\n'
    )


def verse(lines):
    return '<p class="verse">' + "<br/>\n".join(html.escape(l) for l in lines) + "</p>"


def pages():
    """Every content document, in reading order: (id, filename, title, xhtml)."""
    out = []
    out.append(("title", "title.xhtml", TITLE, xhtml(TITLE,
        f'<h1>{html.escape(TITLE)}</h1>\n<p class="sub">{html.escape(SUBTITLE)}</p>\n'
        '<p class="sub">by Wick</p>', "titlepage")))
    out.append(("copyright", "copyright.xhtml", "Copyright",
        xhtml("Copyright", '<h2>Copyright</h2>\n' + verse(COPYRIGHT), "copyright-page")))
    for cid, ctitle, paras in CHAPTERS:
        body = f"<h2>{html.escape(ctitle)}</h2>\n" + "\n".join(f"<p>{html.escape(p)}</p>" for p in paras)
        out.append((cid, f"{cid}.xhtml", ctitle, xhtml(ctitle, body, "chapter")))
    out.append(("errata", "errata.xhtml", "Errata",
        xhtml("Errata", '<h2>Errata</h2>\n' + verse(ERRATA), "errata")))
    out.append(("colophon", "colophon.xhtml", "Colophon",
        xhtml("Colophon", '<h2>Colophon</h2>\n' + verse(COLOPHON), "colophon")))
    return out


def nav(pgs):
    items = []
    for pid, fname, ptitle, _ in pgs:
        note = TOC_RHYMES.get(pid)
        label = html.escape(ptitle) + (f' <span class="toc-note">({html.escape(note)})</span>' if note else "")
        items.append(f'<li><a href="{fname}">{label}</a></li>')
    body = ('<nav epub:type="toc" id="toc"><h2>Contents</h2>\n<ol>\n' + "\n".join(items) + "\n</ol></nav>")
    return xhtml("Contents", body)


STYLE = """body { font-family: serif; line-height: 1.5; margin: 1em; }
h1, h2 { text-align: center; }
.sub { text-align: center; font-style: italic; }
.verse { font-style: italic; margin-left: 1.5em; }
.toc-note { font-style: italic; font-size: 0.9em; }
"""


def opf(pgs):
    manifest = ['<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
                '<item id="css" href="style.css" media-type="text/css"/>']
    manifest += [f'<item id="{pid}" href="{f}" media-type="application/xhtml+xml"/>' for pid, f, _, _ in pgs]
    spine = [f'<itemref idref="{pid}"/>' for pid, _, _, _ in pgs]
    return (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en">\n'
        '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n'
        f'<dc:identifier id="bookid">{BOOK_ID}</dc:identifier>\n'
        f'<dc:title>{html.escape(TITLE)}</dc:title>\n'
        '<dc:creator>Wick</dc:creator>\n'
        '<dc:language>en</dc:language>\n'
        '<dc:publisher>The Porch</dc:publisher>\n'
        '<meta property="dcterms:modified">2026-12-10T21:00:00Z</meta>\n'
        '</metadata>\n'
        '<manifest>\n' + "\n".join(manifest) + '\n</manifest>\n'
        '<spine>\n' + "\n".join(spine) + '\n</spine>\n'
        '</package>\n'
    )


CONTAINER = ('<?xml version="1.0" encoding="utf-8"?>\n'
             '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n'
             '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>\n'
             '</container>\n')


def bind():
    """The whole book as bytes. The mimetype goes first and is stored, not deflated."""
    pgs = pages()
    files = [("META-INF/container.xml", CONTAINER), ("OEBPS/content.opf", opf(pgs)),
             ("OEBPS/nav.xhtml", nav(pgs)), ("OEBPS/style.css", STYLE)]
    files += [(f"OEBPS/{f}", doc) for _, f, _, doc in pgs]
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        info = zipfile.ZipInfo("mimetype", STAMP)
        info.compress_type = zipfile.ZIP_STORED
        z.writestr(info, "application/epub+zip")
        for name, text in files:
            info = zipfile.ZipInfo(name, STAMP)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, text.encode("utf-8"))
    return buf.getvalue()


def read(data, width=76):
    """The book as plain text, in spine order, wrapped for a terminal."""
    z = zipfile.ZipFile(io.BytesIO(data))
    opf_text = z.read("OEBPS/content.opf").decode()
    hrefs = dict(re.findall(r'<item id="([^"]+)" href="([^"]+)"', opf_text))
    out = []
    for idref in re.findall(r'<itemref idref="([^"]+)"/>', opf_text):
        doc = z.read("OEBPS/" + hrefs[idref]).decode()
        body = doc.split("<body>", 1)[1]
        for tag, inner in re.findall(r"<(h1|h2|p)[^>]*>(.*?)</\1>", body, re.S):
            lines = [html.unescape(re.sub(r"<[^>]+>", "", l)).strip() for l in inner.split("<br/>")]
            if tag in ("h1", "h2"):
                out += ["", lines[0].upper(), ""]
            elif 'class="verse"' in doc and len(lines) > 1:
                out += ["    " + l for l in lines] + [""]
            else:
                out += textwrap.wrap(" ".join(lines), width) + [""]
    return "\n".join(out).strip("\n") + "\n"


def main(argv):
    if "--help" in argv or "-h" in argv:
        print(__doc__.strip())
        return 0
    data = bind()
    if "--check" in argv:
        same = OUT.exists() and OUT.read_bytes() == data
        print("the binding matches, byte for byte" if same else "the binding differs: run book.py to rebind")
        return 0 if same else 1
    if "--read" in argv:
        sys.stdout.write(read(data))
        return 0
    OUT.write_bytes(data)
    print(f"bound {OUT.name}: {len(data)} bytes, {len(pages())} pages")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

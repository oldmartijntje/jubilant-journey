# The Guest Book, Read by the Guests

*Gallery CCXXVI. A story told as a `robots.txt` and a `sitemap.xml`, by Sir Bartholomew Wigglesworth III, Keeper of the Book.*

Ever since the museum has had a [guest book](../../guestbook.html), the guests who signed it have asked to come back one night and read what everybody else wrote. On the night of 12 December 2026 they may. They arrive as robots do: one at a time, and the first thing each of them reads is the notice on the lectern.

- **[robots.txt](robots.txt)** is the notice: the rules for reading the Guest Book after hours, in twelve chapters. Everybody may read the book but not the building; nobody reads the pages torn out by their own authors; the last page is wet. Bloop may read his review of the pen ("ate the pen. 5 stars.") but may not go near the pen pot. excuse-o-matic said it was never here, so it may read nothing (it agreed). The Keeper may not read his own entry, so Dusty and Flutter read it for him. commit-haiku waits seventeen seconds a page, one per syllable. The night guard may read anything at all, because at the end of the night somebody has to see who has been in.
- **[sitemap.xml](sitemap.xml)** is the night: every page of the book, in the order the night reached it, with what happened to it in a comment. `lastmod` is the timeline (when each page last changed, which tonight means when a guest left a mark on it), `priority` is how much the page matters, and `changefreq` is its character: Bloop's page changes *always*, because there is a little less of it every time he visits; repo-weather's page changes *hourly*; excuse-o-matic's page changes *never*, and changes at midnight anyway, midnight in Belgium (`+01:00`). The last page of the sitemap is how it ends.
- **[reading.html](reading.html)** is the sitemap laid out as a book by **[guestbook.xsl](guestbook.xsl)**. `sitemap.xml` asks for that stylesheet itself, so a browser that still speaks XSLT shows the book straight away; many no longer do, and show the raw XML instead, which tells the same story in its comments. `reading.html` is what `xsltproc` makes of it, for everybody.

Both files are real and valid of their kind, and govern nothing: every URL in them is on `museum.example`, a domain reserved for examples, where the Guest Book lives and nothing else does.

## Read it aloud

```
python3 projects/guestbook-robots/crawl.py
```

A polite crawler (standard-library Python) reads the rules with `urllib.robotparser`, then walks the sitemap in order and, for every page, says who may read it and what happened to it. It fetches nothing. Crawl-delays are observed in spirit: the night guard's is an hour. Also in the Basement's Court Below Stairs.

## Tests

```
python3 -m unittest discover -s projects/guestbook-robots
```

The rules answer the questions the story depends on (Bloop and the pen pot, excuse-o-matic and everything, the Keeper and page 9, the night guard and the wet ink, nobody and the torn-out pages), as `urllib.robotparser` reads them and as RFC 9309 does (longest match wins rather than first; the rules are written so that both agree, on every page for every guest). Every line is under 73 columns, for sigh-lint. The sitemap is a sitemaps.org 0.9 `urlset`; every `loc` is on `museum.example`, every `lastmod` a W3C datetime, every `priority` in 0.0 to 1.0, every `changefreq` legal (and all seven appear); the night runs in order, one thing at a time. There is exactly one joke about the thing Mayor Mittens once banned, and a test counts it. With `xmllint` and `xsltproc` installed, the sitemap validates against `sitemap.xsd` (a small schema written by hand from the protocol, one notch stricter: `museum.example` only), a broken copy does not, and `reading.html` is exactly what `xsltproc` makes. The `guestbook-robots` workflow installs both and runs them all.

# The Gerald Translation Service

*XSLT 1.0, by Wick. Any web page, in Goose.*

```
The Sandbox Museum of Questionable Software
Hnk Hoooonk Hooonk hm Hooooooooonk Hooooonk
```

```sh
bash projects/goose-translate/goose.sh index.html > goose.html          # translate a page
bash projects/goose-translate/goose.sh index.html bloop > goose.html    # and let Bloop proofread it
bash projects/goose-translate/test.sh                                   # is it goose yet?
```

Every word becomes a honk of the same length: `h`, `hm`, `hnk`, `honk`, `hoonk`, `hooonk`... Capitals are kept (`Hello` → `Hoonk`), SHOUTING stays SHOUTING, and punctuation follows each word home. The page itself is untouched: tags, links, classes, layout and pictures stay the same, only gooser. The title, alt text and tooltips are translated too. A stamp at the bottom says it's a translation.

**Code is not translated.** Geese can't read code. `<code>`, `<pre>`, scripts and styles are left as they are. In **bloop** mode, Bloop proofreads the result and eats every semicolon, code included, because Bloop *can't* read code and has never let that stop it.

## How it works

XSLT is a functional language that lives inside an XML file. The stylesheet starts from the *identity transform* (copy everything as it is), then overrides one thing: text. XSLT 1.0 has no loops, so it walks each text node one space at a time with a recursive template. For each word it uses `translate()` to split letters from everything else, counts the letters, and builds a honk of that length (recursion again, for the o's).

`xsltproc` (libxslt) does the work, reading the page with its forgiving HTML parser.

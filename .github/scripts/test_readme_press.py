"""Tests for the README Press. Run: python3 -m unittest discover .github/scripts"""

import contextlib
import io
import os
import shutil
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import readme_press as rp  # noqa: E402

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def md(text):
    return rp.render_markdown(text)


class Inline(unittest.TestCase):
    def test_bold_italic_code(self):
        self.assertEqual(rp.render_inline("**b** and *i* and _u_ and `c`"),
                         "<strong>b</strong> and <em>i</em> and <em>u</em> and <code>c</code>")

    def test_bold_italic_together(self):
        self.assertEqual(rp.render_inline("***both***"), "<strong><em>both</em></strong>")
        self.assertEqual(rp.render_inline("**bold with *italic* inside**"),
                         "<strong>bold with <em>italic</em> inside</strong>")

    def test_intraword_underscores_and_lone_stars_stay(self):
        self.assertEqual(rp.render_inline("FORCE_COLOR and NO_COLOR"), "FORCE_COLOR and NO_COLOR")
        self.assertEqual(rp.render_inline("2 * 3 * 4"), "2 * 3 * 4")

    def test_code_is_literal(self):
        self.assertEqual(rp.render_inline("`**not bold** <b>`"), "<code>**not bold** &lt;b&gt;</code>")
        self.assertEqual(rp.render_inline("``a ` b``"), "<code>a ` b</code>")

    def test_backslash_escapes(self):
        self.assertEqual(rp.render_inline(r"\*not italic\*"), "*not italic*")

    def test_links_and_titles(self):
        self.assertEqual(rp.render_inline('[the *site*](https://x.example/a?b=1&c=2 "hi")'),
                         '<a href="https://x.example/a?b=1&amp;c=2" title="hi">the <em>site</em></a>')

    def test_link_with_code_label(self):
        self.assertEqual(rp.render_inline("[`hook.mjs`](hook.mjs)"),
                         '<a href="hook.mjs"><code>hook.mjs</code></a>')

    def test_relative_md_links_become_html(self):
        self.assertEqual(rp.render_inline("[g](../gremlin/README.md#top)"),
                         '<a href="../gremlin/README.html#top">g</a>')

    def test_other_files_untouched(self):
        self.assertIn('href="recordings/tune.ogg"', rp.render_inline("[t](recordings/tune.ogg)"))
        self.assertIn('href="doc.pdf"', rp.render_inline("[d](doc.pdf)"))
        self.assertIn('href="https://example.com/README.md"',
                      rp.render_inline("[r](https://example.com/README.md)"))

    def test_folder_link_with_readme_but_no_index(self):
        with tempfile.TemporaryDirectory() as tmp:
            for name in ("a", "plain", "web"):
                os.makedirs(os.path.join(tmp, name))
            open(os.path.join(tmp, "plain", "README.md"), "w").close()
            open(os.path.join(tmp, "web", "README.md"), "w").close()
            open(os.path.join(tmp, "web", "index.html"), "w").close()
            ctx = {"dir": os.path.join(tmp, "a")}
            self.assertEqual(rp.rewrite_href("../plain/", ctx), "../plain/README.html")
            self.assertEqual(rp.rewrite_href("../web/", ctx), "../web/")

    def test_images(self):
        self.assertEqual(rp.render_inline('![a *goose*](img/goose.png "Gerald")'),
                         '<img src="img/goose.png" alt="a goose" title="Gerald" loading="lazy">')

    def test_autolinks_and_bare_urls(self):
        self.assertEqual(rp.render_inline("<http://localhost:7433>"),
                         '<a href="http://localhost:7433">http://localhost:7433</a>')
        self.assertEqual(rp.render_inline("see https://example.com/x."),
                         'see <a href="https://example.com/x">https://example.com/x</a>.')

    def test_line_breaks(self):
        self.assertEqual(rp.render_inline("one  \ntwo"), "one<br>\ntwo")
        self.assertEqual(rp.render_inline("one\\\ntwo"), "one<br>\ntwo")
        self.assertEqual(rp.render_inline("HONK,<br>Gerald"), "HONK,<br>Gerald")

    def test_strikethrough(self):
        self.assertEqual(rp.render_inline("~~kale~~"), "<del>kale</del>")


class Escaping(unittest.TestCase):
    def test_script_is_text(self):
        out = md("Hello <script>alert('honk')</script> there")
        self.assertNotIn("<script", out)
        self.assertIn("&lt;script&gt;alert(&#x27;honk&#x27;)&lt;/script&gt;", out)

    def test_raw_html_block_is_text(self):
        out = md('<div onclick="evil()">hi</div>\n\n<img src=x onerror=alert(1)>')
        self.assertNotIn("<div", out)
        self.assertNotIn("<img", out)
        self.assertIn("&lt;img src=x onerror=alert(1)&gt;", out)

    def test_javascript_links_dropped(self):
        out = md("[click](javascript:alert(1)) ![x](javascript:alert(2))")
        self.assertNotIn("javascript:", out)

    def test_attribute_breakout(self):
        out = md('[x](a"onmouseover="alert(1))')
        self.assertNotIn('"onmouseover', out)

    def test_code_block_escaped(self):
        out = md("```html\n<script>x</script>\n```")
        self.assertIn("&lt;script&gt;x&lt;/script&gt;", out)
        self.assertNotIn("<script", out)

    def test_title_escaped(self):
        page = rp.render_page("# Gerald <script>x</script>\n", "goose")
        self.assertIn("<title>Gerald &lt;script&gt;x&lt;/script&gt; ·", page)
        self.assertNotIn("<script", page)


class Blocks(unittest.TestCase):
    def test_headings(self):
        out = md("# One\n## Two ##\n### Three `x`\n###### Six")
        self.assertIn('<h1 id="one">One</h1>', out)
        self.assertIn('<h2 id="two">Two</h2>', out)
        self.assertIn('<h3 id="three-x">Three <code>x</code></h3>', out)
        self.assertIn("<h6", out)

    def test_duplicate_heading_ids(self):
        out = md("## Run\n\n## Run")
        self.assertIn('id="run"', out)
        self.assertIn('id="run-2"', out)

    def test_paragraphs_join_soft_wrapped_lines(self):
        self.assertEqual(md("one\ntwo\n\nthree"), "<p>one\ntwo</p>\n<p>three</p>")

    def test_fenced_code_keeps_whitespace(self):
        out = md("```sh\nlua x.lua    # hi\n  indented\n\n```")
        self.assertEqual(out, '<pre><code class="language-sh">lua x.lua    # hi\n  indented\n\n</code></pre>')

    def test_tilde_fence_and_longer_fence(self):
        self.assertIn("```", md("~~~\n```\n~~~"))
        self.assertIn("<pre><code>```\n</code></pre>", md("````\n```\n````"))

    def test_indented_code(self):
        out = md("Intro\n\n    node x.mjs   # go\n    node y.mjs\n\nafter")
        self.assertIn("<pre><code>node x.mjs   # go\nnode y.mjs\n</code></pre>", out)
        self.assertIn("<p>after</p>", out)

    def test_bullet_list(self):
        self.assertEqual(md("- a\n- **b**\n* c"),
                         "<ul>\n<li>a</li>\n<li><strong>b</strong></li>\n</ul>\n<ul>\n<li>c</li>\n</ul>")

    def test_numbered_list_with_wrapped_items(self):
        out = md("1. Go to **Issues**.\n2. Pick the resident,\n   and tick it.\n3. Submit.")
        self.assertTrue(out.startswith("<ol>"))
        self.assertIn("<li>Pick the resident,\nand tick it.</li>", out)
        self.assertEqual(out.count("<li>"), 3)

    def test_ordered_start(self):
        self.assertIn('<ol start="3">', md("3. three\n4. four"))

    def test_nested_list(self):
        out = md("- top\n  - **Gerald** honks\n    `HONK` card\n  - Bloop\n- end")
        self.assertIn("<li>top\n<ul>\n<li><strong>Gerald</strong> honks\n<code>HONK</code> card</li>\n<li>Bloop</li>\n</ul></li>", out)
        self.assertIn("<li>end</li>", out)

    def test_loose_list_gets_paragraphs(self):
        out = md("- one\n\n- two")
        self.assertIn("<li><p>one</p></li>", out)

    def test_list_item_with_code_block(self):
        out = md("1. Run:\n\n   ```sh\n   make\n   ```\n2. Done")
        self.assertIn("<pre><code class=\"language-sh\">make\n</code></pre>", out)
        self.assertEqual(out.count("<ol"), 1)

    def test_blockquote_nested_with_br(self):
        out = md("> Gerald here.\n>\n> > soup\n>\n> HONK,<br>Gerald")
        self.assertTrue(out.startswith("<blockquote>"))
        self.assertIn("<blockquote>\n<p>soup</p>\n</blockquote>", out)
        self.assertIn("<p>HONK,<br>Gerald</p>", out)

    def test_table(self):
        out = md("| Method | Path | What |\n|---|:--:|--:|\n| GET | `/a` | `true\\|false` |\n| POST | x |")
        self.assertIn("<th>Method</th>", out)
        self.assertIn('<th style="text-align:center">Path</th>', out)
        self.assertIn('<td style="text-align:right"><code>true|false</code></td>', out)
        self.assertIn("<td>POST</td><td style=\"text-align:center\">x</td><td style=\"text-align:right\"></td>", out)

    def test_table_without_outer_pipes(self):
        out = md("a | b\n--- | ---\n1 | 2")
        self.assertIn("<td>1</td><td>2</td>", out)

    def test_horizontal_rules(self):
        self.assertEqual(md("a\n\n---\n\n***\n\n_ _ _"), "<p>a</p>\n<hr>\n<hr>\n<hr>")

    def test_setext_heading(self):
        self.assertIn('<h1 id="title">Title</h1>', md("Title\n====="))


class Page(unittest.TestCase):
    def test_page_shell(self):
        page = rp.render_page("# The Music Box\n\nhi", "music-box")
        self.assertIn("<title>The Music Box · The Sandbox Museum of Questionable Software</title>", page)
        self.assertIn('href="../../index.html">← back to the museum', page)
        self.assertIn('class="plaque"', page)
        self.assertIn("prefers-color-scheme: dark", page)

    def test_title_falls_back_to_folder_and_ignores_code(self):
        self.assertIn("<title>gremlin ·", rp.render_page("```\n# not a title\n```\ntext", "gremlin"))
        self.assertIn("<title>curfew 🏮 ·", rp.render_page("# **curfew** 🏮", "x"))


class SiteLinks(unittest.TestCase):
    def test_rewrite_attribute_and_js_strings(self):
        src = ('<a href="projects/curfew/README.md">c</a> <a href=\'projects/a-b/README.md#x\'>\n'
               "['II', 'gremlin', 'projects/gremlin/README.md', 'x']\n"
               "<p>Run <code>eulogy.py README.md</code> or projects/x/README.md in prose</p>"
               '<a href="https://github.com/u/r/blob/main/projects/y/README.md">gh</a>')
        out = rp.rewrite_site_links(src)
        self.assertIn('href="projects/curfew/README.html"', out)
        self.assertIn("href='projects/a-b/README.html#x'", out)
        self.assertIn("'projects/gremlin/README.html'", out)
        self.assertIn("eulogy.py README.md", out)
        self.assertIn("or projects/x/README.md in prose", out)
        self.assertIn("main/projects/y/README.md", out)

    def test_idempotent(self):
        src = '<a href="projects/curfew/README.md">c</a>'
        once = rp.rewrite_site_links(src)
        self.assertEqual(rp.rewrite_site_links(once), once)


class PressOnRealReadmes(unittest.TestCase):
    SAMPLE = ["music-box", "complaints-desk", "curfew", "karaoke", "gremlin", "moth-map"]

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="readme-press-")
        self.site = os.path.join(self.tmp, "site")
        os.makedirs(os.path.join(self.site, "projects"))
        self.names = [n for n in self.SAMPLE
                      if os.path.isfile(os.path.join(REPO, "projects", n, "README.md"))]
        for n in self.names:
            os.makedirs(os.path.join(self.site, "projects", n))
            shutil.copy(os.path.join(REPO, "projects", n, "README.md"),
                        os.path.join(self.site, "projects", n, "README.md"))
        links = "".join('<a href="projects/{}/README.md">x</a>\n'.format(n) for n in self.names)
        for page in ("index.html", "floor-plan.html"):
            with open(os.path.join(self.site, page), "w") as f:
                f.write("<!DOCTYPE html>\n" + links)

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def quiet_press(self, **kw):
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            rp.press(self.site, log=print, **kw)
        return buf.getvalue()

    def snapshot(self):
        snap = {}
        for root, _, files in os.walk(self.site):
            for f in files:
                p = os.path.join(root, f)
                with open(p, encoding="utf-8") as fh:
                    snap[os.path.relpath(p, self.site)] = fh.read()
        return snap

    def test_sample_is_present(self):
        self.assertGreaterEqual(len(self.names), 3)

    def test_dry_run_writes_nothing(self):
        before = self.snapshot()
        out = self.quiet_press(dry_run=True)
        self.assertEqual(self.snapshot(), before)
        for n in self.names:
            self.assertIn("would write projects/{}/README.html".format(n), out)
        self.assertIn("would rewrite", out)

    def test_press_writes_pages_and_rewrites_links(self):
        self.quiet_press()
        for n in self.names:
            path = os.path.join(self.site, "projects", n, "README.html")
            with open(path, encoding="utf-8") as f:
                page = f.read()
            self.assertIn('class="plaque"', page)
            self.assertIn("<h1", page)
            body = page.split('<article class="plaque">')[1]
            self.assertNotIn("\x00", body)
            self.assertNotIn("<script", body)
        for page in ("index.html", "floor-plan.html"):
            with open(os.path.join(self.site, page)) as f:
                text = f.read()
            self.assertNotIn("README.md", text)
            self.assertIn("README.html", text)

    def test_idempotent(self):
        self.quiet_press()
        first = self.snapshot()
        self.quiet_press()
        self.assertEqual(self.snapshot(), first)

    def test_cli(self):
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            code = rp.main([self.site, "--dry-run"])
        self.assertEqual(code, 0)
        self.assertIn("would press {} README page(s).".format(len(self.names)), buf.getvalue())
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(rp.main([os.path.join(self.tmp, "nope")]), 2)


class PressLinkedPages(unittest.TestCase):
    """A README that leads to other .md pages in its folder (a wiki) gets them pressed too."""

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="readme-press-wiki-")
        self.site = self.tmp
        proj = os.path.join(self.site, "projects")
        files = {
            "wiki/README.md": "# Start\n\n[a](a.md) and [b, deep](sub/b.md#x) and `[not a link](code.md)`\n",
            "wiki/a.md": "# A\n\n[back](README.md) [b](./sub/b.md) [elsewhere](../other/NOTES.md)\n"
                         "```\n[fenced](fenced.md)\n```\n",
            "wiki/sub/b.md": "# B\n\n[home](../README.md) [a](../a.md?v=1)\n",
            "wiki/code.md": "# not linked, only quoted\n",
            "wiki/fenced.md": "# not linked, only fenced\n",
            "wiki/orphan.md": "# nobody links here\n",
            "other/README.md": "# Other\n",
            "other/NOTES.md": "# notes from another folder\n",
        }
        for rel, text in files.items():
            path = os.path.join(proj, rel)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                f.write(text)

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def read(self, rel):
        with open(os.path.join(self.site, "projects", rel), encoding="utf-8") as f:
            return f.read()

    def test_linked_pages_in_the_folder_are_pressed_and_nothing_else(self):
        with contextlib.redirect_stdout(io.StringIO()):
            written = rp.press(self.site)
        got = sorted(os.path.relpath(w, os.path.join(self.site, "projects")) for w in written)
        self.assertEqual(got, ["other/README.html", "wiki/README.html", "wiki/a.html", "wiki/sub/b.html"])
        for rel in ("wiki/code.html", "wiki/fenced.html", "wiki/orphan.html", "other/NOTES.html"):
            self.assertFalse(os.path.exists(os.path.join(self.site, "projects", rel)), rel)

    def test_links_between_pressed_pages_point_at_html(self):
        with contextlib.redirect_stdout(io.StringIO()):
            rp.press(self.site)
        start = self.read("wiki/README.html")
        self.assertIn('href="a.html"', start)
        self.assertIn('href="sub/b.html#x"', start)
        a = self.read("wiki/a.html")
        self.assertIn('href="README.html"', a)
        self.assertIn('href="./sub/b.html"', a)
        self.assertIn('href="../other/NOTES.md"', a)  # not pressed, so left alone
        b = self.read("wiki/sub/b.html")
        self.assertIn('href="../README.html"', b)
        self.assertIn('href="../a.html?v=1"', b)

    def test_nested_pages_find_their_way_home_and_name_their_source(self):
        with contextlib.redirect_stdout(io.StringIO()):
            rp.press(self.site)
        b = self.read("wiki/sub/b.html")
        self.assertIn('href="../../../index.html">← back to the museum', b)
        self.assertIn('Pressed from <a href="b.md">b.md</a>', b)
        self.assertIn('href="../../index.html">← back to the museum', self.read("wiki/a.html"))
        self.assertIn('Pressed from <a href="README.md">README.md</a>', self.read("wiki/README.html"))

    def test_cli_counts_both(self):
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            rp.main([self.site, "--dry-run"])
        self.assertIn("would press 2 README page(s) and 2 page(s) they link to.", buf.getvalue())


if __name__ == "__main__":
    unittest.main()

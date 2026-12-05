#!/usr/bin/env python3
"""Checks for the Museum Cookbook EPUB.  python3 projects/cookbook/test.py"""
import io
import os
import posixpath
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
import xml.etree.ElementTree as ET
from contextlib import redirect_stdout
from urllib.parse import urldefrag

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bind  # noqa: E402

OPF = "{http://www.idpf.org/2007/opf}"
XH = "{http://www.w3.org/1999/xhtml}"
CT = "{urn:oasis:names:tc:opendocument:xmlns:container}"


class Cookbook(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp()
        cls.path = bind.bind(os.path.join(cls.tmp, "a.epub"))
        cls.zf = zipfile.ZipFile(cls.path)
        root = ET.fromstring(cls.zf.read("META-INF/container.xml"))
        cls.opf_path = root.find(f"{CT}rootfiles/{CT}rootfile").get("full-path")
        cls.opf_dir = posixpath.dirname(cls.opf_path)
        cls.opf = ET.fromstring(cls.zf.read(cls.opf_path))
        cls.items = {i.get("id"): i for i in cls.opf.iter(f"{OPF}item")}

    @classmethod
    def tearDownClass(cls):
        cls.zf.close()
        shutil.rmtree(cls.tmp)

    def full(self, href):
        return posixpath.normpath(posixpath.join(self.opf_dir, href))

    def test_mimetype_first_and_stored(self):
        first = self.zf.infolist()[0]
        self.assertEqual(first.filename, "mimetype")
        self.assertEqual(first.compress_type, zipfile.ZIP_STORED)
        self.assertEqual(first.extra, b"")
        self.assertEqual(self.zf.read("mimetype"), b"application/epub+zip")
        with open(self.path, "rb") as f:
            self.assertEqual(f.read(58)[30:], b"mimetypeapplication/epub+zip")

    def test_well_formed(self):
        for n in self.zf.namelist():
            if n.endswith((".xhtml", ".opf", ".xml", ".svg", ".ncx")):
                with self.subTest(n):
                    ET.fromstring(self.zf.read(n))

    def test_metadata(self):
        md = self.opf.find(f"{OPF}metadata")
        dc = "{http://purl.org/dc/elements/1.1/}"
        ident = md.find(f"{dc}identifier")
        self.assertEqual(ident.get("id"), self.opf.get("unique-identifier"))
        self.assertTrue(md.find(f"{dc}title").text)
        self.assertTrue(md.find(f"{dc}language").text)
        mod = [m for m in md.iter(f"{OPF}meta") if m.get("property") == "dcterms:modified"]
        self.assertEqual([m.text for m in mod], ["2026-12-05T00:00:00Z"])

    def test_manifest_matches_zip(self):
        manifest = {self.full(i.get("href")) for i in self.items.values()}
        in_zip = set(self.zf.namelist()) - {"mimetype", "META-INF/container.xml", self.opf_path}
        self.assertEqual(manifest, in_zip)

    def test_spine(self):
        refs = [r.get("idref") for r in self.opf.iter(f"{OPF}itemref")]
        self.assertTrue(refs)
        for r in refs:
            self.assertIn(r, self.items)
            self.assertEqual(self.items[r].get("media-type"), "application/xhtml+xml")
        self.assertEqual(len(refs), len(set(refs)))

    def test_nav_links_resolve(self):
        navs = [i for i in self.items.values() if "nav" in (i.get("properties") or "").split()]
        self.assertEqual(len(navs), 1)
        nav_path = self.full(navs[0].get("href"))
        nav = ET.fromstring(self.zf.read(nav_path))
        toc = [n for n in nav.iter(f"{XH}nav") if n.get("{http://www.idpf.org/2007/ops}type") == "toc"]
        self.assertEqual(len(toc), 1)
        links = [a.get("href") for a in nav.iter(f"{XH}a")]
        self.assertGreater(len(links), 20)
        for href in links:
            with self.subTest(href):
                path, frag = urldefrag(href)
                target = posixpath.normpath(posixpath.join(posixpath.dirname(nav_path), path))
                self.assertIn(target, self.zf.namelist())
                if frag:
                    doc = ET.fromstring(self.zf.read(target))
                    self.assertIn(frag, {el.get("id") for el in doc.iter()})

    def test_reproducible(self):
        b = bind.bind(os.path.join(self.tmp, "b.epub"))
        with open(self.path, "rb") as f1, open(b, "rb") as f2:
            self.assertEqual(f1.read(), f2.read())

    def test_shipped_epub_is_current(self):
        shipped = os.path.join(HERE, "museum-cookbook.epub")
        if not os.path.exists(shipped):
            self.skipTest("not built yet")
        with open(self.path, "rb") as f1, open(shipped, "rb") as f2:
            self.assertEqual(f1.read(), f2.read(), "run python3 bind.py to rebuild")

    def test_no_soup_no_kale(self):
        soup = ET.fromstring(self.zf.read("OEBPS/soup.xhtml"))
        self.assertTrue(any("DECREE" in (p.text or "") for p in soup.iter(f"{XH}p")))
        self.assertNotIn("<ol>", self.zf.read("OEBPS/soup.xhtml").decode())
        kale = ET.fromstring(self.zf.read("OEBPS/kale.xhtml"))
        self.assertEqual([p.text for p in kale.iter(f"{XH}p")], ["No."])
        for s, r in bind.all_recipes():
            self.assertNotIn("soup", r["id"].replace("no-soup", "").replace("not-soup", ""))

    def test_recipes_complete(self):
        n = 0
        for s, r in bind.all_recipes():
            n += 1
            for k in ("ingredients", "method", "note", "intro", "serves", "time"):
                self.assertTrue(r[k], f"{r['id']} missing {k}")
            if r.get("oven"):
                self.assertIn("gas mark", r["oven"])
        self.assertGreaterEqual(n, 15)

    def test_text_option(self):
        buf = io.StringIO()
        with redirect_stdout(buf):
            self.assertEqual(bind.main(["--text", "pretzel"]), 0)
        out = buf.getvalue()
        self.assertIn("THE SEMICOLON PRETZEL", out)
        self.assertIn("Bloop", out)
        buf = io.StringIO()
        with redirect_stdout(buf):
            bind.main(["--text", "kale"])
        self.assertEqual(buf.getvalue().strip(), "No.")

    def test_epubcheck(self):
        exe = shutil.which("epubcheck")
        if not exe:
            self.skipTest("epubcheck not installed")
        r = subprocess.run([exe, self.path], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)

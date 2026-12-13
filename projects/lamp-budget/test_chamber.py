"""python3 -m unittest discover -s projects/lamp-budget  (offline, standard library only)

The Clerk is examined: the real chamber must be in order, and a chamber broken on purpose (a dangling
fileID, a duplicate GUID, a face out of range, a budget that does not balance...) must be caught.
"""
import ast
import os
import shutil
import struct
import sys
import tempfile
import unittest
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_chamber  # noqa: E402
import check  # noqa: E402
import preview  # noqa: E402
import unity_yaml as uy  # noqa: E402

PROJECT = os.path.join(HERE, "UnityProject")
SCENE = "Assets/Scenes/CouncilChamber.unity"
OBJ = "Assets/Models/CouncilChamber.obj"


def problems(root):
    return check.Project(root).check()


class Broken(unittest.TestCase):
    """Each test copies the chamber somewhere temporary and breaks one thing."""

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="moth-council-")
        self.root = os.path.join(self.tmp, "UnityProject")
        shutil.copytree(PROJECT, self.root)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def edit(self, rel, old, new, count=1):
        path = os.path.join(self.root, rel)
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
        self.assertIn(old, text)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text.replace(old, new, count))

    def assertCaught(self, phrase):
        found = problems(self.root)
        self.assertTrue(any(phrase in p for p in found), f"wanted {phrase!r} in {found}")

    def test_a_dangling_file_id(self):
        gavel = next(d for d in uy.parse(check.read(os.path.join(PROJECT, SCENE))) if d.cls == 4
                     and d.body["m_GameObject"]["fileID"] == str(build_chamber.fid("Moth Council/Gavel", "GameObject")))
        self.edit(SCENE, f"gavel: {{fileID: {gavel.id}}}", "gavel: {fileID: 1234567}")
        self.assertCaught("dangling fileID")

    def test_a_duplicate_guid(self):
        oak = uy.parse_meta(check.read(os.path.join(PROJECT, "Assets/Materials/Oak.mat.meta")))["guid"]
        brass = uy.parse_meta(check.read(os.path.join(PROJECT, "Assets/Materials/Brass.mat.meta")))["guid"]
        self.edit("Assets/Materials/Brass.mat.meta", brass, oak)
        self.assertCaught("has the same GUID as")

    def test_a_face_out_of_range(self):
        with open(os.path.join(self.root, OBJ), "a") as fh:
            fh.write("f 1 2 99999\n")
        self.assertCaught("face index 99999 is out of range")

    def test_a_relative_face_index_before_the_first_vertex(self):
        self.edit(OBJ, "o Floor\n", "o Floor\nf -1 -2 -3\n")
        self.assertCaught("out of range")

    def test_a_budget_that_does_not_balance(self):
        self.edit(SCENE, "glimmers: 48", "glimmers: 49")
        self.assertCaught("the budget does not balance")
        self.assertCaught("do not agree with")

    def test_a_missing_meta(self):
        os.remove(os.path.join(self.root, "Assets/Materials/Ink.mat.meta"))
        self.assertCaught("Ink.mat has no .meta")

    def test_an_orphaned_meta(self):
        os.remove(os.path.join(self.root, "Assets/Materials/Ink.mat"))
        self.assertCaught("orphaned .meta")

    def test_a_guid_nobody_has(self):
        self.edit(SCENE, "guid: " + build_chamber.guid("Assets/Materials/Paper.mat"), "guid: " + "ab" * 16)
        self.assertCaught("which no .meta has")

    def test_a_mesh_the_model_does_not_have(self):
        self.edit(SCENE, "m_Mesh: {fileID: 4300000,", "m_Mesh: {fileID: 4300001,")
        self.assertCaught("which has no such object")

    def test_a_field_the_script_does_not_declare(self):
        self.edit(SCENE, "flutterRadius:", "flutterRadios:")
        self.assertCaught("does not declare")

    def test_a_child_who_names_another_father(self):
        stools = build_chamber.fid("Moth Council/Stools", "Transform")
        lamps = build_chamber.fid("Moth Council/Lamps", "Transform")
        self.edit(SCENE, f"m_Father: {{fileID: {stools}}}", f"m_Father: {{fileID: {lamps}}}")
        self.assertCaught("names someone else as its father")

    def test_a_broken_header(self):
        self.edit(SCENE, "%YAML 1.1", "%YAML 1.2")
        self.assertCaught("%YAML 1.1")

    def test_an_unused_asset(self):
        shutil.copy(os.path.join(self.root, "Assets/Materials/Ink.mat"), os.path.join(self.root, "Assets/Materials/Spare.mat"))
        with open(os.path.join(self.root, "Assets/Materials/Spare.mat.meta"), "w") as fh:
            fh.write(build_chamber.meta("Assets/Materials/Spare.mat", build_chamber.NATIVE))
        self.assertCaught("Spare.mat: its GUID is not used")


class TheRealChamber(unittest.TestCase):
    def test_is_in_order(self):
        self.assertEqual(problems(PROJECT), [])

    def test_is_what_the_builder_writes(self):
        for rel, text in build_chamber.files().items():
            with open(os.path.join(PROJECT, rel), encoding="utf-8", newline="") as fh:
                self.assertEqual(fh.read(), text, f"{rel} is out of date: run python3 build_chamber.py")

    def test_has_the_unity_shape(self):
        self.assertTrue(os.path.exists(os.path.join(PROJECT, "ProjectSettings/ProjectVersion.txt")))
        with open(os.path.join(PROJECT, SCENE)) as fh:
            head = fh.read(200).split("\n")
        self.assertEqual(head[:2], ["%YAML 1.1", "%TAG !u! tag:unity3d.com,2011:"])
        self.assertRegex(head[2], r"^--- !u!\d+ &\d+$")

    def test_the_fifth_lamp_has_no_bulb(self):
        meshes, lights, camera, ambient = preview.Chamber(PROJECT).gather()
        self.assertEqual(sum(1 for l in lights if l[0] == "point"), 4)
        self.assertEqual(sum(1 for l in lights if l[0] == "sun"), 1)
        self.assertIsNotNone(camera)
        self.assertEqual(sum(1 for m in meshes if m[2] == "Lamp"), 5)


class ThePhotograph(unittest.TestCase):
    def test_is_a_good_png_and_always_the_same(self):
        a, b = preview.render(PROJECT, 80, 50), preview.render(PROJECT, 80, 50)
        self.assertEqual(a, b)
        self.assertEqual(a[:8], b"\x89PNG\r\n\x1a\n")
        pos, idat = 8, b""
        while pos < len(a):
            n, = struct.unpack(">I", a[pos:pos + 4])
            kind, data = a[pos + 4:pos + 8], a[pos + 8:pos + 8 + n]
            crc, = struct.unpack(">I", a[pos + 8 + n:pos + 12 + n])
            self.assertEqual(crc, zlib.crc32(kind + data) & 0xFFFFFFFF, kind)
            if kind == b"IHDR":
                self.assertEqual(struct.unpack(">II", data[:8]), (80, 50))
            if kind == b"IDAT":
                idat += data
            pos += 12 + n
        self.assertEqual(len(zlib.decompress(idat)), 50 * (1 + 80 * 3))

    def test_the_museum_copy_is_up_to_date(self):
        with open(os.path.join(HERE, "chamber.png"), "rb") as fh:
            self.assertEqual(fh.read(), preview.render(PROJECT, 640, 400), "run python3 preview.py")


class ZeroDependencies(unittest.TestCase):
    def test_every_import_is_the_standard_library_or_our_own(self):
        ours = {f[:-3] for f in os.listdir(HERE) if f.endswith(".py")}
        for f in sorted(os.listdir(HERE)):
            if not f.endswith(".py"):
                continue
            with open(os.path.join(HERE, f)) as fh:
                tree = ast.parse(fh.read())
            for node in ast.walk(tree):
                names = [a.name for a in node.names] if isinstance(node, ast.Import) else \
                        [node.module] if isinstance(node, ast.ImportFrom) and node.module else []
                for name in names:
                    top = name.split(".")[0]
                    self.assertTrue(top in sys.stdlib_module_names or top in ours, f"{f} imports {name}")

    def test_nothing_reaches_for_the_network(self):
        for f in sorted(os.listdir(HERE)):
            if f.endswith(".py") and f != "test_chamber.py":
                with open(os.path.join(HERE, f)) as fh:
                    text = fh.read()
                for word in ("urllib", "socket", "http.client", "subprocess", "pip install"):
                    self.assertNotIn(word, text, f"{f} mentions {word}")


if __name__ == "__main__":
    unittest.main()

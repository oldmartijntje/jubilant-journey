"""The Great Semicolon Bake-Off, examined: the NBT parser, Bloop's palate, and a real tent on 127.0.0.1.

    python3 -m unittest discover -s projects/bloop-bakeoff

Every tent here opens on 127.0.0.1 with an ephemeral port (0), and every test takes down what it put up.
"""
import gzip
import io
import os
import socket
import struct
import subprocess
import sys
import threading
import unittest
import zlib
from contextlib import redirect_stdout

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bakeoff  # noqa: E402
import make_fixtures  # noqa: E402
import nbt  # noqa: E402
from nbt import Byte, ByteArray, Compound, Double, Float, Int, IntArray, List, Long, LongArray, Short, String  # noqa: E402


def fixture(name):
    with open(os.path.join(HERE, "fixtures", name), "rb") as f:
        return f.read()


class TheParser(unittest.TestCase):
    # Notch's original test.nbt, "hello world", raw: TAG_Compound("hello world") { TAG_String("name") = "Bananrama" }
    HELLO = bytes.fromhex("0a000b68656c6c6f20776f726c640800046e616d650009") + b"Bananrama" + b"\x00"

    def test_notchs_hello_world(self):
        name, root = nbt.read(self.HELLO)
        self.assertEqual(name, "hello world")
        self.assertEqual(root, {"name": "Bananrama"})
        self.assertIsInstance(root["name"], String)
        self.assertEqual(nbt.write(root, "hello world", compress=None), self.HELLO)
        self.assertEqual(nbt.read(gzip.compress(self.HELLO)), (name, root))
        self.assertEqual(nbt.read(zlib.compress(self.HELLO)), (name, root))

    def test_every_tag_round_trips(self):
        root = Compound(
            b=Byte(-128), s=Short(32767), i=Int(-2**31), l=Long(2**63 - 1), f=Float(0.5), d=Double(-1e300),
            ba=ByteArray(b"\x00\xff;"), st=String("semi;colon \x00 \U0001f36a é"), il=IntArray([1, -1, 2**31 - 1]),
            ll=LongArray([2**63 - 1, -2**63]), empty=List(0, []), nested=List(9, [List(1, [Byte(1)]), List(8, [String("x")])]),
            c=Compound(deeper=Compound(deepest=List(10, [Compound(x=Int(1))]))))
        for comp in ("gzip", "zlib", None):
            name, back = nbt.read(nbt.write(root, "Data", compress=comp))
            self.assertEqual(name, "Data")
            self.assertEqual(back, root)
            for k, v in root.items():
                self.assertIs(type(back[k]), type(v), k)

    def test_modified_utf8(self):
        # NUL is C0 80 and a cookie emoji is two surrogates of three bytes each, as Java writes them
        self.assertEqual(nbt.encode_mutf8("a\x00b"), b"a\xc0\x80b")
        self.assertEqual(nbt.encode_mutf8("\U0001f36a"), b"\xed\xa0\xbc\xed\xbd\xaa")
        self.assertEqual(nbt.decode_mutf8(b"\xed\xa0\xbc\xed\xbd\xaa"), "\U0001f36a")

    def test_refuses_what_is_not_nbt(self):
        bad = {
            "empty": b"",
            "scones": fixture("not-a-save.dat"),
            "a root that is not a compound": b"\x01\x00\x00\x05",
            "cut short": self.HELLO[:-4],
            "an unknown tag": b"\x0a\x00\x00\x0d\x00\x00",
            "a negative length": b"\x0a\x00\x00\x07\x00\x01x\xff\xff\xff\xff\x00",
            "a list too long to fit": b"\x0a\x00\x00\x09\x00\x01x\x01\x7f\xff\xff\xff\x00",
            "a list of Ends that is not empty": b"\x0a\x00\x00\x09\x00\x01x\x00\x00\x00\x00\x02\x00",
            "broken gzip": b"\x1f\x8b\x08\x00garbage",
            "a string that is not utf-8": b"\x0a\x00\x02\xff\xfe\x00",
        }
        for why, blob in bad.items():
            with self.assertRaises(nbt.NBTError, msg=why):
                nbt.read(blob)

    def test_refuses_to_recurse_forever(self):
        deep = b"\x0a\x00\x00" + b"\x0a\x00\x00" * 600 + b"\x00" * 601
        with self.assertRaises(nbt.NBTError):
            nbt.read(deep)

    def test_refuses_a_gzip_bomb(self):
        bomb = gzip.compress(b"\x0a\x00\x00" + b"\x00" * (nbt.MAX_SIZE + 10))
        self.assertLess(len(bomb), 100_000)
        with self.assertRaises(nbt.NBTError):
            nbt.read(bomb)

    def test_writer_refuses_a_mixed_list(self):
        with self.assertRaises(nbt.NBTError):
            nbt.write(Compound(x=List(1, [Byte(1), Int(2)])))


class TheFixtures(unittest.TestCase):
    def test_fixtures_are_what_the_script_writes(self):
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertEqual(make_fixtures.main(["--check"]), 0, out.getvalue())

    def test_fixtures_are_small_and_look_like_minecraft(self):
        for n in os.listdir(os.path.join(HERE, "fixtures")):
            self.assertLess(len(fixture(n)), 2048, n)
        self.assertEqual(fixture("flutter-level.dat")[:2], b"\x1f\x8b")          # gzip, like level.dat
        self.assertEqual(fixture("sir-bartholomew-level.dat")[:1], b"\x78")       # zlib
        _, lvl = nbt.read(fixture("flutter-level.dat"))
        self.assertEqual(lvl["Data"]["Version"]["Name"], "1.12.2")
        self.assertIsInstance(lvl["Data"]["Player"]["Inventory"][0]["Count"], Byte)
        _, ply = nbt.read(fixture("dusty-player.dat"))
        self.assertEqual(ply["DataVersion"], 3953)
        self.assertIsInstance(ply["Inventory"][0]["count"], Int)
        self.assertEqual(ply["Inventory"].elem, 10)


class BloopsPalate(unittest.TestCase):
    def taste(self, name, baker="x"):
        return bakeoff.judge(bakeoff.entry(fixture(name), baker))

    def test_old_level_dat(self):
        v = self.taste("flutter-level.dat")
        self.assertEqual(v["bakes"], {"minecraft:cookie": 12, "minecraft:cake": 1, "minecraft:bread": 3})
        self.assertEqual((v["semicolons"], v["crumb"], v["score"], v["left"]), (3, 8.1, 19.1, 0))
        self.assertEqual(v["kind"], "level.dat")

    def test_new_player_dat_looks_inside_shulker_boxes_and_bundles(self):
        v = self.taste("dusty-player.dat", "Dusty")
        self.assertEqual(v["bakes"], {"minecraft:pumpkin_pie": 4, "minecraft:cookie": 16, "minecraft:cake": 1})
        self.assertEqual(v["semicolons"], 6)
        self.assertEqual(v["title"], "Dusty's bake")
        self.assertIn("licks the cookie tin", v["remark"])

    def test_old_shulker_box_and_no_semicolons(self):
        v = self.taste("sir-bartholomew-level.dat")
        self.assertEqual(v["bakes"], {"minecraft:bread": 128, "minecraft:cake": 1})
        self.assertEqual((v["left"], v["clean_plate"]), (1, 0))
        self.assertIn("pointedly", v["remark"])

    def test_nothing_baked_and_never_kale(self):
        v = self.taste("gerald-level.dat")
        self.assertEqual(v["bakes"], {}, "a stack of no bread is air")
        self.assertEqual((v["kale"], v["score"]), (5, 4.0))
        self.assertIn("does not eat kale", v["remark"])
        self.assertIn("nothing baked", bakeoff.card(v))

    def test_marks_are_capped(self):
        many = Compound(Inventory=List(10, [Compound(id=String("minecraft:cookie"), count=Int(1),
                                                     components=Compound(n=String(";" * 99)))]))
        v = bakeoff.judge(bakeoff.entry(nbt.write(many)))
        self.assertEqual((v["semicolon_marks"], v["score"]), (20, 34.0))

    def test_weird_shapes_do_not_crash(self):
        for root in (Compound(), Compound(Data=Int(1)), Compound(Data=Compound(Player=String("p"))),
                     Compound(Inventory=List(8, [String("cake")])), Compound(Inventory=List(10, [Compound(id=Int(3))]))):
            v = bakeoff.judge(bakeoff.entry(nbt.write(root)))
            self.assertEqual(v["bakes"], {})


class TheTent(unittest.TestCase):
    def setUp(self):
        self.tent = bakeoff.Tent(bakeoff.LOOPBACK, 0, quiet=True)
        self.thread = threading.Thread(target=self.tent.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.tent.shutdown()
        self.tent.server_close()
        self.thread.join(5)

    def test_it_is_on_loopback_only(self):
        self.assertEqual(self.tent.server_address[0], "127.0.0.1")
        self.assertNotEqual(self.tent.port, 0)

    def test_a_bake_off(self):
        for fname, baker in bakeoff.DEMO[:4]:
            self.assertIn("verdict", bakeoff.submit("127.0.0.1", self.tent.port, fixture(fname), baker))
        board = bakeoff.scores("127.0.0.1", self.tent.port)
        self.assertEqual([v["baker"] for v in board], ["Dusty", "Flutter", "Sir Bartholomew", "Gerald"])

    def test_scones_and_rudeness(self):
        port = self.tent.port
        self.assertIn("not a Minecraft save", bakeoff.submit("127.0.0.1", port, fixture("not-a-save.dat"), "s")["error"])
        self.assertIn("Say BAKE", bakeoff.talk("127.0.0.1", port, "PLEASE")["error"])
        self.assertIn("small mouth", bakeoff.talk("127.0.0.1", port, f"BAKE {bakeoff.MAX_ENTRY + 1} big")["error"])
        with socket.create_connection(("127.0.0.1", port), timeout=5) as s:   # promises 100 bytes, sends 3, hangs up
            s.sendall(b"BAKE 100 shy\nabc")
            s.shutdown(socket.SHUT_WR)
            self.assertIn(b"half-eaten", s.makefile("rb").readline())
        self.assertEqual(bakeoff.scores("127.0.0.1", port), [])

    def test_the_command_line_stays_home_without_lan(self):
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertEqual(bakeoff.main(["scores", "--host", "192.0.2.1", "--port", str(self.tent.port)]), 2)
            self.assertEqual(bakeoff.main(["submit", os.path.join(HERE, "fixtures", "flutter-level.dat"),
                                           "--name", "Flutter", "--port", str(self.tent.port)]), 0)
            self.assertEqual(bakeoff.main(["scores", "--port", str(self.tent.port)]), 0)
        self.assertIn("unless you add --lan", out.getvalue())
        self.assertIn("19.1/35", out.getvalue())


class TheDemo(unittest.TestCase):
    def test_demo_runs_a_whole_bake_off(self):
        lines = []
        self.assertEqual(bakeoff.demo(out=lines.append), 0)
        text = "\n".join(lines)
        self.assertIn("127.0.0.1", text)
        self.assertIn("1. Dusty", text)
        self.assertIn("does not eat kale", text)
        self.assertIn("not a Minecraft save", text)

    def test_judge_from_the_shell(self):
        r = subprocess.run([sys.executable, os.path.join(HERE, "bakeoff.py"), "judge",
                            os.path.join(HERE, "fixtures", "sir-bartholomew-level.dat")],
                           capture_output=True, text=True, timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("The Royal Loaf", r.stdout)


if __name__ == "__main__":
    unittest.main()

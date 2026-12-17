"""Tests for Pen Pals (stdlib unittest).

    python3 -m unittest discover -s projects/pen-pals-fs

The real-mount tests mount only under projects/pen-pals-fs/work/ (git-ignored),
run the filesystem in a child process, and always unmount: SIGTERM first,
fusermount3 -u and -uz if that fails, and fusermount3's own auto_unmount if
everything else does. They skip if there is no /dev/fuse or fusermount3, or
if this machine (a sandbox, a container) will not let us mount.
"""

import errno
import io
import os
import select
import shutil
import signal
import stat
import struct
import subprocess
import sys
import tempfile
import time
import unittest
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import fuseproto as fp  # noqa: E402
import penpals  # noqa: E402
import postbag  # noqa: E402
from tree import EXPORT_STANDIN, Tree, export  # noqa: E402

WORK = os.path.join(HERE, "work")


def request(opcode, nodeid=1, body=b"", unique=7):
    return fp.IN_HEADER.pack(fp.IN_HEADER.size + len(body), opcode, unique, nodeid, 1000, 1000, 4242, 0, 0) + body


def reply(raw):
    length, error, unique = fp.OUT_HEADER.unpack_from(raw)
    assert length == len(raw), (length, len(raw))
    return error, unique, raw[fp.OUT_HEADER.size:]


def ready_session():
    s = fp.Session(Tree(), uid=1000, gid=1000)
    s.handle(request(fp.INIT, body=fp.INIT_IN.pack(7, 41, 131072, 0) + bytes(48), unique=1))
    return s


class StructLayouts(unittest.TestCase):
    def test_every_struct_is_the_kernels_size(self):
        for name, (st, size) in fp.SIZES.items():
            self.assertEqual(st.size, size, name)
        self.assertEqual(fp.ENTRY_OUT.size + fp.ATTR.size, 128)   # struct fuse_entry_out
        self.assertEqual(fp.ATTR_OUT.size + fp.ATTR.size, 104)    # struct fuse_attr_out
        self.assertEqual(fp.INIT_OUT_COMPAT_22.size, 24)          # FUSE_COMPAT_22_INIT_OUT_SIZE

    def test_dirents_are_padded_to_eight_bytes(self):
        for name in (b"a", b"1234567", b"12345678", b"0-READ-ME-FIRST.txt"):
            d = fp.dirent(5, 3, name, 8)
            self.assertEqual(len(d) % 8, 0)
            self.assertEqual(fp.DIRENT.unpack_from(d), (5, 3, len(name), 8))
            self.assertEqual(d[24:24 + len(name)], name)


class InitHandshake(unittest.TestCase):
    # What a 7.41 kernel sends: header (len 104, FUSE_INIT, unique 2), then
    # fuse_init_in: 7, 41, max_readahead 128 KiB, flags, flags2, unused[11].
    KERNEL_INIT = bytes.fromhex(
        "680000001a000000020000000000000000000000000000000000000000000000"
        "0000000000000000070000002900000000000200fbffff730100000000000000"
        + "00" * 40)
    # What we answer: header (len 80, ok, unique 2), then fuse_init_out at 7.31:
    # 7, 31, 128 KiB, no flags, max_background 0, congestion 0, max_write 4096, time_gran 1, zeros.
    OUR_REPLY = bytes.fromhex(
        "50000000000000000200000000000000070000001f0000000000020000000000"
        "0000000000100000010000000000000000000000000000000000000000000000"
        + "00" * 16)

    def test_canned_init_from_a_new_kernel(self):
        self.assertEqual(len(self.KERNEL_INIT), 104)
        s = fp.Session(Tree(), uid=0, gid=0)
        self.assertEqual(s.handle(self.KERNEL_INIT), self.OUR_REPLY)
        self.assertEqual(s.minor, 31)

    def test_an_older_kernel_gets_its_own_minor_and_size(self):
        s = fp.Session(Tree())
        err, unique, body = reply(s.handle(request(fp.INIT, body=fp.INIT_IN.pack(7, 26, 65536, 0), unique=9)))
        self.assertEqual((err, unique, len(body)), (0, 9, 64))
        self.assertEqual(fp.INIT_OUT.unpack(body)[:3], (7, 26, 65536))
        s = fp.Session(Tree())
        err, _, body = reply(s.handle(request(fp.INIT, body=fp.INIT_IN.pack(7, 19, 65536, 0))))
        self.assertEqual((err, len(body)), (0, 24))
        self.assertEqual(fp.INIT_OUT_COMPAT_22.unpack(body)[:2], (7, 19))

    def test_too_old_and_too_new(self):
        err, _, _ = reply(fp.Session(Tree()).handle(request(fp.INIT, body=fp.INIT_IN.pack(6, 9, 0, 0))))
        self.assertEqual(err, -errno.EPROTO)
        err, _, body = reply(fp.Session(Tree()).handle(request(fp.INIT, body=fp.INIT_IN.pack(8, 0, 0, 0))))
        self.assertEqual((err, struct.unpack("<II", body)), (0, (7, 31)))

    def test_nothing_before_init(self):
        err, _, _ = reply(fp.Session(Tree()).handle(request(fp.GETATTR, body=bytes(16))))
        self.assertEqual(err, -errno.EIO)


class Requests(unittest.TestCase):
    def setUp(self):
        self.s = ready_session()
        self.tree = self.s.tree

    def lookup(self, parent, name):
        err, _, body = reply(self.s.handle(request(fp.LOOKUP, parent, name.encode() + b"\0")))
        if err:
            return err, None
        return 0, fp.ENTRY_OUT.unpack_from(body) + fp.ATTR.unpack_from(body, fp.ENTRY_OUT.size)

    def test_lookup_getattr_open_read(self):
        err, e = self.lookup(1, "6-winter-2026")
        self.assertEqual(err, 0)
        winter = e[0]
        self.assertTrue(stat.S_ISDIR(e[6 + 9]))
        err, e = self.lookup(winter, "18-dear-hoo.txt")
        ino, size, mtime, mode = e[0], e[6 + 1], e[6 + 4], e[6 + 9]
        self.assertEqual(oct(mode), oct(stat.S_IFREG | 0o444))
        self.assertEqual(mtime, int(datetime(2026, 12, 16, 12, 0, tzinfo=timezone.utc).timestamp()))
        err, _, body = reply(self.s.handle(request(fp.GETATTR, ino, bytes(16))))
        self.assertEqual(fp.ATTR.unpack_from(body, fp.ATTR_OUT.size)[1], size)
        err, _, body = reply(self.s.handle(request(fp.OPEN, ino, fp.OPEN_IN.pack(os.O_RDONLY, 0))))
        self.assertEqual(err, 0)
        fh = fp.OPEN_OUT.unpack(body)[0]
        got = b""
        while True:   # in little bites, the way a small read buffer would
            err, _, chunk = reply(self.s.handle(request(fp.READ, ino, fp.READ_IN.pack(fh, len(got), 10, 0, 0, 0, 0))))
            if not chunk:
                break
            got += chunk
        self.assertEqual(len(got), size)
        self.assertTrue(got.startswith(b"Dear Hoo,"))
        self.assertEqual(reply(self.s.handle(request(fp.RELEASE, ino, bytes(24))))[0], 0)
        self.assertEqual(self.lookup(winter, "19-nobody.txt")[0], -errno.ENOENT)

    def test_readdir_in_pages(self):
        root = self.tree.root
        names, offset = [], 0
        while True:
            err, _, body = reply(self.s.handle(request(fp.READDIR, 1, fp.READ_IN.pack(0, offset, 80, 0, 0, 0, 0))))
            if not body:
                break
            pos = 0
            while pos < len(body):
                ino, off, namelen, dtype = fp.DIRENT.unpack_from(body, pos)
                names.append(body[pos + 24:pos + 24 + namelen].decode())
                pos += (24 + namelen + 7) // 8 * 8
                offset = off
        self.assertEqual(names, [".", ".."] + list(root.children))

    def test_the_unsent_letter_will_not_open_and_says_sorry(self):
        said = []
        self.s.log = said.append
        _, e = self.lookup(1, "unsent")
        _, e = self.lookup(e[0], "the-one-about-the-fog.txt")
        self.assertEqual((e[6 + 1], stat.S_IMODE(e[6 + 9])), (4811, 0))
        err, _, _ = reply(self.s.handle(request(fp.OPEN, e[0], fp.OPEN_IN.pack(os.O_RDONLY, 0))))
        self.assertEqual(err, -errno.EACCES)
        self.assertIn("sorry", said[0])
        self.assertEqual(self.s.apologies, 1)

    def test_writes_are_refused_politely(self):
        said = []
        self.s.log = said.append
        for op in (fp.WRITE, fp.MKDIR, fp.UNLINK, fp.CREATE, fp.SETATTR, fp.RENAME):
            self.assertEqual(reply(self.s.handle(request(op, 2, bytes(64))))[0], -errno.EROFS, op)
        err, _, _ = reply(self.s.handle(request(fp.OPEN, self.tree.by_path("0-READ-ME-FIRST.txt").ino, fp.OPEN_IN.pack(os.O_WRONLY, 0))))
        self.assertEqual(err, -errno.EROFS)
        self.assertTrue(all("sorry" in s for s in said))

    def test_forgets_get_no_answer_and_strangers_get_enosys(self):
        self.assertIsNone(self.s.handle(request(fp.FORGET, 3, fp.FORGET_IN.pack(1))))
        self.assertIsNone(self.s.handle(request(fp.BATCH_FORGET, 0, struct.pack("<IIQQ", 1, 0, 3, 1))))
        self.assertIsNone(self.s.handle(request(fp.INTERRUPT, 0, bytes(8))))
        self.assertEqual(reply(self.s.handle(request(fp.GETXATTR, 3, bytes(8) + b"user.x\0")))[0], -errno.ENOSYS)

    def test_statfs(self):
        err, _, body = reply(self.s.handle(request(fp.STATFS, 1)))
        self.assertEqual((err, len(body)), (0, 80))
        self.assertEqual(fp.KSTATFS.unpack(body)[3], len(self.tree.nodes))


class TheCorrespondence(unittest.TestCase):
    def test_ascii_and_short_lines(self):
        for item in postbag.ITEMS:
            if item.readable:
                item.text.encode("ascii")
                for line in item.text.splitlines():
                    self.assertLessEqual(len(line), 72, (item.path, line))

    def test_the_sizes_tell_the_story(self):
        shy, agnes = postbag.letters(postbag.SHY), postbag.letters(postbag.AGNES)
        self.assertEqual((len(shy), len(agnes)), (9, 9))
        honked = shy[-1]
        self.assertEqual(honked.path, "6-winter-2026/17-i-honked.txt")
        before = shy[:-1]
        # Short shy notes, long bold replies...
        self.assertLess(max(s.size for s in before), min(a.size for a in agnes[:-1]))
        self.assertTrue(all(s.size < 800 for s in before))
        self.assertTrue(all(a.size > 1300 for a in agnes[:-1]))
        # ...until the honk: longer than anything Agnes ever wrote...
        self.assertGreater(honked.size, max(a.size for a in agnes))
        # ...and Agnes's answer, the shortest letter of all.
        everything = postbag.letters()
        self.assertEqual(min(everything, key=lambda i: i.size).path, "6-winter-2026/18-dear-hoo.txt")
        # The unsent one is the longest of all, and nobody has it, not even the source.
        unsent = next(i for i in postbag.ITEMS if not i.readable)
        self.assertGreater(unsent.size, max(i.size for i in everything))
        self.assertIsNone(unsent.text)

    def test_dates_alternate_and_live_in_their_season(self):
        everything = postbag.letters()
        self.assertEqual([i.who for i in everything], [postbag.SHY, postbag.AGNES] * 9)
        self.assertEqual(everything[0].postmark, "2025-10-14 05:52")
        self.assertEqual(everything[-1].postmark, "2026-12-16 12:00")
        seasons = {"autumn": (9, 10, 11), "winter": (12, 1, 2), "spring": (3, 4, 5), "summer": (6, 7, 8)}
        for item in everything:
            month = int(item.postmark[5:7])
            season = item.path.split("/")[0].split("-")[1]
            self.assertIn(month, seasons[season], item.path)
            folder = item.path.split("/")[0]
            self.assertTrue(item.postmark[:4] in folder or folder.endswith("-" + item.postmark[2:4]), item.path)
        # The shy one posts at dawn, after its shift; Agnes at noon, sharp.
        self.assertTrue(all(i.postmark.endswith("12:00") for i in postbag.letters(postbag.AGNES)))
        self.assertTrue(all(i.postmark[11:13] in ("04", "05", "06") for i in postbag.letters(postbag.SHY)))
        unsent = next(i for i in postbag.ITEMS if not i.readable)
        self.assertLess(unsent.postmark, "2026-12-10")   # written the evening before the honk

    def test_apologies(self):
        shy = postbag.letters(postbag.SHY)
        self.assertTrue(all("sorry" in s.text.lower() for s in shy[:-1]))
        self.assertIn("Sorry about all the capitals.", postbag.letters(postbag.AGNES)[-1].text)
        readme = next(i for i in postbag.ITEMS if i.path == "0-READ-ME-FIRST.txt")
        self.assertIn("Sorry.", readme.text)
        self.assertEqual(EXPORT_STANDIN, b"sorry.\n")

    def test_agnes_counted_right(self):
        first = postbag.letters()[0].text
        lines = [line for line in first.splitlines() if line.strip()]
        self.assertEqual(len(lines), 8)
        self.assertEqual(first.lower().count("sorry"), 2)
        self.assertIn("sorry twice in a letter of eight lines", postbag.letters()[1].text)

    def test_directory_dates_are_their_newest_letter(self):
        t = Tree()
        for n in t.walk():
            if n.is_dir:
                self.assertEqual(n.mtime, max(c.mtime for c in t.walk(n) if not c.is_dir), n.path)


class Export(unittest.TestCase):
    def test_export_matches_the_tree_with_postmarks(self):
        with tempfile.TemporaryDirectory() as d:
            written = export(d)
            self.assertEqual(len(written), len(postbag.ITEMS))
            for item in postbag.ITEMS:
                p = os.path.join(d, *item.path.split("/"))
                with open(p, "rb") as f:
                    self.assertEqual(f.read(), item.data if item.readable else EXPORT_STANDIN)
                self.assertEqual(int(os.stat(p).st_mtime), item.mtime, item.path)
            self.assertEqual(int(os.stat(os.path.join(d, "6-winter-2026")).st_mtime),
                             postbag.letters()[-1].mtime)
            export(d)   # again, over the top: fine

    def test_the_committed_letters_folder_is_what_export_writes(self):
        committed = os.path.join(HERE, "letters")
        names = sorted(os.path.relpath(os.path.join(dp, f), committed).replace(os.sep, "/")
                       for dp, _, fs in os.walk(committed) for f in fs)
        self.assertEqual(names, sorted(i.path for i in postbag.ITEMS))
        for item in postbag.ITEMS:
            with open(os.path.join(committed, *item.path.split("/")), "rb") as f:
                self.assertEqual(f.read(), item.data if item.readable else EXPORT_STANDIN, item.path)

    def test_read_reads_it_aloud(self):
        with tempfile.TemporaryDirectory() as d:
            export(d)
            out = io.StringIO()
            penpals.read(d, out)
        text = out.getvalue()
        self.assertIn("Tue 14 Oct 2025 05:52", text)
        self.assertLess(text.index("01-dear-lighthouse.txt, postmarked"), text.index("18-dear-hoo.txt, postmarked"))
        self.assertIn("I honked.", text)
        self.assertTrue(text.rstrip().endswith("(so far) -----"))


def fuse_available():
    return os.path.exists("/dev/fuse") and os.access("/dev/fuse", os.R_OK | os.W_OK) and os.access(fp.FUSERMOUNT, os.X_OK)


@unittest.skipUnless(fuse_available(), "no /dev/fuse or fusermount3 here")
class RealMount(unittest.TestCase):
    def setUp(self):
        os.makedirs(WORK, exist_ok=True)
        self.mnt = tempfile.mkdtemp(prefix="test-mnt-", dir=WORK)
        self.addCleanup(self._tidy)
        self.proc = subprocess.Popen([sys.executable, os.path.join(HERE, "penpals.py"), "--mount", self.mnt],
                                     stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        ready, _, _ = select.select([self.proc.stdout], [], [], 15)
        line = self.proc.stdout.readline().decode() if ready else ""
        if not line.startswith("mounted at"):
            self._stop()
            err = self.proc.stderr.read().decode(errors="replace").strip()
            self.skipTest(f"this machine will not let us mount: {err or 'no answer'}")
        self.assertTrue(fp.is_mounted(self.mnt))

    def _stop(self, sig=signal.SIGTERM):
        if self.proc.poll() is None:
            self.proc.send_signal(sig)
            try:
                self.proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait()

    def _tidy(self):
        self._stop()
        for pipe in (self.proc.stdout, self.proc.stderr):
            pipe.close()
        fp.unmount(self.mnt)
        deadline = time.time() + 5
        while fp.is_mounted(self.mnt) and time.time() < deadline:
            time.sleep(0.1)
        if not fp.is_mounted(self.mnt):
            shutil.rmtree(self.mnt, ignore_errors=True)
        assert not fp.is_mounted(self.mnt), f"STALE MOUNT at {self.mnt}: fusermount3 -uz it"

    def assert_unmounted_and_empty(self):
        deadline = time.time() + 5
        while fp.is_mounted(self.mnt) and time.time() < deadline:
            time.sleep(0.1)
        self.assertFalse(fp.is_mounted(self.mnt))
        self.assertEqual(os.listdir(self.mnt), [])

    def test_list_read_stat_refuse_and_unmount(self):
        m = self.mnt
        self.assertEqual(sorted(os.listdir(m)), sorted({i.path.split("/")[0] for i in postbag.ITEMS}))
        for item in postbag.ITEMS:
            p = os.path.join(m, *item.path.split("/"))
            st = os.stat(p)
            self.assertEqual((st.st_size, int(st.st_mtime)), (item.size, item.mtime), item.path)
            if item.readable:
                with open(p, "rb") as f:
                    self.assertEqual(f.read(), item.data)
                self.assertEqual(stat.S_IMODE(st.st_mode), 0o444)
        st = os.stat(os.path.join(m, "6-winter-2026"))
        self.assertTrue(stat.S_ISDIR(st.st_mode))
        self.assertEqual(int(st.st_mtime), postbag.letters()[-1].mtime)
        with self.assertRaises(PermissionError):
            open(os.path.join(m, "unsent", "the-one-about-the-fog.txt"), "rb")
        for attempt in (lambda: open(os.path.join(m, "graffiti.txt"), "w"),
                        lambda: open(os.path.join(m, "0-READ-ME-FIRST.txt"), "a"),
                        lambda: os.mkdir(os.path.join(m, "a-new-season")),
                        lambda: os.remove(os.path.join(m, "6-winter-2026", "18-dear-hoo.txt"))):
            with self.assertRaises(OSError) as cm:
                attempt()
            self.assertEqual(cm.exception.errno, errno.EROFS)
        with self.assertRaises(FileNotFoundError):
            os.stat(os.path.join(m, "1-autumn-2025", "99-a-reply-from-the-porch-light.txt"))
        self.assertEqual(os.statvfs(m).f_files, len(Tree().nodes))
        out = io.StringIO()
        penpals.read(m, out)
        self.assertIn("(It will not open. The filesystem says: Permission denied. The lighthouse says: sorry.)",
                      out.getvalue())
        self._stop()
        self.assertEqual(self.proc.returncode, 0)
        err = self.proc.stderr.read().decode()
        self.assertIn("sorry: unsent/the-one-about-the-fog.txt is not ready to be read", err)
        self.assertIn("unmounted", err)
        self.assert_unmounted_and_empty()

    def test_even_sigkill_leaves_no_stale_mount(self):
        self.assertEqual(len(os.listdir(self.mnt)), 10)
        self._stop(signal.SIGKILL)        # no finally, no cleanup: fusermount3's auto_unmount does it
        self.assert_unmounted_and_empty()

    def test_mounting_only_inside_the_museum_and_never_twice(self):
        outside = os.path.dirname(fp.REPO)
        with self.assertRaises(fp.MountError):
            fp.Mount(outside).__enter__()      # refused before anything is touched
        with self.assertRaises(fp.MountError):
            fp.Mount(fp.REPO).__enter__()
        with self.assertRaises(fp.MountError):
            fp.Mount(self.mnt).__enter__()     # already mounted


if __name__ == "__main__":
    unittest.main()

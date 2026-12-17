"""The FUSE kernel protocol, spoken by hand, in the Python standard library.

No libfuse, no fusepy: this is what libfuse does for an unprivileged mount,
written out.

  1. Make a socketpair and run `fusermount3 -o ... <mountpoint>` with
     _FUSE_COMMFD set to one end. fusermount3 (setuid root) opens /dev/fuse,
     does the mount(2), and posts the open /dev/fuse file descriptor back to
     us over the socket (SCM_RIGHTS).
  2. Read requests from that descriptor: each one a fuse_in_header and its
     argument struct. Write one reply per request: a fuse_out_header and,
     if all went well, the reply struct.
  3. FUSE_INIT comes first: the kernel says which protocol version it
     speaks, we answer with ours (7.31) and the size of struct that version
     had.

The layouts below are the kernel's own (include/uapi/linux/fuse.h),
little-endian, as the kernel and this machine agree on.

We ask fusermount3 for auto_unmount: it stays behind, watching the socket,
and if this process dies (even of SIGKILL) it unmounts for us. So nothing
can leave a stale mount behind.
"""

import errno
import os
import shutil
import socket
import stat
import struct
import subprocess
import sys

FUSE_KERNEL_VERSION = 7
OUR_MINOR = 31                 # agreed with any kernel that speaks 7.31 or newer
FUSE_ROOT_ID = 1
TIMEOUT = 1                    # seconds the kernel may cache entries and attributes

# --- opcodes ---------------------------------------------------------------
LOOKUP, FORGET, GETATTR, SETATTR, READLINK, SYMLINK = 1, 2, 3, 4, 5, 6
MKNOD, MKDIR, UNLINK, RMDIR, RENAME, LINK = 8, 9, 10, 11, 12, 13
OPEN, READ, WRITE, STATFS, RELEASE, FSYNC = 14, 15, 16, 17, 18, 20
SETXATTR, GETXATTR, LISTXATTR, REMOVEXATTR, FLUSH = 21, 22, 23, 24, 25
INIT, OPENDIR, READDIR, RELEASEDIR, FSYNCDIR = 26, 27, 28, 29, 30
ACCESS, CREATE, INTERRUPT, DESTROY = 34, 35, 36, 38
BATCH_FORGET, FALLOCATE, READDIRPLUS, RENAME2 = 42, 43, 44, 45
COPY_FILE_RANGE = 47

# Requests that would change something. It is somebody's post: EROFS.
WRITES = frozenset({SETATTR, SYMLINK, MKNOD, MKDIR, UNLINK, RMDIR, RENAME, LINK, WRITE,
                    SETXATTR, REMOVEXATTR, CREATE, FALLOCATE, RENAME2, COPY_FILE_RANGE})
NO_REPLY = frozenset({FORGET, BATCH_FORGET, INTERRUPT})

# --- struct layouts --------------------------------------------------------
IN_HEADER = struct.Struct("<IIQQIIIHH")      # len opcode unique nodeid uid gid pid total_extlen padding: 40
OUT_HEADER = struct.Struct("<IiQ")           # len error unique: 16
INIT_IN = struct.Struct("<IIII")             # major minor max_readahead flags (newer kernels send more: ignored)
INIT_OUT = struct.Struct("<IIIIHHIIHH8I")    # 7.23-7.35: ... max_write time_gran max_pages map_alignment unused[8]: 64
INIT_OUT_COMPAT_22 = struct.Struct("<IIIIHHI")  # before 7.23: up to max_write: 24
ATTR = struct.Struct("<QQQQQQIIIIIIIIII")    # ino size blocks atime mtime ctime *nsec mode nlink uid gid rdev blksize flags: 88
ENTRY_OUT = struct.Struct("<QQQQII")         # nodeid generation entry_valid attr_valid *nsec, then ATTR: 40 + 88
ATTR_OUT = struct.Struct("<QII")             # attr_valid attr_valid_nsec dummy, then ATTR: 16 + 88
GETATTR_IN = struct.Struct("<IIQ")           # getattr_flags dummy fh: 16
OPEN_IN = struct.Struct("<II")               # flags open_flags: 8
OPEN_OUT = struct.Struct("<QII")             # fh open_flags padding: 16
READ_IN = struct.Struct("<QQIIQII")          # fh offset size read_flags lock_owner flags padding: 40
RELEASE_IN = struct.Struct("<QIIQ")          # fh flags release_flags lock_owner: 24
FORGET_IN = struct.Struct("<Q")              # nlookup: 8
KSTATFS = struct.Struct("<QQQQQIIII6I")      # blocks bfree bavail files ffree bsize namelen frsize padding spare[6]: 80
DIRENT = struct.Struct("<QQII")              # ino off namelen type, then the name, padded to 8: 24 + name

SIZES = {"fuse_in_header": (IN_HEADER, 40), "fuse_out_header": (OUT_HEADER, 16),
         "fuse_init_out": (INIT_OUT, 64), "fuse_attr": (ATTR, 88),
         "fuse_entry_out": (ENTRY_OUT, 128 - 88), "fuse_attr_out": (ATTR_OUT, 104 - 88),
         "fuse_getattr_in": (GETATTR_IN, 16), "fuse_open_in": (OPEN_IN, 8),
         "fuse_open_out": (OPEN_OUT, 16), "fuse_read_in": (READ_IN, 40),
         "fuse_release_in": (RELEASE_IN, 24), "fuse_forget_in": (FORGET_IN, 8),
         "fuse_kstatfs": (KSTATFS, 80), "fuse_dirent": (DIRENT, 24)}

# A read buffer big enough for any request: the kernel refuses anything under
# max(8 KiB, header + write_in + max_write).
MAX_WRITE = 4096
BUFSIZE = 1 << 17


def dirent(ino, off, name, dtype):
    raw = DIRENT.pack(ino, off, len(name), dtype) + name
    return raw + b"\0" * (-len(raw) % 8)


class Sorry(Exception):
    """An errno, with an apology for the log."""
    def __init__(self, err, apology=""):
        super().__init__(err, apology)
        self.errno = err
        self.apology = apology


class Session:
    """Answers requests for one read-only tree (see tree.py). Pure: bytes in, bytes out."""

    def __init__(self, tree, uid=None, gid=None, log=None):
        self.tree = tree
        self.uid = os.getuid() if uid is None else uid
        self.gid = os.getgid() if gid is None else gid
        self.log = log or (lambda msg: None)
        self.minor = None          # agreed at INIT
        self.destroyed = False
        self.apologies = 0

    # --- the envelope ---------------------------------------------------
    def handle(self, request):
        """One request from /dev/fuse -> the reply to write back (None: no reply wanted)."""
        length, opcode, unique, nodeid, uid, gid, pid, extlen, _ = IN_HEADER.unpack_from(request)
        body = request[IN_HEADER.size:length]
        if opcode in NO_REPLY:
            return None
        try:
            if opcode == INIT:
                out = self.init(body)
            elif self.minor is None:
                raise Sorry(errno.EIO, "a request before INIT")
            elif opcode in WRITES:
                raise Sorry(errno.EROFS, "sorry: this is somebody's post, it cannot be written on")
            else:
                op = {LOOKUP: self.lookup, GETATTR: self.getattr, OPENDIR: self.opendir,
                      READDIR: self.readdir, RELEASEDIR: self.release, OPEN: self.open,
                      READ: self.read, RELEASE: self.release, STATFS: self.statfs,
                      DESTROY: self.destroy}.get(opcode)
                if op is None:
                    raise Sorry(errno.ENOSYS)
                out = op(nodeid, body)
        except Sorry as s:
            if s.apology:
                self.apologies += 1
                self.log(s.apology)
            return OUT_HEADER.pack(OUT_HEADER.size, -s.errno, unique)
        return OUT_HEADER.pack(OUT_HEADER.size + len(out), 0, unique) + out

    # --- the handshake ----------------------------------------------------
    def init(self, body):
        major, minor, max_readahead, flags = INIT_IN.unpack_from(body)
        if major < FUSE_KERNEL_VERSION:
            raise Sorry(errno.EPROTO, f"sorry: kernel speaks FUSE {major}.{minor}, much too old")
        if major > FUSE_KERNEL_VERSION:
            # The kernel will ask again in our major version: tell it which one.
            return INIT_COMPAT(FUSE_KERNEL_VERSION, OUR_MINOR)
        self.minor = min(minor, OUR_MINOR)
        if self.minor < 23:
            return INIT_OUT_COMPAT_22.pack(FUSE_KERNEL_VERSION, self.minor, max_readahead, 0,
                                           0, 0, MAX_WRITE)
        return INIT_OUT.pack(FUSE_KERNEL_VERSION, self.minor, max_readahead, 0,
                             0, 0, MAX_WRITE, 1, 0, 0, *([0] * 8))

    # --- looking things up ------------------------------------------------
    def node(self, nodeid):
        n = self.tree.nodes.get(nodeid)
        if n is None:
            raise Sorry(errno.ENOENT)
        return n

    def attr(self, n):
        mode = (stat.S_IFDIR if n.is_dir else stat.S_IFREG) | n.mode
        nlink = 2 + sum(1 for c in n.children.values() if c.is_dir) if n.is_dir else 1
        return ATTR.pack(n.ino, n.size, (n.size + 511) // 512, n.mtime, n.mtime, n.mtime,
                         0, 0, 0, mode, nlink, self.uid, self.gid, 0, 4096, 0)

    def lookup(self, nodeid, body):
        parent = self.node(nodeid)
        name = body.split(b"\0", 1)[0].decode("utf-8", "surrogateescape")
        child = parent.children.get(name) if parent.is_dir else None
        if child is None:
            raise Sorry(errno.ENOENT)
        return ENTRY_OUT.pack(child.ino, 0, TIMEOUT, TIMEOUT, 0, 0) + self.attr(child)

    def getattr(self, nodeid, body):
        return ATTR_OUT.pack(TIMEOUT, 0, 0) + self.attr(self.node(nodeid))

    def statfs(self, nodeid, body):
        files = len(self.tree.nodes)
        blocks = sum((n.size + 511) // 512 for n in self.tree.nodes.values())
        return KSTATFS.pack(blocks, 0, 0, files, 0, 512, 255, 512, 0, *([0] * 6))

    # --- directories ------------------------------------------------------
    def opendir(self, nodeid, body):
        if not self.node(nodeid).is_dir:
            raise Sorry(errno.ENOTDIR)
        return OPEN_OUT.pack(0, 0, 0)

    def readdir(self, nodeid, body):
        n = self.node(nodeid)
        fh, offset, size, *_ = READ_IN.unpack_from(body)
        parent = self.tree.nodes[n.parent] if n.parent else n
        entries = [(n.ino, b".", 4), (parent.ino, b"..", 4)]
        entries += [(c.ino, c.name.encode(), 4 if c.is_dir else 8) for c in n.children.values()]
        out = b""
        for i, (ino, name, dtype) in enumerate(entries[offset:], start=offset + 1):
            d = dirent(ino, i, name, dtype)    # off: where to carry on from, next time
            if len(out) + len(d) > size:
                break
            out += d
        return out

    def release(self, nodeid, body):
        return b""

    # --- files ------------------------------------------------------------
    def open(self, nodeid, body):
        n = self.node(nodeid)
        flags, _ = OPEN_IN.unpack_from(body)
        if n.is_dir:
            raise Sorry(errno.EISDIR)
        if flags & os.O_ACCMODE != os.O_RDONLY or flags & (os.O_TRUNC | os.O_CREAT):
            raise Sorry(errno.EROFS, "sorry: this is somebody's post, it cannot be written on")
        if not n.readable:
            raise Sorry(errno.EACCES, f"sorry: {n.path} is not ready to be read")
        return OPEN_OUT.pack(n.ino, 0, 0)

    def read(self, nodeid, body):
        n = self.node(nodeid)
        fh, offset, size, *_ = READ_IN.unpack_from(body)
        if not n.readable:
            raise Sorry(errno.EACCES, f"sorry: {n.path} is not ready to be read")
        return n.data[offset:offset + size]

    def destroy(self, nodeid, body):
        self.destroyed = True
        return b""


def INIT_COMPAT(major, minor):
    """The reply to a kernel from the future: just our version, so it can ask again."""
    return struct.pack("<II", major, minor)


# ---------------------------------------------------------------------------
# Mounting (only ever inside the repo), serving, and always unmounting.
# ---------------------------------------------------------------------------

REPO = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
FUSERMOUNT = shutil.which("fusermount3") or "/usr/bin/fusermount3"


class MountError(Exception):
    pass


def inside_repo(path):
    real = os.path.realpath(path)
    return real != REPO and real.startswith(REPO + os.sep)


def _unescape(field):
    # /proc/mounts writes spaces, tabs, newlines and backslashes as octal escapes.
    return field.replace("\\040", " ").replace("\\011", "\t").replace("\\012", "\n").replace("\\134", "\\")


def is_mounted(path):
    """Is there a mount at path? Read from /proc/mounts, never by stat()ing it
    (a stat on our own mount, from the thread that should answer it, would wait forever)."""
    real = os.path.realpath(path)
    try:
        with open("/proc/mounts", encoding="utf-8", errors="replace") as f:
            return any(_unescape(line.split()[1]) == real for line in f if len(line.split()) > 2)
    except OSError:
        return False


def unmount(path):
    """fusermount3 -u, then -uz as a last resort. True if nothing is mounted there afterwards."""
    for flags in ("-u", "-uz"):
        if not is_mounted(path):
            return True
        subprocess.run([FUSERMOUNT, flags, "--", os.path.realpath(path)],
                       stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                       timeout=10, check=False)
    return not is_mounted(path)


class Mount:
    """A FUSE mount of our own, at a mountpoint inside the repo. Use it as a context manager."""

    def __init__(self, mountpoint, fsname="pen-pals", subtype="pen-pals"):
        self.mountpoint = os.path.realpath(mountpoint)
        self.options = f"ro,nosuid,nodev,fsname={fsname},subtype={subtype},auto_unmount"
        self.fd = None
        self.sock = None
        self.helper = None

    def __enter__(self):
        mp = self.mountpoint
        if not inside_repo(mp):
            raise MountError(f"sorry: I only mount inside the museum ({REPO}), not at {mp}")
        if not os.path.isdir(mp):
            raise MountError(f"sorry: {mp} is not a directory")
        if is_mounted(mp):
            raise MountError(f"sorry: something is already mounted at {mp}")
        if os.listdir(mp):
            raise MountError(f"sorry: {mp} is not empty, and I will not cover anything up")
        if not os.path.exists("/dev/fuse"):
            raise MountError("sorry: there is no /dev/fuse here")
        if not os.access(FUSERMOUNT, os.X_OK):
            raise MountError("sorry: there is no fusermount3 here")
        ours, theirs = socket.socketpair(socket.AF_UNIX, socket.SOCK_STREAM)
        try:
            self.helper = subprocess.Popen(
                [FUSERMOUNT, "-o", self.options, "--", mp],
                env=dict(os.environ, _FUSE_COMMFD=str(theirs.fileno())),
                pass_fds=(theirs.fileno(),), stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        except OSError as e:
            ours.close()
            raise MountError(f"sorry: could not run fusermount3: {e}") from e
        finally:
            theirs.close()
        self.sock = ours
        try:
            msg, fds, _flags, _addr = socket.recv_fds(ours, 1, 1)
        except OSError:
            fds = []
        if not fds:
            err = b""
            try:
                err = self.helper.communicate(timeout=10)[1] or b""
            except subprocess.TimeoutExpired:
                self.helper.kill()
            self.close()
            raise MountError("sorry: fusermount3 could not mount: "
                             + (err.decode(errors="replace").strip() or "it did not say why"))
        self.fd = fds[0]
        for extra in fds[1:]:
            os.close(extra)
        return self

    def serve(self, session):
        """Answer requests until the filesystem is unmounted (or a signal says stop)."""
        while not session.destroyed:
            try:
                request = os.read(self.fd, BUFSIZE)
            except OSError as e:
                if e.errno == errno.ENODEV:      # unmounted: the conversation is over
                    return
                if e.errno in (errno.EINTR, errno.EAGAIN, errno.ENOENT):
                    continue
                raise
            if not request:
                return
            reply = session.handle(request)
            if reply is not None:
                try:
                    os.write(self.fd, reply)
                except OSError as e:
                    if e.errno != errno.ENOENT:  # ENOENT: the request was interrupted; fine
                        raise

    def close(self):
        """Close /dev/fuse first (so the unmount cannot wait on us), then unmount, then let the helper go."""
        if self.fd is not None:
            os.close(self.fd)
            self.fd = None
        ok = unmount(self.mountpoint)
        if self.sock is not None:
            self.sock.close()          # auto_unmount's helper sees EOF, unmounts if needed, and leaves
            self.sock = None
        if self.helper is not None:
            try:
                self.helper.wait(timeout=10)
            except subprocess.TimeoutExpired:
                self.helper.kill()
                self.helper.wait()
            if self.helper.stderr:
                self.helper.stderr.close()
            self.helper = None
        if not ok:
            ok = unmount(self.mountpoint)
        if not ok:
            print(f"pen-pals: sorry, {self.mountpoint} is still mounted: run fusermount3 -uz {self.mountpoint}",
                  file=sys.stderr)
        return ok

    def __exit__(self, *exc):
        self.close()
        return False

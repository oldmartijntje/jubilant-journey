"""The postbag as a tree of inodes: what the filesystem serves and what --export writes."""

import os
from dataclasses import dataclass, field

import postbag

ROOT = 1                      # FUSE_ROOT_ID
EXPORT_STANDIN = b"sorry.\n"  # what an ordinary file can hold of a letter that will not open


@dataclass
class Node:
    ino: int
    name: str
    parent: int               # 0 for the root
    path: str
    is_dir: bool
    mode: int = 0o444
    mtime: int = 0
    data: bytes = b""
    readable: bool = True
    claimed_size: int = 0
    children: dict = field(default_factory=dict)

    @property
    def size(self):
        if self.is_dir:
            return 4096
        return len(self.data) if self.readable else self.claimed_size


class Tree:
    def __init__(self, items=postbag.ITEMS):
        self.nodes = {}
        self.root = self._add("", ROOT - 1, "", True)
        self.root.mode = 0o555
        for item in sorted(items, key=lambda i: i.path):
            parent = self.root
            parts = item.path.split("/")
            for i, part in enumerate(parts[:-1]):
                if part not in parent.children:
                    d = self._add(part, parent.ino, "/".join(parts[:i + 1]), True)
                    d.mode = 0o555
                    parent.children[part] = d
                parent = parent.children[part]
            f = self._add(parts[-1], parent.ino, item.path, False)
            f.mtime, f.data, f.readable = item.mtime, item.data, item.readable
            f.claimed_size = item.claimed_size
            f.mode = 0o444 if item.readable else 0o000
            parent.children[parts[-1]] = f
        self._date_dirs(self.root)

    def _add(self, name, parent, path, is_dir):
        n = Node(len(self.nodes) + 1, name, parent, path, is_dir)
        self.nodes[n.ino] = n
        return n

    def _date_dirs(self, n):
        # A folder's postmark is that of the newest thing in it.
        if n.is_dir:
            n.mtime = max((self._date_dirs(c) for c in n.children.values()), default=0)
        return n.mtime

    def walk(self, n=None):
        n = n or self.root
        yield n
        for c in n.children.values():
            yield from self.walk(c)

    def by_path(self, path):
        n = self.root
        for part in filter(None, path.split("/")):
            n = n.children[part]
        return n


def export(dest, tree=None):
    """Write the tree as ordinary files under dest, with the postmarks as mtimes.

    The letter that will not open becomes a file holding only an apology, since
    an ordinary file cannot refuse to be read the way the filesystem does.
    Returns the paths written. Overwrites earlier exports; deletes nothing.
    """
    tree = tree or Tree()
    written = []
    os.makedirs(dest, exist_ok=True)
    for n in tree.walk():
        target = os.path.join(dest, *n.path.split("/")) if n.path else dest
        if n.is_dir:
            os.makedirs(target, exist_ok=True)
            continue
        with open(target, "wb") as f:
            f.write(n.data if n.readable else EXPORT_STANDIN)
        os.utime(target, (n.mtime, n.mtime))
        written.append(target)
    # Folders last, deepest first: writing a file inside one changes its mtime.
    for n in sorted((n for n in tree.walk() if n.is_dir), key=lambda n: -n.path.count("/") - bool(n.path)):
        target = os.path.join(dest, *n.path.split("/")) if n.path else dest
        os.utime(target, (n.mtime, n.mtime))
    return written

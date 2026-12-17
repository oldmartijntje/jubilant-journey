#!/usr/bin/env python3
"""Pen Pals: a lighthouse's correspondence, as a filesystem.

    python3 projects/pen-pals-fs/penpals.py --mount            # mount at projects/pen-pals-fs/mnt (Ctrl-C to unmount)
    python3 projects/pen-pals-fs/penpals.py --mount DIR        # somewhere else inside the museum
    python3 projects/pen-pals-fs/penpals.py --export DIR       # the same tree, as ordinary files
    python3 projects/pen-pals-fs/penpals.py --read DIR         # read a mounted or exported tree aloud
    python3 projects/pen-pals-fs/penpals.py --export DIR --read

Then, while it is mounted, use it like any folder: ls -l, cat, tree, stat.
The files are the exhibit. Python standard library only; the FUSE protocol
is spoken by hand (fuseproto.py).
"""

import argparse
import os
import signal
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fuseproto  # noqa: E402
from tree import Tree, export  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_MNT = os.path.join(HERE, "mnt")


class Stop(Exception):
    pass


def _stop(signum, frame):
    raise Stop(signal.Signals(signum).name)


def mount(mountpoint):
    os.makedirs(mountpoint, exist_ok=True)
    say = lambda msg: print(f"pen-pals: {msg}", file=sys.stderr, flush=True)  # noqa: E731
    session = fuseproto.Session(Tree(), log=say)
    # SIGINT too, by hand: a job started in the background may have inherited it ignored.
    stops = (signal.SIGINT, signal.SIGTERM, signal.SIGHUP)
    old = {sig: signal.signal(sig, _stop) for sig in stops}
    try:
        with fuseproto.Mount(mountpoint) as m:
            print(f"mounted at {m.mountpoint}", flush=True)
            say("read-only; Ctrl-C (or fusermount3 -u) to unmount")
            m.serve(session)
    except fuseproto.MountError as e:
        print(f"pen-pals: {e}", file=sys.stderr)
        return 2
    except (KeyboardInterrupt, Stop):
        pass
    finally:
        for sig in stops:
            signal.signal(sig, old[sig])
    say(f"unmounted. apologies made: {session.apologies}")
    return 0


# ---------------------------------------------------------------------------
# Reading a correspondence: works on any folder, mounted or exported.
# ---------------------------------------------------------------------------

def _bar(size, scale=80):
    return "#" * max(1, round(size / scale))


def read(root, out=sys.stdout):
    w = out.write
    w(f"PEN PALS: the correspondence in {root}\n\n")
    w("First, the listing (the postmark is the date on the file; the bar is its size):\n\n")
    paths = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames.sort()
        rel = os.path.relpath(dirpath, root)
        w(f"{'' if rel == '.' else rel + '/'}\n" if rel != "." else "./\n")
        for name in sorted(filenames):
            p = os.path.join(dirpath, name)
            st = os.stat(p)
            stamp = time.strftime("%a %d %b %Y %H:%M", time.gmtime(st.st_mtime))
            w(f"  {stamp}  {st.st_size:5d} B  {name:<46} {_bar(st.st_size)}\n")
            paths.append(p)
    w("\nAnd now the letters, in the order they were posted.\n")
    for p in sorted(paths, key=lambda p: (os.stat(p).st_mtime, p)):
        rel = os.path.relpath(p, root)
        stamp = time.strftime("%A %d %B %Y", time.gmtime(os.stat(p).st_mtime))
        w(f"\n----- {rel}, postmarked {stamp} -----\n\n")
        try:
            with open(p, encoding="ascii") as f:
                w(f.read())
        except PermissionError as e:
            w(f"(It will not open. The filesystem says: {e.strerror}. The lighthouse says: sorry.)\n")
    w("\n----- the end of the post (so far) -----\n")


def main(argv=None):
    ap = argparse.ArgumentParser(description="A shy lighthouse's pen-pal letters, as a FUSE filesystem.")
    ap.add_argument("--mount", nargs="?", const=DEFAULT_MNT, metavar="DIR",
                    help="mount the letters (default projects/pen-pals-fs/mnt); only inside the repo")
    ap.add_argument("--export", metavar="DIR", help="write the same tree as ordinary files")
    ap.add_argument("--read", nargs="?", const="", metavar="DIR",
                    help="read a mounted or exported tree (default: the one just exported)")
    args = ap.parse_args(argv)
    if not (args.mount or args.export or args.read is not None):
        ap.print_help()
        return 1
    if args.mount and (args.export or args.read is not None):
        ap.error("--mount runs in the foreground until unmounted: read it from another terminal")
    if args.mount:
        return mount(args.mount)
    if args.export:
        written = export(args.export)
        if args.read is None:
            print(f"exported {len(written)} files to {os.path.abspath(args.export)}")
    if args.read is not None:
        root = args.read or args.export
        if not root:
            ap.error("--read needs a folder (or --export DIR before it)")
        read(root)
    return 0


if __name__ == "__main__":
    sys.exit(main())

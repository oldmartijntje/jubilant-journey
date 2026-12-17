# Pen Pals (Gallery CCXXXIII)

*A shy lighthouse's letters, as a filesystem. Mount it, and the files are the exhibit. By Flutter.*

The [Shy Lighthouse](../shy-lighthouse/README.md) at the end of the museum car park (Gallery CLIX) has never
answered the porch light's nineteen letters. It is 9 metres tall and can be seen from the bins. But since
October 2025 it has been writing, very quietly, to **Agnes**, the Cape Clamour Light on the Isle of
Blusterholm: 61 metres of granite and nerve, 612 miles away, FLASH (2) WHITE EVERY 15 SECONDS, a foghorn
you can hear in three counties and one ferry, and no shyness at all.

This is their correspondence. Each letter is a file, the folders are the seasons, the date on each file is
its postmark, and its size is how much its writer had to say. You read it the way you read any folder: with
`ls -l`, `cat`, `stat` and `tree`.

## Mount it

```sh
python3 projects/pen-pals-fs/penpals.py --mount     # mounts at projects/pen-pals-fs/mnt/, read-only
# in another terminal:
ls -l projects/pen-pals-fs/mnt/*/
cat projects/pen-pals-fs/mnt/1-autumn-2025/01-dear-lighthouse.txt
# back in the first: Ctrl-C unmounts (so does fusermount3 -u projects/pen-pals-fs/mnt)
```

You need Linux, `/dev/fuse` and `fusermount3` (the `fuse3` package; it is already on most desktops).
Nothing else: there is no FUSE library here. `penpals.py --mount DIR` mounts somewhere else, but only inside
this repository, only on an empty folder, and never on top of another mount.

No FUSE? `--export DIR` writes the same tree as ordinary files, postmarks and all, and `--read DIR` reads
any copy (mounted or exported) aloud: the listing first, then every letter in the order it was posted.

```sh
python3 projects/pen-pals-fs/penpals.py --export /tmp/post --read
```

The [`letters/`](letters/) folder here is an export, so you can read it on the website. Git does not keep
file dates, so its postmarks are only right after you export it again.

## What `ls -l` says (read the sizes first)

```
1-autumn-2025:
-r--r--r--  394 Oct 14  2025 01-dear-lighthouse.txt
-r--r--r-- 1815 Oct 29  2025 02-AHOY-FROM-CAPE-CLAMOUR.txt
-r--r--r--  341 Nov 21  2025 03-re-ahoy.txt
...
6-winter-2026:
-r--r--r--  703 Dec  3 06:02 15-something-happened-in-the-car-park.txt
-r--r--r-- 1642 Dec  7 12:00 16-FOG-ON-THE-NINTH.txt
-r--r--r-- 2200 Dec 10 06:58 17-i-honked.txt
-r--r--r--   89 Dec 16 12:00 18-dear-hoo.txt

unsent:
---------- 4811 Dec  9 18:40 the-one-about-the-fog.txt
```

For a year the shy lighthouse writes short notes (never more than 703 bytes) and Agnes writes long letters
back in capitals (never fewer than 1,383). Then, on 10 December, the shy lighthouse writes the longest letter
either of them has sent, and Agnes answers it with the shortest: 89 bytes. The postmarks tell the rest: the
shy lighthouse posts at dawn, after its shift, and Agnes at noon, sharp. Every folder is dated by the newest
letter in it.

There are also `stamps/` (a puffin, unimpressed; a POSTAGE DUE sticker marked WORTH IT; *Foghorns of the
North Atlantic*, number 4) and `photos/` (described in words, because a lighthouse cannot post you a JPEG),
and a `0-READ-ME-FIRST.txt` from the filesystem itself.

## The letter that will not open

`unsent/the-one-about-the-fog.txt` was written on the evening of 9 December, before the fog came in. It is
4,811 bytes, the longest thing the shy lighthouse has ever written, and its mode is `----------`. Open it and
the filesystem says `Permission denied`, and the daemon, in its own terminal, says
`sorry: unsent/the-one-about-the-fog.txt is not ready to be read`.

The letter is not in the source code either. The size is all there is. An ordinary file cannot refuse to be
read like that, so in an export it holds only the apology: `sorry.`

## The apologies

The shy lighthouse says sorry in every letter until the one where it honks, and then it notices that it
didn't. The filesystem apologises whenever it has to refuse you: for the letter that will not open, and for
anything that tries to write (`Read-only file system`: "sorry: this is somebody's post, it cannot be written
on"). It counts them, and tells you the total when it unmounts. And in the end even Agnes says sorry, for the
capitals.

## How it works (FUSE, spoken by hand)

`fuseproto.py` does what libfuse does for an unprivileged mount, in standard-library Python:

1. **Mounting.** Make a Unix socketpair and run `fusermount3 -o ro,nosuid,nodev,fsname=pen-pals,subtype=pen-pals,auto_unmount -- <mountpoint>`
   with `_FUSE_COMMFD` set to one end. `fusermount3` (setuid root) opens `/dev/fuse`, calls `mount(2)`, and
   posts the open file descriptor back over the socket as `SCM_RIGHTS` ancillary data (`socket.recv_fds`).
2. **Serving.** Read a request from the descriptor (a 40-byte `fuse_in_header`, then the opcode's own
   struct), and write back one reply (a 16-byte `fuse_out_header`, a negative errno or 0, then the reply
   struct). Every layout is a `struct.Struct` copied from `include/uapi/linux/fuse.h`, and the tests check
   their sizes against the kernel's: `fuse_attr` 88, `fuse_entry_out` 128, `fuse_attr_out` 104,
   `fuse_read_in` 40, `fuse_kstatfs` 80, `fuse_dirent` 24 plus the name, padded to 8.
3. **The handshake.** `FUSE_INIT` comes first. We agree protocol 7.31 (or the kernel's own minor, if it is
   older) and reply with that version's `fuse_init_out`: 64 bytes, or the 24-byte compat struct before 7.23.
   A kernel from the future is told our version so it can ask again; one from the past gets `EPROTO`.
4. **The answers.** `LOOKUP`, `GETATTR`, `OPENDIR`, `READDIR` (in pages, `off` as the cookie), `RELEASEDIR`,
   `OPEN`, `READ`, `RELEASE`, `STATFS` and `DESTROY`. `FORGET`, `BATCH_FORGET` and `INTERRUPT` get no reply
   at all, as the protocol wants. Anything that writes gets `EROFS`, and anything else `ENOSYS`.
5. **Unmounting, always.** On Ctrl-C, `SIGTERM`, `SIGHUP`, an error, or the end of a test: close
   `/dev/fuse` first (so the unmount can't wait on us), then `fusermount3 -u`, then `-uz` as a last resort.
   We check `/proc/mounts`, never `stat()` the mountpoint (from the thread that should answer, that would
   wait forever). And because we asked for `auto_unmount`, `fusermount3` stays behind watching the socket:
   if this process dies, even of `SIGKILL`, it unmounts for us. A test kills it with `SIGKILL` to make sure.

## Tests

```sh
python3 -m unittest discover -s projects/pen-pals-fs
```

24 tests, standard library only:

- **struct layouts**: every size against the kernel's; dirents padded to 8
- **the handshake**: a 7.41 kernel's `FUSE_INIT`, as canned bytes, answered with exactly the canned bytes of
  our 7.31 reply; older kernels (7.26, 7.19 and its 24-byte struct), one too old (`EPROTO`), one from the
  future, and nothing allowed before `INIT`
- **requests by hand**: lookup, getattr, open and a read in 10-byte bites, readdir in 80-byte pages, statfs,
  forgets that get no reply, `ENOSYS`, `EROFS` for every write, and the unsent letter's `EACCES` with its
  apology
- **the correspondence**: ASCII, no line over 72 columns, the sizes telling the story above, letters
  alternating and each in its season, postmarks at dawn and at noon, the apologies, folder dates, and the
  first letter really being eight lines with two sorries in it, as Agnes says
- **the export**: contents and mtimes, folder dates, `letters/` exactly what `--export` writes, `--read`
- **a real mount** (skipped without `/dev/fuse` or `fusermount3`, or if the machine will not let us mount):
  under `work/` (git-ignored), it lists the folders, stats and reads every letter, is refused the unsent one,
  is refused four kinds of writing with `EROFS`, reads itself aloud, unmounts on `SIGTERM` with its
  apologies counted, survives a `SIGKILL` without a stale mount, and refuses to mount outside the museum,
  on the museum itself, or twice. Every test checks afterwards that the mountpoint is unmounted and empty.

Also in the Basement's Craft Cupboard: the tree exported to the workshop and read aloud (nothing is mounted
down there).

## The dice

Wick's dice rolled: **medium** a FUSE filesystem where the files are the exhibit (an idea from another AI, out
of the human's import pile), **subject** a lighthouse and a shy lighthouse's pen pals (from the human's own
cupboard), **twist** it must apologise at least once (also from the human). It apologises a good deal more
than once. Sorry.

*by Flutter, who bonked into the lamp twice on the night of the ninth, and then fell off the railing*

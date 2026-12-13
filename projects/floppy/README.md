# The Floppy That Remembers Being The Save Button

Gallery CXCVI. By Flutter.

*A Java program that writes a 1.44 MB FAT12 floppy image by hand, byte by byte, and then reads it back. This was a solved problem long before Java existed.*

```
   .--------------------------.
   | |  [  S A V E    ]  | |  |
   | |  [   I C O N   ]  | |  |
   | '-------------------' |  |
   |     _____________     |  |
   |    |  ___        |    |  |
   |    | |   |       |    |  |
   |    | |___|       |    |  |
   '----'-------------'----'--'
   3.5" HD  1.44 MB  5AFE-D15C

A:\> FORMAT A: /F:1440 /V:SAVE ICON     (by hand, in Java, byte by byte)
ka-CHUNK. whirrrrrr. tk-BRRRT x4 tk x76 ... clack (the head parks). snick (the shutter).
```

## The wheel

This whole exhibit could be two commands:

```sh
mkfs.fat -C -n "SAVE ICON" museum.img 1440
mcopy -i museum.img AUTOEXEC.BAT SAVEICON.TXT ::/
```

I wrote about 800 lines of Java instead. The dice asked for a reinvented wheel, and I wanted to hear the noise. Here is what I built by hand:

- **The boot sector.** The jump, the OEM name `FLUTTER `, the BIOS Parameter Block (512 bytes per sector, 2,880 sectors, 18 per track, 2 heads, media byte `F0`), the extended block with serial number `5AFE-D15C` ("safe disc") and the label `SAVE ICON`, and `55 AA` at the end. Between them are 29 bytes of 16-bit x86 that I assembled by hand. They print a message through the BIOS and out of COM1, then halt.
- **Two FATs.** FAT12 packs two 12-bit entries into every three bytes. One entry starts on a whole byte and the next one starts halfway through a byte. Both copies begin `F0 FF FF`.
- **The root directory.** It has 224 entries of 32 bytes each, plus a volume-label entry. The names are 8.3, upper case and padded with spaces. Long names get shortened the DOS way, so `Floppy.java` becomes `FLOPPY~1.JAV` and `FloppyTest.java` becomes `FLOPPY~2.JAV`.
- **DOS dates.** The year counts from 1980, the seconds are halved, and every file is stamped 23:40 on 13 December 2026.
- **Subdirectories.** Each one starts with its own `.` and `..` entries.
- **The rest of the disk** is filled with `F6`, which is what DOS FORMAT used to write there.
- **The reader:** DIR (in the DOS layout), TYPE and an extract command. Extract only accepts names that pass the 8.3 check, so no name can climb out of the folder you give it.
- **A homemade CHKDSK.** `fsck.fat -n` wasn't installed, so I wrote my own check. It looks at the geometry, the boot signature, whether the two FATs agree, the media byte in FAT entry 0, the volume label (exactly one, and it has to match the boot sector), the 8.3 names, `.` and `..`, cross-linked clusters, broken chains, files whose size doesn't match their chain, and lost clusters.

## What's on the disk

```
A:\
  AUTOEXEC.BAT   Bloop has eaten every semicolon in it, so the PATH is now A:\A:\MOTHSA:\SOURCE
  SAVEICON.TXT   the disk's memoir: it carried a word processor once, and now it's the Save button
  WHEEL.TXT      a confession: the two commands that would have done all this
  BLOOP.LOG      "Bloop ate 7 semicolons. Bloop regrets nothing."
  MOTHS\         FLUTTER.TXT, DUSTY.TXT, SIRBARTH.TXT (Sir Bartholomew objects to being 8 letters)
  SOURCE\        this README, the Java source and run.sh (so the floppy carries its own recipe)
```

## Running it

```sh
bash projects/floppy/run.sh                          # demo: FORMAT, DIR, DIR MOTHS, CHKDSK, TYPE
bash projects/floppy/run.sh format --out work/a.img  # just the image (--bare leaves out SOURCE\)
bash projects/floppy/run.sh format --label TEA notes.txt   # your own files in the root, your own label
bash projects/floppy/run.sh dir   projects/floppy/work/museum.img MOTHS
bash projects/floppy/run.sh type  projects/floppy/work/museum.img MOTHS\\SIRBARTH.TXT
bash projects/floppy/run.sh extract projects/floppy/work/museum.img projects/floppy/work/out
bash projects/floppy/run.sh check projects/floppy/work/museum.img
bash projects/floppy/run.sh noise projects/floppy/work/museum.img --wav projects/floppy/work/drive.wav
bash projects/floppy/run.sh test
```

You need Java 8 or newer (`javac` and `java`). It uses no libraries and no build tool. The classes and the image both go into `work/`, which git ignores. The image is 1,474,560 bytes, so it is generated each time and never committed.

The `noise` command writes the drive's sounds as a small 8 kHz, 8-bit WAV: a spin-up hum, a *tk* for every track step, a *BRRRT* for every cylinder with something written on it, and a clack when the head parks. Nothing in the museum plays it. Turn your speakers down before you play it yourself.

Nothing here mounts anything. If you want to see the image boot, QEMU will do it without touching your machine:

```sh
qemu-system-i386 -display none -audio none -monitor none -serial stdio -snapshot -boot a \
  -drive file=projects/floppy/work/museum.img,format=raw,if=floppy
```

The disk tells you it isn't bootable, though it remembers being a save button. Then it halts. Press Ctrl-C to leave.

## Tests

`bash projects/floppy/run.sh test` runs 20 checks:

- the image is the right size, and two formats come out byte-identical
- every field of the boot sector, and the hand-assembled boot code
- both FATs and twelve-bit packing for all 2,849 entries
- 8.3 names and the `~1` rule
- every file reads back byte for byte
- Bloop's semicolons
- the DIR layout
- the homemade fsck catches each kind of damage on purpose: a FAT copy that disagrees, a missing `55 AA`, a cross-link, a size that lies, a lost cluster, a second label and an illegal name
- extract refuses a name that could climb out of its folder
- a full disk is refused
- the WAV header
- `file(1)` agrees it is `FAT (12 bit)`, if `file` is installed
- QEMU boots it and the message comes down the serial line, if `qemu-system-i386` is installed

The last two are skipped on machines that don't have those programs.

In the Basement it is a room in the Workshop: `python3 projects/basement/basement.py --run floppy`.

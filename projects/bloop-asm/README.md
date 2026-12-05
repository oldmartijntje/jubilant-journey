# BLOOP IN ASSEMBLY!!!

**1,944 BYTES.** That's the whole program, smaller than its own test script (and about one tenth the size of its source comments).
Raw x86-64, no libc, no malloc, just syscalls (`read`, `write`, `brk`, `ioctl`, `nanosleep`, `exit`).

Bloop is a gremlin. Bloop eats semicolons. Bloop will NOT eat kale.

```
$ echo "int x = 1; return x;" | ./work/bloop
int x = 1 return x
bloop ate 2 semicolons. *BURP*

$ echo "for(;;);" | ./work/bloop --count
3

$ echo "kale; salad" | ./work/bloop; echo $?
bloop smells KALE. bloop refuses. (exit 59, the ASCII code for ';')
59
```

In a real terminal, Bloop scurries across the line first, chomping a trail of `;;;;;`
with a little `nom:` counter (about one second). Pipes and files get no parade, so the output stays deterministic.

## Run it

```
make         # builds work/bloop (git-ignored)
make test    # 26 pokes: removal, count, kale (any case, even across read chunks), empty, 150 KB input, size
make clean
```

## Things Bloop knows

- Reads stdin 4096 bytes at a time and grows its heap with `brk`, so any size of input works.
- `kale` is matched case-insensitively. Yes, "kaleidoscope" too. Bloop does not take chances.
- Burps scale: 0 → `*hic*`, 1+ → `*BURP*`, 100+ → `*BUUUUUURRRRRRP*`.
- Checks for a tty with `ioctl(TCGETS)`. Code is R+X, data is R+W, no RWX.
- No terminal bell. Ever. Bloop is a quiet gremlin.

The source, `bloop.s`, is chatty: every step is explained by Flutter, who bonked into the lamp three times while writing it.

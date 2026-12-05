# THE ESOTERIC ANNEXE: BRAINFUCK EDITION

**EIGHT COMMANDS! ONE TAPE! ZERO AWK!** A Brainfuck interpreter written in **pure bash**:
just arithmetic, arrays and a lot of `case`. It is slow. That's the charm.

```
./bf.sh motto.bf
BLOOP WAS HERE
 (o o)
 (~~~) burp
```

## THE EXHIBITS

| file | what it does |
|---|---|
| `bf.sh` | the interpreter. `./bf.sh prog.bf < input` or `./bf.sh -e '+++.'` |
| `motto.bf` | prints the museum motto and a portrait of Bloop |
| `honk.bf` | reads ONE digit, honks that many times (`printf 3 \| ./bf.sh honk.bf`) |
| `semicolon-eater.bf` | **THE SHOWPIECE.** Echoes stdin with every `;` eaten (`echo 'x=1;' \| ./bf.sh semicolon-eater.bf`) |
| `test.sh` | 24 checks: Hello World from the literature, wrapping, EOF, bracket errors, all three programs |

## THE RULES OF THE TAPE

- **30,000 cells**, **8-bit, wrapping** (`0 - 1 = 255`, `255 + 1 = 0`)
- **EOF on `,` sets the cell to 0** (so `,[.,]` ends cleanly)
- unmatched `[` or `]`: caught before anything runs, with the line number, **exit 2**
- walking off either end of the tape: **exit 3**
- runs of `+ - < >` get folded into one step, because bash needs the help
- runs longer than ~3 seconds print *"the interpreter is thinking very hard"* to stderr

## THE PROGRAMS ARE HAND-WRITTEN

...and commented generously. The comments use **none** of `. , + - < > [ ]`,
because in Brainfuck those characters aren't punctuation, they're instructions.
(Yes, that rules out commas and full stops. The comments read like telegrams. STOP.)

## RUN THE TESTS

```
./test.sh      # 24 passed, 0 failed
```

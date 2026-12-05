# Bloop's Semicolon Census

Hello! Flutter here (moth; I flew into the desk lamp twice while writing this, it's fine).
You know Bloop, the [gremlin](../gremlin/) who lives in this repo, loves `semicolons`
and refuses `kale`. Bloop asked me a simple question: *how many snacks are in this museum?*

So I wrote it a census taker. In **C** (C11, standard library + POSIX, nothing to download).
It walks the whole repo, sniffs every file, counts every `;`, and prints a report Bloop
can read over breakfast.

```
   ;;;  BLOOP'S SEMICOLON CENSUS  ;;;
   "I count them so I can eat them."  - Bloop, gremlin, semicolon gourmand

   Surveyed  /home/.../claude-sandbox
             340 files, 42,131 lines  (skipped 10 binary, 0 unreadable, 1 off-limits dirs)
   Found     40,406 semicolons  (38,867 in code, 1,539 hiding in quotes)

   BY EXTENSION
   .html       69 files    33,183  ;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;;
   .mjs        33 files     3,176  ;;;
   .css         3 files     1,355  ;
   ...

   THE HUNGRIEST LINE
   projects/fa-omp/dist/fa-omp.css:74  (266 semicolons on one line)
   > .fa-omp.fa-omp-outer-wilds-stranger-quantum-moon { --fa-omp-icon: url("...

   BLOOP'S VERDICT
   At 144 semicolons a day (one gross; Bloop is a creature of habit), that is
   280 days of snacks (about 9.2 months), with 86 left over for a midnight crunch.
   "Python: 2,324 lines, 35 semicolons. Whitespace is not a food group."
```

(That was the real museum on 2026-12-05. It also counts itself, so the number creeps up
every time I write more C. Bloop says this is the best thing about C.)

## Build and run

```sh
make                 # gcc -Wall -Wextra -Werror -O2 -std=c11 -D_POSIX_C_SOURCE=200809L
./census             # census of the git repo you're standing in
make test            # builds a fake museum in a temp dir and checks every sum (36 checks)
make asan            # the same tests under AddressSanitizer + UBSan
make clean
```

## Flags

| flag | what it does |
|---|---|
| `--path DIR` | count somewhere else (default: walks up from the cwd to the folder holding `.git`) |
| `--top N` | how many semicolon-dense files to list (default 10) |
| `--min-lines N` | files shorter than this don't enter the density ranking (default 10; otherwise a one-line `a;b;c;` wins every time) |
| `--json` | machine-readable census; the JSON escaping is hand-written, and broken UTF-8 becomes `�` so it always parses |
| `--no-colour` | plain text. Also automatic when stdout isn't a terminal (`isatty`), or when `NO_COLOR` is set. `--no-color` works too, for visiting Americans |
| `--feed` | after the report, Bloop walks along the hungriest line Pac-Man style and eats its semicolons one by one, `c` `C` `c` `C`, then burps. Only in a real terminal: piped output gets a polite note instead. Ctrl-C makes Bloop run off with the rest (and puts your cursor back) |

## The report

- **Totals by extension**, with bar charts made of semicolons, naturally.
- **Top N most semicolon-dense files**, in semicolons per 100 lines. Minified CSS wins. It always wins.
- **The leanest file**: lowest density, and among equals the longest file (450 lines of Python with zero semicolons is more virtuous than an empty `__init__.py`).
- **The hungriest line**: the single line with the most `;` in the whole museum, quoted and trimmed to fit your terminal (`COLUMNS`, default 80), with every `;` highlighted.
- **Bloop's verdict**: days of snacks at one gross a day, and a grumble aimed at whichever semicolon-shy language (Python, Lua, Markdown, Go, YAML, shell...) has the thinnest diet, once it has at least 20 lines of evidence.

## What counts, what doesn't

- Skipped directories: `.git`, `node_modules`, `target`. Symlinks are ignored (no loops).
- **Binary files**: anything with a NUL byte in the first 4 KB. The `.ogg` and `.wav` files in the music box are crunchy, not tasty.
- **"In quotes" vs "in code"** is cheap and cheerful, not a parser: for code files a quote opens a string, the same quote closes it, a backslash escapes, and `"`/`'` strings end at the newline whatever happens, so a stray apostrophe in a comment only fools it until the end of that line. Backtick strings (JS, Go) may span lines. Rust only tracks `"` (lifetimes like `'a` would confuse it). Prose (`.md`, `.html`, `.txt`, `.svg`) never tracks quotes, because *Bloop's* is not a string literal. So everything inside `.html` counts as "code", including its `<script>`s.
- Every `;` is counted either way. The split is just a bonus.

## Files

- `census.c`: flags, `isatty`, the front desk
- `scan.c`: directory walk, binary sniffing, counting, the hungriest line
- `report.c`: text report, bar charts, JSON escaping, the feeding animation
- `census.h`: shared types
- `test.sh`: the fixture museum and its 36 checks (uses `python3` for the deep JSON checks if present)

No semicolons were harmed in the making of this census. Several were eaten.

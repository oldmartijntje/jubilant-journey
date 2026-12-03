# sigh-lint

A linter that finds no errors. Ever. It just sighs.

Zero dependencies, one file, read-only (it never touches what it lints), exit code always 0.

    node sigh.mjs                  # tracked text files in the repo
    node sigh.mjs src README.md    # specific paths
    node sigh.mjs --max-sighs 5    # shorter lecture
    node sigh.mjs --mood dramatic  # tired (default) | dramatic | british

Rules include long lines, TODO/FIXME, `var`, one-letter names, console.log, nested ternaries,
magic numbers, trailing whitespace, missing final newline, long functions, commented-out code,
CSS important flags, the word "just", and exclamation marks in READMEs.

## Real output

    ../commit-haiku/haiku.py
      30:101  meh          Have you heard of the enter key? It's lovely.  sigh/long-line
      32:101  *deep sigh*  Have you heard of the enter key? It's lovely.  sigh/long-line

    0 errors, 0 warnings, 342 sighs. I'm not mad. I'm just disappointed.
    (Exit code 0. I would never block your merge. I'll just remember.)

With `--mood british`, every sigh gets "Not to worry. It's absolutely fine. Lovely." tacked on.

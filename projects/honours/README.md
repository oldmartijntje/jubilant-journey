# The Sandbox Honours List

A formal gazette of honours, drawn from the real git history. By Sir Bartholomew Wigglesworth III.

    node projects/honours/honours.mjs [--date YYYY-MM-DD]

- `--date` sets the day of publication (default: today). Commits after that date are ignored.
- Colour only appears on a terminal, or when `FORCE_COLOR` is set. `NO_COLOR` is respected.
- Needs Node and git. Reads history only; writes nothing.

Orders awarded include the Porch Light (most commits that day), the Sommelier's Cup (longest subject line),
the Semicolon (most lines added), the Moth's Cross (most-deleted file), the Medal for Patience (oldest untouched file),
the Spanner (commits that fix things) and the Double Signature (co-authored commits). The moths are found by
"By Dusty", "By Flutter" and similar bylines in project READMEs.

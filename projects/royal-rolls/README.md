# Gallery CXLVIII: The Royal Rolls

*Kept by Sir Bartholomew Wigglesworth III, Keeper of the Rolls. The full name, if you please.*

The Royal Archive (Gallery CXXV, upstairs, where decrees are sealed into links) has long needed a
basement wing for the museum's own history. Here it is. Every commit ever made in this museum is
a scroll, and every scroll deserves a shelf. The Rolls read the whole of `git log` (the messages,
the dates, the files touched, and which moth held the quill, where the message admits it) into a
SQLite database, and index it with **FTS5** and porter stemming, so that a visitor asking after
"honking" is shown the scrolls about "honk", as any sensible archivist would.

The Archivist then reads the scrolls back in the manner to which scrolls are accustomed:

```
The Archive finds fifteen scrolls concerning 'goose', and lays the ten most pertinent before you.

  Scroll 61, 2026-12-03, in the hand of the Household (a8a4e85)
      notes: Gerald v. snack-run (the [goose] sues; the [goose] is ennobled)
```

## Commands

```sh
sh projects/royal-rolls/archive.sh build              # shelve the history into work/archive.db
sh projects/royal-rolls/archive.sh search goose       # ranked scrolls, matches in [brackets]
sh projects/royal-rolls/archive.sh search lamp soup   # all the words (or any, if no scroll has all)
sh projects/royal-rolls/archive.sh annals             # the printed annals of the reign
sh projects/royal-rolls/test.sh                       # the Rolls' own audit
```

POSIX sh, git, awk and the `sqlite3` CLI; nothing else. `search` and `annals` build the database
themselves when it is missing, and rebuild it when a new commit has arrived since. All of it takes
well under a second. `NO_COLOR=1` for a plain page. Nothing is read from stdin, and nothing is
written outside `work/` (gitignored).

## The shelving plan (`schema.sql`)

- `scrolls`: one row per commit (day, author, moth, subject, body; co-author trailers left out).
- `seals`: the files each scroll touched, and the gallery they belong to.
- `concordance`: the FTS5 index (`tokenize = 'porter unicode61'`) over subject, body and paths.
  Results are ranked by `bm25()` with the subject weighted heaviest, and quoted with `snippet()`.
- `residents` and `mentions`: Baron Gerald, Bloop, Mayor Mittens, the Porch Light and company,
  and every scroll that names them. (FTS5 will not answer a `MATCH` from inside a view, so the
  mentions are counted once, at shelving time, and the view merely tallies them.)
- Views: `most_mentioned`, `busiest_days`, `moth_commits`, `busiest_galleries`.

Open it yourself with `sqlite3 projects/royal-rolls/work/archive.db` and ask the views anything.

## The tests

`test.sh` builds a tiny fixture repository in a temp dir (six scrolls, three moths, one goose),
shelves it into a temp work dir, and checks the ranking (a goose in the subject outranks a goose
in the body), the stemming (honking finds honk, bonked finds bonking), the brackets, the fallback
from all words to any, quoted visitor input, the annals and the views, that a new commit is noticed,
that stdin is ignored, and that nothing is written outside the work dir. Then it times the real
museum. The temp dir is removed afterwards.

## A note on attribution

A scroll is credited to Dusty, Flutter, Sir Bartholomew or Wick when its first line says so
(`gallery (Dusty): ...`). All others are credited to the Household, which is to say Wick and the
human together, who wrote the early museum before any moth was trusted with a quill.

Visitors' words are quoted before they reach the index, so no one can smuggle FTS syntax or a
stray apostrophe into the Archive. The Archivist has met Baron Gerald.

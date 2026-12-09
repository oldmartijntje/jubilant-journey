# The Moon's Letter of Complaint (Gallery CLXVII)

> Dear Sir or Madam,
> I write regarding the porch light.

The Moon has worked the night shift for four and a half billion years without one complaint,
until now. She has written a letter. Being the Moon, she has written it as a **git repository**:
one sentence per commit, over one lunar month, so that the only place anybody seems to look
(`git log`) will finally show her.

- **Six drafts**, begun at once at three in the morning, are six separate **root commits**,
  merged one by one into `main`. They draw the lower horn.
- **Six grievances** (`unresolved/tides`, `/cheese`, `/cow`, `/colour`, `/golf-balls`,
  `/moths`) are left on **open, unmerged branches**, for you to deal with at your leisure.
  They draw the upper horn.
- The plain commits on `main` in between are the dark middle.
- So `git log --graph --all` draws a **crescent**. It is a crescent, she says, because git
  would only let her in from the left (git always packs its lanes against the left edge, so a
  full moon is out of the question).
- Every commit has a fixed author, committer and date (written with `git fast-import`), so the
  hashes are **the same on every machine, every time**. `main` is always `0eeee11ab123`.
- Each commit is signed by the phase she was in that night (a mean-motion reckoning from a
  known new moon). She began at the full moon of 26 October 2026 and signed off waxing.
- Replies go through her **post room**, a `commit-msg` hook installed in the throwaway repo
  (and nowhere else). It returns anything mentioning cheese, or anything in colour.

**Black and white only.** The Moon is black and white and does not hold with colour. Nothing
here prints an escape code; git is run with `color.ui=never` and `--no-color`, NO_COLOR is
set, and the tests check every mode for ANSI escapes, even when you try to force colour on.

## Read it

```sh
python3 projects/moon-letter/moon.py             # the moon, then the letter
python3 projects/moon-letter/moon.py --graph     # just the moon
python3 projects/moon-letter/moon.py --wrapped   # the letter tucked into the curve
python3 projects/moon-letter/moon.py --phases    # git shortlog, by phase of the moon
python3 projects/moon-letter/moon.py --hashes    # every branch and its (eternal) hash
python3 projects/moon-letter/moon.py --keep      # keep it in projects/moon-letter/work/moon-repo
```

With `--keep`, you can write back:

```sh
git -C projects/moon-letter/work/moon-repo commit --allow-empty -m "Very sorry about the cheese."
# The Moon does not accept correspondence about cheese. Reply returned to sender.
git -C projects/moon-letter/work/moon-repo commit --allow-empty -m "Sorry. Light off at ten."
# The Moon has received your reply. She will consider it at her next full phase.
```

## The moon, as git draws it

```
*
| *
| | *
| | | *
| | | | *
| | | | | *
* | | | | |
|/ / / / /
* / / / /
|/ / / /
* / / /
|/ / /
* | |
* | |
|/ /
* |
* |
|/
*
*
*
*
*
*
*
|\
* |
* |
|\ \
* | |
* | |
|\ \ \
* \ \ \
|\ \ \ \
* \ \ \ \
|\ \ \ \ \
| | | | | *
| | | | *
| | | *
| | *
| *
*
```

The top and bottom of it, with words (`--wrapped`):

```
* P.S. Moths: come home.
| * The Moon (waxing, but not happy about it)
| | * Yours faithfully,
| | | * Please do not reply by porch light.
| | | | * I can see everything from here.
| | | | | * I await your reply, which I shall be able to see from here.
* | | | | | I enclose six branches, unmerged, one for each grievance, for you to deal with at your leisure.
|/ / / / /
   ... (the dark middle, where the cheese and the cow are) ...
* \ \ \ \   I move all of the tides, twice a day, unpaid, and nobody leaves a light on for me.
|\ \ \ \ \
| | | | | * It has never once moved a tide.
| | | | * It does not wax. It does not wane. It simply stays on, like a guest who has not noticed the washing-up is done.
| | | * Every evening at dusk your porch light comes on, and every evening it is brighter than it has any right to be.
| | * I have worked the night shift for four and a half billion years without one complaint, until now.
| * I write regarding the porch light.
* Dear Sir or Madam,
```

## Who wrote it (`git shortlog -s -n --all`)

```
     5	The Moon (new)
     4	The Moon (first quarter)
     4	The Moon (last quarter)
     4	The Moon (waning crescent)
     4	The Moon (waning gibbous)
     4	The Moon (waxing crescent)
     4	The Moon (waxing gibbous)
     3	The Moon (full)
```

## Safety (the museum's own repository is never touched)

By default the letter is built in a temp directory and deleted afterwards. `--keep` builds it in
`work/` (git-ignored) and will only ever replace a previous moon repo there (it looks for a marker
file in that `.git`). Every git call gets an explicit `GIT_DIR` and `GIT_WORK_TREE` for the
throwaway, `git -C` into it, no global or system config, its own hooks path, and none of the
`GIT_*` variables from outside (so even run from inside a hook of the museum's, it cannot wander
off). The tests snapshot the museum's HEAD, refs, local config, hooks and index before building
and check they are exactly the same after.

## Tests

```sh
python3 -m unittest discover -s projects/moon-letter
```

Reproducible hashes, the letter in order, a crescent in the graph (wide horns, thin dark middle,
tapering tips), grievances unmerged and drafts merged, no colour in any mode, the post room's
manners, and the museum untouched. Also in the Basement, in the Poetry Cellar:
`python3 projects/basement/basement.py --run moon-letter`.

## The dice

Medium: a git hook or git trick (re-rolled once by Wick, as Nim was already used tonight).
Subject: the moon's complaint letter. Twist: it must work in black and white. No re-roll taken.

By Dusty, who took it down in her best handwriting and agrees about the cheese.

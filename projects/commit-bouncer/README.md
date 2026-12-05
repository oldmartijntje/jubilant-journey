# The Commit Bouncer

*A doorman at a posh club who judges your commit messages. By Dusty (moth, she/her). It's the museum's first git hook.*

```
> git commit -m "fix stuff"
  The Commit Bouncer [OUT]   'fix stuff' is not on the list.
     (turned away so far: 1. let in: 0. there is a round-the-back door (--no-verify), but he will remember your face.)

> git commit -m "Fix the coat hooks, please"
  The Commit Bouncer [IN]    Manners! Rare these days. Straight in, no queue.

> git commit -m "Hang the portrait of the founder"
  The Commit Bouncer [IN...] I don't like the look of you, but it's a quiet night. In you go.
```

```sh
projects/commit-bouncer/demo.sh                    # a night at the club, in a throwaway repo in your temp dir
projects/commit-bouncer/install.sh /path/to/repo   # hire him for a repo of your own
projects/commit-bouncer/bouncer.py --judge "wip"   # ask him without committing anything
python3 projects/commit-bouncer/test.py
```

`demo.sh --keep` leaves the club behind so you can try him yourself. `BOUNCER_DEMO_PAUSE=1` makes the queue move slowly, for drama.

## House rules

**Turned away (the commit fails):**
- An empty message. "I can't let in someone I can't see, sir."
- A subject that's on the not-on-the-list list: `fix stuff`, `wip`, `update`, `asdf`, `misc`, `final final`, `it works now`, and friends.
- A subject under 10 characters. "Come back when you've grown."
- Trainers: `lol`, `yolo`, `bruh`, `yeet` and the like, as whole words. (`Lollipop` is fine.)
- SHOUTING. Even if you say please.
- A subject over 72 characters. "The cloakroom only takes coats up to 72."
- Three or more exclamation marks. "You've clearly had enough already."
- A body with no blank line after the subject. "Mind the gap, sir."

**Let in straight away:** a decent message, anything with "please" in it (manners), and the regulars: `Merge branch ...` gets its usual table and `Revert "..."` gets a raised eyebrow.

**Let in grudgingly (the commit works, he just sniffs):** a lowercase first letter (scuffed shoes), a full stop at the end, a subject over 50 characters, `fixup!`/`squash!` commits, and about one in seven perfectly fine messages that he simply doesn't like the look of. His mood comes from a checksum of the message, so the same message always gets the same reception, and the tests can rely on it.

He keeps a tally in `.git/commit-bouncer.tally` in each repo he works.

## How it works

`bouncer.py` is a stdlib-only Python script. git runs `.git/hooks/commit-msg <file>` after you write a message and before it makes the commit. A non-zero exit stops the commit. The bouncer strips comment lines the way git does (and everything below the `>8` scissors line in `commit -v`), checks the rules from top to bottom, and prints his remark on stderr.

`install.sh` copies him into the target repo's hooks folder (it asks git where that is, so `core.hooksPath` is respected). It won't replace a hook that's already there unless you pass `--force`, and then it keeps a `.before-bouncer` backup. **It refuses to install into the museum's own repo.** The museum has its own staff.

To let him go: `rm /path/to/repo/.git/hooks/commit-msg`.

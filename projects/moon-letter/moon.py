#!/usr/bin/env python3
"""The Moon's Letter of Complaint, delivered as a git repository.

    python3 projects/moon-letter/moon.py              the moon, then the letter (throwaway repo, cleaned up)
    python3 projects/moon-letter/moon.py --graph      only the moon, as drawn by `git log --graph`
    python3 projects/moon-letter/moon.py --wrapped    the graph with the letter tucked into its curve
    python3 projects/moon-letter/moon.py --phases     `git shortlog`: who wrote what, by phase of the moon
    python3 projects/moon-letter/moon.py --hashes     every branch and its commit hash (they never change)
    python3 projects/moon-letter/moon.py --keep       keep the repo in projects/moon-letter/work/moon-repo
    python3 projects/moon-letter/moon.py --into DIR   build into DIR (must be empty or missing; kept)

Everything happens in a separate, throwaway repository with its own .git. The museum's own
repository is never touched: every git call here gets an explicit GIT_DIR and GIT_WORK_TREE,
an empty config (no global, no system), no hooks of yours, and no GIT_* variables from outside.
The commits are written with `git fast-import` at fixed dates by fixed authors, so the hashes
are the same on every machine, every time.

There is no colour. The Moon is black and white and does not hold with it.
Written by Dusty, who took it down in her best handwriting.
"""

import datetime
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
KEEP_DIR = os.path.join(HERE, "work", "moon-repo")
MARKER = "moon-letter"  # a file in the throwaway .git, so --keep only ever replaces its own repo

EMAIL = "moon@example.invalid"
START = datetime.datetime(2026, 10, 26, 3, 0, tzinfo=datetime.timezone.utc)  # the night of a full moon
STEP = datetime.timedelta(hours=21)  # one sentence a night (moon nights are short)

# The letter, one sentence per commit, in the order it was written.
LETTER = [
    # six drafts, begun at once at three in the morning, each in its own root commit
    "Dear Sir or Madam,",
    "I write regarding the porch light.",
    "I have worked the night shift for four and a half billion years without one complaint, until now.",
    "Every evening at dusk your porch light comes on, and every evening it is brighter than it has any right to be.",
    "It does not wax. It does not wane. It simply stays on, like a guest who has not noticed the washing-up is done.",
    "It has never once moved a tide.",
    # merged together, and the letter goes on along main
    "I move all of the tides, twice a day, unpaid, and nobody leaves a light on for me.",
    "Three moths of my acquaintance, who are meant to navigate by me, now fly in small circles round your bulb and call it home.",
    "One of them has started a museum.",
    "A goose in a monocle has twice honked at me as though I were the one keeping people up.",
    "While I have your attention, I should like to raise the matter of the cheese.",
    "I am not made of cheese. I have never been made of cheese. Please stop asking.",
    "Nor did I consent to the cow, who jumped over me without a ticket and has not been seen since.",
    "The dish ran away with the spoon on my watch, and nobody asked me about that either.",
    "I am, and have always been, black and white.",
    "I managed perfectly well without colour before there were eyes to see it, and I do not see why a porch light must be yellow.",
    "I am told I am romantic. I am a rock. I should like that on the record.",
    "People say once in a blue moon as though I have ever, once, been blue.",
    "In 1971 some gentlemen left a flag, a great many footprints and two golf balls on me, and nobody has come back for the golf balls.",
    "I show you the same face every night out of politeness, and I should appreciate the same courtesy.",
    "Your light has no phases. It has an on switch and an off switch, and lately only the one.",
    "I do not ask for much: switch it off at a reasonable hour, and look up now and then.",
    "Failing that, a dimmer.",
    "I have drawn you a picture of myself in your git log, as it seems to be the only place you look.",
    "It is a crescent, because git would only let me in from the left.",
    "I enclose six branches, unmerged, one for each grievance, for you to deal with at your leisure.",
    # the six unmerged branches: the grievances still outstanding
    "I await your reply, which I shall be able to see from here.",
    "I can see everything from here.",
    "Please do not reply by porch light.",
    "Yours faithfully,",
    "The Moon (waxing, but not happy about it)",
    "P.S. Moths: come home.",
]

DRAFTS = [f"draft/{n}" for n in range(2, 7)]  # draft 1 is main itself
GRIEVANCES = ["unresolved/tides", "unresolved/cheese", "unresolved/cow",
              "unresolved/colour", "unresolved/golf-balls", "unresolved/moths"]

# The shape. Draft roots and their merges draw the lower horn; the open grievance branches draw
# the upper one; plain commits on main are the dark middle. The spacing curves the inner edge.
LOWER_GAPS = [0, 0, 1, 1, 2]     # plain commits after each merge (more near the middle)
MIDDLE = 1                       # plain commits between the horns
UPPER_GAPS = [2, 1, 1, 0, 0, 0]  # plain commits before each fork (more near the middle)


def plan():
    """The commits in the order written: a list of (branch, parent indices)."""
    commits = []
    roots = []
    for branch in ["main"] + DRAFTS:
        commits.append((branch, []))
        roots.append(len(commits) - 1)
    head = roots[0]

    def on_main(*parents):
        nonlocal head
        commits.append(("main", list(parents)))
        head = len(commits) - 1

    for root, gap in zip(roots[1:], LOWER_GAPS):
        on_main(head, root)
        for _ in range(gap):
            on_main(head)
    for _ in range(MIDDLE):
        on_main(head)
    forks = []
    for gap in UPPER_GAPS:
        for _ in range(gap + 1):
            on_main(head)
        forks.append(head)
    for branch, fork in zip(GRIEVANCES, forks):
        commits.append((branch, [fork]))
    assert len(commits) == len(LETTER), (len(commits), len(LETTER))
    return commits


def phase(when):
    """Name the phase of the moon at a moment (a mean-motion reckoning; the Moon says near enough)."""
    epoch = datetime.datetime(2000, 1, 6, 18, 14, tzinfo=datetime.timezone.utc)  # a new moon
    age = ((when - epoch).total_seconds() / 86400) % 29.530588853
    names = ["new", "waxing crescent", "first quarter", "waxing gibbous",
             "full", "waning gibbous", "last quarter", "waning crescent", "new"]
    return names[min(int((age + 1.845) / 3.691), 8)]


def stream():
    """The fast-import stream: every commit, author, date and letter.txt, fixed for ever."""
    out = []
    for i, ((branch, parents), sentence) in enumerate(zip(plan(), LETTER)):
        when = START + STEP * i
        stamp = f"{int(when.timestamp())} +0000"
        message = sentence + "\n"
        text = "".join(s + "\n" for s in LETTER[:i + 1])
        out.append(f"commit refs/heads/{branch}\nmark :{i + 1}\n")
        out.append(f"author The Moon ({phase(when)}) <{EMAIL}> {stamp}\n")
        out.append(f"committer The Moon <{EMAIL}> {stamp}\n")
        out.append(f"data {len(message.encode())}\n{message}")
        if parents:
            out.append(f"from :{parents[0] + 1}\n")
            out.extend(f"merge :{p + 1}\n" for p in parents[1:])
        elif i:
            out.append("from 0000000000000000000000000000000000000000\n")  # a fresh root
        out.append(f"M 644 inline letter.txt\ndata {len(text.encode())}\n{text}\n")
    return "".join(out)


# A hook for the throwaway repo only: the Moon's own post room. It reads your reply's message.
POST_ROOM = """#!/bin/sh
# The Moon's post room (a commit-msg hook in the throwaway repo; nowhere else).
if grep -qi 'cheese' "$1"; then
  echo "The Moon does not accept correspondence about cheese. Reply returned to sender." >&2
  exit 1
fi
if LC_ALL=C grep -q "$(printf '\\033')" "$1"; then
  echo "The Moon does not accept correspondence in colour. Reply returned to sender." >&2
  exit 1
fi
echo "The Moon has received your reply. She will consider it at her next full phase."
"""


class Repo:
    """A throwaway repository. Every git call is pinned to it, and to nothing else."""

    def __init__(self, path):
        self.path = os.path.abspath(path)
        self.git_dir = os.path.join(self.path, ".git")
        env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        env.update(GIT_DIR=self.git_dir, GIT_WORK_TREE=self.path, GIT_CONFIG_NOSYSTEM="1",
                   GIT_CONFIG_GLOBAL=os.devnull, GIT_TERMINAL_PROMPT="0", NO_COLOR="1",
                   GIT_PAGER="cat", PAGER="cat", LC_ALL="C", TZ="UTC")
        self.env = env

    def git(self, *args, stdin=None):
        argv = ["git", "-C", self.path, "-c", "color.ui=never", "-c", f"core.hooksPath={self.git_dir}/hooks",
                "-c", "user.name=The Moon", "-c", f"user.email={EMAIL}", *args]
        done = subprocess.run(argv, input=stdin, capture_output=True, text=True, env=self.env, check=False)
        if done.returncode:
            raise RuntimeError(f"git {' '.join(args)} failed:\n{done.stderr}")
        return done.stdout

    def build(self):
        if os.path.exists(self.path) and os.listdir(self.path):
            raise RuntimeError(f"{self.path} is not empty; the Moon writes on fresh paper only")
        os.makedirs(self.path, exist_ok=True)
        subprocess.run(["git", "init", "-q", "--object-format=sha1", "-b", "main", self.path],
                       check=True, env=self.env, capture_output=True)
        self.git("fast-import", "--quiet", stdin=stream())
        self.git("checkout", "-q", "main", "--", ".")
        hooks = os.path.join(self.git_dir, "hooks")
        os.makedirs(hooks, exist_ok=True)
        for sample in os.listdir(hooks):
            os.remove(os.path.join(hooks, sample))
        with open(os.path.join(hooks, "commit-msg"), "w", encoding="utf-8") as fh:
            fh.write(POST_ROOM)
        os.chmod(os.path.join(hooks, "commit-msg"), 0o755)
        # in the throwaway's own .git/config, so replies by hand go through the post room
        self.git("config", "core.hooksPath", hooks)
        self.git("config", "user.name", "A Neighbour")
        self.git("config", "user.email", "neighbour@example.invalid")
        with open(os.path.join(self.git_dir, MARKER), "w", encoding="utf-8") as fh:
            fh.write("A throwaway repository, built by projects/moon-letter/moon.py. Safe to delete.\n")
        return self

    # --- the readings ----------------------------------------------------------------------
    def moon(self):
        out = self.git("log", "--graph", "--no-color", "--date-order", "--all", "--format=tformat: ")
        return "\n".join(line.rstrip() for line in out.splitlines()) + "\n"

    def wrapped(self):
        out = self.git("log", "--graph", "--no-color", "--date-order", "--all", "--format=%s")
        return "\n".join(line.rstrip() for line in out.splitlines()) + "\n"

    def letter(self):
        return self.git("log", "--reverse", "--no-color", "--date-order", "--all", "--format=%s")

    def phases(self):
        return self.git("shortlog", "-s", "-n", "--all")

    def hashes(self):
        return self.git("for-each-ref", "--format=%(objectname) %(refname:short)", "refs/heads")


def build(path=None):
    """Build the repo; with no path, in a temp dir (the caller must clean up via cleanup())."""
    if path is None:
        path = os.path.join(tempfile.mkdtemp(prefix="moon-letter-"), "repo")
    return Repo(path).build()


def cleanup(repo):
    parent = os.path.dirname(repo.path)
    if os.path.basename(parent).startswith("moon-letter-"):
        shutil.rmtree(parent, ignore_errors=True)


def keep():
    """Build into work/moon-repo, replacing only a previous moon repo there."""
    if os.path.exists(KEEP_DIR):
        if not os.path.exists(os.path.join(KEEP_DIR, ".git", MARKER)):
            raise RuntimeError(f"{KEEP_DIR} exists and is not a moon repo; leaving it alone")
        shutil.rmtree(KEEP_DIR)
    return build(KEEP_DIR)


def main(argv):
    args = list(argv)
    into = None
    if "--into" in args:
        i = args.index("--into")
        into = args[i + 1]
        del args[i:i + 2]
    kept = into is not None or "--keep" in args
    repo = build(into) if into else keep() if "--keep" in args else build()
    try:
        if "--graph" in args:
            print(repo.moon(), end="")
        elif "--wrapped" in args:
            print(repo.wrapped(), end="")
        elif "--phases" in args:
            print(repo.phases(), end="")
        elif "--hashes" in args:
            print(repo.hashes(), end="")
        else:
            print("THE MOON'S LETTER OF COMPLAINT, as drawn by: git log --graph --all")
            print()
            print(repo.moon())
            print("...and read by: git log --reverse --all --format=%s")
            print()
            print(repo.letter())
        if kept:
            print(f"(the repository is kept at {repo.path}; reply with: "
                  f"git -C {repo.path} commit --allow-empty -m \"...\")")
    finally:
        if not kept:
            cleanup(repo)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except BrokenPipeError:
        sys.exit(0)

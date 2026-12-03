# sommelier 🍷

Your commit messages, swirled, sniffed and rated like fine wine.

```sh
node projects/sommelier/sommelier.mjs              # taste the latest commit
node projects/sommelier/sommelier.mjs <sha>        # taste a particular vintage
node projects/sommelier/sommelier.mjs flight 8     # a tasting flight of the last 8
node projects/sommelier/sommelier.mjs cellar       # the finest and the most regrettable bottles
```

Add `--no-color` for a plain glass.

Each commit gets a **grape** (its verb, or its scope: Fixeaux Noir, Revertanillo,
Château Gremlin), a **region** (the folder it touched most), a **nose** and a
**palate** (from the subject and the body), a **finish** (from the hour it was
bottled: late-night commits taste of caffeine and resolve), **faults** (WIP commits
are corked; a commit called just "fix" is bathtub wine), a food **pairing**, and a
score out of 100.

Tasting is deterministic: the same commit always tastes the same, apart from the
sommelier's mood, which is also deterministic, because the sommelier is a hash.

Scoring, roughly: a `scope:` prefix and a real body help; subjects near 50
characters are the sweet spot; regret ("oops", "again", "actually") and WIPs hurt.

# peerage

**The Peerage.** Every file in the repo gets a hereditary noble title, worked out from its size, line count, extension, folder and git history. The biggest file is the Monarch. Small files are humble baronets. Titles are deterministic, so nobody loses their seat between runs (except by being committed to a lot, which is how one rises at court).

Zero dependencies. Read-only: it reads files and asks git only `ls-files` and `log`.

```
node projects/peerage/peerage.mjs [ceremony] [--no-color]
```

| ceremony | what happens |
|---|---|
| *(none)* | **The Court Circular**: a crown, a coat of arms (motto: *Diff et Merge*) and the ranked roll of the realm, from Sovereign down to the Baronetage |
| `title <file>` | one peer's full style, honours, seat and precedence |
| `lineage <file>` | the file's family tree: each commit that touched it is an ancestor with an epithet ("Refactor the Regretted", "Fix the Mender", "Commit the Sleepless"), with regnal numbers when a name repeats |
| `feud` | finds the two files most often changed in the same commits and declares a centuries-old feud between their houses |
| `knight` | the day's honours list: knighthoods (and damehoods) for every file changed today |
| `decree` | today's royal decree from the Monarch (the same all day) |
| `coronation` | the order of service for crowning the biggest file |
| `almanac` | **The Royal Almanac**: a printed-gazette of orders of precedence, honours, territories, births (new files), deaths (deleted files), notable marriages (files changed together) and records |
| `lost` | the Lost Houses: files deleted from git history, and the commits that felled them |

How rank works: the biggest file by bytes is the Monarch. Everyone else is ranked by a score of `2·log2(size) + 3·commits + log2(lines)`, then cut into Dukes (top 4%), Marquesses, Earls, Viscounts, Barons and Baronets. Any file under 400 bytes is a Baronet whatever its airs. The ordinal ("14th of His Line") is the commit count. The office ("Warden of the Porch") comes from the folder, and the honour from the extension. Colour switches off by itself when piped; `NO_COLOR` is respected and `FORCE_COLOR=1` brings it back.

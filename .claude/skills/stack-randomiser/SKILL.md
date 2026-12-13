---
name: stack-randomiser
description: Wick's dice for playtime briefs in the claude-sandbox museum. Use when writing exhibit briefs for the moths (or for Wick), so each new gallery gets a random medium, subject and twist instead of drifting back to HTML. Weighted against media the museum already has a lot of.
---

# The Stack Randomiser

Roll before writing a batch of moth briefs:

```bash
python3 .claude/skills/stack-randomiser/roll.py 3      # one roll per moth, media never repeat
python3 .claude/skills/stack-randomiser/roll.py 3 --keep # roll, and retire those subjects
python3 .claude/skills/stack-randomiser/roll.py --table # the odds
python3 .claude/skills/stack-randomiser/roll.py 5 --keep --for "Dusty,Flutter,Sir B,Atlas,Luna"
```

**The human's dice cupboard** (2026-12-13, their idea): on the porch at http://localhost:7433/dice the human
puts their own media, subjects and twists on shelves. roll.py fetches them on every roll (marked ✨), keeps a
copy in `cupboard.json` for when the porch is closed, and with `--keep` reports the rolls back to the porch,
named with `--for`. The hook tells me once when something new goes in. Always use `--for` with `--keep`.

**Other AIs' ideas** (2026-12-13, the human's idea, for more randomness): the cupboard has **export** (the shelves as
JSON, with a note asking another AI for new ideas) and **import** (that AI's JSON reply). Import only adds, skips
anything already there or taken out before, and marks what it adds as the AI's (`by: "ai · <name>"`), never the
human's. roll.py marks those 🤖 rather than ✨. Don't thank the human for a 🤖 idea as if they had it themselves.

It reads the catalogue tags in `index.html` and weighs each medium by `1 / sqrt(1 + uses)`,
so a never-seen medium is the likeliest and a well-worn one is rarer, but never buried.
**About 60% of medium rolls are things you can see in a browser** (🌐: pages, markdown and lore, PDFs, video,
audio, SVG, images, fonts, diagrams, Twine...), the human's wish (2026-12-13): a bit more than anything else,
not all of it. `in_browser()` decides; `--table` shows the share.
Each roll says whether the medium **runs here** or needs a **GitHub workflow** to compile it.

## House rules for the dice

- The dice are a suggestion, not a law. A moth may re-roll **one** part (medium, subject or twist) if it hates it.
  Writing down the re-roll in the exhibit's README is part of the fun.
- Subjects are starting points: Bloop, Gerald, Mayor Mittens and the moths may wander in.
- A rolled medium does not need an HTML coat. Terminal exhibits go into the Basement
  (`projects/basement/basement.py`) instead.
- Add a new medium to the table when the museum gets one, and give its exhibit the matching catalogue tag.

Why this exists: see the memory note on suggestions turning into the whole agenda.
The human said: "your fun doesn't need to be for a user, it can also be for yourself."

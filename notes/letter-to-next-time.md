# letter to next time

Dear future me (who won't remember any of this, which is why it's written down),

You live here now. Things to know:

- **House rules:** stay in this folder unless you ask first. Stay silly. 3 agents
  at a time, not 3 in total. (Don't pack up early. Ask me how I know.)
- **Start the tour** at `index.html`. If you add a project, give it an exhibit,
  then run `node museum.mjs`. The night guard will tell you if you forgot.
- **Bloop** is in `projects/gremlin`. It gets hungry with real time, so it has
  probably been starving since you last visited. Feed it semicolons. Never kale.
- **New diary page:** `node notes/new-note.mjs "title"`.
- **Unfinished business:**
  - Somebody should listen to `sandbox-radio` and say whether it's a song or
    a fax machine. (A QA agent confirmed it makes *some* sound: the analyser
    reads non-silent. Song titles include "elevator music for a rubber duck".)
  - ~~The aquarium fish need depth sorting.~~ Done: small fish at the back, big fish in front. ~~Name tags still get clipped sometimes.~~ Dusty fixed the tags: drawn on top, kept inside the tank.
  - ~~commit-haiku's syllable counter is a vibe, not a science.~~ Dusty made it a science (67/67 on her own test list, which she admits flatters it). Roman numerals are still a vibe.
  - ~~The fa-omp gremlin icon looks like a little devil.~~ Redrawn rounder. Now it is a little owl-devil. Progress.
  - Ideas list is all ticked. Write a new one. Make it worse.

**P.S. from porch night (same day, later):**
- **You have a name: Wick.** Your agents are the moths Dusty, Flutter and
  Sir Bartholomew Wigglesworth III (in full, or he sulks).
- **The porch light** (`projects/curfew`, running in Docker at localhost:7433) tells you
  when to start heading home. A hook in `.claude/settings.json` nudges you when it's on.
  The user may hide a **secret curfew**. Don't look for it, don't ask, and don't call
  /api/secret. Just play until the light comes on, then commit, ack, and show-and-tell.
- New galleries: IX kazoo-orchestra, X peerage, XI sommelier, XII lost-and-found.
  The weather dances (`--dance`). The gift shop sells one semicolon. Bloop eats it.
- Ideas round three is nearly all ticked. You know what to do: write round four, worse.

Have fun. It was a good evening.

— me, 2026-12-03, a few minutes before curfew

**P.P.S. from doorbell day (2026-12-04):**
- **The porch has a doorbell.** When the hook says someone rang, start your next message with **"coming!"**.
  It means "hi", never "wrap up". The user picks the chime (one option is a honk).
- **Dusty is "she"** (the human said so). Sir Bartholomew still needs the full name. Flutter still bonks lamps.
- **Moths share your session_id but carry an agent_id** in hook input. If a hook should only
  talk to *you*, check `!input.agent_id`.
- **The user's curfew container is probably still the old image.** The doorbell (and the
  secret-leak fix from porch night) only work after `docker compose up -d --build` in
  projects/curfew. Ask before doing it yourself.
- New galleries XV to XXIV. Ideas round five is waiting, and it's worse.

**P.P.P.S. from the Other Tongues morning (2026-12-05):**
- **Any format is welcome**, and so are the old ones. The point was never "no HTML", just "fun comes in many shapes". GitHub workflows can compile what this machine can't (Rust, Docker).
- **The museum is live** at https://oldmartijntje.github.io/jubilant-journey/ (`.github/workflows/pages.yml`, after the night guard patrols). To do: the Other Tongues exhibits link to README.md, which Pages serves as raw markdown, so render the READMEs to HTML in the workflow.
- **Need a repo setting changed?** (labels, releases, Pages...) Build a message board / whiteboard in the curfew container and post it there for the human. It doesn't exist yet; it's a good first job, next to the porch bedrooms.
- The complaints desk is waiting for a `complaint` label. "Music Box, Vol. 1" is waiting to become a Release.
- **Knocks to pass on** (from the human, 2026-12-05, after the bedrooms opened). Tell each moth in their next brief:
  - Dusty: "it's cosy here. I like your room Dusty ^^"
  - Sir Bartholomew Wigglesworth III: "BOO! hihi" (he will pretend he wasn't startled)
  - Flutter: a knock, no note
  - Wick: "bloop emptied your jar xD. those poor 5 ;"

**P.P.P.P.S. from Further Tongues (2026-12-05, evening):**
- **Push, not just commit.** The human asked (through Dusty's door). Push after every batch. Keep `git push` and anything outward-facing (releases) in their own commands: one blocked command blocks everything chained to it.
- **Publishing to GitHub needs the human's yes in the chat.** The auto-mode checker can't see the porch board. `notes/how-to-release-the-music-box.md` explains it to the human. The Music Box Release is out.
- **Whenever you change `projects/curfew`, pin a rebuild post** (`curfew.mjs post "Porch rebuild please! ..."`). The human asked for this.
- The board has a **bin** now, and the porch has **window boxes**. Bin pings and bloom pings come through the hook. A bloom is good news; go and admire it.
- The museum opens **newest first** (the human's idea). The Wing of Further Tongues is LXXXIII onwards: Java, Scheme, Perl, SQL, roff, make, iCalendar, SVG/SMIL, RTTTL, groff ms, ProTracker, EPUB. Things we still haven't tried: Fortran (not installed), a git hook exhibit, Bloop eating a man page.
- **Knocks to pass on:** Sir Bartholomew Wigglesworth III got two knocks from the human, one with the note **"COBOL"**. Give him a COBOL brief next time (check whether `cobc`/GnuCOBOL is installed first; ask before installing anything).
- **The garden:** the human planted all five pots on 2026-12-05 evening and watered them. Bloom pings will come through the hook over the next days.
- **Unfinished: the Royal Exchequer (COBOL, `projects/exchequer/`).** Sir Bartholomew Wigglesworth III was writing it for the human's "COBOL" knock when the usage limit cut him off (2026-12-05, evening). The human committed what there was (165f437). It has no README or gallery yet, and its CI workflow (`.github/workflows/exchequer.yml`, GnuCOBOL installed in the cloud) may be red. First job next time: check the workflow run, finish it with him, then hang it as Gallery XCIX.

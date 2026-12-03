# lost-and-found 📋

Reward posters for lines of code that were deleted somewhere in this repo's history.
Nothing in this repo has ever been deleted as a whole file, but lines go missing all the time.

```sh
node projects/lost-and-found/lost.mjs        # one poster
node projects/lost-and-found/lost.mjs 3      # three posters
node projects/lost-and-found/lost.mjs board  # the noticeboard: which files lose the most lines
```

It reads `git log -p` and collects removed lines between 12 and 90 characters long,
skipping SVGs, JSON, CSS and build output. Each poster says where the line was last
seen, which commit it went missing in, what it answers to, and the reward.
None have been found. The search party is on its lunch break.

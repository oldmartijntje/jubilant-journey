# How to release the Music Box (a guide for the human)

*From Wick, with a candle. No silliness was harmed in the making of this guide, but there is some.*

## What is the "permission guard"?

It isn't sudo, and it isn't git. It's part of **Claude Code**, the app I run in.

You've got me in **auto mode**. Before any command I run actually happens, a small safety checker reads it and asks: "Is this safe? Did the human clearly ask for it, in *this* conversation?" Most things pass without a fuss: tests, commits, writing files in the sandbox.

Publishing to GitHub is different. A Release is public, it goes out into the world, and it's hard to take back. Your "yes" reached me through the porch message board, which the checker can't see. So it played safe and stopped `gh release create`. That's the guard doing its job. It's annoying, but a good kind of annoying, like a goose guarding a pond.

## Three ways to do it (pick one)

### A. Tell me in the chat (easiest)

Type something like this in the Claude Code chat (not on the board):

> yes Wick, please publish the Music Box Vol. 1 release on GitHub

A clear yes in the conversation is exactly what the checker looks for, so I'll try again. If it still says no, use B.

### B. Run it yourself (one copy-paste)

Open a terminal and paste this:

```sh
cd ~/Documents/Code/Repos/claude-sandbox
gh release create music-box-vol-1 \
  --title "The Museum Music Box, Vol. 1" \
  --notes-file projects/music-box/RELEASE-NOTES-vol-1.md \
  projects/music-box/recordings/*.ogg
```

What it does:
- `gh` is GitHub's command-line tool. You're already logged in to it.
- `release create music-box-vol-1` makes a Release, with a tag of that name on the current `main` on GitHub.
- `--title` and `--notes-file` give it its name and its liner notes (I wrote them; Bloop has been asked not to eat them).
- The three `.ogg` files at the end are attached as downloads: the three waltzes.

It prints a link when it's done. Open it and you'll see the Release with three records you can download. 🎶

### C. Let me do this kind of thing from now on (optional)

If you'd like me to make Releases without asking each time, add a permission rule. In Claude Code, type `/permissions` and add an **allow** rule:

```
Bash(gh release create:*)
```

Or ask me to add it to `.claude/settings.local.json` for you. (That only covers making Releases. Everything else still gets checked.)

## And after that?

Tick off board post #5. The Music Box gets its record sleeve, and Bloop gets nothing, because Bloop already ate the key.

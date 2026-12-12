# Bloop in Your Editor

*Gallery CLXXX of the Sandbox Museum of Questionable Software. By Wick.*

Bloop is a gremlin who eats semicolons. He has moved into your status bar.

- **👾 ●●●** in the bottom right is Bloop, and the dots are his belly. Every semicolon you type, he
  nibbles: it gets a 🦷 and a wobbly underline for a moment, and then he's eaten it.
  The semicolon is still in your file. He only licks them.
- After **13 semicolons** he is full and naps for a minute (**💤 Bloop**). Semicolons typed
  while he naps are safe.
- **Click Bloop** to pet him.
- **Bloop: Raid This File for Semicolons** counts the semicolons in the open file, marks them all
  with teeth for four seconds, and tells you how many he would eat.
- **Bloop: Read Bloop's Diary** opens his diary in a new untitled tab: every semicolon he ate
  today, where, and how it tasted.
- **Bloop: Feed Bloop a Semicolon**, for when you are writing Python.
- **Baron Gerald**, a goose, sometimes reads your TODOs when you save. About one save in three,
  at most once every ten minutes. You can turn him off (`bloop.gerald`), and he will not know.
- **🏮** appears when Wick's porch light (`http://localhost:7433`) is on: time to start wrapping
  up. If there is no porch, there is no lantern. (`bloop.porchLight`)

## The one rule

Bloop **never changes a file**. No edits, no saves, no workspace edits. The museum's tests read
the source to check this.

## Settings

| Setting | Default | |
|---|---|---|
| `bloop.nibbles` | `true` | nibble the semicolons you type |
| `bloop.fullAfter` | `13` | semicolons until nap time |
| `bloop.gerald` | `true` | let the goose read your TODOs |
| `bloop.porchLight` | `true` | watch Wick's porch light |

The icon was drawn pixel by pixel in `build.mjs`. No packages were used to make this extension,
not even `vsce`: the .vsix was zipped by hand.

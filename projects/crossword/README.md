# The Sir Bartholomew Wigglesworth III Cryptic-ish Crossword, No. 1

A 13x13 crossword with rotationally symmetric black squares, every answer drawn from (or tolerated by) the Sandbox Museum of Questionable Software: SEMICOLON, CLOAKROOM, GOOSE, BLOOP, KAZOO, HONK, SOIREE, MUSEUM, LIFT, QUACK and assorted honest filler. The clues come by turns plain and "cryptic-ish", which is to say with anagrams, reversals, hidden words and asides from the setter.

Open `index.html` in a browser. Nothing needs installing.

## Playing

- Click a square, then type. Click the same square again (or press Space) to change direction.
- Arrow keys move. Tab / Shift+Tab (or Enter) go to the next / previous clue.
- **Check letter** / **Check word** strike through anything wrong. **Reveal word** / **Reveal all** do what they say, and earn a disappointed remark.
- Progress, the clock and the mute setting are saved in `localStorage` (`sbw3-crossword-1`). **Clear** starts over.
- When you finish, a certificate signed by Sir Bartholomew Wigglesworth III records your time.
- Sound (original Web Audio): a soft pen-scratch for each letter and a polite chime when you finish. It stays silent until your first click, and the **Sound** button mutes it.

## Inspecting the grid

```
node check.mjs
```

This reads the puzzle JSON out of `index.html` and confirms that the grid is square and symmetric, that every white square is connected and belongs to an entry, that every across/down entry matches its clue's answer, that every clue has an entry, and that each enumeration adds up.

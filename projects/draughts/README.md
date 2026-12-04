# ROYAL DRAUGHTS AT THE MUSEUM

A green-baize table in the Games Room, a polished board, and an opponent of impeccable manners: Sir Bartholomew Wigglesworth III, who commands the Semicolons and comments on everything.

Open `index.html`. One file, no build step, no dependencies, no images.

## The sides

- **You play the Geese**: white pieces with a goose on them.
- **His Lordship plays the Semicolons**: dark pieces stamped with a gold `;`.
- By the old English custom the dark pieces move first, so the Semicolons open.

## The rules (English draughts)

- 8×8 board, play on the dark squares only, 12 pieces a side.
- Men move one square diagonally forward. Kings move one square diagonally in any direction.
- **Captures are compulsory.** If you can jump, you must, and the pieces that can are outlined in green.
- **Multi-jumps must be finished.** If a jump lands where another jump is possible, keep going.
- A man that reaches the far row is **crowned** (a tiny gold crown appears). Crowning ends the move, even in the middle of a chain.
- You **lose** when it's your turn and you have no legal move: no pieces left, or all of them blocked.
- 80 plies of king-only shuffling without a capture is declared a draw.

## Playing

- Click a piece, then click where it should go. For a multi-jump, click each landing square in turn.
- **Polite / Earnest / Ruthless (one apologises in advance)** sets how deep the minimax search with alpha-beta pruning looks (2, 5 and up to 9 plies, with a time limit; captures are always followed to the end). Polite also adds a little well-meaning noise.
- **Undo** takes back your last move (and His Lordship's reply). He'll allow it, with a remark.
- The **move list** uses standard numbering: squares 1–32, `11-15` for a move and `22x15x8` for a jump chain. Small numbers on the board help.
- The game, the commentary and the difficulty are saved in `localStorage` (`draughts-royal-v1`). Reload and the board is just as you left it.
- **Sound** is a soft wooden click per move and a polite chime at the end, all made with Web Audio. Nothing plays until you first click, and the mute button is remembered.

## The commentary

Sir Bartholomew Wigglesworth III judges your moves with a quick search of his own: a strong move gets a reluctant nod, a blunder gets sympathy that isn't very sincere. There are remarks for captures, multi-jumps and crownings, a gracious victory speech if he wins and a deep bow of concession if he loses.

Now and then Bloop climbs onto a capture tray and tries to eat a captured piece. Click Bloop to stop it. Otherwise it gives the piece back after a few seconds, slightly damp.

## The test

```
node projects/draughts/rules.test.mjs
```

The test lifts the rules engine straight out of `index.html` (between the `RULES-BEGIN` and `RULES-END` markers), so the page and the test always agree. It covers the starting position, forced capture, multi-jump chains, crowning (including crowning ending a chain), kings moving backwards, losing by having no moves, and the AI finding a free piece and a winning double jump.

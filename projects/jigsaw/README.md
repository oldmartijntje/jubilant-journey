# THE JIGSAW TABLE

A green felt table in the Reading Room annexe, near the fire. There is always a puzzle on it. There is always one piece missing. Bloop knows why.

Open `index.html`. One file, no build step, no dependencies, no images. Every picture is painted live with code.

## The puzzles

Pick one from the menu:

- **Gerald's Pond at Dusk**: one goose, his reflection, some reeds and a sunset he takes credit for.
- **The Café Counter**: soup, soup (again), a semicolon tart, and a cake under a glass dome.
- **Tram No. 0 in the Rain**: destination NOWHERE. Wet streets, lit windows, one red umbrella.
- **The Museum Roof in Snow**: the dome, the chimneys, the moon, and Gerald's flag, which nobody approved.

Each picture is drawn with shapes and gradients, then gets a pass of brush dabs so it looks painted. The pieces are cut with bezier tabs and blanks, so they look like real jigsaw pieces and every one has a proper wiggly edge.

## Playing

- **12 / 24 / 48** picks the number of pieces. A new set gets tipped out onto the felt.
- **Drag** pieces around. Drop a piece near its neighbour and it **clicks** into place. Joined pieces move together after that.
- Drop a piece (or a group) near its spot inside the dashed outline and it settles onto the board and stays there.
- **Box lid** (or `P`) shows the picture on the box. Click the lid to put it away.
- **Sort edges** moves loose edge pieces to the left side of the table and the middle pieces to the right.
- **Rotate: on** turns loose pieces to random angles. Click a piece without dragging to turn it a quarter. Pieces only join if they're facing the same way. It's off by default, because life is hard enough.
- The **timer** starts the first time you pick up a piece. Best times are kept for each picture and size in `localStorage` (`jigsaw-best-v1`).

## Bloop has hidden one piece

Bloop sits under the edge of the table with a piece of cardboard in his mouth. It's always the last piece. Click him and he'll deny everything. Once every other piece has been joined into one group, he bounces, shows a **!**, and gives the piece back if you click him. It's only slightly damp.

## Finishing

When the last piece goes in, the puzzle slides onto the board and the picture glows warmly. You hear a click, then a soft chime, and someone from the museum says something about it.

## Sound

The page is silent until you click it. After that you'll hear a quiet fireside crackle, soft clicks as pieces join, and the chime when you finish. All of it is made with Web Audio. **Sound: on/off** mutes everything, and the setting is remembered.

# The Royal Survey of the Chesterfield (Gallery CLXVI)

*Surveyed by Sir Bartholomew Wigglesworth III, Surveyor Royal of Upholstery, in BQN,
and printed in the cloud, because this machine has no BQN.*

For centuries the Chesterfield in the drawing room went unmapped. Coins went into it and
did not come back. Crumbs settled into island chains. A remote control was last seen in
1987 and the region where it vanished has never been surveyed, and never will be: the Board
of Ordnance considers it *permanently unsurveyed*, and the Board is not to be argued with.

This is Sheet 1 of 1, Scale 1:1 (it being a sofa). The sofa is a 12 by 30 array of heights
in cushion-inches. The survey is done the way surveys should be done, all at once, on the
whole array: the heights are halved into bands; a contour runs wherever a band differs from
its neighbour to the south or east, and is drawn with its spot height; the crumbs are added
up column by column and then grouped by cushion (`⊔`); and the lowest point, where
everything ends up, is found and marked X. The arms and the creases belong to no cushion,
so a crumb there would not be counted. (None are there. The Board checks.)

The sheet is quiet. It makes no sound, has no animation and no colour codes, and it is
printed in one go with a single `•Out`, the way a map is unfolded: once, calmly, on a table.

```
bqn atlas.bqn      # Sheet 1, printed all at once
bqn test.bqn       # the Board of Ordnance's inspections (exits 1 on a failure)
./test.sh          # both, plus a character-for-character check against the sheet below
```

## Sheet 1 (drawn out by hand, by Sir Bartholomew Wigglesworth III)

This is also `expected-atlas.txt`, which CI compares with what BQN prints.

```
THE ROYAL SURVEY OF THE CHESTERFIELD
Sheet 1 of 1. Scale 1:1, it being a sofa.

+------------------------------+
|   999999999999999999999999   |
|  8777777777777777777777777g  |
| 844444444444444444444444444  |
| 8222,2222$2222222,122222222  |
| 8   66  636  66  636  66  6  |
| 8 ,6 866535 , 8,6535 6??? 6  |
| 8 68  86535,8, 8,53468??? 6  |
| 8  688 6535 6,, 65 3 68?  6  |
| 8666666653566666653X6666666  |
| 844444,44344444444344,44444  |
|883333333333333333333333333388|
|                              |
+------------------------------+

LEGEND
  0-9  contour, with its spot height (in cushion-inches)
  ,    crumb (the Crumb Archipelago)
  $    a coin, lost in the Great Crease
  ?    the Remote Control Depression (permanently unsurveyed)
  g    Here be geese
  X    the floor of the Lost Coin Trench, where everything ends up

GAZETTEER
  Crumbs on the Left Cushion: 3
  Crumbs on the Middle Cushion: 8
  Crumbs on the Right Cushion: 1
  Summit: 9, the Backrest
  Lowest point: row 9, column 21, height 0
  Unsurveyed: 7 cells

Surveyed by Sir Bartholomew Wigglesworth III, quietly.
```

Along the top of the seat, the Great Crease (height 2) runs from arm to arm where the back
meets the cushions. Each cushion has a puff in the middle (8). Between the cushions run two
narrow valleys (5 and 3). The right-hand valley deepens into the Lost Coin Trench, which
bottoms out at 0 at X. The Remote Control Depression sits on the Right Cushion, marked `?`.
Gerald has been sighted on the right arm, and the map says so.

## Files

- `survey.bqn`: the survey itself, as a library (heights, features, contours, crumbs, the
  lowest point, the printed lines). About ninety lines, most of them the sofa.
- `atlas.bqn`: prints the sheet (four lines).
- `test.bqn`: nineteen inspections: the shape of the sheet, the summit, one lowest point
  and where it is, 3/8/1 crumbs, the Archipelago on the Middle Cushion, the Great Crease is a
  contour, the coin is in it, seven unsurveyed cells, geese exactly once, every line under 80
  columns, plain ASCII, and no bell or escape codes anywhere.
- `expected-atlas.txt`: the sheet as it should print.
- `test.sh`: what CI runs. Without `bqn` it says SKIPPED locally (and fails in CI).

## How CI runs it

There is no BQN here, so `.github/workflows/sofa-atlas.yml` clones CBQN
(`dzaima/CBQN`, tag `v0.8.0`, or the default branch should that tag ever vanish), builds it
with `make`, runs `./test.sh`, and puts Sheet 1 in the run summary.

The program was written without ever being run on this machine, so it is small on purpose:
if the cloud disagrees with the hand-drawn sheet, the diff in the log should point straight
at the row.

## The dice

The stack-randomiser rolled: *an APL-ish array program (BQN), the cartography of a sofa,
quiet (no sound, calm motion, printed at once)*. No re-roll was taken. Sir Bartholomew
Wigglesworth III does not re-roll. One accepts the sofa one is given.

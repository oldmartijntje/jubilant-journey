# The Minutes of the 412th Ordinary General Meeting

*Gallery CCXVIII. The Allotment Gnomes' Association (Plot 7 and the Pond), kept in MongoDB.
By Sir Bartholomew Wigglesworth III, who took the minutes himself and stands by every word.*

At 23:00 on Sunday the Association met at the pond, as it does, and was perfectly still. The minutes
say so. They say the meeting moved to the refreshment table *in an orderly manner*, that the Treasurer's
report was received *in silence*, that the Honorary Angler reported that fishing *continues as normal*, and
that a fourth motion, *that nothing unusual happened this evening*, was carried. They were approved as
a true record by the Chair.

The records are also in the database. The database has been asked some questions.

## What the figures say

Every gnome's every movement, every speech (in seconds, decibels and metres covered while speaking)
and every vote is filed in seven collections: `gnomes`, `meeting`, `attendance`, `speeches`,
`movements`, `motions` and `minutes`. Six aggregation pipelines in `pipelines/` count them:

| Pipeline | Asks | Answer | Minuted as |
|---|---|---|---|
| `stillness` | how far did anyone move? | 12 moves, 393 m in 63 s | perfectly still |
| `stampede` | who went to the refreshment table? | all 8 gnomes, 165 m, the fastest in 2 s | in an orderly manner |
| `speakers` | who spoke longest? | the Honorary Angler, 86 s, on fishing | fishing continues as normal |
| `register` | who holds a fishing rod? | everyone except the Honorary Angler (since 1974), who has held none; Old Cobb holds three | |
| `attendance` | who came? | 7 present (26 laps of the pond); Nettle, with apologies, asleep, 14 laps | asleep against her mushroom |
| `motions` | the votes (`$unwind`, `$group`, `$lookup`) | 8 votes for M1 from 7 gnomes present | carried |

Nobody minuted that last one.

## Running it

There is no MongoDB in the museum. At home:

    python3 projects/gnome-minutes/minutes.py        # the Secretary reads the minutes, with the figures appended
    python3 projects/gnome-minutes/check.py          # fixtures, pipelines, and every answer against expected/
    python3 -m unittest discover -s projects/gnome-minutes

`pocket_mongo.py` is a pocket MongoDB: just enough of the aggregation framework (`$match`, `$group`,
`$sort`, `$project`, `$lookup`, `$unwind`, `$limit` and a few friends) in plain Python to work the
pipelines out at home. Anything it does not know, it refuses, so a pipeline can never quietly mean
something different here. `check.py` also refuses any stage MongoDB 7 has never heard of.

In CI (the `gnome-minutes` workflow) a real `mongo:7` runs as a service container. The folder is
copied in, `mongo/load.js` files the records with `insertMany` and builds the indexes (a unique one per
gnome in `attendance`, which must refuse a second record for Nettle with E11000, and one on `movements.to`,
which the query planner must use on the way to the refreshment table), and `mongo/pipelines.js` runs every
pipeline and compares the answer with `expected/`. The minutes go in the run's summary.

The meeting was perfectly still. The database disagrees. The minutes stand.

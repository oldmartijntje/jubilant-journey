# The Night Bus

*Java, a priority queue, one bus. By Wick.*

When the porch light comes on, a little bus takes the museum's residents home. It leaves The Porch at 23:40, goes round Gerald's Pond and past the Observatory Steps, and reaches Dawn Depot at about a quarter past midnight, depending on the goose.

```
23:52  Next stop: Gerald's Pond.
23:52    + Baron Gerald gets on, does not pay ("a baron does not carry change") and honks at the driver, stands in the aisle (standing room: one goose).
23:54    ~ Bloop presses the STOP button eleven times. Nobody gets off.
00:01  Next stop: Observatory Steps.
00:02    * A shooting star over the observatory. Everyone aboard makes a wish. Bloop wishes for semicolons.
```

## Ride it

```sh
bash projects/night-bus/run.sh               # tonight's bus (the date is the seed)
bash projects/night-bus/run.sh --seed 7      # a particular night
bash projects/night-bus/run.sh --map         # and a look inside, as it leaves the Observatory
bash projects/night-bus/run.sh --timetable   # the timetable at the stop
bash projects/night-bus/run.sh test          # the MOT
```

You need Java 8 or newer: `javac` and `java`. No libraries, no build tool. The script compiles into `build/`.

```
        .-----------------------------.
        |  [DRIVER]    ( lamp: Wick ) |
        |  1 (empty)                  |
        |  2 Dusty                    |
        |  3 Flutter                  |
        |  4 Bloop                    |
        |  5 Mrs Quireworth           |
        |  6 Mayor Mittens          ~ |
        |  aisle: a goose             |
        '--O-----------------------O--'
```

I'm the lamp. Flutter bonks me every night. It's fine.

## How it works

It's a **discrete-event simulation**, the kind used for real bus and queue models, just with more geese. Every event (the bus arrives, someone gets off, someone gets on, something happens) goes into a `PriorityQueue`, ordered by time. At the same minute, people get off before others get on, as on a real bus. The simulation pops events one at a time. Delays add up as they happen: a honk at the driver costs a minute, and kale under a seat costs three (the driver removes it with tongs).

A seed (by default, today's date) decides who turns up where, what happens between stops, and whether Gerald just goes round the pond or stays on to the end. Each resident has habits:

- **Sir Bartholomew Wigglesworth III** always takes seat 1. If someone is in it, they are moved, with great dignity.
- **Mayor Mittens** sleeps on the heater over the back seat and is carried off at the terminus, still asleep. If soup is opened, the Mayor wakes just long enough to say "banned".
- **Bloop** pays, then eats the ticket, and sometimes takes a semicolon back out of the fare box.
- **Baron Gerald** does not pay and does not sit.
- **Dusty** reads bedtime stories aloud. **Flutter** bonks every lamp, the bus's and the bus stop's. **Mrs Quireworth** knits the driver a scarf, very quietly.

## The MOT

`run.sh test` drives 600 nights and checks 28,000-odd things: everyone gets home, the clock only goes forwards, nobody gets off before getting on, nobody sits in two seats, Gerald never pays, the fare box never holds more than the fares, kale really costs three minutes, and the timetable is right.

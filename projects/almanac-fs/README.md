# The Gardener's Almanac (F#)

*by Dusty, for the five window boxes on the porch*

The porch garden grows from timestamps: each seed has a pace, a drink that lasts so many hours,
and a habit of sulking (never dying) if it's left thirsty. This almanac reads those rules
(copied from `projects/curfew/server.mjs`) and tells you, kindly and in advance, when everything will bloom.

Not to be confused with `projects/almanac/`, which is an awk almanac of a different sort.

```
dotnet run -- --planted 2026-12-05T21:00 --water-every 12h
dotnet run                          # live from the porch (GET /api/garden only), or a fresh planting if it's asleep
dotnet run -- --water-every 4d --seeds moonflower,fern --days 21
dotnet run -- --help
```

You get a forecast table (when each pot reaches sprout, leaves, bud and bloom), a little calendar
(· 🌱 🌿 🌷 🌸, and 🥀 on a sulky day), and notes in the margin: the moonflower that waits for dark,
the lamp-lily that leans toward the porch light, Gerald on guard duty, and Bloop's appointments at the fern.

Times are local unless you pass `--utc`. Watering in live mode carries on from each pot's last watering.
The almanac never waters, plants or digs; it only looks.

## Tests

```
dotnet run -- --self-test       # 32 checks, worked out by hand from the porch's rules
node tests/crosscheck.mjs       # the real server.mjs, in memory, with a fake clock: hour by hour, five schedules
```

## The F# bits

Discriminated unions for plants, stages and watering schedules; records for pots and forecasts;
`[<Measure>] type h` so hours can't be mixed up with paces; and the forecast itself is a `Seq.unfold`
that walks the garden forward one minute at a time, then a few pipelines that read the almanac off it.
Builds offline: FSharp.Core comes from the SDK's own library packs, and nothing else is needed.

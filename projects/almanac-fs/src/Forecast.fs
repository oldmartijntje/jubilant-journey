/// Walking the garden forward in time, one minute at a time, exactly as the porch would see it.
module Almanac.Forecast

open System
open Almanac.Garden

/// One window box. All times are UTC; the almanac only thinks in local time when it talks to you.
type Pot =
    { Number: int
      Plant: Plant
      PlantedAt: DateTime
      WateredAt: DateTime
      Banked: float<h> }   // growth saved up before the last watering (the porch's banked_h)

type Schedule =
    | Every of float<h>
    | Never

type Snapshot =
    { Growth: float<h>
      Stage: Stage
      Nibbles: int
      Thirsty: bool
      Wilted: bool }

let hoursBetween (a: DateTime) (b: DateTime) = (b - a).TotalHours * 1.<h>
let addHours (t: DateTime) (x: float<h>) = t.AddHours(float x)

/// The porch's grow(): growth only banks while there is water; Bloop takes his share of the fern.
let grow pot (t: DateTime) =
    let r = rules pot.Plant
    let since = max 0.<h> (hoursBetween pot.WateredAt t)
    let raw = pot.Banked + min since r.Drink
    let nibbles =
        match pot.Plant with
        | SemicolonFern -> int (floor (max 0.<h> (hoursBetween pot.PlantedAt t) / nibbleEvery))
        | _ -> 0
    let growth = max 0.<h> (raw - float nibbles * nibbleTake)
    { Growth = growth
      Stage = stageFor pot.Plant growth
      Nibbles = nibbles
      Thirsty = since >= r.Drink
      Wilted = since >= r.Drink + wiltAfter }

/// The porch's water(): bank what the last watering was worth, then start a fresh one.
let water pot (t: DateTime) =
    let since = max 0.<h> (hoursBetween pot.WateredAt t)
    { pot with Banked = pot.Banked + min since (rules pot.Plant).Drink; WateredAt = t }

/// A freshly planted pot (planting waters the seed in).
let planted number plant (at: DateTime) =
    { Number = number; Plant = plant; PlantedAt = at; WateredAt = at; Banked = 0.<h> }

type Day =
    { Date: DateTime   // local midnight
      Best: Stage      // the furthest stage reached that day
      Thirsty: bool
      Wilted: bool }

type Forecast =
    { Pot: Pot
      Schedule: Schedule
      Start: DateTime
      End: DateTime
      StartStage: Stage
      Reached: Map<Stage, DateTime>   // first moment each stage is reached (Start, if it already was)
      Bloom: DateTime option
      OpensAt: DateTime option        // the moonflower keeps its bloom shut until dark
      Waterings: DateTime list
      ThirstyFrom: DateTime list      // the start of each thirsty spell
      WiltedFrom: DateTime list
      Visits: DateTime list           // Bloop, at the fern
      Days: Day list
      Hourly: Stage list }            // stage at Start + 0 h, 1 h, 2 h, ...

let toLocal (tz: TimeZoneInfo) (t: DateTime) = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(t, DateTimeKind.Utc), tz)
let toUtc (tz: TimeZoneInfo) (local: DateTime) = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(local, DateTimeKind.Unspecified), tz)

/// When a bloom that arrives at `bloom` is first open: straight away at night, else at 20:00 local.
let opensAfterDark tz (bloom: DateTime) =
    let local = toLocal tz bloom
    if isNight local then bloom else toUtc tz (local.Date.AddHours 20.)

/// Walk one pot forward minute by minute from `start` for `horizon` hours, watering on `schedule`
/// (the first watering due at `firstWater`), and write down everything worth an almanac entry.
let simulate (tz: TimeZoneInfo) (horizon: float<h>) (schedule: Schedule) (firstWater: DateTime option) (start: DateTime) (pot: Pot) =
    let stop = addHours start horizon
    let following (due: DateTime) (t: DateTime) =
        match schedule with
        | Never -> None
        | Every e ->
            let n = addHours due e
            Some(if n > t then n else addHours t e)

    let ticks =
        (start, pot, firstWater)
        |> Seq.unfold (fun (t, pot, due) ->
            if t > stop then None
            else
                let pot', due', watered =
                    match due with
                    | Some d when t >= d -> water pot t, following d t, true
                    | _ -> pot, due, false
                let snap = grow pot' t
                Some((t, snap, watered), (t.AddMinutes 1., pot', due')))
        |> Seq.toArray

    let firstWhen pred = ticks |> Array.tryFind (fun (_, s, _) -> pred s) |> Option.map (fun (t, _, _) -> t)
    let reached =
        allStages
        |> List.choose (fun st -> firstWhen (fun s -> stageIndex s.Stage >= stageIndex st) |> Option.map (fun t -> st, t))
        |> Map.ofList
    let risingEdges pick =
        ticks
        |> Array.pairwise
        |> Array.choose (fun ((_, a, _), (t, b, _)) -> if pick b && not (pick a) then Some t else None)
        |> List.ofArray
    let (_, first, _) = ticks.[0]
    let startEdge pick = if pick first then [ start ] else []
    let bloom = reached |> Map.tryFind Bloom

    { Pot = pot
      Schedule = schedule
      Start = start
      End = stop
      StartStage = first.Stage
      Reached = reached
      Bloom = bloom
      OpensAt =
        match pot.Plant, bloom with
        | Moonflower, Some b -> Some(opensAfterDark tz b)
        | _ -> None
      Waterings = ticks |> Array.choose (fun (t, _, w) -> if w then Some t else None) |> List.ofArray
      ThirstyFrom = startEdge (fun s -> s.Thirsty) @ risingEdges (fun s -> s.Thirsty)
      WiltedFrom = startEdge (fun s -> s.Wilted) @ risingEdges (fun s -> s.Wilted)
      Visits =
        ticks
        |> Array.pairwise
        |> Array.choose (fun ((_, a, _), (t, b, _)) -> if b.Nibbles > a.Nibbles then Some t else None)
        |> List.ofArray
      Days =
        ticks
        |> Array.groupBy (fun (t, _, _) -> (toLocal tz t).Date)
        |> Array.map (fun (date, ts) ->
            let snaps = ts |> Array.map (fun (_, s, _) -> s)
            { Date = date
              Best = snaps |> Array.maxBy (fun s -> stageIndex s.Stage) |> fun s -> s.Stage
              Thirsty = snaps |> Array.exists (fun s -> s.Thirsty)
              Wilted = snaps |> Array.exists (fun s -> s.Wilted) })
        |> List.ofArray
      Hourly =
        ticks
        |> Array.indexed
        |> Array.choose (fun (i, (_, s, _)) -> if i % 60 = 0 then Some s.Stage else None)
        |> List.ofArray }

/// The almanac's usual question: planted at `at`, watered every so often, when does it bloom?
let forecastPlanting tz horizon schedule (at: DateTime) number plant =
    let first =
        match schedule with
        | Every e -> Some(addHours at e)
        | Never -> None
    simulate tz horizon schedule first at (planted number plant at)

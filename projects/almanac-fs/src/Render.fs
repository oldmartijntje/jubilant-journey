/// Putting the forecast on paper: a table, a little calendar, and a few notes in the margin.
module Almanac.Render

open System
open System.Globalization
open System.Text.Json
open Almanac.Garden
open Almanac.Forecast

let inv = CultureInfo.InvariantCulture

let stamp tz (t: DateTime) = (toLocal tz t).ToString("ddd dd MMM HH:mm", inv)
let clock tz (t: DateTime) = (toLocal tz t).ToString("HH:mm", inv)
let iso (t: DateTime) = DateTime.SpecifyKind(t, DateTimeKind.Utc).ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", inv)

/// "today", "tomorrow", "on Tuesday", or "on Tuesday 15 Dec" when it's more than six days off.
let dayName tz (from: DateTime) (t: DateTime) =
    let d = (toLocal tz t).Date
    let days = (d - (toLocal tz from).Date).TotalDays
    if days = 0. then "today"
    elif days = 1. then "tomorrow"
    elif days <= 6. then "on " + d.ToString("dddd", inv)
    else "on " + d.ToString("dddd d MMM", inv)

let bare (s: string) = if s.StartsWith "on " then s.Substring 3 else s

let scheduleText schedule =
    match schedule with
    | Never -> "by nobody at all"
    | Every e -> $"every %g{float e}h"

let mark (day: Day) =
    if day.Wilted then "🥀"
    else
        match day.Best with
        | Seed -> "· "
        | Sprout -> "🌱"
        | Leaves -> "🌿"
        | Bud -> "🌷"
        | Bloom -> "🌸"

let label (f: Forecast) = $"{f.Pot.Number}  {(rules f.Pot.Plant).Name}"

let table tz (live: bool) (forecasts: Forecast list) =
    let cell (f: Forecast) stage =
        match f.Reached |> Map.tryFind stage with
        | Some _ when live && stageIndex f.StartStage >= stageIndex stage -> "already"
        | Some t -> stamp tz t
        | None -> "not yet"
    let header = sprintf " %-22s %-16s %-16s %-16s %-16s" "pot" "sprout" "leaves" "bud" "bloom"
    [ yield header
      yield " " + String('-', header.Length - 1)
      for f in forecasts ->
          sprintf " %-22s %-16s %-16s %-16s %-16s" (label f) (cell f Sprout) (cell f Leaves) (cell f Bud) (cell f Bloom) ]

/// One row per pot, one column per day, up to the day after the last bloom.
let calendar (forecasts: Forecast list) =
    let lastBloomDay =
        forecasts
        |> List.map (fun f -> f.Bloom |> Option.map (fun _ -> f.Days |> List.findIndex (fun d -> d.Best = Bloom)))
        |> fun bs -> if bs |> List.forall Option.isSome then Some(bs |> List.choose id |> List.max) else None
    let width =
        let total = forecasts |> List.map (fun f -> f.Days.Length) |> List.min
        match lastBloomDay with
        | Some i -> min total (i + 2)
        | None -> total
    let days = forecasts.Head.Days |> List.truncate width
    let pad = String(' ', 23)
    [ yield pad + (days |> List.map (fun d -> d.Date.ToString("ddd", inv).Substring(0, 2)) |> String.concat " ")
      yield pad + (days |> List.map (fun d -> d.Date.ToString("dd", inv)) |> String.concat " ")
      for f in forecasts ->
          sprintf " %-22s" (label f) + (f.Days |> List.truncate width |> List.map mark |> String.concat " ")
      yield ""
      yield " ·  seed   🌱 sprout   🌿 leaves   🌷 bud   🌸 bloom   🥀 wilted (it will forgive you)" ]

/// The margin notes, plant by plant.
let notes tz (light: bool option) (f: Forecast) =
    let r = rules f.Pot.Plant
    let The = if r.Name.Contains "'s " then r.Name else "The " + r.Name
    let on t = $"{dayName tz f.Start t} at {clock tz t}"
    let beforeBloom (ts: DateTime list) =
        match f.Bloom with
        | Some b -> ts |> List.filter (fun t -> t < b)
        | None -> ts
    let alreadyBloomed = stageIndex f.StartStage = stageIndex Bloom
    let moon b =
        match f.OpensAt with
        | Some o when o > b -> $"The moonflower will be ready {dayName tz f.Start b} ({clock tz b}) but will only open after dark, at {clock tz o}."
        | _ -> $"The moonflower blooms {on b}, already in the dark, and opens straight away. The moths are on their way."
    [ // when it blooms, and the plant's own quirks
      match f.Pot.Plant, f.Bloom with
      | _, Some _ when alreadyBloomed -> yield $"{The} is already in bloom."
      | Moonflower, Some b -> yield moon b
      | Pondweed, Some b -> yield $"Gerald's pondweed blooms {on b}. Gerald takes up guard duty at once."
      | LampLily, Some b ->
          let lamp =
              match light with
              | Some true -> " The porch light is on right now, so it's leaning already."
              | _ -> " Switch the porch light on and it will lean toward it."
          yield $"The lamp-lily blooms {on b}.{lamp}"
      | Snowdrop, Some b -> yield $"The snowdrop takes its time: it blooms {on b}. It could go two days without water and not mind."
      | SemicolonFern, Some b -> yield $"The semicolon fern blooms {on b}, give or take a semicolon."
      | _, None ->
          yield $"{The} won't bloom before {stamp tz f.End} on this schedule (it gets as far as {stageName (f.Days |> List.last).Best})."

      // Bloop
      match f.Pot.Plant with
      | SemicolonFern ->
          let upcoming = f.Visits |> List.filter (fun t -> t > f.Start)
          match beforeBloom upcoming, upcoming with
          | [], next :: _ when not alreadyBloomed -> yield $"Bloop isn't due at the fern until {bare (on next)}, after it has bloomed. Lucky fern."
          | [ v ], _ -> yield $"Bloop is due at the fern {on v}. He'll take one semicolon leaf (3 h of growth)."
          | v :: rest, _ ->
              let more = if rest.Length = 1 then "once more" else $"{rest.Length} more times"
              yield $"Bloop is due at the fern {on v}, and {more} before it blooms. Each visit costs it 3 h of growth."
          | _ -> ()
      | _ -> ()

      // thirst and wilting, before the bloom (or across the whole forecast)
      let thirsty = beforeBloom f.ThirstyFrom
      let wilted = beforeBloom f.WiltedFrom
      match thirsty with
      | t :: rest ->
          let times = if rest.IsEmpty then "once" else $"{rest.Length + 1} times"
          yield $"{The} gets thirsty {times} along the way (first {on t}): one watering lasts it %g{float r.Drink} h, and it's watered {scheduleText f.Schedule}."
      | [] -> ()
      match wilted with
      | w :: _ -> yield $"{The} wilts {on w}. It never dies; it sulks, and it will forgive you when you water it."
      | [] -> ()
 ]

/// One line for the watering can: who is due next, and when.
let nextWatering tz (forecasts: Forecast list) =
    forecasts
    |> List.choose (fun f -> f.Waterings |> List.tryHead |> Option.map (fun w -> w, f))
    |> List.groupBy fst
    |> List.sortBy fst
    |> List.tryHead
    |> Option.map (fun (w, fs) ->
        let start = (snd fs.Head).Start
        let who =
            if fs.Length = forecasts.Length && fs.Length > 1 then "every pot"
            else fs |> List.map (fun (_, f) -> (rules f.Pot.Plant).Name) |> String.concat ", "
        $"Next watering: {bare (dayName tz start w)} at {clock tz w} ({who}).")

let json (forecasts: Forecast list) =
    forecasts
    |> List.map (fun f ->
        {| pot = f.Pot.Number
           seed = (rules f.Pot.Plant).Id
           start = iso f.Start
           bloom = f.Bloom |> Option.map iso |> Option.toObj
           opensAt = f.OpensAt |> Option.map iso |> Option.toObj
           reached = f.Reached |> Map.toList |> List.map (fun (s, t) -> stageName s, iso t) |> dict
           visits = f.Visits |> List.map iso
           thirstyFrom = f.ThirstyFrom |> List.map iso
           wiltedFrom = f.WiltedFrom |> List.map iso
           hourly = f.Hourly |> List.map stageIndex |})
    |> fun xs -> JsonSerializer.Serialize(xs, JsonSerializerOptions(WriteIndented = true))

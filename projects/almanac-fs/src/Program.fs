module Almanac.Program

open System
open System.Globalization
open Almanac.Garden
open Almanac.Forecast

let usage = """The Gardener's Almanac: when will the porch garden bloom?

  almanac                                   read the live porch (GET only), or plan a fresh planting if it's asleep
  almanac --planted 2026-12-05T21:00 --water-every 12h
  almanac --planted 2026-12-05T21:00 --water-every never --seeds moonflower,fern

  --planted TIME     plant all five window boxes at TIME (local time; skips the porch)
  --water-every N    12h, 1.5d, 90m, or never           (default 12h)
  --seeds a,b,c      which seeds (default: all five, in the human's order)
  --days N           how far ahead to look              (default 14)
  --offline          don't knock on the porch at all
  --utc              read and write times in UTC
  --json             machine-readable forecast (for the cross-check)
  --self-test        check the almanac's sums against the porch's rules"""

let parseSchedule (s: string) =
    let s = s.Trim().ToLowerInvariant()
    let num (x: string) = Double.Parse(x, CultureInfo.InvariantCulture)
    if s = "never" || s = "0" then Never
    elif s.EndsWith "m" then Every(num (s.TrimEnd 'm') / 60. * 1.<h>)
    elif s.EndsWith "d" then Every(num (s.TrimEnd 'd') * 24.<h>)
    else Every(num (s.TrimEnd 'h') * 1.<h>)

type Options =
    { Planted: DateTime option   // local wall-clock
      Schedule: Schedule
      Seeds: Plant list
      Days: float
      Offline: bool
      Utc: bool
      Json: bool
      SelfTest: bool
      Help: bool }

let rec parseArgs opts args =
    match args with
    | [] -> opts
    | "--planted" :: v :: rest -> parseArgs { opts with Planted = Some(DateTime.Parse(v, CultureInfo.InvariantCulture)) } rest
    | "--water-every" :: v :: rest -> parseArgs { opts with Schedule = parseSchedule v } rest
    | "--seeds" :: v :: rest ->
        let seeds =
            v.Split(',', StringSplitOptions.RemoveEmptyEntries)
            |> Array.map (fun s -> parsePlant s |> Option.defaultWith (fun () -> failwith $"no such seed: {s} (seeds: moonflower, lamp-lily, pondweed, snowdrop, fern)"))
        parseArgs { opts with Seeds = List.ofArray seeds } rest
    | "--days" :: v :: rest -> parseArgs { opts with Days = float v } rest
    | "--offline" :: rest -> parseArgs { opts with Offline = true } rest
    | "--utc" :: rest -> parseArgs { opts with Utc = true } rest
    | "--json" :: rest -> parseArgs { opts with Json = true } rest
    | "--self-test" :: rest -> parseArgs { opts with SelfTest = true } rest
    | ("-h" | "--help") :: rest -> parseArgs { opts with Help = true } rest
    | other :: _ -> failwith $"I don't know '{other}'. Try --help."

let defaults =
    { Planted = None; Schedule = Every 12.<h>; Seeds = allPlants; Days = 14.; Offline = false
      Utc = false; Json = false; SelfTest = false; Help = false }

let print (opts: Options) tz (title: string) (light: bool option) (forecasts: Forecast list) =
    if opts.Json then printfn "%s" (Render.json forecasts)
    else
        printfn ""
        printfn "  🌙 The Gardener's Almanac 🌙"
        printfn "  %s" title
        printfn ""
        Render.table tz light.IsSome forecasts |> List.iter (printfn "%s")
        printfn ""
        if not forecasts.IsEmpty then Render.calendar forecasts |> List.iter (printfn "%s")
        printfn ""
        printfn "  Notes"
        for f in forecasts do
            for n in Render.notes tz light f do
                printfn "  - %s" n
        Render.nextWatering tz forecasts |> Option.iter (printfn "  - %s")
        printfn ""

[<EntryPoint>]
let main argv =
    Console.OutputEncoding <- Text.Encoding.UTF8
    try
        let opts = parseArgs defaults (List.ofArray argv)
        let tz = if opts.Utc then TimeZoneInfo.Utc else TimeZoneInfo.Local
        let horizon = opts.Days * 24.<h>
        let plan (planted: DateTime) note =
            let at = toUtc tz planted
            let forecasts = opts.Seeds |> List.mapi (fun i p -> forecastPlanting tz horizon opts.Schedule at (i + 1) p)
            let title = $"Planted {Render.stamp tz at}, watered {Render.scheduleText opts.Schedule}.{note}"
            print opts tz title None forecasts
        if opts.Help then printfn "%s" usage; 0
        elif opts.SelfTest then SelfTest.run ()
        else
            match opts.Planted with
            | Some p -> plan p ""; 0
            | None ->
                let now = DateTime.UtcNow
                let thisHour = (toLocal tz now) |> fun l -> DateTime(l.Year, l.Month, l.Day, l.Hour, 0, 0)
                let porch = if opts.Offline then Error "staying offline, as asked" else Porch.fetch now
                match porch with
                | Error why ->
                    plan thisHour $"\n  (No live porch: {why}. So: a fresh planting, this hour.)"
                    0
                | Ok g when g.Pots.IsEmpty ->
                    plan thisHour "\n  (The porch's window boxes are all empty. So: a fresh planting, this hour.)"
                    0
                | Ok g ->
                    let forecasts =
                        g.Pots
                        |> List.filter (fun lp -> opts.Seeds |> List.contains lp.Pot.Plant)
                        |> List.map (fun lp ->
                            let first =
                                match opts.Schedule with
                                | Never -> None
                                | Every e -> Some(max (addHours lp.Pot.WateredAt e) now)
                            simulate tz horizon opts.Schedule first now lp.Pot)
                    let empties = if g.EmptyPots.IsEmpty then "" else $" Empty pots: {g.EmptyPots}."
                    let title =
                        $"Live from the porch, {Render.stamp tz now}. From here on, watered {Render.scheduleText opts.Schedule}.{empties}"
                    print opts tz title (Some g.Light) forecasts
                    0
    with e ->
        eprintfn "almanac: %s" e.Message
        2

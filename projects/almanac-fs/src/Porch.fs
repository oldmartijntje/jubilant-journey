/// Peeking at the real window boxes. GET only: the almanac reads the garden, it never waters it.
module Almanac.Porch

open System
open System.Globalization
open System.Net.Http
open System.Text.Json
open Almanac.Garden
open Almanac.Forecast

let gardenUrl = "http://127.0.0.1:7433/api/garden"

type LivePot =
    { Pot: Pot
      Stage: Stage
      BloomedAt: DateTime option }

type LiveGarden =
    { Pots: LivePot list
      EmptyPots: int list
      Light: bool
      Night: bool }

let private utc (s: string) =
    DateTime.Parse(s, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal ||| DateTimeStyles.AssumeUniversal)

/// The porch doesn't say how much growth is banked, but it does say growthH, so we work it back out:
/// growthH = banked + min(sinceWater, drink) - nibbles * 3.  (growthH is rounded to 0.1 h: a few minutes' slack.)
let bankedFrom plant (growth: float<h>) nibbles (wateredAt: DateTime) (now: DateTime) =
    let since = max 0.<h> (hoursBetween wateredAt now)
    max 0.<h> (growth + float nibbles * nibbleTake - min since (rules plant).Drink)

/// Read the porch's JSON (as GET /api/garden returns it), as seen at `now`.
let parse (now: DateTime) (json: string) : Result<LiveGarden, string> =
    try
        use doc = JsonDocument.Parse json
        let root = doc.RootElement
        let str (e: JsonElement) (k: string) =
            match e.TryGetProperty k with
            | true, v when v.ValueKind = JsonValueKind.String -> Some(v.GetString())
            | _ -> None
        let pots, empties =
            root.GetProperty("pots").EnumerateArray()
            |> List.ofSeq
            |> List.partition (fun p -> not (p.GetProperty("empty").GetBoolean()))
        let live =
            pots
            |> List.choose (fun p ->
                match str p "seed" |> Option.bind parsePlant with
                | None -> None
                | Some plant ->
                    let plantedAt = utc (str p "plantedAt" |> Option.get)
                    let wateredAt = str p "wateredAt" |> Option.map utc |> Option.defaultValue plantedAt
                    let nibbles = p.GetProperty("nibbles").GetInt32()
                    let growth = p.GetProperty("growthH").GetDouble() * 1.<h>
                    Some
                        { Pot =
                            { Number = p.GetProperty("pot").GetInt32()
                              Plant = plant
                              PlantedAt = plantedAt
                              WateredAt = wateredAt
                              Banked = if wateredAt = plantedAt then 0.<h> else bankedFrom plant growth nibbles wateredAt now }
                          Stage = allStages.[p.GetProperty("stage").GetInt32()]
                          BloomedAt = str p "bloomedAt" |> Option.map utc })
        Ok
            { Pots = live
              EmptyPots = empties |> List.map (fun p -> p.GetProperty("pot").GetInt32())
              Light = root.GetProperty("light").GetBoolean()
              Night = root.GetProperty("night").GetBoolean() }
    with e ->
        Error $"the porch said something the almanac couldn't read ({e.Message})"

/// Knock gently: one GET, a short wait, and no fuss if nobody's home.
let fetch (now: DateTime) : Result<LiveGarden, string> =
    try
        use http = new HttpClient(Timeout = TimeSpan.FromSeconds 2.)
        let body = http.GetStringAsync(gardenUrl).GetAwaiter().GetResult()
        parse now body
    with e ->
        Error $"the porch didn't answer ({e.GetBaseException().Message})"

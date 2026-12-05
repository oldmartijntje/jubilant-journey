/// The porch garden's rules, copied faithfully from projects/curfew/server.mjs (the seed table and grow()).
/// If the porch ever changes its mind, this is the page of the almanac to re-copy.
module Almanac.Garden

open System

/// Hours of growth, of water, of thirst. The porch measures everything in hours.
[<Measure>] type h

type Plant =
    | Moonflower
    | Snowdrop
    | LampLily
    | SemicolonFern
    | Pondweed

type Stage =
    | Seed
    | Sprout
    | Leaves
    | Bud
    | Bloom

type Rules =
    { Id: string          // the porch's seed key
      Name: string
      Pace: float         // multiplies every stage threshold: 0.5 is twice as fast
      Drink: float<h>     // how long one watering lasts
      Blurb: string }

let rules plant =
    match plant with
    | Moonflower    -> { Id = "moonflower";     Name = "moonflower";        Pace = 1.0;  Drink = 24.<h>; Blurb = "opens only at night. Moths visit it." }
    | Snowdrop      -> { Id = "snowdrop";       Name = "snowdrop";          Pace = 1.25; Drink = 48.<h>; Blurb = "slow and hardy. Drinks very little." }
    | LampLily      -> { Id = "lamp-lily";      Name = "lamp-lily";         Pace = 0.75; Drink = 24.<h>; Blurb = "leans toward the porch light when it is on." }
    | SemicolonFern -> { Id = "semicolon-fern"; Name = "semicolon fern";    Pace = 0.75; Drink = 36.<h>; Blurb = "unfurls into semicolons. Bloop nibbles it." }
    | Pondweed      -> { Id = "pondweed";       Name = "Gerald's pondweed"; Pace = 0.5;  Drink = 12.<h>; Blurb = "fast, very thirsty, and guarded by Gerald." }

/// The five window boxes, in the order the human planted them on 2026-12-05.
let allPlants = [ Moonflower; LampLily; Pondweed; Snowdrop; SemicolonFern ]
let allStages = [ Seed; Sprout; Leaves; Bud; Bloom ]

let wiltAfter = 48.<h>     // thirsty this long and a plant wilts (it never dies; it sulks)
let nibbleEvery = 30.<h>   // Bloop visits the fern every 30 h after planting...
let nibbleTake = 3.<h>     // ...and takes 3 h of growth (one semicolon leaf)

/// Growth hours to reach a stage, before the seed's pace is applied.
let baseHours stage =
    match stage with
    | Seed -> 0.<h>
    | Sprout -> 6.<h>
    | Leaves -> 24.<h>
    | Bud -> 48.<h>
    | Bloom -> 72.<h>

let threshold plant stage = baseHours stage * (rules plant).Pace

let stageIndex stage = List.findIndex ((=) stage) allStages

/// The highest stage whose threshold this much growth has reached (the server's while loop).
let stageFor plant (growth: float<h>) =
    allStages |> List.filter (fun s -> growth >= threshold plant s) |> List.last

let stageName stage =
    match stage with
    | Seed -> "seed"
    | Sprout -> "sprout"
    | Leaves -> "leaves"
    | Bud -> "bud"
    | Bloom -> "bloom"

/// The porch's seedId(): forgiving about Gerald, spaces and short names.
let parsePlant (s: string) =
    let k =
        Text.RegularExpressions.Regex.Replace((if isNull s then "" else s).ToLowerInvariant(), @"gerald'?s\s*", "")
        |> fun k -> Text.RegularExpressions.Regex.Replace(k.Trim(), @"[\s_]+", "-")
    match k with
    | "moonflower" -> Some Moonflower
    | "snowdrop" -> Some Snowdrop
    | "lamp-lily" | "lily" -> Some LampLily
    | "semicolon-fern" | "fern" | "semicolon" -> Some SemicolonFern
    | "pondweed" -> Some Pondweed
    | _ -> None

/// Night on the porch: 20:00 until 06:00, local time.
let isNight (local: DateTime) = local.Hour >= 20 || local.Hour < 6

/// `almanac --self-test`: the almanac checks its own sums against the porch's rules, worked out by hand.
module Almanac.SelfTest

open System
open Almanac.Garden
open Almanac.Forecast

let private utcTz = TimeZoneInfo.Utc
let private t0 = DateTime(2026, 12, 5, 21, 0, 0, DateTimeKind.Utc)
let private at hours = addHours t0 hours
let private fc plant schedule = forecastPlanting utcTz (14. * 24.<h>) schedule t0 1 plant
let private every (x: float) = Every(x * 1.<h>)

type Check = { Name: string; Ok: bool; Detail: string }

let private expect name expected actual =
    { Name = name; Ok = (expected = actual); Detail = $"expected %A{expected}, got %A{actual}" }

let checks () =
    [ // stage thresholds times pace, with water every 12 h nobody ever gets thirsty except the pondweed (and only just not)
      let moon = fc Moonflower (every 12.)
      yield expect "moonflower: sprout at +6 h" (Some(at 6.<h>)) (moon.Reached.TryFind Sprout)
      yield expect "moonflower: leaves at +24 h" (Some(at 24.<h>)) (moon.Reached.TryFind Leaves)
      yield expect "moonflower: bud at +48 h" (Some(at 48.<h>)) (moon.Reached.TryFind Bud)
      yield expect "moonflower: bloom at +72 h (Tue 08 Dec 21:00)" (Some(DateTime(2026, 12, 8, 21, 0, 0, DateTimeKind.Utc))) moon.Bloom
      yield expect "moonflower: blooming at 21:00 is already dark, so it opens at once" moon.Bloom moon.OpensAt
      yield expect "moonflower: never thirsty on a 12 h schedule" [] moon.ThirstyFrom

      let lily = fc LampLily (every 12.)
      yield expect "lamp-lily: pace 0.75, bloom at +54 h" (Some(at 54.<h>)) lily.Bloom
      yield expect "lamp-lily: sprout at +4.5 h" (Some(at 4.5<h>)) (lily.Reached.TryFind Sprout)

      let snow = fc Snowdrop (every 12.)
      yield expect "snowdrop: pace 1.25, bloom at +90 h" (Some(at 90.<h>)) snow.Bloom

      let weed = fc Pondweed (every 12.)
      yield expect "pondweed: pace 0.5, bloom at +36 h" (Some(at 36.<h>)) weed.Bloom
      yield expect "pondweed: watered just as its 12 h runs out, so it never droops" [] weed.ThirstyFrom

      // thirst halves the pondweed's pace: 12 h of growth per 24 h, so 36 h of growth takes 60 h
      let dry = fc Pondweed (every 24.)
      yield expect "pondweed every 24 h: bloom at +60 h" (Some(at 60.<h>)) dry.Bloom
      yield expect "pondweed every 24 h: thirsty from +12 h and +36 h before blooming"
                [ at 12.<h>; at 36.<h> ] (dry.ThirstyFrom |> List.filter (fun t -> t < dry.Bloom.Value))
      yield expect "pondweed every 24 h: never wilts (12 h dry < 48 h)" [] dry.WiltedFrom

      // Bloop: growth = t - 3 * floor(t / 30), so the fern reaches 54 h of growth at t = 57 h
      let fern = fc SemicolonFern (every 12.)
      yield expect "fern: Bloop's first visit at +30 h" (Some(at 30.<h>)) (fern.Visits |> List.tryHead)
      yield expect "fern: bloom at +57 h, three hours late thanks to Bloop" (Some(at 57.<h>)) fern.Bloom
      yield expect "fern: Bloop visits every 30 h" (at 60.<h>) fern.Visits.[1]

      // nobody waters: 24 h of growth (just enough for leaves), thirsty at 24 h, wilted at 72 h, no bloom
      let lonely = fc Moonflower Never
      yield expect "moonflower, never watered: no bloom" None lonely.Bloom
      yield expect "moonflower, never watered: reaches leaves and stops" Leaves (lonely.Days |> List.last).Best
      yield expect "moonflower, never watered: thirsty at +24 h" [ at 24.<h> ] lonely.ThirstyFrom
      yield expect "moonflower, never watered: wilts at +72 h" [ at 72.<h> ] lonely.WiltedFrom

      // water every 96 h: 24 h of growth per watering, wilting in between; 72 h of growth by 192 + 24 = 216 h
      let sulky = fc Moonflower (every 96.)
      yield expect "moonflower every 96 h: bloom at +216 h" (Some(at 216.<h>)) sulky.Bloom
      yield expect "moonflower every 96 h: wilts at +72 h and +168 h first" [ at 72.<h>; at 168.<h> ] (sulky.WiltedFrom |> List.truncate 2)

      // a moonflower planted at 10:00 blooms at 10:00 three days later, and waits for 20:00 to open
      let morning = DateTime(2026, 12, 6, 10, 0, 0, DateTimeKind.Utc)
      let day = forecastPlanting utcTz (7. * 24.<h>) (every 12.) morning 1 Moonflower
      yield expect "moonflower planted at 10:00: bloom Wed 09 Dec 10:00" (Some(DateTime(2026, 12, 9, 10, 0, 0, DateTimeKind.Utc))) day.Bloom
      yield expect "moonflower planted at 10:00: opens at 20:00" (Some(DateTime(2026, 12, 9, 20, 0, 0, DateTimeKind.Utc))) day.OpensAt

      // the porch's forgiving seed names
      yield expect "parse: Gerald's pondweed" (Some Pondweed) (parsePlant "Gerald's pondweed")
      yield expect "parse: fern" (Some SemicolonFern) (parsePlant "fern")
      yield expect "parse: Lamp Lily" (Some LampLily) (parsePlant "Lamp Lily")
      yield expect "parse: kale is not a seed (Dusty would know)" None (parsePlant "kale")

      // reading the live porch: banked growth worked back out of growthH
      let json =
          """{"pots":[{"pot":2,"empty":false,"seed":"lamp-lily","plantedAt":"2026-12-05T00:00:00.000Z","wateredAt":"2026-12-06T00:00:00.000Z",
              "stage":2,"growthH":30,"nibbles":0,"bloomedAt":null},{"pot":5,"empty":true}],"night":true,"light":false}"""
      let now = DateTime(2026, 12, 6, 6, 0, 0, DateTimeKind.Utc)
      match Porch.parse now json with
      | Ok g ->
          let p = g.Pots.Head.Pot
          yield expect "porch: banked = growthH - hours since watering (30 - 6 = 24)" 24.<h> p.Banked
          yield expect "porch: empty pots noticed" [ 5 ] g.EmptyPots
          // planted midnight, watered at 24 h, now 30 h: growth 30; the lily blooms at 54 h of growth, 24 h from now
          let f = simulate utcTz (7. * 24.<h>) (every 12.) (Some(DateTime(2026, 12, 6, 12, 0, 0, DateTimeKind.Utc))) now p
          yield expect "porch: lily forecast from live state blooms 24 h later" (Some(now.AddHours 24.)) f.Bloom
      | Error e -> yield { Name = "porch: parse canned JSON"; Ok = false; Detail = e } ]

let run () =
    let results = checks ()
    for c in results do
        if c.Ok then printfn "  ok    %s" c.Name else printfn "  FAIL  %s  (%s)" c.Name c.Detail
    let failed = results |> List.filter (fun c -> not c.Ok) |> List.length
    printfn ""
    printfn "%d checks, %d passed, %d failed%s" results.Length (results.Length - failed) failed (if failed = 0 then ". The almanac agrees with the porch. 🌸" else ".")
    if failed = 0 then 0 else 1

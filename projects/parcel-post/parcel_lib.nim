## The Well-Travelled Parcel: the logic.
## Everything here is pure: a seed goes in, a journey comes out, and the
## renderers return strings, so the tests can read them without a terminal.
## Nim standard library only. Written for Nim 1.6 and up.

import std/[strutils, sets]
from std/unicode import runeLen, runeSubStr

type
  Rng* = object
    s: uint32

  Stamp* = object
    day*: int
    place*: string
    remark*: string

  Journey* = object
    seed*: uint32
    stamps*: seq[Stamp]

const
  Addressee* = "Wick, c/o The Porch, Under The Lamp"

  RecordHolder* = "Baron Gerald (11 countries, all of them by accident)"
  RecordCount* = 11

  Places* = [
    "Lower Custardshire", "The Republic of Bloop", "Mittensburg",
    "The Grand Duchy of Lamp", "Upper Trifle", "Semicolonia",
    "The Free State of Porch", "East Honkland", "West Honkland",
    "The Moth Isles", "Kettlevania", "The Principality of Soup",
    "Lesser Sockwick", "The Gerald Exclave", "New Lint",
    "The Doily Archipelago", "Saint Mildew", "The Commonwealth of Tram",
    "Old Wobble", "The Cardboard Steppe", "Fort Bubblewrap",
    "The Twine Coast", "Postmark-on-Sea", "The Inland Ocean",
    "Greater Elsewhere", "The Hamlet of Mostly", "Queuing",
    "The Duchy of Fragile", "This Way Up", "Return-to-Sender"]

  Remarks* = [
    "customs: amused", "customs: confused", "customs: asleep",
    "weighed twice, came out lighter", "handled with care (mostly)",
    "sorted by a very small dog", "left in a sunny window",
    "sat next to a cabbage for a while", "re-taped by a kind stranger",
    "x-rayed: contents look like a feeling", "admired, not opened",
    "stamped upside down, re-stamped right way up", "slept in a mailbag",
    "lost for one afternoon, found under a desk", "nobody signed for it",
    "attempted delivery: the porch light was off, card left",
    "rode on the roof of a tram", "a pigeon offered to help, was declined",
    "smelled faintly of tea", "photographed for the newsletter"]

  Contents* = [
    ("one semicolon", "declared"),
    ("a goose feather", "undeclared, honestly a surprise"),
    ("a postcard from every country so far", "growing"),
    ("a small jar of porch light", "fragile, keep upright"),
    ("instructions for the parcel", "in a language it has learned"),
    ("a sense of direction", "missing")]

  Hush* = "Please do not shake. This parcel travels quietly."

proc `==`*(a, b: Stamp): bool =
  a.day == b.day and a.place == b.place and a.remark == b.remark

proc initRng*(seed: uint32): Rng =
  ## xorshift32. Seed 0 would stick at 0 forever, so it gets a stand-in.
  result.s = if seed == 0'u32: 2463534242'u32 else: seed

proc next*(r: var Rng): uint32 =
  r.s = r.s xor (r.s shl 13)
  r.s = r.s xor (r.s shr 17)
  r.s = r.s xor (r.s shl 5)
  result = r.s

proc below*(r: var Rng, n: int): int =
  ## A number in 0 ..< n.
  int(r.next() mod uint32(n))

proc travel*(seed: uint32, days: int): Journey =
  ## The parcel moves every day, never to the place it is already in.
  ## It is never delivered: on the last day it is, as always, out for delivery.
  result.seed = seed
  var rng = initRng(seed)
  var here = -1
  for day in 1 .. max(days, 0):
    var there = rng.below(Places.len)
    if there == here:
      there = (there + 1 + rng.below(Places.len - 1)) mod Places.len
    here = there
    result.stamps.add Stamp(day: day, place: Places[here],
                            remark: Remarks[rng.below(Remarks.len)])

proc countries*(j: Journey): int =
  var seen = initHashSet[string]()
  for s in j.stamps: seen.incl s.place
  seen.len

proc width*(s: string): int = s.runeLen

proc tracking*(j: Journey): string =
  ## The tracking log, one line a day, every line within 80 columns.
  var lines: seq[string]
  lines.add "THE WELL-TRAVELLED PARCEL  ·  tracking no. WP-" & align($j.seed, 6, '0')
  lines.add "to: " & Addressee
  lines.add ""
  for s in j.stamps:
    var line = "day " & align($s.day, 3) & "  " & alignLeft(s.place, 26) & s.remark
    if line.width > 80: line = line.runeSubStr(0, 79) & "…"
    lines.add line
  lines.add ""
  lines.add "status: out for delivery (it has always been out for delivery)"
  let n = j.countries
  lines.add "countries so far: " & $n
  lines.add "record: " & RecordHolder
  if n > RecordCount:
    lines.add "a new record. nobody is told. the parcel would be embarrassed."
  lines.add ""
  lines.add Hush
  lines.join("\n") & "\n"

proc stampBox(s: Stamp, inner: int): seq[string] =
  proc fit(t: string): string =
    let t2 = if t.width > inner: t.runeSubStr(0, inner - 1) & "…" else: t
    "│ " & t2 & repeat(' ', inner - t2.width) & " │"
  @["╭" & repeat("─", inner + 2) & "╮",
    fit("DAY " & $s.day),
    fit(s.place.toUpperAscii),
    fit("~ " & s.remark & " ~"),
    "╰" & repeat("─", inner + 2) & "╯"]

proc passport*(j: Journey, perRow = 3): string =
  ## The stamps, three to a row. 3 boxes of 26 columns = 78, inside 80.
  const inner = 22
  var lines: seq[string]
  lines.add "PASSPORT OF THE WELL-TRAVELLED PARCEL"
  lines.add repeat("═", 37)
  var i = 0
  while i < j.stamps.len:
    var boxes: seq[seq[string]]
    for k in i ..< min(i + perRow, j.stamps.len):
      boxes.add stampBox(j.stamps[k], inner)
    for row in 0 ..< 5:
      var line = ""
      for b in boxes: line.add b[row]
      lines.add line
    i += perRow
  lines.add ""
  lines.add Hush
  lines.join("\n") & "\n"

proc manifest*(j: Journey): string =
  ## The customs declaration, which it fills in again at every border.
  var lines: seq[string]
  lines.add "CUSTOMS DECLARATION (form CN-22, filled in for the " &
            $j.stamps.len & "th time)"
  lines.add ""
  for c in Contents:
    lines.add "  [x] " & alignLeft(c[0], 38) & c[1]
  lines.add ""
  lines.add "  value: priceless to one moth, nothing to anyone else"
  lines.add "  sender: illegible"
  lines.add "  noise: none. it has never once rattled."
  lines.join("\n") & "\n"

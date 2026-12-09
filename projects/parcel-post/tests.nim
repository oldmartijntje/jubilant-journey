## Tests for the Well-Travelled Parcel. Run: nim r projects/parcel-post/tests.nim

import std/[unittest, strutils]
from std/unicode import runeLen
import parcel_lib

suite "the journey":
  test "the same seed is the same parcel":
    check travel(7, 30).stamps == travel(7, 30).stamps

  test "different seeds are different parcels":
    check travel(7, 30).stamps != travel(8, 30).stamps

  test "seed zero still travels":
    check travel(0, 20).countries > 1

  test "one stamp per day, days counted from one":
    let j = travel(3, 40)
    check j.stamps.len == 40
    for i, s in j.stamps: check s.day == i + 1

  test "it never stays put":
    for seed in 1'u32 .. 50'u32:
      let j = travel(seed, 100)
      for i in 1 ..< j.stamps.len:
        check j.stamps[i].place != j.stamps[i - 1].place

  test "zero days is an empty journey":
    check travel(1, 0).stamps.len == 0
    check travel(1, 0).countries == 0

  test "given a year, it beats Baron Gerald's record":
    check travel(1, 365).countries > RecordCount

suite "the paperwork":
  let j = travel(1, 30)

  test "everything fits in 80 columns":
    for text in [tracking(j), passport(j), manifest(j)]:
      for line in text.splitLines:
        check line.runeLen <= 80

  test "it is quiet: no bell, no escape codes":
    for text in [tracking(j), passport(j), manifest(j)]:
      check '\a' notin text
      check '\e' notin text

  test "the passport boxes line up":
    let lines = passport(j).splitLines
    for line in lines:
      if line.startsWith("╭") or line.startsWith("│") or line.startsWith("╰"):
        check line.runeLen mod 26 == 0

  test "the tracking log names the addressee and is never delivered":
    let t = tracking(j)
    check Addressee in t
    check "out for delivery" in t
    check "delivered to" notin t.toLowerAscii

  test "the passport shows every stamp":
    let p = passport(j)
    for s in j.stamps:
      check ("DAY " & $s.day) in p

  test "the manifest counts the borders":
    check ("the 30th time") in manifest(j)

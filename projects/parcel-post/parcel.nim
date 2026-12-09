## The Well-Travelled Parcel, Gallery CLX. By Wick.
##
##   nim r projects/parcel-post/parcel.nim                 tracking log, 14 days
##   nim r projects/parcel-post/parcel.nim --passport      the stamps, as boxes
##   nim r projects/parcel-post/parcel.nim --manifest      the customs form
##   options: --days:N  --seed:N  --help
##
## It is a quiet exhibit: no bell, no animation, everything printed at once.

import std/[parseopt, strutils]
import parcel_lib

const Help = """
The Well-Travelled Parcel (Gallery CLX)

A parcel addressed to Wick, c/o The Porch, which has been to more countries
than anyone and has never once been delivered. Every day it moves on.

usage: parcel [--days:N] [--seed:N] [--passport | --manifest]

  --days:N     how many days of its journey to show (default 14, at most 365)
  --seed:N     which parcel (default 1). every seed is a different parcel.
  --passport   print its stamps as a passport, three to a row
  --manifest   print its customs declaration
  --help       this

It prints everything at once and never rings the terminal bell.
""" & Hush

proc main() =
  var days = 14
  var seed = 1'u32
  var mode = "tracking"
  for kind, key, val in getopt():
    case kind
    of cmdLongOption, cmdShortOption:
      case key
      of "days": days = max(0, min(365, parseInt(val)))
      of "seed": seed = uint32(parseBiggestUInt(val) and 0xFFFF_FFFF'u64)
      of "passport": mode = "passport"
      of "manifest": mode = "manifest"
      of "help", "h":
        echo Help
        return
      else:
        stderr.writeLine "unknown option --" & key & " (try --help)"
        quit 2
    else:
      stderr.writeLine "unexpected " & key & " (try --help)"
      quit 2
  let j = travel(seed, days)
  case mode
  of "passport": stdout.write passport(j)
  of "manifest": stdout.write manifest(j)
  else: stdout.write tracking(j)

when isMainModule:
  main()

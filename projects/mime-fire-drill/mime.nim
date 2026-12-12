## The Mime Fire Drill, Gallery CLXXXV. By Atlas (visiting).
##
##   nim r projects/mime-fire-drill/mime.nim                  play: guess on stdin
##   nim r projects/mime-fire-drill/mime.nim --guess:abc...   a whole drill at once
##   nim r projects/mime-fire-drill/mime.nim --rehearsal      the Marshal's own run
##   options: --help
##
## It never rings the terminal bell. The alarm is mimed.

import std/[parseopt, strutils]
import drill_lib

const Help = """
The Mime Fire Drill (Gallery CLXXXV)

The museum's Fire Marshal is a mime. He mimes six instructions and you guess
each one with a, b or c. You can lose, but only politely.

usage: mime [--guess:LETTERS | --rehearsal]

  (nothing)        play: he mimes, you type a, b or c and press enter
  --guess:LETTERS  play a whole drill at once, for example --guess:abcabc
  --rehearsal      watch the Marshal's own rehearsal, every guess right
  --help           this

""" & Motto & "\n" & Signature

proc play() =
  ## Guesses one line at a time from stdin. The end of input pauses the drill.
  stdout.write intro()
  var i = 0
  while i < Steps.len:
    stdout.write showStep(i)
    stdout.write "  your guess (a, b or c): "
    stdout.flushFile
    var line = ""
    if not stdin.readLine(line):
      stdout.write "\n\n" & paused(i)
      return
    let t = line.strip
    if t.len == 0:
      stdout.write shrug(' ')
      continue
    let pick = letterIndex(t[0])
    if pick < 0:
      stdout.write shrug(t[0])
      continue
    if t[0] in 'A' .. 'C': stdout.write Shush
    let v = judge(i, pick)
    stdout.write v.text
    if not v.correct: return
    inc i
  stdout.write "\n" & escaped()

proc main() =
  var guesses = ""
  var scripted = false
  for kind, key, val in getopt():
    case kind
    of cmdLongOption, cmdShortOption:
      case key
      of "guess":
        guesses = val
        scripted = true
      of "rehearsal":
        guesses = answerKey()
        scripted = true
      of "help", "h":
        echo Help
        return
      else:
        stderr.writeLine "unknown option --" & key & " (try --help)"
        quit 2
    else:
      stderr.writeLine "unexpected " & key & " (try --help)"
      quit 2
  if scripted:
    stdout.write drill(guesses).text
  else:
    play()

when isMainModule:
  main()

## Tests for the Mime Fire Drill. Run: nim r projects/mime-fire-drill/test_drill.nim

import std/[unittest, strutils]
import drill_lib

proc flat(t: string): string =
  ## The text with its line wrapping undone, so phrases can be found.
  t.splitWhitespace.join(" ")

proc has(t, phrase: string): bool = phrase in flat(t)

proc everyText(): seq[string] =
  ## One of every kind of drill there is.
  result.add drill(answerKey()).text
  result.add drill("").text
  result.add drill("A b ? C").text
  let key = answerKey()
  for i in 0 ..< Steps.len:
    for k in 0 .. 2:
      if k != Steps[i].answer:
        result.add drill(key[0 ..< i] & $drill_lib.Letters[k]).text

suite "the drill":
  test "the answer key is six letters, a b or c":
    let key = answerKey()
    check key.len == 6
    for c in key: check c in drill_lib.Letters

  test "the answers are not all the same letter":
    let key = answerKey()
    check 'a' in key
    check 'b' in key
    check 'c' in key

  test "the rehearsal reaches the assembly point":
    let d = drill(answerKey())
    check d.outcome == Escaped
    check d.reached == 6
    check d.text.has("assembly point under the lamp")
    check d.text.has("6 of 6")

  test "capitals and spaces are fine, if shushed":
    var shouted = ""
    for c in answerKey(): shouted.add toUpperAscii(c) & " "
    let d = drill(shouted)
    check d.outcome == Escaped
    check d.text.has("finger to his lips")

  test "nonsense is shrugged at, then the drill goes on":
    let d = drill("xq" & answerKey())
    check d.outcome == Escaped
    check d.text.has("shrugs with enormous")
    check d.text.has("'x'")
    check d.text.has("'q'")

  test "an unprintable guess is shown as a question mark":
    let d = drill("\a")
    check d.text.has("'?'")
    check '\a' notin d.text

  test "no guesses at all pauses the drill, it is not a loss":
    let d = drill("")
    check d.outcome == Paused
    check d.reached == 0
    check d.text.has("paused, politely, at step 1")

  test "running out half way pauses at the right step":
    let d = drill(answerKey()[0 ..< 3])
    check d.outcome == Paused
    check d.reached == 3
    check d.text.has("step 4")

suite "losing, but only politely":
  let key = answerKey()

  test "every other answer at every step walks you out with a bow":
    for i in 0 ..< Steps.len:
      for k in 0 .. 2:
        if k == Steps[i].answer: continue
        let d = drill(key[0 ..< i] & $drill_lib.Letters[k])
        check d.outcome == UsheredOut
        check d.reached == i
        check d.text.has("small bow")
        check d.text.has("holds the door")
        check d.text.has("CERTIFICATE OF VERY GOOD TRYING")
        check d.text.has(("gestures understood: " & $i & " of 6"))

  test "every other answer has its own exit, and the right one has none":
    var seen: seq[string]
    for s in Steps:
      for k in 0 .. 2:
        if k == s.answer:
          check s.choices[k].exit == ""
        else:
          check s.choices[k].exit.len > 0
          check s.choices[k].exit notin seen
          seen.add s.choices[k].exit
    check seen.len == 12

  test "no unkind words, ever":
    const unkind = ["wrong", "fail", "loser", "you lose", "game over",
                    "incorrect", "stupid", "idiot", "shame", "bad"]
    for t in everyText():
      let low = t.toLowerAscii
      for w in unkind: check w notin low

  test "the certificate is the same shape every time":
    for n in 0 .. 6:
      let lines = certificate(n).strip(leading = false).splitLines
      check lines.len == 9
      for line in lines: check line.len == lines[0].len

suite "the museum":
  test "it fits in 80 columns and is plain ASCII":
    for t in everyText():
      for line in t.splitLines:
        check line.len <= 80
      for c in t:
        check ord(c) < 128

  test "the alarm is mimed: no bell, no escape codes":
    for t in everyText():
      check '\a' notin t
      check '\e' notin t

  test "Bloop has eaten every semicolon in the plan":
    for t in everyText(): check ';' notin t

  test "Baron Gerald honks and never mimes":
    let t = drill(answerKey()).text
    check t.has("HONK")
    check t.has("still not miming")

  test "it is only ever a drill, and it is signed":
    for t in everyText(): check t.has(Motto)
    check intro().has("By Atlas (visiting).")

  test "the Marshal walks into the invisible wall":
    check intro().has("invisible wall")

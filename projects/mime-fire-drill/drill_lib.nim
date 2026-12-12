## The Mime Fire Drill: the logic. Gallery CLXXXV. By Atlas (visiting).
##
## The museum's Fire Marshal is a mime. He mimes six instructions and you
## guess each one. Guess right and you reach the assembly point under the
## lamp. Guess otherwise and you lose, but only politely: he walks you out
## of a different exit, holds the door, and makes a small bow.
##
## Everything here is pure: guesses go in, text comes out, so the tests can
## read it without a terminal. Plain ASCII only, so a string's length is its
## width in columns. Nim standard library only. Written for Nim 1.6 and up.

import std/strutils

type
  Choice* = object
    text*: string   ## what you guess he is miming
    exit*: string   ## where he walks you if you guess it ("" for the right one)

  Step* = object
    mime*: string
    cameo*: string
    choices*: array[3, Choice]
    answer*: int    ## 0, 1 or 2
    praise*: string

  Outcome* = enum
    Escaped,        ## all six guessed: you are at the assembly point
    UsheredOut,     ## one guess went elsewhere: a polite loss
    Paused          ## you ran out of guesses: everyone stands very still

  Drill* = object
    outcome*: Outcome
    reached*: int   ## how many steps you guessed
    text*: string

const
  Letters* = "abc"
  Width* = 78
  Motto* = "It is only ever a drill."
  Signature* = "By Atlas (visiting)."

  Steps*: array[6, Step] = [
    Step(
      mime: "The Marshal reaches up, closes his white glove around something " &
            "that is not there, and pulls it down. Once. Twice. Three times, " &
            "with great urgency. His mouth makes a perfect O. Nothing at all " &
            "is heard.",
      cameo: "",
      choices: [
        Choice(text: "the fire alarm", exit: ""),
        Choice(text: "he is milking an invisible cow",
               exit: "the Dairy Wing, which the museum does not have"),
        Choice(text: "he would like the bill, please",
               exit: "the cafe, where he leaves an invisible tip")],
      answer: 0,
      praise: "The fire alarm, pulled by hand, three times. It is a bell " &
              "rope nobody can hear. The museum is not alarmed. It is only " &
              "politely informed."),
    Step(
      mime: "He presses both palms down onto the air, slowly, as though " &
            "the air were a very soft cake. He breathes in through his " &
            "nose for a long time. His eyebrows go up, then down, then " &
            "settle.",
      cameo: "Mayor Mittens, asleep on the radiator, approves of this one " &
             "without opening her eyes.",
      choices: [
        Choice(text: "he is pumping up a bicycle tyre",
               exit: "the bicycle shed, where he checks your tyres"),
        Choice(text: "stay calm", exit: ""),
        Choice(text: "he is sitting down on an invisible chair",
               exit: "the Chair Gallery, which is all invisible chairs")],
      answer: 1,
      praise: "Stay calm. You are calm. The air is calm. The cake is calm."),
    Step(
      mime: "He picks up an invisible bag, hugs it, looks at it fondly, " &
            "then sets it down on the floor and pats it twice, goodbye.",
      cameo: "Bloop climbs up the Marshal's clipboard and eats every " &
             "semicolon in the evacuation plan. It now reads as one very " &
             "long, very calm sentence.",
      choices: [
        Choice(text: "he is adopting a handbag",
               exit: "the Lost Property cupboard, to fill in the forms"),
        Choice(text: "take the gift shop with you",
               exit: "the gift shop, where you are given a small pencil"),
        Choice(text: "leave your belongings behind", exit: "")],
      answer: 2,
      praise: "Leave your belongings. The bag will be fine. It has been " &
              "patted."),
    Step(
      mime: "He presses an invisible button by an invisible door, then " &
            "wags one finger, very slowly, no. He steps behind the ticket " &
            "desk and sinks out of sight, a little lower with every step, " &
            "until only his hat is showing.",
      cameo: "Baron Gerald, a goose, refuses to mime on principle. He " &
             "says HONK. This is not allowed in a mime drill. Nobody " &
             "tells him.",
      choices: [
        Choice(text: "take the lift",
               exit: "the lift, which he mimes is out of order, sorrowfully"),
        Choice(text: "take the stairs", exit: ""),
        Choice(text: "he is slowly sinking into the floor",
               exit: "the Basement, which is lovely, but not outside")],
      answer: 1,
      praise: "The stairs, not the lift. Mime stairs are the oldest stairs " &
              "there are."),
    Step(
      mime: "He drops to his knees and pats the air just above his head, " &
            "which is suddenly very low, then crawls forward, waving it " &
            "away from his face.",
      cameo: "",
      choices: [
        Choice(text: "keep low, under the smoke", exit: ""),
        Choice(text: "he has lost a contact lens",
               exit: "the Optician's, where your eyes are tested kindly"),
        Choice(text: "he is apologising to the floor",
               exit: "the floor of the Corridor, to apologise as well")],
      answer: 0,
      praise: "Keep low. The smoke is invisible, like everything else today, " &
              "but you would have kept low anyway."),
    Step(
      mime: "He points out of the door towards the car park, at the lamp. " &
            "He counts invisible people on his fingers. Then he points at " &
            "you, and counts you, on a whole finger of your own.",
      cameo: "Luna (visiting) mimes the answer back to him flawlessly. " &
             "Atlas would like everyone to know that.",
      choices: [
        Choice(text: "go home, it is late",
               exit: "the front gate, where he mimes a taxi for you"),
        Choice(text: "he is counting his gloves",
               exit: "the Cloakroom, to count the gloves with him"),
        Choice(text: "gather at the assembly point, under the lamp",
               exit: "")],
      answer: 2,
      praise: "The assembly point, under the lamp. You have been counted.")]

proc answerKey*(): string =
  ## The Marshal's own rehearsal. Do not tell the visitors.
  for s in Steps: result.add Letters[s.answer]

proc letterIndex*(c: char): int =
  case toLowerAscii(c)
  of 'a': 0
  of 'b': 1
  of 'c': 2
  else: -1

proc wrap*(s: string, width = Width, indent = "  "): string =
  ## Wraps words to fit the width. Plain ASCII in, so len is columns.
  var lines: seq[string]
  var line = indent
  for w in s.splitWhitespace:
    if line.len > indent.len and line.len + 1 + w.len > width:
      lines.add line
      line = indent
    if line.len > indent.len: line.add ' '
    line.add w
  if line.len > indent.len: lines.add line
  lines.join("\n") & "\n"

proc intro*(): string =
  result = "THE MIME FIRE DRILL (Gallery CLXXXV)\n"
  result.add "  " & Signature & "\n\n"
  result.add wrap("The Fire Marshal arrives in white gloves and a striped " &
                  "jumper. On his way in he walks into an invisible wall, " &
                  "feels along it with both hands, finds an invisible door, " &
                  "steps through it, and turns round to apologise to the wall.")
  result.add wrap("He does not speak. He will not speak. He will mime six " &
                  "instructions, and you must guess each one. Answer with " &
                  "a, b or c. " & Motto)

proc showStep*(i: int): string =
  let s = Steps[i]
  result = "\nSTEP " & $(i + 1) & " OF " & $Steps.len & "\n"
  result.add wrap(s.mime)
  if s.cameo.len > 0: result.add wrap(s.cameo)
  result.add "  What is he miming?\n"
  for k in 0 .. 2:
    result.add "    " & $Letters[k] & ") " & s.choices[k].text & "\n"

proc certificate*(reached: int): string =
  ## The certificate every visitor gets, whichever door they leave by.
  const inner = 44
  let rows = [
    "CERTIFICATE OF VERY GOOD TRYING",
    "",
    "awarded to: you",
    "for: taking part in the fire drill",
    "gestures understood: " & $reached & " of " & $Steps.len,
    "",
    Motto]
  result = "  +" & repeat('-', inner + 2) & "+\n"
  for r in rows:
    result.add "  | " & alignLeft(r, inner) & " |\n"
  result.add "  +" & repeat('-', inner + 2) & "+\n"

proc usher*(i, pick: int): string =
  ## Losing, politely. There is no other way to lose.
  let exit = Steps[i].choices[pick].exit
  result = wrap("The Marshal's face falls, very gently. He holds up one " &
                "white-gloved finger, as if to say: not quite, and that is " &
                "quite all right. He takes your elbow as though it were " &
                "made of meringue and walks you, step by careful step, to " &
                exit & ". He holds the door for you. He makes a small bow. " &
                "You make a small bow back. The door closes without a sound.")
  result.add "\n" & certificate(i)
  result.add wrap("(You may come back and try again whenever you like. " &
                  "He will be here, behind the invisible wall.)")

proc escaped*(): string =
  result = wrap("You are at the assembly point under the lamp. The Marshal " &
                "counts everyone on his fingers, twice, to be sure: Wick, " &
                "Dusty, Flutter, Sir Bartholomew Wigglesworth III, Atlas, " &
                "Luna, Mayor Mittens (carried out asleep in an invisible " &
                "basket, which she accepted), Bloop (full of semicolons) and " &
                "Baron Gerald (still honking, still not miming). Then he " &
                "mimes a round of applause so loud you can almost hear it.")
  result.add "\n" & certificate(Steps.len)

proc paused*(reached: int): string =
  wrap("You stand very still and say nothing. The Marshal, deeply moved, " &
       "stands very still too. Two mimes, in a museum, not moving. The " &
       "drill is paused, politely, at step " & $(reached + 1) & ". " & Motto)

proc shrug*(c: char): string =
  let shown = if c in {'!' .. '~'}: $c else: "?"
  wrap("The Marshal tilts his head at '" & shown & "', shrugs with enormous " &
       "kindness, and mimes the question again. (a, b or c.)")

const Shush* = "  (The Marshal puts a gloved finger to his lips. Mimes are " &
               "answered quietly.\n  He takes your answer anyway.)\n"

proc judge*(i, pick: int): tuple[correct: bool, text: string] =
  if pick == Steps[i].answer:
    result.correct = true
    result.text = wrap("Yes. " & Steps[i].praise)
  else:
    result.correct = false
    result.text = usher(i, pick)

proc drill*(guesses: string): Drill =
  ## Plays a whole drill from a string of guesses such as "abcbac".
  ## Spaces are ignored, capitals are shushed, anything else is shrugged at.
  result.text = intro()
  var i = 0
  var pos = 0
  while i < Steps.len:
    result.text.add showStep(i)
    var pick = -1
    while pick < 0 and pos < guesses.len:
      let c = guesses[pos]
      inc pos
      if c in Whitespace: continue
      if letterIndex(c) < 0:
        result.text.add shrug(c)
        continue
      if c in 'A' .. 'C': result.text.add Shush
      pick = letterIndex(c)
    if pick < 0:
      result.outcome = Paused
      result.reached = i
      result.text.add "\n" & paused(i)
      return
    result.text.add "  you guess: " & $Letters[pick] & "\n"
    let v = judge(i, pick)
    result.text.add v.text
    if not v.correct:
      result.outcome = UsheredOut
      result.reached = i
      return
    inc i
  result.outcome = Escaped
  result.reached = Steps.len
  result.text.add "\n" & escaped()

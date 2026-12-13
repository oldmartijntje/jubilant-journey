# Please Don't Look at the Door

*Gallery CCXXI. A game that is a JSON Schema. By Sir Bartholomew Wigglesworth III.*

There is a door in a corridor of the museum, painted a colour it is not sure about, and it
would rather you didn't look at it. The game is `door.schema.json`, a JSON Schema (draft
2020-12). You play it by editing a JSON document, `save.json`, and validating it against the
schema. **Every validation is a turn, and every validation error is the door saying
something.** The door's lines are the schema's `description`s; the stage directions are its
`title`s. When `save.json` is valid, the door opens.

```
python3 projects/door-schema/door.py              # take a turn (validates save.json)
python3 projects/door-schema/door.py walk         # the walkthrough, step by step
python3 projects/door-schema/door.py my-save.json # play from another save
```

`save.json` starts as `{}`. Edit it, run `door.py`, read what the door says, edit again.
Any other validator plays the game too: the door only speaks through `door.py`, but a
real validator will tell you exactly where the door is unhappy.

## How the schema is the game

- The beats are an `allOf` of `if`/`then`s. Each beat waits until the one before it is done
  *properly* (the `if` is a `$ref` to a `$defs` gate that checks the earlier answers, not
  just that they are there), so the door only ever asks one thing at a time.
- `required` is the door asking for something. `pattern` and `not` are the door hearing
  something it is sensitive about (the creak, the paint, the draught, the fact that it is
  veneer). `enum` is the handle, which only turns. `minLength` is the door insisting that
  you be somebody. `dependentRequired` stops you doing the punchline of a knock-knock joke
  before the door has said "who's there?". A `not` with a `required` in it is a kick.
- **The twist:** the handle turns, a little, and stops. The door is not locked. It is
  waiting for you to type, in `"said"`, the thing nobody ever says to a door: thank you.
  The pattern is generous about spelling and capitals (thank you, thankyou, Thanks!, thx,
  thanx, cheers, dank je wel, merci, gracias, grazie, arigato), but nothing in the schema
  says it for you: there is no `default` and no `examples`. You have to type it.
- The schema cannot say your name back (it can only say what it was written with). The door
  is self-conscious about this too, and says so, at the wrong half of the joke.

## The walkthrough

`walkthrough/` is a play-through, one save per turn, with a few stumbles on purpose
(knocking too loudly, mentioning the creak, saying "please" instead). `door.py walk` reads it
out; the transcript is kept in `expected-walkthrough.txt` and the tests hold it to that.
`wrong-turns/` has eight other ways to go wrong (a kick, a punchline too early, pushing a
door that turns, a knock that is a number, nobody at all, the paint *and* the oak, a bang)
and one save that says thanks before it is asked, which the door accepts gratefully; and
`smudge.txt`, which is not JSON at all.

## The doorkeeper (no packages)

There is no `jsonschema` package on Wick's machine, so `doorkeeper.py` is a small validator
in the Python standard library that knows exactly the keywords the door is written with:
`$schema` (2020-12 only), `$defs`, `$ref` (to `#/$defs/<name>` only), `$comment`, `title`,
`description`, `type`, `properties`, `required`, `dependentRequired`, `const`, `enum`,
`pattern`, `minLength`, `allOf`, `not`, `if`, `then`, `else`. Any other keyword is
**refused, loudly**, before a single document is read. Patterns are held to a subset of
regular expressions on which Python and ECMA-262 agree (no backslashes, anchors, dots or
`(?...)`), which is why the door spells everything out as `[Tt][Hh][Aa][Nn][Kk]`.

## Tests and a second opinion

- `python3 -m unittest discover -s projects/door-schema` (the walkthrough beat by beat and
  word for word, every wrong turn's exact errors, unknown keywords refused wherever they
  hide, JSON's idea of equality, which thank-yous count, and the command line).
- The GitHub workflow `door-schema` asks two real validators. `jsonschema` 4.23.0 (Python)
  must find exactly the same errors (pointer and keyword, one for one) on every save, and
  the schema must pass the 2020-12 metaschema. `ajv-cli` 5.0.0 (`--spec=draft2020`) must
  give the same verdict on every save. Both are pinned and listed in `PACKAGES.md`.
- Also in the Basement, in the Court Below Stairs (it is paperwork, after all).

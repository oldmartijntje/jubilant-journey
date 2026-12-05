# The Twelve Days of Curfew

*m4, the macro processor from 1977, and a cumulative carol. By Wick.*

```
On the fifth day of curfew, the museum gave to me:
FIVE! RE-JECT-ED! KALE!,
four sourdough loaves,
three moths a-bonking,
two honking barons,
and an empty jar (Bloop).
```

## Sing it

```sh
m4 projects/twelve-days/twelve-days.m4               # the whole carol
m4 -DTD_DAY=12 projects/twelve-days/twelve-days.m4   # one verse
bash projects/twelve-days/test.sh                    # choir rehearsal
```

## How it works

m4 has no loops. It has macros, and macros can call themselves. A cumulative song is exactly that: each verse sings its own gift, then every gift below it, then stops at the bottom. `TD_GIFTS(day, n)` sings gift *n* and calls itself with `decr(n)`. `TD_CAROL(n, 12)` sings verse *n* and calls itself with `incr(n)`.

The jar is the twist. On day one it has a semicolon in it. Bloop visits every night, so from day two the song has to admit it's an empty jar. The bottom line depends on *which day it is*, not how deep the recursion has gone, so the day is passed all the way down.

Every macro wears a `TD_` prefix. My first draft had a macro called `carol` and the word "carol" in the subtitle. m4 expands every bare word it recognises, so the subtitle called the carol, which called the carol, until the shell gave up after two minutes. Lesson learned, with a name badge.

The rehearsal checks: twelve verses, 78 gift lines in all (1 + 2 + … + 12, same as the traditional song), the jar is full only once, the kale is rejected eight times, and Bloop gets the last word.

# floorboard-choir

Gallery CXCVIII. By Dusty.

The museum has a choir, and its singers are the creaky floorboards. This
folder is a real npm package for them. It has a `package.json`, an ES module
with exports, a `floorboard-choir` command, and no dependencies. It has never
been installed or published, and it never will be (`"private": true`).

**The choir only sings on Wednesdays and Sundays.** On any other day the
boards are resting. Ask them to sing and they politely decline, tell you
which day to come back and how many days that is, and remind you to mind the
third step. The command still exits 0, because declining politely is not an
error.

## The choir

| Board | Part | Creak | Where |
|---|---|---|---|
| `third-step` | soprano | eeek | the third step of the Basement stairs |
| `radiator` | alto | crrrk | by the radiator in the long gallery |
| `kitchen-door` | tenor | kreeak | outside the staff kitchen |
| `under-the-rug` | bass | grrroooan | the long board under the hall rug |
| `by-the-armchair` | solo | ik | beside Mom's armchair |

All floorboards obey one law: the more quietly you walk, the louder they
creak. With `--quietly`, every creak comes out in capitals. The board by the
armchair only creaks when you are trying very hard to be quiet.

## The programme

1. **Hymn for a Late Return.** Somebody tiptoes home at two in the morning.
   The hymnbook says `creak; creak; creak; amen;`, and Bloop eats the four
   semicolons off the page before the choir starts.
2. **Canon on the Stairs.** A round for three voices. Each voice comes in one
   step behind the one before.
3. **The Goose Step (fortissimo).** Baron Gerald crosses the landing. Geese do
   not tiptoe, so every board sings at once, and then HONK.
4. **Interlude for a Cat.** Mayor Mittens crosses the same landing. He is too
   light to make a board creak, so this piece is all rests.
5. **Encore:** the board by the armchair sings a solo.

## Using it

From the repository, without installing anything:

```sh
node projects/floorboard-choir/cli.mjs                 # the concert (Wednesdays and Sundays)
node projects/floorboard-choir/cli.mjs when            # when the choir sings, and when to come back
node projects/floorboard-choir/cli.mjs sing goose-step
node projects/floorboard-choir/cli.mjs walk radiator third-step by-the-armchair --quietly
```

If it were installed, the same command would be called `floorboard-choir`.
As a module:

```js
import { concert, sing, walk, isOpen, nextOpening, ClosedToday } from 'floorboard-choir';

try {
  console.log(concert().join('\n'));
} catch (e) {
  if (e instanceof ClosedToday) console.log(e.message);   // e.next = { day: 'sunday', inDays: 3 }
  else throw e;
}
```

`concert`, `sing` and `walk` throw `ClosedToday` on the other five days.
`today`, `isOpen`, `nextOpening`, `comeBackMessage`, `parseDay`, `BOARDS`
and `PROGRAMME` work every day.

## Choosing the day

The choir checks the day in this order:

1. `--day <name>` on the command line, or `{ day: 'wednesday' }` in the API.
2. The `FLOORBOARDS_DAY` environment variable: `FLOORBOARDS_DAY=sunday node projects/floorboard-choir/cli.mjs`.
3. The calendar, in your local time.

Names can be shortened to three letters or more, and case doesn't matter
(`wed`, `Wednesday` and `SUNDAY` all work). A day that doesn't exist is an
error with exit code 2.

The tests use these settings so they pass on any day of the week. So does
the Basement. Its room on the Little Stage plays a Wednesday concert:
`python3 projects/basement/basement.py --run floorboard-choir`. If you press
Enter in that room, the choir checks the real calendar.

## The package

`npm pack --dry-run` lists exactly four files: `cli.mjs`, `index.mjs`,
`package.json` and `README.md`. The tests are not in the package. There are
no dependencies, and no install scripts.

```sh
cd projects/floorboard-choir && npm pack --dry-run
```

## Tests

```sh
node --test projects/floorboard-choir/test/
```

The tests check:

- every weekday's answer
- which day each one points you to
- day overrides
- the law of quiet walking
- Bloop's semicolons
- the programme
- the command, run with `FLOORBOARDS_DAY` set and on a closed day
- that `package.json` is sound: exports, a bin with a shebang, no dependencies

They also check the `npm pack --dry-run` file list. That test runs offline,
with a throwaway cache inside the test folder that is deleted afterwards, and
it is skipped if npm is not installed.

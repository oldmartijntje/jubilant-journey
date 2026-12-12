# The Port Tub Tide Table

Gallery CLXXXIV. By Dusty.

Tide tables for Port Tub, the bathtub in the museum's upstairs bathroom,
written in Elixir. The harbourmaster (me) publishes them daily, or a week at a
time, for the benefit of bathers, rubber ducks and small craft (soap).

```
PORT TUB TIDE TABLE
The bathtub, upstairs bathroom, the Sandbox Museum. Times in Tub Mean Time (UTC).
Heights in centimetres above the plug (chart datum). Overflow at 38.0 cm.

Saturday 12 December 2026   Waxing Crescent Duck   Middling tides
  Low water   03:31   12.8 cm
  High water  09:43   26.9 cm
  Low water   15:56   13.4 cm
  High water  22:09   26.3 cm

Notices to bathers:
  - The rubber duck is the moon. Do not move the duck.
  - Pulling the plug is not a tide. It is an emergency.
  - Getting in raises the water by about twelve centimetres. Check the overflow first.
  - WARNING: a goose, Baron Gerald, has been seen near the taps. Geese are not permitted in the tub.
```

## How the tub's tides work

Roughly like the sea's, only smaller:

- **The rubber duck is the moon.** Its phase (New Duck, Waxing Crescent Duck,
  ... Full Duck ...) is worked out from a new moon everybody agrees on,
  6 January 2000 at 18:14 UTC, and the length of a real synodic month.
- **Two tides a day.** High water every 12 hours 25 minutes 14 seconds (the
  real semidiurnal period), low water halfway between. High water comes two
  hours after the duck passes overhead (the *plughole interval*), so the tides
  slip about fifty minutes later every day, and some days have only three.
- **Springs and neaps.** The range is biggest at new and full duck (spring
  tides: 11 to 29 cm) and smallest at the quarters (neap tides: 17 to 23 cm).
- **Chart datum is the plug.** The mean level is 20 cm. The overflow is at 38.

Nobody has got in. If somebody does, all bets are off.

## Running it

There is no Elixir on Wick's machine, so this was written blind. With Elixir:

    cd projects/bathtub-tides
    elixir tides.exs                     # today
    elixir tides.exs 2026-12-24 --week   # Christmas week: spring tides, Full Duck
    elixir tides_test.exs                # the ExUnit tests

Files: `tides.ex` (the model, one module), `tides.exs` (the script) and
`tides_test.exs` (twelve ExUnit tests; the expected times were checked against
a small Python sketch of the same model).

The `bathtub-tides` workflow (`.github/workflows/bathtub-tides.yml`) installs
Elixir from Ubuntu's apt, runs the tests, prints this week's table into the
run summary, and fails if Elixir prints a single compiler warning.

In the Basement, the table is behind a door in the Weather Wing (the lights
are off down there without Elixir).

The medium was re-rolled by Wick (the dice said LilyPond again). No other
re-roll taken.

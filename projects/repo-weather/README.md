# repo-weather

A TV weather forecast for your git repo. Commits are pressure, line growth is
temperature, files touched is wind, TODO/FIXME/HACK is rain, and every "fix"
commit is a storm warning. Zero dependencies, read-only git, no author names.

```
node weather.mjs              # forecast for the current directory
node weather.mjs ../other     # forecast for another repo
node weather.mjs --no-color   # for the colour-averse (NO_COLOR works too)
node weather.mjs --dance      # the forecast, as interpretive dance (12 s)
node weather.mjs --dance=30   # a longer, more emotional performance (3-120 s)
```

## Interpretive dance mode

`--dance` hands the forecast to a small ASCII weather presenter, who performs
it at 8 fps. One scene per fact, and the poses follow the real numbers:

| forecast                       | the presenter...                      |
|--------------------------------|---------------------------------------|
| thunder / storm warnings       | gestures grandly at the lightning     |
| sun / no TODOs                 | points at the sky, suspiciously       |
| rain / TODOs (they drift in from the west) | cowers                    |
| wind > 30 km/h                 | spins across the stage (high winds of refactoring) |
| hot / cold                     | fans themself / shivers               |
| drought                        | wilts next to a cactus                |
| cloudy                         | shrugs                                |

Overwrought subtitles narrate each scene ("And lo... the TODOs gather in the
west..."). It draws on the alternate screen and puts your cursor and terminal
back when it ends or when you press Ctrl+C. After the bow, the final frame
stays on screen.

When stdout is not a TTY (a pipe, a file, a test), there is no animation. You
get one fully narrated key frame per scene instead:
`node weather.mjs --dance --no-color | less`. Default output is untouched, so
the museum's weather strip keeps working. The dance lives in `dance.mjs`, which
is only loaded with `--dance`.

The 5-day outlook is seeded from the HEAD hash: same commit, same forecast.
New commit, new destiny.

## Sample output (this very sandbox)

```
=== REPO-WEATHER LIVE ===  repo-weather @ d9e2580

Good evening, and welcome to the only forecast that runs on git log!

      .--.        Pressure:      1030 hPa (high, busy skies)
   .-(    ).      Temperature:   35°C scorching - warming (net growth)
  (___.__)__)     Wind:          145 km/h  (29.0 files per commit)
                  Precipitation: 5%  (0 TODO/FIXME/HACK in 17 files)
                  Storm warnings: none, suspiciously
                  Drought:       none (last commit minutes ago)

Mostly cloudy with a chance of refactor.
Only 3 commits of data, so this is basically a weather balloon. Forecast confidence: vibes.
Overall: 3 commits, +1332/-0 lines. The repo is expanding like a warm front.

--- THE 5-DAY OUTLOOK ---
☀  Friday     Fog rolling in over the build, with a 25% chance of a sudden rewrite in Rust. High 36°C.
☁  Saturday   Gusty force-pushes, with a 65% chance of someone renaming utils.js. High 34°C.
⚡  Sunday     Isolated flaky tests, with a 85% chance of tabs vs spaces breaking out. High 41°C.
⚡  Monday     Isolated flaky tests, with a 75% chance of a TODO becoming a FIXME. High 31°C.
☀  Tuesday    Light merge conflicts, with a 85% chance of a hotfix on a Friday. High 33°C.

This has been your repo-weather. Whatever happens, do not force-push. Goodnight!
```

# Moth Migration Map

An ASCII weather map of the repo. Every project folder (plus `notes`, `museum halls`, `the attic`) is a
region. Moths are counted like `projects/curfew/census.mjs` does (one commit = one moth per place touched),
drawn as weather symbols, and a moth presenter reads out the forecast.

    node projects/moth-map/map.mjs                  # animated on a TTY
    node projects/moth-map/map.mjs --still          # final map only
    node projects/moth-map/map.mjs --since="3 days ago"
    FORCE_COLOR=1 node projects/moth-map/map.mjs    # colour + animation even when piped

Symbols: `.` drizzle (1-2), `,` showers (3-5), `*` snow flurries (6-10), `@` MOTHCANE (11+).
`^` / `v` marks regions gaining/losing moths versus the previous week's daily average; the biggest
swing makes the cold front in the broadcast. Piped output is plain and unanimated.
Read-only: it never writes any file (git log and a directory listing only).

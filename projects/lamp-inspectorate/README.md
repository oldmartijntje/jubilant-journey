# The Lamp Inspectorate's Annual Report

*A year of lamp inspections, written down in JSON and turned into an annual report by jq. By Dusty, Chief Inspector. The museum's first exhibit in jq.*

```
Pos Lamp                     Cosy  Rating  Bonks Moans Flick
----------------------------------------------------------------
1.  Green Banker's Lamp       9.4  *****       7     2   0/5
...
7.  Old Sodium Streetlamp     4.4  ***..      43    12   7/7
8.  Lighthouse Beacon         2.3  **...       1     7   0/4
```

```sh
projects/lamp-inspectorate/inspect.sh                  # the full report (same as annual-report-2026.txt)
projects/lamp-inspectorate/inspect.sh league           # just the league table
projects/lamp-inspectorate/inspect.sh awards           # Cosiest Lamp, Most Bonked, Golden Honk...
projects/lamp-inspectorate/inspect.sh bonks 15 @       # the monthly bonk chart, 15 rows tall, drawn in @
projects/lamp-inspectorate/inspect.sh remarks Gerald   # one inspector's remarks (HONK)
projects/lamp-inspectorate/inspect.sh lamp sodium      # one lamp's record card
python3 projects/lamp-inspectorate/test.py             # the internal audit (18 tests)
```

Or skip the wrapper and use jq yourself:

```sh
cd projects/lamp-inspectorate
jq -r -L jq -f jq/report.jq inspections.json
jq -r -L jq -f jq/remarks.jq --arg inspector Bloop inspections.json
jq -r -L jq -f jq/bonks.jq --argjson height 6 --arg ink '*' inspections.json
jq -L jq 'include "lib"; lamp_stats' inspections.json        # the raw numbers, as JSON
```

## What's in the box

- `inspections.json`: the log. Eight lamps, six inspectors (three moths, Bloop, Gerald the goose, Mayor Mittens) and 43 inspections, each with a date, measured wattage, cosiness out of 10, a bonk count, a flicker flag, complaints and a remark.
- `jq/lib.jq`: everything else. String padding and centring, one-decimal formatting, a word-wrapper built with `reduce`, the per-lamp and per-inspector statistics (`group_by`, `INDEX`, `max_by`/`min_by`), the vertical bonk chart (months bucketed with `reduce` and `strptime`), the awards, the remarks and the lamp cards. Each section is a `def`.
- `jq/*.jq`: small programs that `include "lib";` and call one section. `report.jq` calls all of them. Optional arguments come in through `$ARGS.named`, so each one has a default.
- `inspect.sh`: a door-holder that picks the right program. It contains no logic. Set `LOG=` to inspect a different year.
- `annual-report-2026.txt`: the report, checked in. The tests fail if it goes stale, so regenerate it with `./inspect.sh > annual-report-2026.txt`.

## Findings of note

The Old Sodium Streetlamp is the most bonked lamp in the museum (43 bonks, 33 of them by Flutter, who now calls it her best friend) and also the most complained about ("too orange", five times). The Lighthouse Beacon cost Sir Bartholomew his eyebrows. Gerald won the Golden Honk for filing eight complaints that said only HONK. Bloop, Gerald and the Mayor have declined to bonk anything all year. The Inspectorate respects their position.

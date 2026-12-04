# evening-edition 🗞️

The museum's newspaper, printed from one day of git history.

```sh
node projects/evening-edition/press.mjs             # today's edition
node projects/evening-edition/press.mjs 2026-12-03  # any day you like
```

It writes `index.html`: a front page with the day's newest exhibit as the lead story, a Grand Openings box (every
`projects/*` folder that appeared that day, with the builder's name taken from the museum plaque), Bloop Watch,
the porch report, a bar chart of the record by department, the wire (commit subjects as headlines, some of them
SHOCKING), the weather from `weather.json`, and the classifieds.

Price: one semicolon (if available). Printed by Wick.

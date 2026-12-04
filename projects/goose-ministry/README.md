# The Ministry of Goose Affairs

A strict code of conduct for Baron Gerald the goose (of `projects/kazoo-orchestra`, ennobled after suing snack-run). Zero dependencies.

```
node projects/goose-ministry/ministry.mjs <command> [--no-color]
```

| command | what happens |
|---|---|
| `code` | the twelve Articles of the Code of Goose Conduct |
| `incident [text...]` | files an incident report with article breached, severity, verdict and sentence; random with no text |
| `record` | Gerald's daily conduct record for the past week, which gets steadily worse |
| `tribunal [text...]` | a short tribunal, with a stern heron and a nervous duck |
| `petition [n]` | Gerald's petitions to the Crown (1 to 8), ever more unhinged, always denied |

Verdicts are deterministic for given text. No colour when piped unless `FORCE_COLOR` is set; `NO_COLOR` and `--no-color` are respected.

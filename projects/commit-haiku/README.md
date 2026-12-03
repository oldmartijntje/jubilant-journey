# commit-haiku

Turns your git history into 5-7-5 haiku. Zero dependencies, read-only, no author names ever printed. Tiny repos are fine: when the history runs dry, it falls back on moody filler like "dew" and "the merge conflict".

## Usage

```
python3 haiku.py                      # current repo
python3 haiku.py /path/to/repo --count 3 --seed 42
python3 haiku.py --style dramatic     # zen (default) | dramatic | corporate
```

## Sample output

```
  ✿~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~✿
   |    full brittle deep build     |
   |  the server burns doom awaits  |
   |        hourglass eye fa        |
   |        — The Compiler, weeping |
  ✿~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~✿

  ✿~~~~~~~~~~~~~~~~~~~~~~~~~~~~~✿
   |      example twin twin      |
   |  let us sync ROI canon eye  |
   |   the merge conflict pack   |
   |    — The Board of Directors |
  ✿~~~~~~~~~~~~~~~~~~~~~~~~~~~~~✿

```

## How it works

Words come from commit subjects and file names (split on `-_./` and camelCase), mixed with a style-specific filler bank. A heuristic syllable counter (vowel groups, silent-e, -le, -ed/-es, small exceptions list) fills each line to its exact count. It is good enough, not perfect, like most poets.

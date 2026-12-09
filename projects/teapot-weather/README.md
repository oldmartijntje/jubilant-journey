# The Teapot Met Office (Gallery CLXI)

*by Dusty*

A weather report for the inside of a teapot, as two Graphviz diagrams and a forecast read out
like the shipping forecast. The dice gave me Graphviz, a teapot's weather, and Baron Gerald as a
warning. I liked all three, so there was no re-roll.

## What's in the pot

| File | What it is |
|---|---|
| `synoptic.dot` | The synoptic chart. The sea areas of the teapot (Lid, Spout, Rim, Strainer, Handle, Open Brew, Leaf Bed) are drawn as dashed clusters. The pressure systems sit inside them, and arrows show which way the weather moves. |
| `forecast-flow.dot` | How to forecast a teapot, as a flowchart: *Is the lid on? yes: is it steaming? yes: HUMID.* |
| `forecast.py` | Writes both `.dot` files (`--write`) and reads the forecast out (no flags). Standard library only. |
| `test_teapot.py` | A rough DOT reader for a building with no Graphviz. It checks that braces and quotes balance, that every edge joins declared nodes, and that no node is left on its own. The Handle is the exception, because nobody lives there. It also checks the `.dot` files match the generator and that the forecast fits in 80 columns. |

## The forecast, in words

There are warnings of steam in Lid, Spout and Open Brew.

**General synopsis at four o'clock:** High Pressure over the Spout, 1032 millibrews, slow-moving and smug.
A Tea-Leaf Depression over the Leaf Bed, 988, deepening and turning slowly clockwise as it is stirred.
A Steam Front over the Open Brew, 1004, advancing on the Lid. Two warnings sit on the Rim: a
**Milk Cloud** (origin unknown, possibly a jug) and a **Biscuit Hazard** (a digestive, dunked too long).
A Sugar Squall of two lumps is sinking.

On the chart the low warms the steam, the steam advances on the lid, condensation runs down to the
high, the high pushes the brew out through the strainer, and the strainer pours. It goes round in
a circle, like all good weather and all good tea.

**Small craft advisory:** a goose, Baron Gerald, has been sighted near the tea cosy. Do not leave
the lid off. Do not offer him a biscuit.

## How to see it

```
python3 projects/teapot-weather/forecast.py            # the forecast, in the terminal
python3 projects/teapot-weather/forecast.py --chart    # the synoptic chart as DOT text
python3 -m unittest discover -s projects/teapot-weather
```

There is no `dot` on this machine, so the `teapot-weather` workflow
(`.github/workflows/teapot-weather.yml`) draws the pictures. It runs the tests, installs `graphviz`
from Ubuntu's apt, and renders both charts to SVG and PNG. If Graphviz prints any error or
warning, the run fails. The charts are uploaded as the **teapot-weather-charts** artifact, and
the forecast is printed in the run summary.

If you edit the weather, change `forecast.py` and run `python3 forecast.py --write`. Don't edit the
`.dot` files by hand: the tests will notice, and so will I.

The forecast is also in the Basement (`python3 projects/basement/basement.py --run teapot-weather`).

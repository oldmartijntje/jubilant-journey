#!/usr/bin/env python3
"""The Teapot Met Office: the weather inside a teapot, issued by Dusty.

    python3 forecast.py            the forecast, read out like the shipping forecast
    python3 forecast.py --chart    the synoptic chart, as Graphviz (DOT) text
    python3 forecast.py --flow     the forecasting flowchart, as DOT text
    python3 forecast.py --write    rewrite synoptic.dot and forecast-flow.dot here

There is no `dot` on this machine, so the pictures are drawn in CI.
Standard library only. Nothing here is hot, though everything in it is.
"""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
WIDTH = 78

# The sea areas of the teapot, top to bottom, in the order the forecast reads them.
AREAS = (
    # key, name, where
    ("lid", "Lid", "the dome above everything, with a little knob for a lighthouse"),
    ("spout", "Spout", "the long channel out to the cup"),
    ("rim", "Rim", "the shoreline, where the tide marks are"),
    ("strainer", "Strainer", "the narrows at the foot of the spout"),
    ("handle", "Handle", "outside, and quite cold; nobody lives there"),
    ("brew", "Open Brew", "the main body of tea, deep and brown"),
    ("leafbed", "Leaf Bed", "the sea floor, where the leaves settle"),
)

# Pressure systems. Pressure is in millibrews (mb); a teapot is a small place.
SYSTEMS = (
    # key, label, kind, area, pressure, note
    ("high", "High Pressure\nover the Spout", "high", "spout", 1032, "slow-moving, smug"),
    ("low", "Tea-Leaf Depression", "low", "leafbed", 988, "deepening, turning slowly clockwise as stirred"),
    ("steam", "Steam Front", "front", "brew", 1004, "advancing on the Lid"),
    ("milk", "Milk Cloud", "warning", "rim", 1012, "expected soon, origin unknown, possibly a jug"),
    ("sugar", "Sugar Squall", "squall", "brew", 1008, "two lumps, sinking"),
    ("biscuit", "Biscuit Hazard", "warning", "rim", 1015, "a digestive, dunked too long; may break up"),
)

# How the weather moves: (from, to, label). Every name must be a system or an area.
MOVES = (
    ("low", "steam", "warms"),
    ("steam", "lid", "advancing"),
    ("lid", "high", "condensation\nruns down"),
    ("high", "strainer", "pushes the brew out"),
    ("strainer", "spout", "pours"),
    ("milk", "brew", "clouding"),
    ("sugar", "leafbed", "sinks"),
    ("leafbed", "low", "feeds"),
    ("biscuit", "rim", "crumbs"),
)

KIND_STYLE = {
    "high": 'shape=circle, style=filled, fillcolor="#f2c14e", fontcolor="#3b2a12"',
    "low": 'shape=doublecircle, style=filled, fillcolor="#5b3a1e", fontcolor="#fff6e5"',
    "front": 'shape=cds, style=filled, fillcolor="#d9d9d9", fontcolor="#333333"',
    "warning": 'shape=octagon, style=filled, fillcolor="#fff6e5", color="#b33a3a", fontcolor="#b33a3a"',
    "squall": 'shape=diamond, style=filled, fillcolor="#ffffff", fontcolor="#333333"',
}

# The forecast, area by area: wind, weather, visibility.
FORECAST = (
    ("lid", "Northerly, steaming, 5 or 6, occasionally rattling",
     "Condensation, then drips", "Poor, fogged"),
    ("spout", "Outflow 4, increasing 7 when tilted", "Fair, then pouring", "Good"),
    ("rim", "Variable 2", "Milk Cloud expected later. Biscuit crumbs", "Moderate, becoming beige"),
    ("strainer", "Cyclonic, leafy", "Blockages in places", "Poor, with bits"),
    ("handle", "Calm", "Dry. Cold to the touch", "Excellent, nobody is looking"),
    ("brew", "Stirred, clockwise, 3 to 5", "Steaming. Two lumps of sugar, sinking", "Brown, becoming darker"),
    ("leafbed", "Settling, slack", "Depression, deepening", "Nil"),
)

GALE_WARNING = "There are warnings of steam in Lid, Spout and Open Brew."

# The twist on the dice: Baron Gerald, the museum's goose, as a warning. Briefly.
GERALD = ("Small craft advisory: a goose, Baron Gerald, has been sighted near the tea cosy. "
          "Do not leave the lid off. Do not offer him a biscuit.")

FLOW = (
    # node key, label, shape
    ("start", "Look at the teapot", "oval"),
    ("lid_on", "Is the lid on?", "diamond"),
    ("steaming", "Is it steaming?", "diamond"),
    ("milk", "Has anyone added milk?", "diamond"),
    ("gerald", "Is there a goose\nnear the cosy?", "diamond"),
    ("humid", "HUMID\nfog on the Lid", "box"),
    ("cold", "COLD\nthe tea has been forgotten", "box"),
    ("open_sky", "OPEN SKIES\nsteam escaping, heat loss", "box"),
    ("cloudy", "OVERCAST\nMilk Cloud, visibility beige", "box"),
    ("fair", "FAIR\na good brew", "box"),
    ("warning", "GOOSE WARNING\nput the lid back on", "box"),
)

FLOW_EDGES = (
    ("start", "gerald", ""),
    ("gerald", "warning", "honk"),
    ("gerald", "lid_on", "no"),
    ("lid_on", "steaming", "yes"),
    ("lid_on", "open_sky", "no"),
    ("steaming", "humid", "yes"),
    ("steaming", "cold", "no"),
    ("humid", "milk", "and then"),
    ("milk", "cloudy", "yes"),
    ("milk", "fair", "no"),
)


def q(text):
    """A DOT string literal. Newlines become DOT's centred line breaks."""
    return '"' + text.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n") + '"'


def area_name(key):
    for k, name, _ in AREAS:
        if k == key:
            return name
    raise KeyError(key)


def synoptic_dot():
    out = [
        "// The Teapot Met Office: synoptic chart for the inside of a teapot.",
        "// Generated by forecast.py --write. Do not edit by hand; Dusty will know.",
        "digraph synoptic {",
        '  graph [label="THE TEAPOT MET OFFICE\\nSynoptic chart, 4 o\'clock, issued by Dusty", '
        'labelloc=t, fontsize=20, fontname="Helvetica", bgcolor="#fff6e5", compound=true, newrank=true];',
        '  node [fontname="Helvetica", fontsize=11];',
        '  edge [fontname="Helvetica", fontsize=9, color="#7a5230", fontcolor="#7a5230"];',
        "",
    ]
    for key, name, where in AREAS:
        out.append(f"  subgraph cluster_{key} {{")
        out.append(f'    label={q(name.upper())}; style="rounded,dashed"; color="#a07850"; fontcolor="#7a5230";')
        out.append(f'    {key} [label={q(name)}, tooltip={q(where)}, shape=plaintext, fontcolor="#a07850"];')
        for skey, label, kind, area, mb, note in SYSTEMS:
            if area == key:
                out.append(f"    {skey} [label={q(label + chr(10) + str(mb) + ' mb')}, "
                           f"tooltip={q(note)}, {KIND_STYLE[kind]}];")
        out.append("  }")
    out.append("")
    for a, b, label in MOVES:
        out.append(f"  {a} -> {b} [label={q(label)}];")
    out.append("")
    out.append('  gerald [label="WARNING: GOOSE\\n(Baron Gerald, near the cosy)", shape=note, '
               'style=filled, fillcolor="#ffffff", color="#b33a3a", fontcolor="#b33a3a"];')
    out.append('  gerald -> lid [style=dashed, color="#b33a3a", fontcolor="#b33a3a", label="keep it on"];')
    out.append("}")
    return "\n".join(out) + "\n"


def flow_dot():
    out = [
        "// The Teapot Met Office: how to forecast the weather inside a teapot.",
        "// Generated by forecast.py --write.",
        "digraph forecast_flow {",
        '  graph [label="HOW TO FORECAST A TEAPOT", labelloc=t, fontsize=18, fontname="Helvetica", '
        'bgcolor="#fff6e5", rankdir=TB];',
        '  node [fontname="Helvetica", fontsize=11, style=filled, fillcolor="#ffffff", color="#7a5230"];',
        '  edge [fontname="Helvetica", fontsize=10, color="#7a5230"];',
        "",
    ]
    for key, label, shape in FLOW:
        extra = ', fillcolor="#f2c14e"' if shape == "box" else ""
        if key == "warning":
            extra = ', fillcolor="#fff6e5", color="#b33a3a", fontcolor="#b33a3a"'
        out.append(f"  {key} [label={q(label)}, shape={shape}{extra}];")
    out.append("")
    for a, b, label in FLOW_EDGES:
        out.append(f"  {a} -> {b}" + (f" [label={q(label)}]" if label else "") + ";")
    out.append("}")
    return "\n".join(out) + "\n"


def wrap(text, indent=""):
    words, lines, line = text.split(), [], indent
    for w in words:
        if len(line) + len(w) + (0 if line == indent else 1) > WIDTH:
            lines.append(line)
            line = indent + w
        else:
            line += ("" if line == indent else " ") + w
    lines.append(line)
    return lines


def report():
    lines = [
        "THE TEAPOT MET OFFICE".center(WIDTH).rstrip(),
        "The forecast for the inside of the teapot, issued by Dusty at four o'clock".center(WIDTH).rstrip(),
        "-" * WIDTH,
    ]
    lines += wrap(GALE_WARNING)
    lines.append("")
    lines += wrap("The general synopsis at four o'clock: " + "; ".join(
        f"{label.replace(chr(10), ' ')}"
        + ("" if area_name(area) in label else f", {area_name(area)}") + f", {mb}, {note}"
        for _, label, kind, area, mb, note in SYSTEMS if kind in ("high", "low", "front")) + ".")
    lines.append("")
    lines.append("The area forecasts for the next cup:")
    lines.append("")
    for key, wind, weather, vis in FORECAST:
        lines.append(area_name(key) + ".")
        lines += wrap(f"{wind}. {weather}. {vis}.", "    ")
    lines.append("")
    lines += wrap(GERALD)
    lines.append("-" * WIDTH)
    lines.append("And that completes the forecast. Mind the spout.")
    return "\n".join(lines) + "\n"


def write_files():
    for name, text in (("synoptic.dot", synoptic_dot()), ("forecast-flow.dot", flow_dot())):
        with open(os.path.join(HERE, name), "w", encoding="utf-8") as fh:
            fh.write(text)
        print("wrote", name)


def main(argv):
    if argv[1:] == ["--chart"]:
        sys.stdout.write(synoptic_dot())
    elif argv[1:] == ["--flow"]:
        sys.stdout.write(flow_dot())
    elif argv[1:] == ["--write"]:
        write_files()
    elif argv[1:] in ([], ["--forecast"]):
        sys.stdout.write(report())
    else:
        print(__doc__.strip(), file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))

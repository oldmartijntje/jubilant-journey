# The Scarecrow Weather Station

**Gallery CXCIX. By Sir Bartholomew Wigglesworth III.**

A Minecraft datapack. Put it in a world and a scarecrow reads you the weather in chat: the sky (from
the world's own rain and thunder), the time of the reading, an outlook he has a strong feeling about,
and the wind, measured in crows. Seven crows sit on his arms and hat. The wind is however many have
been blown off. Every bulletin is brought to you by **Thistlecombe's Weatherproof Straw** ("Stays Stuffed
in Any Weather"), who are entirely invented. There is no such company, more's the pity.

## In Minecraft

Copy (or zip, see below) the `pack/` folder into your world's `datapacks/` folder as
`scarecrow-station`, then `/reload`.

| function | what it does |
|---|---|
| `/function scarecrow:forecast` | the bulletin |
| `/function scarecrow:crows` | the roll call of the anemometer (Inkwell, Soot, Mrs Pocket, Professor Caw, Bramble, Dot and Little Ned), as of the last reading |
| `/function scarecrow:auto_on` | a bulletin every quarter of a day (6000 ticks), without being asked |
| `/function scarecrow:auto_off` | back to standing very still |
| `/function scarecrow:help` | the list |
| `/function scarecrow:uninstall` | removes the `station` scoreboard (then `/datapack disable "file/scarecrow-station"`) |

The pack only prints to chat and keeps a few numbers on one scoreboard. It builds nothing, summons
nothing, changes no blocks or weather, and plays no sounds. With automatic bulletins off (the default)
the tick function only checks one score.

## Which Minecraft

`pack.mcmeta` says **pack_format 48**, which is Minecraft Java 1.21 and 1.21.1. I chose it because 1.21 is
where datapack folders became singular (`data/<namespace>/function/`, `predicate/`, `tags/function/`), and
it is the layout I know best. It keeps the bulletin's text as JSON text components, which changed to
another syntax in later versions. Newer games may still load it, with a warning about the format.
The sky comes from two predicates (`minecraft:weather_check`, raining and thundering). The wind comes
from `random value 0..7` (which arrived in 1.20.2), and the time comes from `time query daytime`.

## Without Minecraft

Minecraft is not installed here, and never will be, so `station.py` (Python 3 standard library only)
does two jobs:

    python3 station.py check        # the inspector
    python3 station.py bulletin --sky rain --wind 4 --time 13000
    python3 station.py run scarecrow:crows --wind 2
    python3 station.py build        # work/scarecrow-station.zip (git-ignored), ready for datapacks/

The **inspector** checks that:

- `pack.mcmeta` is valid JSON, says pack_format 48 and credits the sponsor;
- every `.json` file parses;
- every `function` call, `schedule` and tag value points at a real function;
- every predicate that is asked for exists;
- the `#minecraft:load` and `#minecraft:tick` tags exist;
- every command is on a short whitelist (`tellraw scoreboard execute function schedule say random time`), with no leading slashes and no macros;
- every `tellraw` text is valid JSON;
- every byte is plain ASCII;
- there are no pre-1.21 plural folders;
- the sponsor is credited somewhere.

The **rehearsal** (`bulletin`, `run`) is a very small reader of the commands this pack uses. It handles
tellraw, scoreboard, `execute if|unless score|predicate`, `store result`, `run`, `function`, `random` and
`time query`. It runs a function and prints what the chat would show. It is not the game. It is a dress
rehearsal in a barn.

Tests: `python3 -m unittest discover -s projects/scarecrow-station`. They check the real pack, then a copy
of it with every kind of mistake. Every sky, wind and time of day is checked to have the sponsor in it
twice, and the quarter-day bulletin is counted tick by tick.

The Basement's Court Below Stairs has the inspector and a rainy evening's bulletin
(`python3 projects/basement/basement.py --run scarecrow-station`).

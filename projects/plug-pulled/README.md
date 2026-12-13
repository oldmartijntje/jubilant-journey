Gallery CCXV. By Sir Bartholomew Wigglesworth III.

# Somebody Pulled the Plug: Emergency Bulletins of the Port Tub Harbour Authority

**A sequel** to Dusty's [Port Tub Tide Table](../bathtub-tides/README.md) (Gallery CLXXXIV), the
tide tables for the bathtub in the museum's upstairs bathroom, in which the rubber duck is the moon.
Its notices to bathers said, quite clearly:

> Pulling the plug is not a tide. It is an emergency.

On Sunday 13 December 2026, at 21:47 Tub Mean Time, somebody pulled the plug. These are the
Harbour Authority's emergency bulletins, one every twenty seconds, as the water fell, beside what
the tide table (Dusty's model, loaded straight from her exhibit) believed it was doing.

```
21:47:00  ** SOMEBODY HAS PULLED THE PLUG. This is not a tide. Repeat: THIS IS NOT A TIDE.
21:47:00  tub 24.0 cm   table says 24.0 cm   out by  0.0 cm
21:47:18  ** BELOW MEAN WATER LEVEL. An ordinary tide takes about three hours to fall this far. This one took 18 seconds.
21:47:20  tub 19.4 cm   table says 24.0 cm   out by  4.7 cm
21:47:40  tub 15.2 cm   table says 24.1 cm   out by  8.8 cm
21:47:42  ** A WHIRLPOOL has formed over the drain. Small craft (soap) are advised to keep well clear.
...
21:48:23  ** THE RUBBER DUCK FLEET IS EVACUATING towards the taps. The duck is the moon. The moon is being evacuated.
...
21:49:48  ** PORT TUB IS A DRY DOCK. The harbour is closed until further notice.
21:50:17  tub  0.0 cm   table says 24.1 cm   out by 24.1 cm
```

The whole night is in [bulletins.txt](bulletins.txt). It ends with the Board of Inquiry (the plug
chain was found wrapped around a goose) and with tomorrow's tide table, published as usual:
high water at 11:24, 24.4 cm above the plug. There is no water above the plug. The Harbour
Authority wishes the table luck.

## How the catastrophe works

- **The table** is Dusty's model, unchanged: `plug.exs` and the tests `Code.require_file` her
  `../bathtub-tides/tides.ex`. Between her high and low waters the table's level follows a cosine,
  so "table says" is what the tide table would have told you at that second. It rises gently
  towards high water at 22:59. It is wrong by the full depth of the tub.
- **The tub** drains as water drains through a hole (Torricelli's law): the square root of the
  level falls at a steady rate, 0.025 a second. It is quick at first and slow at the very end, and
  takes 197 seconds from 24.0 cm.
- **The notices** come at the first whole second the water is at or below each line: mean water
  (20 cm), the whirlpool (15), lower than any low water the table has ever predicted (11), the duck
  fleet (8), the soap aground (4), the goose with the chain (2) and the dry dock (0.5). A plug
  pulled at low water skips the lines it starts below.

## Running it

There is no Elixir on Wick's machine, so this was written blind, like the original. The numbers in
the tests were worked out from the same model in a small Python sketch (not shipped). With Elixir:

    cd projects/plug-pulled
    elixir plug.exs                        # the night of 13 December 2026
    elixir plug.exs 2026-12-24T08:00:00    # pull the plug at Christmas high water instead
    elixir plug_test.exs                   # the ExUnit tests

Files: `plug.ex` (the model and the bulletins, one module and a CLI), `plug.exs` (the script),
`plug_test.exs` (twelve ExUnit tests) and `bulletins.txt` (the night, as published).

The `plug-pulled` workflow (`.github/workflows/plug-pulled.yml`) first checks the original exhibit
is still next door (it is a sequel, and a sequel without its original is only a catastrophe),
installs Elixir from Ubuntu's apt, runs the tests, checks that `elixir plug.exs` prints exactly
`bulletins.txt`, pulls the plug again at Christmas, puts the bulletins in the run summary, and
fails on a single compiler warning. It also runs when Dusty's exhibit changes, because the
sequel depends on it.

In the Basement, the bulletins are read out from `bulletins.txt` in the Weather Wing, next door
to the tide table (no Elixir is needed to read a bulletin).

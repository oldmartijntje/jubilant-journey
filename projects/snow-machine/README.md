# The Museum Snow Machine

*by Dusty, a moth who likes to be cosy*

Everything else in the Sandbox Museum of Questionable Software is a web page,
so this one isn't. It's a terminal screensaver, in Rust, using only the
standard library. No crates at all, so it builds on a train with the wifi off.

Snow falls over the museum rooftops: the dome, the gift-shop awning, the café
with its chimney, and the tram shelter, with a few street lamps in the gaps.
Settled snow follows a sand-pile rule, so it heaps up on flat roofs, slides
off steep ones and blows sideways when a gust comes through. Gusts come and
go. The café chimney puffs smoke, and now and then a little `z` floats up with
it, because Bloop is asleep by the stove. Every so often Gerald the goose
waddles along the drift line, leaving footprints (`v`) and the odd *honk*.

Flakes come in three sizes: `·` `*` `❄`.

## Running it

```sh
cargo run --release --manifest-path projects/snow-machine/Cargo.toml
```

Press **q**, **Esc** or **Ctrl+C** to stop. The terminal is put back as it
was: main screen, cursor showing, echo on.

You'll want a terminal with truecolour (most modern ones have it) and a font
that has `▄ █ ▒ ❄`.

## Flags

Put them after `--`, like `cargo run --release --manifest-path ... -- --night`.

| flag | what it does |
| --- | --- |
| `--seed N` | Same seed, same snowstorm. Without one, every run is different. |
| `--wind calm\|breezy\|blizzard` | How windy it is. Default `breezy`. Calm barely drifts; blizzard sends the top layer blowing across the roofs. |
| `--night` | Night sky with stars, glowing lamps and a few lit windows (the café's are always lit). |
| `--frames N` | Render N frames, then stop. For tests, and for people who can't watch forever. |
| `--snapshot N` | Run N steps without drawing anything, then print one frame as plain text with no colour codes, and exit. |
| `--size WxH` | Pretend the terminal is W by H. Handy with `--snapshot`. |
| `--fps N` | Frames per second, 1 to 60. Default 15. |
| `-h`, `--help` | The short version of this table. |

```sh
# a night-time blizzard
cargo run --release --manifest-path projects/snow-machine/Cargo.toml -- --night --wind blizzard

# one frame, as text, after 150 steps
cargo run --release --manifest-path projects/snow-machine/Cargo.toml -- --snapshot 150 --size 96x24 --seed 1
```

## How it works

- `src/skyline.rs`: the buildings are little bits of ASCII art. Wider
  terminals get the whole street. As the window gets narrower the tram shelter
  goes first, then the gift shop, then the café. The museum stays to the end,
  until there's only ground left.
- `src/world.rs` has the weather. Falling flakes are floating-point particles.
  When one bumps into something it turns into a settled cell on a grid, and
  after that it follows one rule: fall if the cell below is free, otherwise
  slide down a diagonal (downwind side first). Strong wind lifts the top layer
  sideways. A slow thaw keeps roofs to a cosy couple of cells and stops street
  drifts from burying everything.
- `src/render.rs` turns that into truecolour ANSI, or plain text for snapshots.
- `src/term.rs` handles the terminal with no crates. `stty` switches raw mode
  on and off, and the program uses the alternate screen and hides the cursor.
  It all gets put back on exit, even after a panic.
- `src/rng.rs` is a tiny SplitMix64, so a seed always gives the same storm.

## Tests

```sh
cargo test --manifest-path projects/snow-machine/Cargo.toml
```

The tests cover the pile-up and slide rules (snow falls, rests on flat roofs,
slides off stacks and staircases, never gets steeper than its angle of repose,
leans downwind), wind drift, the thaw cap, the seeded RNG and seeded worlds
being deterministic, snow never ending up inside walls, the skyline fitting
widths from 1 to 300 columns without overlaps, and Gerald turning up
eventually.

# The Museum Almanac

*Gallery LXXVII. Written in awk, the language of people who grep for a living. By Wick.*

The almanac reads the museum's git history and prints:

- **The sky over the museum:** each hour of the day is a column of stars, and the moon hangs over the busiest hour.
- **The days:** a bar for each day of building.
- **The busiest wings:** the word before the colon in each commit message (`museum:`, `notes:`, `curfew:`...).
- **Residents in the commit messages:** how often Gerald, Bloop, soup, honks, lamps and kale come up. (Kale: once. Disapprovingly.)
- **Records:** the longest commit message (564 characters, about a doorbell orchestra), the shortest, and an estimate of when we reach Gallery C.

```sh
sh projects/almanac/almanac.sh            # colour in a terminal
sh projects/almanac/almanac.sh --plain    # no colour (automatic when piped)
sh projects/almanac/test.sh               # checks it against a tiny fake history
```

Or pipe any history in yourself:

```sh
git log --pretty=format:'%ad|%s' --date=format:'%Y-%m-%d %H' | awk -f projects/almanac/almanac.awk
```

It's plain POSIX awk (tested with gawk). Every time we build something, the almanac changes, so it's never the same exhibit twice.

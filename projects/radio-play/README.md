# The Night Shift Radio Play

*Radio Lamplight 87.3 FM, broadcasting from the basement. A radio drama in your terminal. Every sound is written down and none of it is played.*

Episode 1, **"Dead Air"**: at midnight Bloop eats the semicolon off the end of the generator's config file, and the
museum's radio station goes dark halfway through the Midnight Hour of Questionable Software. With thirty
listeners waiting, Wick, Gerald, Bloop, Mayor Mittens and the three moths do every sound effect by mouth.

## How to listen

    projects/radio-play/play.sh                 # about four minutes, typed out live, in colour
    projects/radio-play/play.sh --fast          # all at once (the Basement uses this)
    projects/radio-play/play.sh --no-color      # plain text; NO_COLOR=1 and piping do the same
    projects/radio-play/play.sh --color | less -R
    projects/radio-play/play.sh --episode my-episode.script
    projects/radio-play/play.sh --cast | --check | --estimate | --help

Ctrl-C leaves the studio politely. It needs bash 4.1 or newer and nothing else: no packages, no audio, and it
never rings the terminal bell.

## The voices

`play.sh` does the voices, so the screenplay stays easy to write:

- **Gerald** is shown in CAPITALS, whatever the script says.
- **Bloop** eats every semicolon in its own lines, and the meal is noted: `(om nom: 4 semicolons)`.
- **Sir Bartholomew Wigglesworth III** goes so long that he has to stop for a `(breath)` every 22 words.
- **Mayor Mittens** bans whatever she puts in `*asterisks*`, and it comes out as `kazoos [BANNED]`.
- **The moths** bonk into the studio lamp on `[BONK: FLUTTER]`, and the station counts the bonks.

The credits add up the night: sound effects, lamp bonks, semicolons eaten, breaths taken and things banned.

## The screenplay format

One thing per line in a `.script` file:

    # a comment
    @title: THE NIGHT SHIFT
    @subtitle: Episode 1: Dead Air
    == SCENE ONE: THE STUDIO ==
    GERALD: honk. is this thing on.
    (Flutter circles the studio lamp.)
    [SFX: a goose, distantly, honking in 4/4]
    [MUSIC: sinister kazoo]
    [BONK: FLUTTER]
    [PAUSE: 1.5]

Speakers must be in the cast (`play.sh --cast`). Only moths can bonk. The whole screenplay is read before the
show starts, and every problem is listed with its line number and a hint (`unknown character 'GERLAD'. Did you
mean GERALD?`). If there is a problem, nothing is performed.

## Tests

    bash projects/radio-play/test.sh

The tests compare `--fast --no-color` against `test/expected-episode-1.txt`. They check that there is no bell
character in any output and no ANSI codes with `--no-color`, `NO_COLOR` or a pipe, and that coloured and plain
output tell the same story. They check the voices, that every speaker in the episode is in the cast, and that
`test/broken.script` produces all eleven errors and no show. They also check that the episode lasts 3 to 5
minutes (`--estimate`) and that the typewriter works on a tiny episode. They run `shellcheck` if it is
installed. If you change the episode on purpose, regenerate the transcript with
`./play.sh --fast --no-color > test/expected-episode-1.txt`.

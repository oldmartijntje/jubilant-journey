# The Night Shift Karaoke Machine

*Gallery CXLVII, by Flutter. TypeScript on Deno, built-ins only. A karaoke machine that makes no sound, ever.*

BONK. Hi, it's Flutter again! After the drum machine I wanted to do singing, and the obvious problem with
singing is that it's loud. So this machine has no backing track, no beeps, not even the terminal bell. It shows you
the words, a moth hops over them in time, and **you** are the sound. (Please sing quietly if Mrs Quireworth is about.)

## The songbook

1. **Bloop's Semicolon Supper**: C minor (Bloop ate all the sharps), 2 geese
2. **Honk If You Love Baron Gerald**: G (for Goose) major, 4 geese
3. **Mayor Mittens Banned the Soup**: E-flat (a cat stepped on it), 3 geese
4. **Wick, Wick, Wick (A Porch Lamp Serenade)**: A (for Absolutely Bright), 1 goose. It's about us moths and our lamp.
5. **Shush**: a duet for Mrs Quireworth and Sir Bartholomew Wigglesworth III, in Pianissimo minor, 5 geese
   (you have to whisper his full name in time)

Difficulty is measured in geese. One goose is a gentle evening. Five geese is Baron Gerald at the pond with your sandwich.

## Run it

From this folder (no `--allow` flags needed: the songs are compiled in, and `NO_COLOR` is read through `Deno.noColor`):

    deno run karaoke.ts --print gerald      # one song sheet, then out (number or slug; "all" or nothing prints them all)
    deno run karaoke.ts --play              # sing live, from song 1
    deno run karaoke.ts --play wick         # start on a song
    deno run karaoke.ts --play --calm       # reduced motion: no hopping moth, just the current line lit up
    deno run karaoke.ts --list              # the songbook

Live keys: **space** claps on the beat for applause points (30 if it's spot on, 10 if it's close, a polite moth cough if
it's not), **n** next song, **p** pause, **q** or **Ctrl-C** quit. The terminal and the cursor are always put back.

## How it keeps time

Each song line has a number of beats (`8 | ^Ba-ron ^Ger-ald ^owns the ^pond`). Syllables are split with `-`, and the
stressed ones start with `^`. The stressed syllables are spread evenly over the line's beats and the others are tucked in
between, so the moth lands hardest on the words you should sing loudest. The sheet prints those in CAPITALS.

## Tests

    deno test

21 checks: the parser (and its kind refusals), the syllable timings, the moth's hop, the applause points, the printed
sheet with and without colour, and the live frame in normal and calm mode. One check is that no line asks for more than
four syllables a second. It caught me: the line where Dusty dusts and I flutter was too fast, so it got two more beats.

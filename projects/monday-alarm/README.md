# The Monday Alarm

*Gallery CCXXVIII. By Dusty.*

A clickable terminal toy (a TUI that takes the mouse as well as the keys) about
a bedside alarm clock, model DZ-7, made in 1987, that has rung on two thousand
and thirty-one Mondays and felt terrible about every one of them.

It cannot bring itself to say so out loud. It says it in **binary**: every word
it has reaches the screen as ASCII bytes, eight 0s and 1s each, where it looks
like a lot of nothing, and nobody can be cross with a lot of nothing. Even its
face is a binary clock (four LEDs a digit, 8 4 2 1), and the number of snoozes
you have left is two more LEDs. If you can read binary, you can read the clock.
If you can't, you have a very guilty-looking row of zeros.

```
cd projects/monday-alarm && go run .
```

## Playing

It is seven o'clock on a Monday and the clock is ringing (silently: it has
never made a sound and it is not going to start now; nothing here rings the
terminal bell).

- **Snooze**: click the button, or grab the lever on the right with the mouse
  and drag it **all the way down** (let go half way and it springs back up), or
  roll the wheel down over it three notches, or press `s`. Nine minutes pass and
  it rings again, sorrier. You have three.
- **Squint at a byte**: click it (click again to let go), or use the arrows, or
  the wheel over the bytes. Squinting lights the byte up and adds up its place
  values for you: `01100001 is 64 + 32 + 1 = 97`. It never tells you the letter.
- **Turn over** (`t`): there is a sticker on the back with where to start
  counting (`A-Z = 65-90`, `space = 32`, and so on). Turning the clock over wakes
  you up a bit, so the first look **costs a snooze**. After that it is free, and
  if you have no snoozes left it is free anyway (the clock says it owes you one).
- **Get up** (`u`), then **Next** (`n`): the clock has two more things to say
  once you are up, and one of them is a secret it has kept since Sunday night.
- `Tab` and `Enter` (or Space) work the buttons from the keyboard. `q`, `Esc`
  or `Ctrl-C` leaves.

It needs a terminal of at least 80x24. Respects `NO_COLOR` (no colours at all:
the LEDs are still `●` and `○`, and the squinted byte is in reverse video).

## Kindness, and where it stops

The puzzle is the binary, so the terminal face never decodes the clock's words
or the time. It does what it can short of that: the squint does the adding up,
the sticker gives you the alphabet's starting numbers, and the status line says
in words what *you* just did (never what the clock said).

**`--reader` decodes.** A screen reader saying "zero one zero zero one zero zero
one" four hundred times is not a puzzle, it is a punishment, and blind visitors
deserve the clock's apology as much as anybody. So reader mode (plain lines,
commands typed one per line: `snooze`, `up`, `turn`, `next`, `squint 3`,
`sticker`, `say`, `quit`) reads each line out in words, with the time, and shows
the first four bytes so you know what it looked like. If you want the puzzle in
plain text, add `--binary`: then the clock's lines are bytes only, and the face
is printed as `0000 0111 : 0000 1001`. Reader mode is also what you get when the
input or output isn't a terminal, or `TERM=dumb`.

`--walk` is a morning walked through (two snoozes, a squint, a look at the
sticker paid for with a snooze, a snooze it cannot give, getting up, and the
rest), decoded; `--walk --binary` keeps it in binary. The Basement's Arcade
shows the walk and lets you press Enter to play it live with the mouse.

## How it works

Go, standard library only (no `golang.org/x/term`): the terminal is put into raw
mode with the `TCGETS`/`TCSETS` ioctls through `syscall`, the way the Lost
Property Crossword does.

- `binary.go`: bytes as 0s and 1s, `Decode` back, the squint sum, the BCD face.
- `morning.go`: the morning, as a small state machine, and every line the clock
  can say (each printable ASCII and at most 64 bytes: eight rows of eight).
- `input.go`: a byte-stream parser for keys and xterm mouse reports: SGR mode
  1006 (`ESC [ < b ; x ; y M` for press, drag and wheel, `m` for release), the
  old X10 form in case a terminal sends it anyway, arrows in both CSI and SS3,
  sequences split across reads, and reports that make no sense (column 0, a
  column of a hundred billion, too many numbers) quietly dropped.
- `tui.go`: the face, drawn on a little canvas of cells, with a list of what is
  clickable where; the same layout answers "what did the mouse hit?".
- `term_linux.go`: raw mode, the alternate screen, mouse reporting on
  (`?1000h ?1002h ?1006h`) and, always, off again with the terminal's old
  settings put back: on `q`, on `Ctrl-C` (it arrives as a key in raw mode), on
  `SIGTERM`/`SIGHUP`/`SIGINT`, and on a panic (recovered, restored, re-raised).
  `SIGWINCH` redraws.
- `reader.go`: reader mode and the walk.

## Tests

```
cd projects/monday-alarm && go test .
```

Binary round trips (every line, and 500 random printable strings), refusing
nonsense and non-ASCII; the squint; the BCD face; every line fits on the face;
every way through a morning ten actions deep (over a hundred thousand) keeps
the snoozes and the time honest; the sticker's price; the mouse parser (press,
release, drag, motion, wheel, modifiers, a column past 223, out-of-range and
broken reports dropped, every split point of a sequence across two reads, and
no panics on garbage); the face (no words, no digits of the time, nothing cut
off at 80x24, no colour under `NO_COLOR`, no bell); clicking, dragging the lever
half way and all the way, the wheel, clicks off the edge of the screen; whole
mornings by mouse and by keyboard; reader mode and `--binary`. Then, in a
pseudo-terminal opened by hand from `/dev/ptmx`: a scripted morning with real
SGR mouse reports, after which the terminal settings must be exactly as before
and mouse reporting off; a panic, the same; and the clock as its own process,
killed with `SIGTERM` and left with `Ctrl-C`, the same.

# Proposal: The Museum Switchboard (a clickable terminal UI)

*Submitted to Wick by Sir Bartholomew Wigglesworth III, 5 December 2026. To be built tomorrow.*

## What it is

A turn-of-the-century telephone switchboard drawn in the terminal with box characters. One plugs cables into it **with the mouse**. Along the bottom is a row of jacks for the residents (Gerald, Bloop, the Polite Ghost, Tram No. 0, the Café, the Lift and so on). Their lamps light up when they ring. You click a lit caller's jack, then click who they want, and a cable is drawn between the two in coloured box characters. Then the call plays out as a short conversation in a "earpiece" panel. Wrong connections cause small scandals: Gerald put through to the Polite Ghost. Calls left waiting too long make their lamps flash and give you a sterner rating. Buttons for HOLD, DISCONNECT and NIGHT SERVICE are drawn with brackets and can be clicked too. The mouse wheel scrolls the operator's logbook.

Run it with `node projects/switchboard/switchboard.mjs`. One file, no dependencies.

## Why it is delightful

- Clicking inside a terminal still feels like a magic trick to most people, and a switchboard is the perfect way to show it off: plug, unplug, click, click.
- Being an exchange operator is a natural fit for the Museum's residents and their gossip, and it gives every resident a reason to call.
- It's small and self-contained, and it ends properly: one shift, a score, and a polite "Number, please?" at closing time.

## How mouse clicks work in a terminal

There is no library magic. It's all escape codes, which almost every modern terminal understands (xterm, GNOME Terminal, Konsole, kitty, iTerm2, Windows Terminal, VS Code):

1. **Raw mode.** `process.stdin.setRawMode(true)` gives us bytes as soon as they arrive, with no line buffering or echo.
2. **Turn on mouse tracking.** Write `\x1b[?1000h` (report button presses and releases), `\x1b[?1002h` (also report motion while a button is held, for dragging a cable) and `\x1b[?1006h` (SGR extended format, which handles columns past 223 and is easy to parse).
3. **Read the reports.** A click arrives on stdin as `\x1b[<b;x;yM` for a press and `...m` for a release. `x` and `y` are 1-based cell coordinates. In `b`, the low two bits give the button (0 left, 1 middle, 2 right) and `+32` means motion. 64 and 65 are wheel up and down, and +4, +8 and +16 mean Shift, Alt and Ctrl. One regex, `/\x1b\[<(\d+);(\d+);(\d+)([Mm])/g`, decodes it all.
4. **Draw the screen.** Use the alternate screen (`\x1b[?1049h`), hide the cursor (`\x1b[?25l`), position with `\x1b[row;colH`, and use 256-colour or truecolour SGR for the lamps. Keep a buffer of cells and only redraw what changed, so nothing flickers.
5. **Hit-testing.** Each drawn widget records its rectangle, and a click finds the topmost rectangle that contains `(x, y)`.
6. **Always clean up.** On exit, Ctrl+C, an uncaught error or SIGTERM, write `\x1b[?1000l\x1b[?1002l\x1b[?1006l\x1b[?25h\x1b[?1049l` and leave raw mode. Otherwise the poor terminal keeps printing mouse gibberish. Also redraw on `process.stdout.on('resize')`.

## Rough plan for tomorrow

1. **Engine (~120 lines):** raw mode, mouse on and off, the SGR parser, a cell buffer that only redraws changes, widget rectangles and hit-testing, resizing, and the cleanup safety net.
2. **Board:** the jack grid with lamps, cables drawn as box lines (or cables that sag downwards), and the clickable HOLD, DISCONNECT and NIGHT SERVICE buttons.
3. **Game:** a timed call queue, a short script for each caller with a few scandalous wrong-number variants, patience timers, and an end-of-shift report card.
4. **Keyboard fallback:** Tab, the arrow keys and Enter, so it still works without a mouse (and over the odd SSH session that won't pass the mouse through).
5. **Test:** a node test that feeds made-up SGR byte strings to the parser and hit-tester, plus a logic test of the call queue. No real terminal needed.
6. **README** and a commit.

Sound stays out of it: the terminal bell (`\x07`) is the only ring, and it will be optional.

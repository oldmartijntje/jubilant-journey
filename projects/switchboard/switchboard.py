#!/usr/bin/env python3
"""The Museum Switchboard: a clickable telephone exchange in your terminal.

    python3 projects/switchboard/switchboard.py

Python 3 standard library only (curses). The game logic lives in
exchange.py; this file only draws it and listens to the mouse and keyboard.
"""

import curses
import locale
import os
import sys
import textwrap
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import exchange as ex  # noqa: E402

FRAME = 0.08   # seconds between redraws

# Colour pair numbers
C_TITLE, C_DIM, C_YELLOW, C_RED, C_GREEN, C_CYAN, C_MAGENTA, C_BLUE, C_WHITE, \
    C_FOCUS, C_BRASS = range(1, 12)
CORD_PAIRS = (C_CYAN, C_MAGENTA, C_YELLOW, C_GREEN, C_BLUE, C_RED)
NAMED = {"yellow": C_YELLOW, "red": C_RED, "green": C_GREEN, "cyan": C_CYAN,
         "magenta": C_MAGENTA, "blue": C_BLUE, "white": C_WHITE, "dim": C_DIM}

TITLE_ART = (
    "  _____         _ _       _     _                         _ ",
    " / ____|       (_) |     | |   | |                       | |",
    "| (_____      ___| |_ ___| |__ | |__   ___   __ _ _ __ __| |",
    " \\___ \\ \\ /\\ / / | __/ __| '_ \\| '_ \\ / _ \\ / _` | '__/ _` |",
    " ____) \\ V  V /| | || (__| | | | |_) | (_) | (_| | | | (_| |",
    "|_____/ \\_/\\_/ |_|\\__\\___|_| |_|_.__/ \\___/ \\__,_|_|  \\__,_|",
)


class Screen:
    """A thin, forgiving wrapper over a curses window."""

    def __init__(self, win):
        self.win = win
        self.colour = curses.has_colors()

    def attr(self, pair=0, extra=0):
        a = extra
        if pair and self.colour:
            a |= curses.color_pair(pair)
        return a

    def put(self, y, x, text, pair=0, extra=0):
        h, w = self.win.getmaxyx()
        if y < 0 or y >= h or x >= w:
            return
        if x < 0:
            text, x = text[-x:], 0
        text = text[: w - x]
        if not text:
            return
        try:
            self.win.addstr(y, x, text, self.attr(pair, extra))
        except curses.error:
            pass  # the bottom-right cell always complains; ignore it

    def box(self, r, title="", pair=C_BRASS):
        if r.w < 2 or r.h < 2:
            return
        a = (pair, curses.A_BOLD)
        self.put(r.y, r.x, "\u250c" + "\u2500" * (r.w - 2) + "\u2510", *a)
        for y in range(r.y + 1, r.y + r.h - 1):
            self.put(y, r.x, "\u2502", *a)
            self.put(y, r.x + r.w - 1, "\u2502", *a)
        self.put(r.y + r.h - 1, r.x, "\u2514" + "\u2500" * (r.w - 2) + "\u2518", *a)
        if title:
            self.put(r.y, r.x + 2, f" {title} ", pair, curses.A_BOLD)


class App:
    def __init__(self, stdscr):
        self.stdscr = stdscr
        self.scr = Screen(stdscr)
        self.layout = None
        self.pointer = ex.Pointer()
        self.bell = False
        self.paused = False
        self.mode = "title"            # title | play | report
        self.game = None
        self.started = 0.0
        self.paused_total = 0.0
        self.paused_at = 0.0
        self.log_scroll = 0
        self.focus = 0                 # index into focus_targets()
        self.report_buttons = {}
        self.last_input = "keys"       # 'keys' or 'mouse': decides the cord preview
        self.running = True
        self.setup()

    # ---- setup ---------------------------------------------------------

    def setup(self):
        curses.curs_set(0)
        self.stdscr.keypad(True)
        self.stdscr.timeout(int(FRAME * 1000))
        curses.mousemask(curses.ALL_MOUSE_EVENTS | curses.REPORT_MOUSE_POSITION)
        curses.mouseinterval(0)        # separate presses and releases, so drags work
        # Ask for motion reports too (for the dangling cord preview).
        sys.stdout.write("\033[?1003h")
        sys.stdout.flush()
        if curses.has_colors():
            curses.start_color()
            try:
                curses.use_default_colors()
                bg = -1
            except curses.error:
                bg = curses.COLOR_BLACK
            pairs = {
                C_TITLE: (curses.COLOR_BLACK, curses.COLOR_YELLOW),
                C_DIM: (curses.COLOR_WHITE, bg),
                C_YELLOW: (curses.COLOR_YELLOW, bg),
                C_RED: (curses.COLOR_RED, bg),
                C_GREEN: (curses.COLOR_GREEN, bg),
                C_CYAN: (curses.COLOR_CYAN, bg),
                C_MAGENTA: (curses.COLOR_MAGENTA, bg),
                C_BLUE: (curses.COLOR_BLUE, bg),
                C_WHITE: (curses.COLOR_WHITE, bg),
                C_FOCUS: (curses.COLOR_BLACK, curses.COLOR_CYAN),
                C_BRASS: (curses.COLOR_YELLOW, bg),
            }
            for n, (fg, b) in pairs.items():
                curses.init_pair(n, fg, b)
        self.relayout()

    def relayout(self):
        h, w = self.stdscr.getmaxyx()
        self.layout = ex.Layout(w, h)

    # ---- time ------------------------------------------------------------

    def game_time(self):
        if self.paused:
            return self.paused_at - self.started - self.paused_total
        return time.monotonic() - self.started - self.paused_total

    def toggle_pause(self):
        if self.mode != "play":
            return
        if self.paused:
            self.paused_total += time.monotonic() - self.paused_at
            self.paused = False
        else:
            self.paused_at = time.monotonic()
            self.paused = True

    def new_shift(self):
        self.game = ex.Game()
        self.started = time.monotonic()
        self.paused_total = 0.0
        self.paused = False
        self.log_scroll = 0
        self.focus = 0
        self.mode = "play"

    # ---- the main loop -------------------------------------------------

    def run(self):
        while self.running:
            if self.mode == "play" and not self.paused:
                self.game.tick(self.game_time())
                for ev in self.game.events:
                    if ev == "ring" and self.bell:
                        curses.beep()
                self.game.events.clear()
                if self.game.over:
                    self.mode = "report"
            self.draw()
            key = self.stdscr.getch()
            while key != -1:
                self.handle_key(key)
                if not self.running:
                    break
                key = self.stdscr.getch()

    # ---- input -----------------------------------------------------------

    def focus_targets(self):
        return ([("jack", k) for k in ex.JACK_KEYS]
                + [("button", name) for name, _ in ex.BUTTONS])

    def handle_key(self, key):
        if key == curses.KEY_RESIZE:
            self.relayout()
            return
        if key == curses.KEY_MOUSE:
            self.handle_mouse()
            return
        self.last_input = "keys"
        ch = chr(key) if 0 <= key < 256 else ""
        if ch in ("q", "Q") or key == 27:
            if self.mode == "play":
                self.game.end_shift("night")
                self.mode = "report"
            else:
                self.running = False
            return
        if ch in ("b", "B"):
            self.bell = not self.bell
            if self.bell:
                curses.beep()
            return
        if self.mode == "title":
            if ch in ("\n", "\r", " ") or key == curses.KEY_ENTER:
                self.new_shift()
            return
        if self.mode == "report":
            if ch in ("r", "R", "\n", "\r", " ") or key == curses.KEY_ENTER:
                self.new_shift()
            return
        # play mode
        if ch == "p" or ch == "P":
            self.toggle_pause()
            return
        if self.paused:
            return
        targets = self.focus_targets()
        n_jacks = len(ex.JACK_KEYS)
        if key in (9, curses.KEY_RIGHT):
            self.focus = (self.focus + 1) % len(targets)
        elif key in (curses.KEY_BTAB, curses.KEY_LEFT):
            self.focus = (self.focus - 1) % len(targets)
        elif key == curses.KEY_UP:
            if self.focus >= n_jacks:
                self.focus = min(n_jacks - 1, (self.focus - n_jacks) * 2)
        elif key == curses.KEY_DOWN:
            if self.focus < n_jacks:
                self.focus = n_jacks + min(len(ex.BUTTONS) - 1, self.focus // 2)
        elif ch in ("\n", "\r", " ") or key == curses.KEY_ENTER:
            self.activate(targets[self.focus])
        elif ch.isdigit():
            i = (int(ch) - 1) % 10
            if i < n_jacks:
                self.focus = i
                self.activate(("jack", ex.JACK_KEYS[i]))
        elif ch in ("h", "H"):
            self.activate(("button", "hold"))
        elif ch in ("d", "D"):
            self.activate(("button", "disconnect"))
        elif ch in ("n", "N"):
            self.activate(("button", "night"))
        elif key == curses.KEY_PPAGE:
            self.scroll(3)
        elif key == curses.KEY_NPAGE:
            self.scroll(-3)

    def handle_mouse(self):
        try:
            _id, x, y, _z, bstate = curses.getmouse()
        except curses.error:
            return
        kind = mouse_kind(bstate)
        if kind is None:
            return
        self.last_input = "mouse"
        if self.mode == "title":
            if kind in ("press", "click"):
                self.new_shift()
            return
        if self.mode == "report":
            if kind in ("press", "click"):
                for name, r in self.report_buttons.items():
                    if r.contains(x, y):
                        if name == "again":
                            self.new_shift()
                        else:
                            self.running = False
            return
        if self.paused:
            if kind in ("press", "click"):
                self.toggle_pause()
            return
        for action, arg in self.pointer.event(kind, x, y, self.layout):
            if action == "click":
                targets = self.focus_targets()
                if arg in targets:
                    self.focus = targets.index(arg)
                self.activate(arg)
            elif action == "scroll":
                self.scroll(arg)

    def activate(self, target):
        if target is None or self.mode != "play":
            return
        g = self.game
        if target[0] == "jack":
            g.click_jack(target[1])
        elif target[0] == "button":
            name = target[1]
            if name == "hold":
                g.hold()
            elif name == "disconnect":
                g.disconnect()
            elif name == "night":
                g.night_service()
                if g.over:
                    self.mode = "report"
            elif name == "bell":
                self.bell = not self.bell
                if self.bell:
                    curses.beep()
            elif name == "quit":
                g.end_shift("night")
                self.mode = "report"

    def log_rows(self):
        """The logbook, wrapped to fit: (time or '', text, colour) per row."""
        width = max(8, self.layout.logbook.w - 10)
        rows = []
        for t, text in self.game.log:
            bad = text.startswith(("WRONG", "Cut")) or "huff" in text or "fell out" in text
            pair = C_RED if bad else C_WHITE
            for j, line in enumerate(textwrap.wrap(text, width) or [""]):
                rows.append((t if j == 0 else "", line, pair))
        return rows

    def scroll(self, amount):
        if self.game is None or self.layout.too_small:
            return
        most = max(0, len(self.log_rows()) - (self.layout.logbook.h - 2))
        self.log_scroll = max(0, min(most, self.log_scroll + amount))

    # ---- drawing -----------------------------------------------------------

    def draw(self):
        self.stdscr.erase()
        L = self.layout
        if L.too_small:
            self.draw_too_small()
        elif self.mode == "title":
            self.draw_title()
        elif self.mode == "play":
            self.draw_board()
        else:
            self.draw_board()
            self.draw_report()
        self.stdscr.noutrefresh()
        curses.doupdate()

    def draw_too_small(self):
        h, w = self.stdscr.getmaxyx()
        lines = ["Kindly enlarge the exchange.",
                 f"It is {w}x{h}; the switchboard requires {ex.MIN_W}x{ex.MIN_H}.",
                 "(Press Q to leave with dignity.)"]
        top = max(0, h // 2 - 1)
        for i, line in enumerate(lines):
            self.scr.put(top + i, max(0, (w - len(line)) // 2), line,
                         C_YELLOW if i == 0 else C_DIM, curses.A_BOLD if i == 0 else 0)

    def draw_title(self):
        L, s = self.layout, self.scr
        w, h = L.w, L.h
        s.box(ex.Rect(0, 0, w, h), "The Sandbox Museum of Questionable Software")
        top = max(1, h // 2 - 9)
        for i, line in enumerate(TITLE_ART):
            s.put(top + i, (w - len(line)) // 2, line, C_YELLOW, curses.A_BOLD)
        text = [
            "THE MUSEUM SWITCHBOARD  -  Snowglobe Exchange, Evening Shift",
            "",
            "Lamps light when residents ring. Click the lit jack to answer,",
            "then click (or drag to) the resident they want. Mind the scandals.",
            "Pull finished cords promptly. Do not keep a goose waiting.",
            "",
            "Mouse: click/drag jacks and [BUTTONS]   Keys: Tab/arrows + Enter, 1-0",
            "H hold  D disconnect  N night service  B bell  P pause  Q quit",
            "",
            "Click anywhere, or press Enter, to begin your shift.",
        ]
        for i, line in enumerate(text):
            pair = C_WHITE if i else C_CYAN
            extra = curses.A_BOLD if i in (0, len(text) - 1) else 0
            s.put(top + len(TITLE_ART) + 1 + i, (w - len(line)) // 2, line, pair, extra)
        s.put(h - 2, 2, "Signed, Sir Bartholomew Wigglesworth III, Chief Exchange Moth", C_DIM)

    def draw_board(self):
        L, s, g = self.layout, self.scr, self.game
        now = g.now
        blink = int(time.monotonic() * 3) % 2 == 0

        # Title bar
        title = " THE MUSEUM SWITCHBOARD  \u260e  Snowglobe Exchange "
        bar = f"{title}".ljust(L.w)
        s.put(0, 0, bar, C_TITLE, curses.A_BOLD)
        right = f" {ex.clock(now, g.shift_length)}  score {g.score:+d}  "
        if self.paused:
            right = " PAUSED (P) " + right
        s.put(0, L.w - len(right), right, C_TITLE, curses.A_BOLD)

        # Earpiece
        ep = L.earpiece
        s.box(ep, "EARPIECE")
        inner_w = ep.w - 4
        rows = []
        for speaker, text, colour in g.transcript[-60:]:
            prefix = f"{speaker}: " if speaker else ""
            wrapped = textwrap.wrap(prefix + text, inner_w) or [""]
            for j, line in enumerate(wrapped):
                rows.append((line, colour, j == 0 and bool(speaker), len(prefix)))
        avail = ep.h - 3
        msg_lines = textwrap.wrap(g.message, inner_w)[:2]
        avail -= len(msg_lines)
        shown = rows[-avail:] if avail > 0 else []
        first_y = ep.y + 1 + (avail - len(shown))
        for i, (line, colour, first, plen) in enumerate(shown):
            y = first_y + i
            pair = NAMED.get(colour, C_WHITE)
            if first and plen:
                s.put(y, ep.x + 2, line[:plen], pair, curses.A_BOLD)
                s.put(y, ep.x + 2 + plen, line[plen:], C_WHITE)
            else:
                s.put(y, ep.x + 2, line, pair if colour == "dim" else C_WHITE,
                      curses.A_DIM if colour == "dim" else 0)
        for i, line in enumerate(msg_lines):
            s.put(ep.y + ep.h - 1 - len(msg_lines) + i, ep.x + 2, line, C_CYAN, curses.A_BOLD)

        # Logbook (scrollable with the wheel)
        lb = L.logbook
        s.box(lb, "OPERATOR'S LOGBOOK")
        avail = lb.h - 2
        rows = self.log_rows()
        self.log_scroll = min(self.log_scroll, max(0, len(rows) - avail))
        end = len(rows) - self.log_scroll
        for i, (t, text, pair) in enumerate(rows[max(0, end - avail):end]):
            y = lb.y + 1 + i
            s.put(y, lb.x + 2, t, C_DIM, curses.A_DIM)
            s.put(y, lb.x + 8, text, pair)
        if self.log_scroll:
            s.put(lb.y + lb.h - 1, lb.x + lb.w - 14, f" \u2193 {self.log_scroll} more ", C_YELLOW)

        # Jack frame
        frame = ex.Rect(0, L.frame_top, L.w, L.frame_bottom - L.frame_top + 1)
        s.box(frame, "JACKS 1-0")

        # Cords
        cords = g.cords
        spans = [(L.jack_x[c.caller], L.jack_x[c.target]) for c in cords]
        for c, level in zip(cords, ex.assign_levels(spans, L.cable_rows)):
            pair = CORD_PAIRS[c.colour % len(CORD_PAIRS)]
            extra = curses.A_BOLD
            if c.state == SCANDAL_STATE:
                pair = C_RED
                extra |= curses.A_BOLD if blink else 0
            for x, y, ch in ex.cable_cells(L, c.caller, c.target, level):
                s.put(y, x, ch, pair, extra)

        s.put(frame.y, frame.x + 2, " JACKS 1-0 ", C_BRASS, curses.A_BOLD)

        # A dangling cord preview while a caller is in hand
        sc = g.selected_call()
        if self.last_input == "mouse":
            hover = self.pointer.hover
        else:
            hover = self.focus_targets()[self.focus]
        if sc is not None and sc.state == ex.RINGING and hover and hover[0] == "jack" \
                and hover[1] != g.selected:
            for x, y, ch in ex.cable_cells(L, g.selected, hover[1], L.cable_rows - 1, dashed=True):
                s.put(y, x, ch, C_DIM)

        # Jacks: sockets, lamps, labels
        targets = self.focus_targets()
        focused = targets[self.focus] if self.mode == "play" else None
        for i, r in enumerate(ex.RESIDENTS):
            jr = L.jacks[r.key]
            cx = L.jack_x[r.key]
            state, urgent = g.lamp(r.key)
            cord = g.cord_at(r.key)
            if cord is not None:
                sock_pair = C_RED if cord.state == SCANDAL_STATE else \
                    CORD_PAIRS[cord.colour % len(CORD_PAIRS)]
                s.put(L.sockets_y, cx, "\u25c9", sock_pair, curses.A_BOLD)   # ◉
            else:
                s.put(L.sockets_y, cx, "\u25cb", C_BRASS)                   # ○
            num = str((i + 1) % 10)
            s.put(L.sockets_y, cx - 2, num, C_DIM, curses.A_DIM)
            lamp, pair, extra = lamp_look(state, urgent, blink)
            s.put(L.lamps_y, cx, lamp, pair, extra)
            label = L.label_for(r)
            lx = jr.x + (jr.w - len(label)) // 2
            extra = curses.A_BOLD if state != "idle" else 0
            pair = C_WHITE
            if focused == ("jack", r.key):
                pair, extra = C_FOCUS, curses.A_BOLD
            if g.selected == r.key:
                pair, extra = C_FOCUS, curses.A_BOLD | curses.A_REVERSE
            s.put(L.labels_y, lx, label, pair, extra)
            if g.selected == r.key:
                s.put(L.lamps_y, cx - 2, "\u25b6", C_CYAN, curses.A_BOLD)

        # Buttons
        for name, label in ex.BUTTONS:
            br = L.buttons[name]
            if name == "bell":
                label = "BELL: ON " if self.bell else "BELL: OFF"
            pair, extra = C_BRASS, curses.A_BOLD
            if name == "night" and g.now <= g.night_armed_until and blink:
                pair = C_RED
            if focused == ("button", name):
                pair = C_FOCUS
            s.put(br.y, br.x, f"[ {label} ]", pair, extra)

    def draw_report(self):
        L, s, g = self.layout, self.scr, self.game
        rep = g.report()
        st = rep["stats"]
        w = min(68, L.w - 4)
        lines = [
            ("", 0),
            (f"Reason for closing: {'night service' if rep['reason'] == 'night' else 'midnight'}", C_DIM),
            ("", 0),
            (f"Calls offered ..................... {st['offered']}", C_WHITE),
            (f"Put through correctly ............. {st['connected']}", C_GREEN),
            (f"Wrong numbers (scandals) .......... {st['scandals']}", C_RED),
            (f"Hung up in a huff ................. {st['abandoned']}", C_RED),
            (f"Cut off mid-sentence .............. {st['cut']}", C_RED),
            (f"Cords cleared promptly / left up .. {st['prompt']} / {st['lazy']}", C_WHITE),
            (f"Held / unanswered at close ........ {st['holds']} / {st['unanswered']}", C_WHITE),
            (f"Average wait before connecting .... {rep['avg_wait']:.1f}s", C_WHITE),
            ("", 0),
            (f"SCORE {rep['score']:+d}     CONDUCT {rep['conduct']}%     GRADE {rep['grade']}", C_YELLOW),
            (rep["verdict"], C_CYAN),
        ]
        if rep["headlines"]:
            lines.append(("", 0))
            lines.append(("Tomorrow's Evening Edition:", C_WHITE))
            for hl in rep["headlines"][-3:]:
                for j, part in enumerate(textwrap.wrap(hl, w - 10)):
                    lines.append((("  \u2022 " if j == 0 else "    ") + part, C_RED))
        lines.append(("", 0))
        h = min(L.h - 2, len(lines) + 4)
        x0, y0 = (L.w - w) // 2, max(1, (L.h - h) // 2)
        for y in range(y0, y0 + h):
            s.put(y, x0, " " * w)
        s.box(ex.Rect(x0, y0, w, h), "END-OF-SHIFT REPORT CARD", C_YELLOW)
        for i, (text, pair) in enumerate(lines[: h - 3]):
            extra = curses.A_BOLD if pair in (C_YELLOW, C_CYAN) else 0
            s.put(y0 + 1 + i, x0 + 3, text[: w - 6], pair, extra)
        again, home = "[ ANOTHER SHIFT (R) ]", "[ GO HOME (Q) ]"
        by = y0 + h - 2
        ax = x0 + 3
        hx = x0 + w - 3 - len(home)
        s.put(by, ax, again, C_BRASS, curses.A_BOLD)
        s.put(by, hx, home, C_BRASS, curses.A_BOLD)
        self.report_buttons = {"again": ex.Rect(ax, by, len(again), 1),
                               "home": ex.Rect(hx, by, len(home), 1)}


SCANDAL_STATE = ex.SCANDAL


def lamp_look(state, urgent, blink):
    """(glyph, colour pair, attributes) for a lamp."""
    lit, off = "\u25cf", "\u00b7"     # ● ·
    if state == ex.RINGING:
        if urgent:
            return (lit if blink else off), C_RED, curses.A_BOLD
        return lit, C_YELLOW, curses.A_BOLD
    if state == "answered":
        if urgent:
            return (lit if blink else off), C_RED, curses.A_BOLD
        return lit, C_GREEN, curses.A_BOLD
    if state == ex.HOLD:
        return "\u266a", C_MAGENTA, curses.A_BOLD      # ♪
    if state == ex.CONNECTED:
        return lit, C_GREEN, 0
    if state == ex.SCANDAL:
        return (lit if blink else off), C_RED, curses.A_BOLD
    if state == ex.CLEARED:
        return (lit if blink else off), C_WHITE, curses.A_BOLD
    return off, C_DIM, curses.A_DIM


def mouse_kind(bstate):
    """Translate a curses button state into one of the Pointer's words."""
    b4 = getattr(curses, "BUTTON4_PRESSED", 0)
    b5 = getattr(curses, "BUTTON5_PRESSED", 0)
    if b4 and bstate & b4:
        return "wheel_up"
    if b5 and bstate & b5:
        return "wheel_down"
    if bstate & curses.BUTTON1_RELEASED:
        return "release"
    if bstate & curses.REPORT_MOUSE_POSITION:
        return "motion"      # checked before PRESSED: a drag may carry both bits
    if bstate & curses.BUTTON1_PRESSED:
        return "press"
    if bstate & (curses.BUTTON1_CLICKED | curses.BUTTON1_DOUBLE_CLICKED
                 | curses.BUTTON1_TRIPLE_CLICKED):
        return "click"
    return None


def main(stdscr):
    app = App(stdscr)
    try:
        app.run()
    finally:
        sys.stdout.write("\033[?1003l")
        sys.stdout.flush()
    return app.game


if __name__ == "__main__":
    locale.setlocale(locale.LC_ALL, "")
    os.environ.setdefault("ESCDELAY", "25")
    try:
        game = curses.wrapper(main)
    except KeyboardInterrupt:
        game = None
        print("The exchange was closed abruptly. The goose is unimpressed.")
    if game is not None and game.over:
        rep = game.report()
        print(f"Shift over. Score {rep['score']:+d}, grade {rep['grade']}. {rep['verdict']}")
    else:
        print("Good night from the Snowglobe Exchange. Number, please?")

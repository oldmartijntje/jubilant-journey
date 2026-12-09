"""The Basement in plain lines: python3 projects/basement/basement.py --reader

Made for screen readers (and for anyone who'd rather type than steer). Nothing
moves, nothing is drawn: no boxes, no cursor tricks, no colour. The Basement
says a short sentence, you type a short command, and every answer starts with
the most important words. Visits and stars go in the same ledger as the corridor.
"""

import re
import shutil
import sys
import textwrap

import basement as b
import frontdesk as fd

HELP = """Commands (type one, then Enter):
  list                 the rooms, as the finder shows them now
  open 5  or just 5    open room 5 (a name works too: open haiku)
  more                 the next part of a long room
  next, prev           the next or previous room in the list
  play                 play the open room live in your terminal, if it can be
  star, star 5         star a room, or take the star off
  find goose soup      only rooms matching these words (find, alone, forgets them)
  tag python           only rooms with this tag (tag, alone, lists the tags)
  untag python         drop a tag (untag, alone, drops them all)
  starred, new, live   quick tags: starred rooms, rooms new to you, live rooms
  arrivals             only the rooms that opened since your last visit
  sort newest          change the order: """ + ", ".join(fd.SORTS) + """
  clear                forget every filter
  ledger               your visitor's card: stars, favourites, rooms not yet seen
  where                what's being shown, and which room is open
  art                  read the drawing characters too (now: {art})
  page 40              lines per part of a room (now: {page})
  help                 this list
  quit                 climb back upstairs"""

# Box drawing, blocks and shades: a screen reader reads each one out by name.
_DECOR = re.compile(r"[\u2500-\u259f\u25a0-\u25ff]+")


def tidy(lines):
    """Drop drawing characters and squeeze the gaps they leave; keep one blank between parts."""
    out = []
    for line in lines:
        line = re.sub(r"\s{2,}", " ", _DECOR.sub(" ", line)).strip()
        if line or (out and out[-1]):
            out.append(line)
    return out


QUICK = {"arrivals": "arrivals", "starred": "starred", "new": "new to you", "live": "live"}


class Reader:
    def __init__(self, rooms=None, ledger=None, out=None, page=None, ascii_only=True):
        self.rooms = rooms if rooms is not None else b.all_rooms()
        self.ledger = ledger if ledger is not None else fd.load_ledger()
        self.out = out or sys.stdout
        self.query, self.tags = "", set()
        self.sort = self.ledger.settings.get("sort", "wing")
        self.current = None          # index of the open room
        self.lines, self.pos = [], 0
        rows = shutil.get_terminal_size((80, 24)).lines
        self.page = page or max(10, rows - 4)
        self.width = min(100, shutil.get_terminal_size((80, 24)).columns)
        self.ascii_only = ascii_only
        self.art = False             # tidy away box drawing unless asked

    # -- talking --------------------------------------------------------
    def say(self, *lines):
        for line in lines:
            print(line, file=self.out)
        self.out.flush()

    def order(self):
        return fd.arrange(self.rooms, self.ledger, self.query, self.tags, self.sort)

    def room_line(self, i):
        r, led = self.rooms[i], self.ledger
        bits = [f"{i + 1}. {r.title}"]
        if led.starred(r.key):
            bits.append("starred")
        if r.key in led.arrivals:
            bits.append("just arrived")
        n = led.visits(r.key)
        bits.append(f"visited {n} time{'s' if n != 1 else ''}" if n else "new to you")
        if r.live_only:
            bits.append("a game, played live")
        elif r.live:
            bits.append("can be played live")
        state = b.availability(r)
        if state != "ready":
            bits.append(b.STATUS_WORDS[state])
        bits.append(f"by {fd.maker_name(r)}")
        return ", ".join(bits) + "."

    # -- commands -------------------------------------------------------
    def cmd_list(self, _=""):
        order = self.order()
        self.say(fd.describe(len(order), len(self.rooms), self.query, self.tags, self.sort))
        group = None
        for i in order:
            g = fd.group_of(self.rooms[i], self.sort)
            if g and g != group:
                group = g
                self.say(f"Heading: {g}.")
            self.say(self.room_line(i))
        if not order:
            self.say("No rooms match. Type clear to forget the filters.")

    def find(self, name):
        name = name.strip()
        room = b.find_room(name, self.rooms)
        return None if room is None else self.rooms.index(room)

    def cmd_open(self, arg):
        if not arg:
            return self.say("Open which room? Give a number or a name, like: open 5.")
        i = self.find(arg)
        if i is None:
            return self.say(f"No room called {arg!r}. Type list to hear them.")
        self.current = i
        r = self.rooms[i]
        self.ledger.record(r.key)
        self.say(f"Room {i + 1}: {r.title}. By {r.maker}. Upstairs it's {r.gallery}.",
                 *textwrap.wrap(r.blurb, self.width),
                 f"The command upstairs is: {b.command_text(r)}",
                 "Tags: " + ", ".join(sorted(fd.room_tags(r))) + ".")
        if self.ledger.starred(r.key):
            self.say("You starred this room.")
        self.say("Opening the door...")
        res = b.run_room(r)
        self.raw = [ln.rstrip() for ln in res.lines]
        self.lines = self.raw if self.art else tidy(self.raw)
        while self.lines and not self.lines[-1]:
            self.lines.pop()
        self.pos = 0
        if r.live:
            self.say("This room can be played live: type play.")
        self.say(f"The exhibit has {len(self.lines)} lines.")
        self.cmd_more()

    def cmd_more(self, _=""):
        if self.current is None:
            return self.say("No room is open. Type list, then open a number.")
        if self.pos >= len(self.lines):
            return self.say("End of the room. Type next, prev, star, or list.")
        chunk = self.lines[self.pos:self.pos + self.page]
        self.say(*chunk)
        self.pos += len(chunk)
        left = len(self.lines) - self.pos
        if left > 0:
            self.say(f"({left} more lines: type more, or press Enter.)")
        else:
            self.say("End of the room. Type next, prev, star, or list.")

    def cmd_step(self, delta):
        order = self.order()
        if not order:
            return self.say("No rooms match. Type clear first.")
        if self.current in order:
            i = order[(order.index(self.current) + delta) % len(order)]
        else:
            i = order[0]
        self.cmd_open(str(i + 1))

    def cmd_play(self, arg):
        i = self.find(arg) if arg else self.current
        if i is None:
            return self.say("Play which room? Open one first, or type: play 33.")
        r = self.rooms[i]
        if not r.live:
            return self.say(f"{r.title} can't be played live, only read.")
        calm = self.ledger.settings.get("calm") == "on"
        self.say(f"Playing {r.title} live. Your terminal belongs to it until it ends. "
                 "Ctrl-C leaves it early.")
        self.ledger.record(r.key, live=True)
        rc = b.run_live(r, calm=calm)
        self.say(b.live_ending(r, rc), "You're back in the Basement, reader mode.")

    def cmd_star(self, arg):
        i = self.find(arg) if arg else self.current
        if i is None:
            return self.say("Star which room? Open one first, or type: star 5.")
        on = self.ledger.toggle_star(self.rooms[i].key)
        self.say(f"Starred {self.rooms[i].title}." if on else
                 f"Took the star off {self.rooms[i].title}.")

    def cmd_find(self, arg):
        self.query = arg.strip()
        self.say("Finder cleared." if not self.query else
                 fd.describe(len(self.order()), len(self.rooms), self.query, self.tags, self.sort))

    def cmd_tag(self, arg):
        arg = arg.strip().lower()
        if not arg:
            for family, tags in fd.tag_families(self.rooms):
                self.say(f"{family}: " + ", ".join(tags) + ".")
            return
        known = {t for _, tags in fd.tag_families(self.rooms) for t in tags}
        if arg not in known:
            return self.say(f"There's no tag called {arg!r}. Type tag alone to hear them all.")
        self.tags.add(arg)
        self.say(fd.describe(len(self.order()), len(self.rooms), self.query, self.tags, self.sort))

    def cmd_untag(self, arg):
        arg = arg.strip().lower()
        if arg:
            self.tags.discard(arg)
        else:
            self.tags = set()
        self.say(fd.describe(len(self.order()), len(self.rooms), self.query, self.tags, self.sort))

    def cmd_sort(self, arg):
        arg = arg.strip().lower()
        if arg not in fd.SORTS:
            return self.say("Orders: " + ", ".join(fd.SORTS) + ". Now: " + self.sort + ".")
        self.sort = self.ledger.settings["sort"] = arg
        self.ledger.save()
        self.say("Order: " + fd.SORT_WORDS[arg] + ".")

    def cmd_where(self, _=""):
        self.say(fd.describe(len(self.order()), len(self.rooms), self.query, self.tags, self.sort))
        if self.current is not None:
            self.say(f"Room {self.current + 1}, {self.rooms[self.current].title}, is open. "
                     f"You've heard {self.pos} of its {len(self.lines)} lines.")
        else:
            self.say("No room is open.")

    def cmd_art(self, _=""):
        self.art = not self.art
        if self.current is not None:
            self.lines, self.pos = (self.raw if self.art else tidy(self.raw)), 0
        self.say("Drawing characters will be read out, as drawn." if self.art else
                 "Drawing characters are tidied away (boxes, lines, blocks).")

    def cmd_page(self, arg):
        if arg.strip().isdigit() and int(arg) > 0:
            self.page = int(arg)
        self.say(f"Rooms are read {self.page} lines at a time.")

    def handle(self, line):
        """One command. Returns False to leave."""
        line = line.strip()
        word, _, arg = line.partition(" ")
        word = word.lower()
        if not line:
            if self.current is not None and self.pos < len(self.lines):
                self.cmd_more()
            else:
                self.say("Type help for the commands, or list for the rooms.")
            return True
        if word in ("quit", "exit", "q", "upstairs", "bye"):
            return False
        if word.isdigit():
            self.cmd_open(word)
        elif word in QUICK and not arg:
            t = QUICK[word]
            self.tags.symmetric_difference_update({t})
            self.say(fd.describe(len(self.order()), len(self.rooms), self.query, self.tags,
                                 self.sort))
        else:
            table = {"list": self.cmd_list, "ls": self.cmd_list, "open": self.cmd_open,
                     "more": self.cmd_more, "m": self.cmd_more,
                     "next": lambda a: self.cmd_step(+1), "n": lambda a: self.cmd_step(+1),
                     "prev": lambda a: self.cmd_step(-1), "p": lambda a: self.cmd_step(-1),
                     "play": self.cmd_play, "star": self.cmd_star, "find": self.cmd_find,
                     "tag": self.cmd_tag, "tags": self.cmd_tag, "untag": self.cmd_untag,
                     "sort": self.cmd_sort, "order": self.cmd_sort, "where": self.cmd_where,
                     "page": self.cmd_page, "art": self.cmd_art,
                     "ledger": lambda a: self.say(*fd.visitor_card(self.rooms, self.ledger)),
                     "card": lambda a: self.say(*fd.visitor_card(self.rooms, self.ledger)),
                     "clear": lambda a: (self.cmd_find(""), self.cmd_untag("")),
                     "help": lambda a: self.say(HELP.format(page=self.page, art="on" if self.art else "off")),
                     "?": lambda a: self.say(HELP.format(page=self.page, art="on" if self.art else "off"))}
            fn = table.get(word)
            if fn is None:
                i = self.find(line)
                if i is not None:
                    self.cmd_open(line)
                else:
                    self.say(f"I don't know {word!r}. Type help for the commands.")
            else:
                fn(arg)
        return True


def run(ascii_only=True, inp=None):
    r = Reader(ascii_only=ascii_only)
    r.say("The Underground Museum, reader mode. Plain lines, nothing moves.",
          f"{len(r.rooms)} rooms. Type list to hear them, a number to open one, "
          "help for every command, quit to leave.")
    news = fd.arrivals_sentence(fd.note_arrivals(r.rooms, r.ledger))
    if news:
        r.say(news.replace("(A shows only the arrivals.)", "(Type arrivals to list only them.)")
              .replace("(A shows arrivals.)", "(Type arrivals to list it.)"))
    if r.ledger.last_room:
        i = next((n for n, x in enumerate(r.rooms) if x.key == r.ledger.last_room), None)
        if i is not None:
            r.say(f"Last time you were in room {i + 1}, {r.rooms[i].title}.")
    while True:
        try:
            line = (inp or input)("basement> ")
        except EOFError:
            break
        except KeyboardInterrupt:
            r.say("", "(Ctrl-C: type quit to leave, or keep going.)")
            continue
        if not r.handle(line):
            break
    r.say("You climb back upstairs. The basement light clicks off behind you.")
    return 0


if __name__ == "__main__":
    sys.exit(run())

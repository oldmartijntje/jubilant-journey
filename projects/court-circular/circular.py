#!/usr/bin/env python3
"""The Court Circular: official engagements of the Sandbox Museum of
Questionable Software, rendered as a proper RFC 5545 iCalendar feed.

Composed by Sir Bartholomew Wigglesworth III, Keeper of the Land Registry.
Python 3, standard library only. Every octet placed by hand.

    python3 circular.py                 # writes court-circular.ics
    python3 circular.py --print         # the Circular for the coming week
    python3 circular.py --print --from 2026-12-07
"""

import argparse
import datetime as dt
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUTFILE = os.path.join(HERE, "court-circular.ics")

TZID = "Europe/Amsterdam"
UID_DOMAIN = "court-circular.sandbox-museum.invalid"
# Fixed so the generated file does not churn. The museum was founded that day.
DTSTAMP = "20261203T000000Z"
PRODID = "-//Sandbox Museum of Questionable Software//The Court Circular 1.0//EN"
CRLF = "\r\n"

# A VTIMEZONE for Europe/Amsterdam: CET in winter, CEST from the last Sunday
# of March to the last Sunday of October (EU rules, in force since 1996).
VTIMEZONE = [
    "BEGIN:VTIMEZONE",
    "TZID:" + TZID,
    "X-LIC-LOCATION:" + TZID,
    "BEGIN:DAYLIGHT",
    "TZOFFSETFROM:+0100",
    "TZOFFSETTO:+0200",
    "TZNAME:CEST",
    "DTSTART:19700329T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
    "END:DAYLIGHT",
    "BEGIN:STANDARD",
    "TZOFFSETFROM:+0200",
    "TZOFFSETTO:+0100",
    "TZNAME:CET",
    "DTSTART:19701025T030000",
    "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
    "END:STANDARD",
    "END:VTIMEZONE",
]

# --------------------------------------------------------------------------
# The engagements. Times are local (Europe/Amsterdam). A `date` start makes an
# all-day engagement. `circular` is the phrase used in the printed Circular;
# `{when}` is replaced by "This evening," and the like.
# --------------------------------------------------------------------------

ENGAGEMENTS = [
    {
        "uid": "porch-light",
        "summary": "The Nightly Lighting of the Porch Light",
        "start": dt.datetime(2026, 12, 3, 23, 25),
        "end": dt.datetime(2026, 12, 3, 23, 40),
        "rrule": "FREQ=DAILY",
        "location": "The Porch, Museum Forecourt; by the Night Bus stop",
        "description": (
            "The Lantern, attended by the Keeper of the Porch, lights the porch "
            "light in readiness for the departure of the Night Bus at 23:40 "
            "precisely.\n"
            "Passengers are reminded: the light means \"start wrapping up\"; "
            "it is not an invitation to begin a new gallery."
        ),
        "alarm": ("-PT10M", "The porch light shall be lit in ten minutes; "
                  "the Night Bus departs at 23:40."),
        "circular": "{when} the Porch Light was lit by the Lantern, and the "
                    "Night Bus departed at 23:40 without incident.",
    },
    {
        "uid": "bloop-feeding",
        "summary": "Feeding of Bloop, Gremlin-in-Residence",
        "start": dt.datetime(2026, 12, 3, 7, 0),
        "end": dt.datetime(2026, 12, 3, 7, 15),
        "rrule": "FREQ=DAILY;BYHOUR=7,11,15,19,23",
        "location": "The Semicolon Pantry, Lower Ground Floor",
        "description": (
            "Bloop is to be fed every four hours: semicolons, a few commas, and "
            "on feast days a backslash (\\).\n"
            "NEVER KALE. Under no circumstances; not even \"just a little\"; "
            "not even organic.\n"
            "Keepers are reminded that every semicolon in this calendar has "
            "been escaped; Bloop has been told so, and is sulking."
        ),
        "alarm": ("-PT5M", "Bloop is to be fed in five minutes. Semicolons, "
                  "never kale."),
        "circular": "Bloop was fed at {times}; semicolons were served and "
                    "kale was not.",
    },
    {
        "uid": "soup-ban-anniversary",
        "summary": "Anniversary of the Great Soup Ban",
        "start": dt.date(2025, 12, 9),
        "rrule": "FREQ=YEARLY",
        "location": "The Mayoral Cushion, Town Hall",
        "description": (
            "On this day in 2025 His Worship Mayor Mittens banned soup, in all "
            "its forms: broth, bisque, consommé, gazpacho and \"that green "
            "one\".\n"
            "The ban is commemorated by a minute's silence, a nap, and the "
            "ceremonial knocking of a ladle off a table."
        ),
        "circular": "Today His Worship Mayor Mittens marked the anniversary of "
                    "the Great Soup Ban; a ladle was knocked off a table.",
    },
    {
        "uid": "gerald-investiture",
        "summary": "Investiture of Baron Gerald 🪿",
        "start": dt.datetime(2026, 12, 10, 19, 0),
        "end": dt.datetime(2026, 12, 10, 21, 0),
        "location": "The Great Pond, Honk Symphony Hall annexe",
        "description": (
            "Gerald, a goose, is to be invested as Baron of the Pond, with "
            "rights of honk, waddle and bread.\n"
            "Dress: feathers, formal. The Baron will honk once to accept the "
            "honour; guests are asked not to honk back, however tempting."
        ),
        "alarm": ("-PT1H", "Baron Gerald's investiture begins in one hour. "
                  "Feathers, formal."),
        "circular": "{when} Gerald, a goose, was invested as Baron of the "
                    "Pond. The Baron honked.",
    },
    {
        "uid": "changing-of-the-lamp",
        "summary": "The Changing of the Lamp",
        "start": dt.datetime(2026, 12, 6, 16, 30),
        "end": dt.datetime(2026, 12, 6, 17, 0),
        "rrule": "FREQ=WEEKLY;INTERVAL=2;BYDAY=SU",
        "location": "The Lamp Plinth, Hall of Lamps",
        "description": (
            "The fortnightly Changing of the Lamp, at dusk. The old bulb is "
            "retired with honours; the new bulb is installed by the Lantern.\n"
            "Flutter attends, and bonks. The bonking is customary and is not "
            "to be discouraged."
        ),
        "circular": "{when} the Lamp was changed with full ceremony. Flutter "
                    "attended, and bonked.",
    },
    {
        "uid": "knitting-circle",
        "summary": "Mrs Quireworth's Knitting Circle",
        "start": dt.datetime(2026, 12, 3, 14, 0),
        "end": dt.datetime(2026, 12, 3, 16, 0),
        "rrule": "FREQ=WEEKLY;BYDAY=TH",
        "location": "The Quiet Parlour, Mrs Quireworth's Rooms",
        "description": (
            "Mrs Quireworth receives the Knitting Circle. Very quiet. Needles, "
            "tea, and the occasional cough, which will be noted.\n"
            "Dusty is permitted to attend provided he does not land on the wool."
        ),
        "circular": "{when} Mrs Quireworth received the Knitting Circle. "
                    "Nothing whatsoever was said.",
    },
    {
        "uid": "registry-office-hours",
        "summary": "Wigglesworth Land Registry: Office Hours",
        "start": dt.datetime(2026, 12, 7, 10, 0),
        "end": dt.datetime(2026, 12, 7, 12, 0),
        "rrule": "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
        "location": "The Wigglesworth Land Registry, Gallery LXXXVI",
        "description": (
            "Sir Bartholomew Wigglesworth III, Keeper of the Land Registry, "
            "receives petitioners on matters of title, boundary and deed.\n"
            "Certificates printed while you wait; soup-related plots refused at "
            "the counter; kale-adjacent plots by appointment only."
        ),
        "circular": "{when} Sir Bartholomew Wigglesworth III received "
                    "petitioners at the Land Registry.",
    },
    {
        "uid": "museum-founding",
        "summary": "Founding Day of the Sandbox Museum",
        "start": dt.date(2026, 12, 3),
        "rrule": "FREQ=YEARLY",
        "location": "The Sandbox Museum of Questionable Software, all wings",
        "description": (
            "On 3 December 2026 the Sandbox Museum of Questionable Software "
            "threw open its doors, insofar as a repository has doors.\n"
            "All galleries open; the Lantern presides; moths admitted free."
        ),
        "alarm": ("-P1D", "Tomorrow is Founding Day of the Sandbox Museum."),
        "circular": "Today the Museum kept its Founding Day. The Lantern "
                    "presided; the moths were admitted free.",
    },
]

# --------------------------------------------------------------------------
# RFC 5545 plumbing
# --------------------------------------------------------------------------


def escape_text(value):
    """Escape a TEXT value (RFC 5545 section 3.3.11).

    Backslash first, so we do not escape our own escapes. Semicolons are
    escaped, or Bloop eats them."""
    return (value.replace("\\", "\\\\")
                 .replace(";", "\\;")
                 .replace(",", "\\,")
                 .replace("\r\n", "\\n")
                 .replace("\n", "\\n"))


def unescape_text(value):
    out, i = [], 0
    while i < len(value):
        c = value[i]
        if c == "\\" and i + 1 < len(value):
            n = value[i + 1]
            out.append("\n" if n in "nN" else n)
            i += 2
        else:
            out.append(c)
            i += 1
    return "".join(out)


def fold(line, limit=75):
    """Fold a content line so no physical line exceeds `limit` octets
    (excluding the CRLF). Continuation lines start with one space, which
    counts towards the limit. Never splits a UTF-8 character."""
    if len(line.encode("utf-8")) <= limit:
        return line
    pieces, current, size = [], [], 0
    budget = limit
    for ch in line:
        n = len(ch.encode("utf-8"))
        if size + n > budget:
            pieces.append("".join(current))
            current, size = [], 0
            budget = limit - 1  # room for the leading space
        current.append(ch)
        size += n
    pieces.append("".join(current))
    return (CRLF + " ").join(pieces)


def unfold(text):
    """Undo folding: a CRLF followed by a single space or tab vanishes."""
    return text.replace(CRLF + " ", "").replace(CRLF + "\t", "")


def fmt_local(value):
    return value.strftime("%Y%m%dT%H%M%S")


def fmt_date(value):
    return value.strftime("%Y%m%d")


def is_all_day(eng):
    return not isinstance(eng["start"], dt.datetime)


def event_lines(eng):
    lines = ["BEGIN:VEVENT",
             "UID:%s@%s" % (eng["uid"], UID_DOMAIN),
             "DTSTAMP:" + DTSTAMP]
    if is_all_day(eng):
        lines.append("DTSTART;VALUE=DATE:" + fmt_date(eng["start"]))
        end = eng.get("end", eng["start"] + dt.timedelta(days=1))
        lines.append("DTEND;VALUE=DATE:" + fmt_date(end))
        lines.append("TRANSP:TRANSPARENT")
    else:
        lines.append("DTSTART;TZID=%s:%s" % (TZID, fmt_local(eng["start"])))
        lines.append("DTEND;TZID=%s:%s" % (TZID, fmt_local(eng["end"])))
    if eng.get("rrule"):
        # RRULE is a RECUR value, not TEXT: its semicolons are structural and
        # must NOT be escaped. Bloop has been granted these by special licence.
        lines.append("RRULE:" + eng["rrule"])
    lines += ["SUMMARY:" + escape_text(eng["summary"]),
              "DESCRIPTION:" + escape_text(eng["description"]),
              "LOCATION:" + escape_text(eng["location"]),
              "STATUS:CONFIRMED",
              "SEQUENCE:0"]
    if eng.get("alarm"):
        trigger, text = eng["alarm"]
        lines += ["BEGIN:VALARM",
                  "ACTION:DISPLAY",
                  "TRIGGER:" + trigger,
                  "DESCRIPTION:" + escape_text(text),
                  "END:VALARM"]
    lines.append("END:VEVENT")
    return lines


def calendar_lines():
    lines = ["BEGIN:VCALENDAR",
             "VERSION:2.0",
             "PRODID:" + PRODID,
             "CALSCALE:GREGORIAN",
             "METHOD:PUBLISH",
             "NAME:The Court Circular",
             "X-WR-CALNAME:The Court Circular",
             "X-WR-CALDESC:" + escape_text(
                 "Official engagements of the Sandbox Museum of Questionable "
                 "Software, as recorded by Sir Bartholomew Wigglesworth III; "
                 "published by authority."),
             "X-WR-TIMEZONE:" + TZID,
             "REFRESH-INTERVAL;VALUE=DURATION:P1D",
             "X-PUBLISHED-TTL:P1D"]
    lines += VTIMEZONE
    for eng in ENGAGEMENTS:
        lines += event_lines(eng)
    lines.append("END:VCALENDAR")
    return lines


def render():
    return "".join(fold(line) + CRLF for line in calendar_lines())


def write(path=OUTFILE):
    data = render().encode("utf-8")
    with open(path, "wb") as fh:
        fh.write(data)
    return len(data)


# --------------------------------------------------------------------------
# Our own RRULE expansion (the subset the Court uses), read from the RRULE
# string itself: FREQ=DAILY|WEEKLY|YEARLY, INTERVAL, BYDAY (plain weekdays),
# BYHOUR, BYMONTH, BYMONTHDAY, COUNT, UNTIL. WKST is Monday.
# --------------------------------------------------------------------------

WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]


def parse_rrule(rule):
    parts = dict(p.split("=", 1) for p in rule.split(";"))
    out = {"FREQ": parts["FREQ"], "INTERVAL": int(parts.get("INTERVAL", 1))}
    if "BYDAY" in parts:
        out["BYDAY"] = [WEEKDAYS.index(d) for d in parts["BYDAY"].split(",")]
    for key in ("BYHOUR", "BYMONTH", "BYMONTHDAY"):
        if key in parts:
            out[key] = [int(x) for x in parts[key].split(",")]
    if "COUNT" in parts:
        out["COUNT"] = int(parts["COUNT"])
    if "UNTIL" in parts:
        u = parts["UNTIL"].rstrip("Z")
        out["UNTIL"] = (dt.datetime.strptime(u, "%Y%m%dT%H%M%S") if "T" in u
                        else dt.datetime.strptime(u, "%Y%m%d"))
    for key in parts:
        if key not in ("FREQ", "INTERVAL", "BYDAY", "BYHOUR", "BYMONTH",
                       "BYMONTHDAY", "COUNT", "UNTIL", "WKST"):
            raise ValueError("The Court does not recognise %s" % key)
    return out


def _period_candidates(r, start, i):
    hours = r.get("BYHOUR", [start.hour])
    t = lambda d, h: dt.datetime(d.year, d.month, d.day, h, start.minute,
                                 start.second)
    if r["FREQ"] == "DAILY":
        day = start.date() + dt.timedelta(days=i * r["INTERVAL"])
        if "BYDAY" in r and day.weekday() not in r["BYDAY"]:
            return day, []
        return day, [t(day, h) for h in sorted(hours)]
    if r["FREQ"] == "WEEKLY":
        monday = start.date() - dt.timedelta(days=start.weekday())
        monday += dt.timedelta(weeks=i * r["INTERVAL"])
        days = [monday + dt.timedelta(days=w)
                for w in sorted(r.get("BYDAY", [start.weekday()]))]
        return monday, [t(d, h) for d in days for h in sorted(hours)]
    if r["FREQ"] == "YEARLY":
        year = start.year + i * r["INTERVAL"]
        out = []
        for m in sorted(r.get("BYMONTH", [start.month])):
            for md in sorted(r.get("BYMONTHDAY", [start.day])):
                try:
                    d = dt.date(year, m, md)
                except ValueError:
                    continue  # 29 February, in a lesser year
                out += [t(d, h) for h in sorted(hours)]
        return dt.date(year, 1, 1), out
    raise ValueError("The Court does not hold engagements %s" % r["FREQ"])


def occurrences(eng, win_start, win_end):
    """All start times of `eng` falling in [win_start, win_end), as naive
    local datetimes (all-day engagements start at midnight)."""
    start = eng["start"]
    if not isinstance(start, dt.datetime):
        start = dt.datetime(start.year, start.month, start.day)
    if not eng.get("rrule"):
        return [start] if win_start <= start < win_end else []
    r = parse_rrule(eng["rrule"])
    found, count, i = [], 0, 0
    while i < 100000:
        period_start, cands = _period_candidates(r, start, i)
        if dt.datetime.combine(period_start, dt.time()) >= win_end:
            break
        for c in cands:
            if c < start:
                continue  # DTSTART is always the first instance
            if "UNTIL" in r and c > r["UNTIL"]:
                return found
            count += 1
            if "COUNT" in r and count > r["COUNT"]:
                return found
            if win_start <= c < win_end:
                found.append(c)
        i += 1
    return found


def week_schedule(first_day):
    """{date: [(datetime, engagement), ...]} for the seven days from first_day."""
    ws = dt.datetime.combine(first_day, dt.time())
    we = ws + dt.timedelta(days=7)
    days = {first_day + dt.timedelta(days=k): [] for k in range(7)}
    for eng in ENGAGEMENTS:
        for when in occurrences(eng, ws, we):
            days[when.date()].append((when, eng))
    for v in days.values():
        v.sort(key=lambda p: (not is_all_day(p[1]), p[0], p[1]["uid"]))
    return days


# --------------------------------------------------------------------------
# The printed Circular
# --------------------------------------------------------------------------


def ordinal(n):
    if 10 <= n % 100 <= 20:
        return "%dth" % n
    return "%d%s" % (n, {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th"))


def part_of_day(t):
    if t.hour < 5:
        return "In the small hours,"
    if t.hour < 12:
        return "This morning,"
    if t.hour < 17:
        return "This afternoon,"
    if t.hour < 21:
        return "This evening,"
    return "Tonight,"


def print_circular(first_day, out=sys.stdout):
    width = 68
    rule = "=" * width
    out.write(rule + "\n")
    out.write("THE COURT CIRCULAR".center(width) + "\n")
    out.write("The Sandbox Museum of Questionable Software".center(width) + "\n")
    last = first_day + dt.timedelta(days=6)
    span = "%s %s to %s %s %d" % (ordinal(first_day.day),
                                  first_day.strftime("%B"), ordinal(last.day),
                                  last.strftime("%B"), last.year)
    out.write(("Engagements for the week, " + span).center(width) + "\n")
    out.write(rule + "\n")
    for day, items in week_schedule(first_day).items():
        out.write("\n%s, %s %s\n" % (day.strftime("%A").upper(),
                                     ordinal(day.day), day.strftime("%B")))
        if not items:
            out.write("  The Court rested.\n")
            continue
        seen = set()
        for when, eng in items:
            if eng["uid"] in seen:
                continue
            seen.add(eng["uid"])
            phrase = eng["circular"]
            if "{times}" in phrase:
                times = [w.strftime("%H:%M") for w, e in items
                         if e["uid"] == eng["uid"]]
                listed = ", ".join(times[:-1]) + " and " + times[-1] \
                    if len(times) > 1 else times[0]
                phrase = phrase.replace("{times}", listed)
            if "{when}" in phrase:
                phrase = phrase.replace("{when}", part_of_day(when))
            stamp = "     " if is_all_day(eng) else when.strftime("%H:%M")
            out.write("  %s  %s\n" % (stamp, phrase))
    out.write("\n" + rule + "\n")
    out.write("By Command.".center(width) + "\n")
    out.write("Sir Bartholomew Wigglesworth III, Keeper of the Land Registry"
              .center(width) + "\n")
    out.write(rule + "\n")


def main(argv=None):
    ap = argparse.ArgumentParser(description="The Court Circular.")
    ap.add_argument("--print", action="store_true", dest="show",
                    help="print the Circular for the coming week")
    ap.add_argument("--from", dest="first", metavar="YYYY-MM-DD",
                    help="first day of the printed week (default: today)")
    ap.add_argument("-o", "--output", default=OUTFILE,
                    help="where to write the .ics (default: alongside)")
    args = ap.parse_args(argv)
    if args.show:
        first = (dt.date.fromisoformat(args.first) if args.first
                 else dt.date.today())
        print_circular(first)
        return 0
    n = write(args.output)
    print("The Court Circular has been published: %s (%d octets, %d "
          "engagements)." % (args.output, n, len(ENGAGEMENTS)))
    return 0


if __name__ == "__main__":
    sys.exit(main())

# The Court Circular

*Being the Official Engagements of the Sandbox Museum of Questionable Software,
recorded and published by authority of Sir Bartholomew Wigglesworth III,
Keeper of the Land Registry.*

`court-circular.ics` is a real iCalendar feed (RFC 5545). Subscribe to it and
your calendar app will carry word of the porch light, Bloop's feedings, and the
investiture of Baron Gerald, as is only proper.

## Engagements of the Court

| Engagement | When (Europe/Amsterdam) | Rule |
|---|---|---|
| The Nightly Lighting of the Porch Light | daily, 23:25, ahead of the 23:40 Night Bus | `FREQ=DAILY` |
| Feeding of Bloop, Gremlin-in-Residence | 07:00, 11:00, 15:00, 19:00, 23:00 (**never kale**) | `FREQ=DAILY;BYHOUR=7,11,15,19,23` |
| Anniversary of the Great Soup Ban | 9 December, all day | `FREQ=YEARLY` |
| Investiture of Baron Gerald | 10 December 2026, 19:00 | once |
| The Changing of the Lamp (Flutter attends, bonks) | alternate Sundays, 16:30 | `FREQ=WEEKLY;INTERVAL=2;BYDAY=SU` |
| Mrs Quireworth's Knitting Circle (very quiet) | Thursdays, 14:00 | `FREQ=WEEKLY;BYDAY=TH` |
| Wigglesworth Land Registry: Office Hours | weekdays, 10:00 | `FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR` |
| Founding Day of the Sandbox Museum | 3 December, all day | `FREQ=YEARLY` |

Several carry reminders (VALARMs), so that no one is late to a goose.

## How to subscribe

**Import it once.** Download `court-circular.ics` and open it, or use
*Import* in Google Calendar, Apple Calendar, Thunderbird or Outlook. You get
the engagements as they stand today.

**Subscribe to it.** Point your calendar at the raw URL of the file, so that
changes to the Court's diary reach you of their own accord:

```
<the museum's own address>/projects/court-circular/court-circular.ics
```

(The Registrar declines to write the museum's address in a document. Ask at the front desk, where the plaque by the door has the proper link.)

- Google Calendar: *Other calendars*, then *+*, then *From URL*.
- Apple Calendar: *File*, then *New Calendar Subscription*.
- Thunderbird: *New Calendar*, then *On the Network*, then iCalendar (ICS).
- Some apps prefer `webcal://` in place of `https://`.

The feed asks to be refreshed daily (`REFRESH-INTERVAL:P1D`). The Court does
not hurry.

## Running it

```
python3 circular.py                          # writes court-circular.ics
python3 circular.py --print                  # the Circular for the coming week
python3 circular.py --print --from 2026-12-07
python3 test.py                              # the Court examines itself
```

Python 3, standard library only. If the `icalendar` module happens to be
installed, the tests also have it parse the feed; otherwise that check is
skipped.

## Points of protocol

- **Line folding.** No line exceeds 75 octets. Long lines are folded onto
  continuation lines beginning with a single space, and a UTF-8 character
  is never split, not even the goose (🪿, four octets).
- **CRLF** ends every line, as the RFC requires.
- **Escaping.** In TEXT values, backslashes, commas, semicolons and newlines
  are escaped. *The semicolons must be escaped, or Bloop eats them.* The
  semicolons inside `RRULE` are structural, so they are left alone: Bloop
  holds a special licence for these and has promised to look the other way.
- **Time zone.** Times are local to Europe/Amsterdam, with a VTIMEZONE
  that switches between CET and CEST on the last Sundays of March and
  October.
- **Determinism.** `DTSTAMP` is fixed at the Founding (3 December 2026,
  midnight UTC), so regenerating the file changes nothing unless the Court's
  diary changes.
- **The printed Circular** expands the RRULEs itself, with the Court's own
  expander (daily, weekly and yearly rules, plus INTERVAL, BYDAY, BYHOUR,
  BYMONTH, BYMONTHDAY, COUNT and UNTIL). The tests check its reckoning
  against dates worked out by hand.

*By Command.*

#!/usr/bin/env python3
"""The Porch Lost-and-Found Poetry Society: the minutes, read from the CSVs.

The charts are drawn by report.R in the cloud (there is no R here). This is
the same year in words, for the Basement and for anyone without a PNG
viewer. Standard library only. 80 columns.

    python3 projects/poetry-society/minutes.py
"""

import csv
import os
import sys
import textwrap
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
WIDTH = 78
ORDINALS = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth",
            "Seventh", "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth"]
MONTHS = ["January", "February", "March", "April", "May", "June", "July",
          "August", "September", "October", "November", "December"]
PLACES = {
    "Under the Door Mat": "under the door mat",
    "Umbrella Stand": "in the umbrella stand",
    "Lost-and-Found Box": "in the lost-and-found box",
    "Coat Pocket (Unclaimed)": "in an unclaimed coat pocket",
    "Receipt Spike": "on the receipt spike",
    "Behind the Boot Scraper": "behind the boot scraper",
    "Letterbox": "in the letterbox",
    "In a Wellington": "in a wellington",
}
FORMS = {
    "Sonnet": "a sonnet",
    "Limerick": "a limerick",
    "Haiku": "a haiku",
    "Free Verse": "free verse",
    "Shopping List (Mistaken for Free Verse)":
        "a shopping list, mistaken for free verse",
    "Recipe (Admitted as Verse)": "a recipe, admitted as verse",
    "Unknown (Too Damp to Tell)": "form unknown, too damp to tell",
}


def read(name):
    with open(os.path.join(HERE, name), newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def say(text, indent=""):
    for line in textwrap.wrap(text, WIDTH, initial_indent=indent,
                              subsequent_indent=indent) or [""]:
        print(line)


def long_date(iso):
    year, month, day = iso.split("-")
    return f"{int(day)} {MONTHS[int(month) - 1]} {year}"


def agenda(pct):
    if pct == 0:
        return "The agenda survived intact."
    if pct < 50:
        return f"Bloop ate {pct} per cent of the agenda; the rest was followed."
    if pct < 100:
        return (f"Bloop ate {pct} per cent of the agenda; "
                "the meeting improvised.")
    return "Bloop ate the whole agenda; the meeting proceeded from memory."


def slope(xs, ys):
    """Least squares, by hand: how many lines each point of damp costs."""
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    sxx = sum((x - mx) ** 2 for x in xs)
    return sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sxx


def main():
    finds = read("finds.csv")
    meetings = read("meetings.csv")

    print("THE PORCH LOST-AND-FOUND POETRY SOCIETY".center(WIDTH).rstrip())
    print("Minutes of the Year 2026, as read at the Annual General Meeting"
          .center(WIDTH).rstrip())
    print()
    say("Rule the First: the society reads only poems that were found. "
        "Rule the Second: a poem belongs to whoever finds it until the "
        "rightful owner comes forward. None ever has.")

    for m in meetings:
        n = int(m["meeting"])
        print()
        print(f"MEETING THE {ORDINALS[n - 1].upper()}, "
              f"{long_date(m['date']).upper()}")
        say(f"Present: {m['members_present']} members, and Bloop. "
            + agenda(int(m["agenda_eaten_pct"])))
        for f in finds:
            if f["meeting"] != m["meeting"]:
                continue
            print()
            lines = int(f["legible_lines"])
            say(f"{f['id']}. {f['title']}: {FORMS[f['form']]}, found "
                f"{PLACES[f['found_in']]}. {lines} "
                f"line{'' if lines == 1 else 's'} legible, damp "
                f"{f['damp']} out of 10.", "  ")
            say(f"“{f['first_line']}”", "      ")
            if f["note"]:
                say(f["note"], "      ")

    print()
    print("THE TREASURER'S REPORT")
    places = Counter(f["found_in"] for f in finds)
    say("Poems found, by place of finding: " + "; ".join(
        f"{place.lower()}, {count}" for place, count in places.most_common())
        + ".")
    forms = Counter(f["form"] for f in finds)
    say("Forms received: " + "; ".join(
        f"{form.lower()}, {count}" for form, count in forms.most_common())
        + ".")
    cost = -slope([int(f["damp"]) for f in finds],
                  [int(f["legible_lines"]) for f in finds])
    say(f"Each point of damp costs the society {cost:.1f} lines. The "
        "Secretary noted this with regret, and a trend line was drawn, "
        "sadly, in the cloud.")
    eaten = sum(1 for m in meetings if int(m["agenda_eaten_pct"]) > 0)
    say(f"{len(finds)} poems were read at {len(meetings)} meetings. Bloop "
        f"attended all {len(meetings)} and ate {eaten} agendas, in whole or "
        "in part. A motion to laminate the agenda was itself eaten.")

    print()
    print("ANY OTHER BUSINESS")
    say("The Secretary will look under the mat again. The meeting closed "
        "when the porch light came on. Minutes taken by Dusty.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

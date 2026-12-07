#!/usr/bin/env python3
"""invariants.py -- read a printed almanack page back and check the sky.

    python3 invariants.py expected-almanack.txt

This does not recompute the almanack; it only parses the page and checks
that it is self-consistent and astronomically plausible. It is run on the
committed expected page and, in CI, on the page the Fortran printed.
"""
import re
import sys

ROW = re.compile(
    r"^(SU|MO|TU|WE|TH|FR|SA) +(\d+)   (\d\d):(\d\d)   (\d\d):(\d\d)   (\d+)h(\d\d)m +"
    r"(\d+)\.(\d) +([A-Z ]+?) +(\d+) +(\d) +(LAMP|MOON) +(\d+) (MURMURS|HONKS|MIGRATORY|SEVERE) +(\d\d):00$")
WEEK = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"]
FAILS = []


def check(cond, msg):
    if not cond:
        FAILS.append(msg)


def main(path):
    lines = open(path).read().splitlines()
    check(all(len(l) <= 106 for l in lines), "a line is wider than the 106-column page")
    check(all(l == l.rstrip() for l in lines), "a line has trailing blanks")
    check(lines[-1] == "  *** END OF ALMANACK ***", "the page does not end properly")
    rows = [m.groups() for m in map(ROW.match, lines) if m]
    check(len(rows) == 31, f"expected 31 nights, found {len(rows)}")
    prev = None
    for r in rows:
        wd, day = r[0], int(r[1])
        rise = int(r[2]) * 60 + int(r[3])
        sset = int(r[4]) * 60 + int(r[5])
        daylen = int(r[6]) * 60 + int(r[7])
        age = int(r[8]) + int(r[9]) / 10
        phase, light, cloud, brighter = r[10], int(r[11]), int(r[12]), r[13]
        honks, verdict, bloop = int(r[14]), r[15], int(r[16])
        tag = f"night {day}"
        check(7 * 60 + 30 <= rise <= 8 * 60 + 30, f"{tag}: implausible December sunrise at 52N")
        check(15 * 60 + 30 <= sset <= 16 * 60 + 30, f"{tag}: implausible December sunset at 52N")
        check(daylen == sset - rise, f"{tag}: daylight is not sunset minus sunrise")
        check(7 * 60 + 30 <= daylen <= 8 * 60 + 30, f"{tag}: implausible day length")
        check(0 <= light <= 100, f"{tag}: the moon is more than wholly lit")
        check(0 <= age < 29.6, f"{tag}: the moon is older than a synodic month")
        check((brighter == "LAMP") == (37 * 8 > light * (8 - cloud)), f"{tag}: lamp verdict does not follow")
        want = "MURMURS" if honks < 40 else "HONKS" if honks < 55 else "MIGRATORY" if honks < 70 else "SEVERE"
        check(verdict == want, f"{tag}: Gerald's verdict does not match his honks")
        check(0 <= bloop <= 23, f"{tag}: Bloop's hour is not an hour")
        if "FULL" in phase:
            check(light >= 90, f"{tag}: a full moon that is not full")
        if phase == "NEW MOON":
            check(light <= 10, f"{tag}: a new moon that is lit")
        if prev:
            check(day == prev["day"] + 1, f"{tag}: the days are out of order")
            check(WEEK.index(wd) == (WEEK.index(prev["wd"]) + 1) % 7, f"{tag}: the week is out of order")
            step = (age - prev["age"]) % 29.53
            check(0.9 <= step <= 1.1, f"{tag}: the moon did not age by a day")
            check(abs(sset - prev["set"]) <= 2 and abs(rise - prev["rise"]) <= 2, f"{tag}: the sun jumped")
        prev = dict(day=day, wd=wd, age=age, set=sset, rise=rise)
    if rows:
        check(rows[0][0] == "TU", "1 December 2026 is a Tuesday")
        check(f"OUTSHINES THE MOON ON {sum(r[13] == 'LAMP' for r in rows)} NIGHTS" in "\n".join(lines),
              "the lamp count in the notes does not match the table")
        check(f"GERALD HONKS {sum(int(r[14]) for r in rows)} TIMES" in "\n".join(lines),
              "Gerald's monthly total does not match the table")
    if FAILS:
        for f in FAILS:
            print("FAIL:", f, file=sys.stderr)
        return 1
    print(f"PASS: {path}: {len(rows)} nights, and the heavens are in order")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))

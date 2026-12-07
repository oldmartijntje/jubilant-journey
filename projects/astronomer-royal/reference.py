#!/usr/bin/env python3
"""reference.py -- the Astronomer Royal's understudy.

A line-for-line Python mirror of almanack.f90, kept so that a machine
without a Fortran compiler can still produce (and check) the Royal
Almanack for December 2026. Every constant, every formula and every
column width below matches the Fortran. If you change one, change the
other, or the cloud will object.

    python3 reference.py            # print the almanack
    python3 reference.py --check    # compare with expected-almanack.txt
    python3 reference.py --hang     # embed the page in index.html
    python3 reference.py --margins  # how far each rounded value is from
                                    # a rounding boundary (see README)

All rounding is done by hand to integers, as floor(x + 0.5), exactly as
the Fortran does it, so that no printed digit depends on how a run-time
library formats a real number.
"""
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent

# ---- module almanack_constants ------------------------------------------
YEAR, MONTH, NDAYS = 2026, 12, 31
LAT = 52.0            # Wigglesworth Hall Observatory, degrees north
LON = -1.5            # degrees east (so 1.5 degrees west)
OBS_HOUR = 22.0       # the Astronomer Royal looks up at 22:00 GMT
SYNODIC = 29.530588853
NEW_MOON_JD = 2451550.26   # 2000-01-06 18:14 GMT, a known new moon
LAMP = 37             # the porch lamp, in lunar percent
WIDTH = 106           # columns on the almanack page
CLOUD_SEED = 1752
PI = 3.14159265358979323846
DEG = PI / 180.0

WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"]
PHASES = ["NEW MOON", "WAXING CRESCENT", "FIRST QUARTER", "WAXING GIBBOUS",
          "FULL MOON", "WANING GIBBOUS", "LAST QUARTER", "WANING CRESCENT"]
VERDICTS = ["MURMURS", "HONKS", "MIGRATORY", "SEVERE"]
HEADINGS = ["SOUTH", "SOUTH BY GOOSE", "IN CIRCLES", "AT THE LAMP"]

MARGINS = []  # (what, distance from the rounding boundary)


def rnd(x, what):
    """floor(x + 0.5), noting how close x came to a .5 boundary."""
    f = x + 0.5
    MARGINS.append((what, min(f - math.floor(f), math.ceil(f) - f)))
    return math.floor(f)


def flr(x, what):
    MARGINS.append((what, min(x - math.floor(x), math.ceil(x) - x)))
    return math.floor(x)


def modulo(a, p):
    """Fortran MODULO for reals: a - floor(a/p)*p."""
    return a - math.floor(a / p) * p


# ---- module astronomy (pure / elemental) ---------------------------------
def jdn(y, m, d):
    a = (14 - m) // 12
    yy = y + 4800 - a
    mm = m + 12 * a - 3
    return d + (153 * mm + 2) // 5 + 365 * yy + yy // 4 - yy // 100 + yy // 400 - 32045


def sun_event(n, sign):
    """Sunrise (sign=-1) or sunset (+1), in GMT minutes after midnight,
    as a real, for day n after J2000 (n = JDN - 2451545)."""
    jstar = n - LON / 360.0
    m = modulo(357.5291 + 0.98560028 * jstar, 360.0)
    mr = m * DEG
    c = 1.9148 * math.sin(mr) + 0.0200 * math.sin(2 * mr) + 0.0003 * math.sin(3 * mr)
    lam = modulo(m + c + 180.0 + 102.9372, 360.0) * DEG
    transit = jstar + 0.0053 * math.sin(mr) - 0.0069 * math.sin(2 * lam)
    sindec = math.sin(lam) * math.sin(23.4397 * DEG)
    cosdec = math.sqrt(1.0 - sindec * sindec)
    cosw = (math.sin(-0.833 * DEG) - math.sin(LAT * DEG) * sindec) / (math.cos(LAT * DEG) * cosdec)
    w = math.acos(cosw) / DEG
    event = transit + sign * w / 360.0      # days after J2000 noon
    return (event - n + 0.5) * 1440.0       # minutes after GMT midnight of day n


def moon_age(jd):
    return modulo(jd - NEW_MOON_JD, SYNODIC)


def illumination(age):
    return 50.0 * (1.0 - math.cos(2.0 * PI * age / SYNODIC))


def ordinal(d):
    """1ST 2ND 3RD 4TH ... 21ST 22ND 23RD ... 31ST, with no padding (I0 in Fortran)."""
    if d in (1, 21, 31):
        suf = "ST"
    elif d in (2, 22):
        suf = "ND"
    elif d in (3, 23):
        suf = "RD"
    else:
        suf = "TH"
    return f"{d}{suf}"


def verdict(honks):
    for i, limit in enumerate((40, 55, 70)):
        if honks < limit:
            return i
    return 3


def centre(s):
    """Centred in WIDTH columns, extra space (if any) on the right, stripped."""
    return " " * ((WIDTH - len(s)) // 2) + s


def hhmm(mins):
    return f"{mins // 60:02d}:{mins % 60:02d}"


def hm(mins):
    return f"{mins // 60:1d}h{mins % 60:02d}m"


def compute():
    nights = []
    first = jdn(YEAR, MONTH, 1)
    cloud = CLOUD_SEED
    for d in range(1, NDAYS + 1):
        j = first + d - 1
        n = j - 2451545
        rise = rnd(sun_event(n, -1), f"rise {d}")
        sset = rnd(sun_event(n, +1), f"set {d}")
        rise_next = rnd(sun_event(n + 1, -1), f"rise {d + 1}")
        age = moon_age(j - 0.5 + OBS_HOUR / 24.0)
        tenths = rnd(age * 10.0, f"age {d}")
        illum = rnd(illumination(age), f"illum {d}")
        phase = rnd(age / SYNODIC * 8.0, f"phase {d}") % 8
        cloud = (75 * cloud + 74) % 65537          # the ZX81's generator
        oktas = cloud % 9
        nights.append(dict(day=d, wd=WEEKDAYS[(j + 1) % 7], rise=rise, set=sset,
                           daylen=sset - rise, night=rise_next + 1440 - sset,
                           tenths=tenths, illum=illum, phase=phase, oktas=oktas))
    for nt in nights:
        d, illum, oktas = nt["day"], nt["illum"], nt["oktas"]
        nt["lamp"] = LAMP * 8 > illum * (8 - oktas)
        honks = illum // 4 + (500 - nt["daylen"]) + 2 * oktas + (7 * d) % 11
        nt["honks"] = honks
        nt["verdict"] = verdict(honks)
        nt["heading"] = (d + oktas) % 4
        bloop = nt["set"] + nt["night"] // 2 - 2 * illum
        nt["bloop"] = (bloop // 60) % 24
    return nights


RULE_EQ = "=" * WIDTH
RULE_DASH = "-" * WIDTH


def almanack(nights):
    out = []
    p = out.append
    p(RULE_EQ)
    p(centre("THE ROYAL ALMANACK"))
    p(centre("FOR THE MONTH OF DECEMBER IN THE YEAR 2026"))
    p(centre("COMPUTED BY THE ASTRONOMER ROYAL (A VERY OLD MOTH) AT WIGGLESWORTH HALL OBSERVATORY"))
    p(centre("LATITUDE 52.0 N   LONGITUDE 1.5 W   ALL TIMES GMT   MOON OBSERVED AT 22:00 EACH NIGHT"))
    p(RULE_EQ)
    p("DATE    SUNRISE SUNSET  DAYLIGHT  MOON AGE  PHASE            LIGHT CLOUD  BRIGHTER  GERALD          BLOOP")
    p("                                  (DAYS)                       (%) (8THS)           (HONKS)         (HOUR)")
    p(RULE_DASH)
    for nt in nights:
        age = f"{nt['tenths'] // 10:2d}.{nt['tenths'] % 10:1d}"
        line = (f"{nt['wd']} {nt['day']:2d}   {hhmm(nt['rise'])}   {hhmm(nt['set'])}   "
                f"{hm(nt['daylen'])}     {age}    {PHASES[nt['phase']]:<15s}  "
                f"{nt['illum']:3d}   {nt['oktas']:1d}     {'LAMP' if nt['lamp'] else 'MOON':<4s}"
                f"      {nt['honks']:3d} {VERDICTS[nt['verdict']]:<9s}   {nt['bloop']:02d}:00")
        p(line.rstrip())
    p(RULE_DASH)

    # ---- the notes, all from array reductions in the Fortran ----
    daylen = [nt["daylen"] for nt in nights]
    illum = [nt["illum"] for nt in nights]
    honks = [nt["honks"] for nt in nights]
    nightlen = [nt["night"] for nt in nights]
    short = daylen.index(min(daylen))            # MINLOC: first occurrence
    longn = nightlen.index(max(nightlen))
    full = illum.index(max(illum))
    new = illum.index(min(illum))
    loud = honks.index(max(honks))
    nlamp = sum(1 for nt in nights if nt["lamp"])
    blooph = [0 for _ in range(24)]
    for nt in nights:
        blooph[nt["bloop"]] += 1
    bh = blooph.index(max(blooph))
    p("NOTES OF THE ASTRONOMER ROYAL")
    p("")
    nshort = sum(1 for x in daylen if x == daylen[short])
    p(f"  THE SHORTEST DAY ({hm(daylen[short])}) FIRST FALLS ON THE {ordinal(short + 1)};"
      f" {nshort} DAYS IN ALL ARE AS SHORT.")
    p(f"  THE LONGEST NIGHT ({hm(nightlen[longn])}) BEGINS AT SUNSET ON THE {ordinal(longn + 1)}.")
    p(f"  THE MOON IS FULLEST ON THE {ordinal(full + 1)} ({illum[full]}%) AND DARKEST ON THE {ordinal(new + 1)} ({illum[new]}%).")
    p(f"  THE PORCH LAMP ({LAMP}% OF A FULL MOON) OUTSHINES THE MOON ON {nlamp} NIGHTS OF {NDAYS}.")
    p(f"  GERALD'S LOUDEST NIGHT IS THE {ordinal(loud + 1)}: {honks[loud]} HONKS, HEADING {HEADINGS[nights[loud]['heading']]}."
      " HE WILL NOT ACTUALLY GO.")
    p(f"  GERALD HONKS {sum(honks)} TIMES THIS MONTH IN ALL. MIGRATORY OR WORSE ON"
      f" {sum(1 for nt in nights if nt['verdict'] >= 2)} NIGHTS.")
    p(f"  BLOOP IS LIKELIEST TO EAT A SEMICOLON AT {bh:02d}:00 ({blooph[bh]} NIGHTS OF {NDAYS}). KEEP THEM INDOORS.")
    p("")
    p("  LIGHT: PERCENT OF THE MOON'S DISC LIT.  CLOUD: EIGHTHS OF SKY COVERED.  BRIGHTER: LAMP OR MOON,")
    p("  AFTER CLOUD.  GERALD: MURMURS (<40), HONKS (<55), MIGRATORY (<70), SEVERE.")
    p(RULE_EQ)
    p("  GIVEN UNDER MY WING AND SEAL AT THE OBSERVATORY.       S.B.W. III, FOR THE ASTRONOMER ROYAL")
    p("  *** END OF ALMANACK ***")
    return "\n".join(out) + "\n"


START, END = "<!-- almanack:start -->", "<!-- almanack:end -->"


def hung_page(html, text):
    """index.html with the almanack text (HTML-escaped) between the markers."""
    import html as h
    i = html.index(START) + len(START)
    j = html.index(END)
    return html[:i] + h.escape(text, quote=False) + html[j:]


def main():
    nights = compute()
    text = almanack(nights)
    if "--check" in sys.argv:
        want = (HERE / "expected-almanack.txt").read_text()
        if text != want:
            import difflib
            sys.stdout.writelines(difflib.unified_diff(
                want.splitlines(True), text.splitlines(True), "expected", "reference.py"))
            print("FAIL: reference.py differs from expected-almanack.txt", file=sys.stderr)
            return 1
        page = (HERE / "index.html").read_text()
        if hung_page(page, want) != page:
            print("FAIL: index.html does not hang the expected almanack"
                  " (run python3 reference.py --hang)", file=sys.stderr)
            return 1
        worst = min(MARGINS, key=lambda t: t[1])
        print(f"PASS: reference.py reproduces expected-almanack.txt, and index.html hangs it "
              f"(closest rounding call: {worst[0]}, {worst[1]:.2e} from the boundary)")
        return 0
    if "--hang" in sys.argv:
        page = HERE / "index.html"
        page.write_text(hung_page(page.read_text(), text))
        print("index.html now hangs the almanack")
        return 0
    if "--margins" in sys.argv:
        for what, m in sorted(MARGINS, key=lambda t: t[1])[:10]:
            print(f"{what:12s} {m:.3e}")
        return 0
    sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())

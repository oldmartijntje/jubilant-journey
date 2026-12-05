#!/usr/bin/env python3
"""reference.py -- the Royal Exchequer's understudy.

A line-for-line Python mirror of EXCHEQUER.cbl, kept so that a machine
without a COBOL compiler can still produce (and check) the Annual
Statement. Every field below has the same width as its PIC clause in the
COBOL; if you change one, change the other, or the cloud will object.

    python3 reference.py [ledger.dat]          # print the statement
    python3 reference.py --check               # compare with expected-report.txt

Trailing spaces are stripped from every line (COBOL DISPLAY pads to 132
columns; test.sh strips them there too).
"""
import sys
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

HERE = Path(__file__).resolve().parent
LINES_PER_PAGE = 50          # WS-LINES-PER-PAGE
HONK_RATE = Decimal("0.05")  # WS-HONK-RATE: semicolons per honk

# DEPT-TABLE-VALUES: code X(4), name X(32). Entry 8 catches strays.
DEPTS = [
    ("GIFT", "GIFT SHOP (THE SINGLE SEMICOLON)"),
    ("TELE", "TELEGRAPH OFFICE"),
    ("NBUS", "NIGHT BUS"),
    ("LAND", "LAND REGISTRY"),
    ("FINE", "FINES AND PENALTIES"),
    ("CLOK", "CLOAKROOM"),
    ("SOUP", "SOUP BAN ENFORCEMENT"),
    ("????", "UNCLAIMED SUNDRIES"),
]


def x(s, w):
    """PIC X(w): left-justified, space-filled, truncated on the right."""
    return str(s)[:w].ljust(w)


def z9(n):
    """PIC ZZ9."""
    return str(abs(n) % 1000).rjust(3)


def amt(cents):
    """PIC Z,ZZZ,ZZ9.99 (unsigned: MOVE drops the sign)."""
    cents = abs(cents) % 1_000_000_000
    return f"{cents // 100:,}.{cents % 100:02d}".rjust(12)


def net(cents):
    """PIC Z,ZZZ,ZZ9.99- (trailing minus, space when not negative)."""
    return amt(cents) + ("-" if cents < 0 else " ")


RULE_EQ = "=" * 132
RULE_DASH = "-" * 132

HEADER_1_TITLE = "THE ANNUAL STATEMENT OF THE ROYAL EXCHEQUER"
HEADER_2 = (x("", 2) + x("THE SANDBOX MUSEUM OF QUESTIONABLE SOFTWARE", 50)
            + x("FISCAL YEAR 2026", 30) + x("ALL SUMS IN SEMICOLONS (;)", 50))

DETAIL_COLHEAD = (x("", 2) + x("DEPT", 4) + x("", 2) + x("NO.", 3) + x("", 2)
                  + x("DESCRIPTION", 30) + x("", 2) + x("TENDER", 8) + x("", 2)
                  + x("     CREDITS", 12) + x("", 3) + x("      DEBITS", 12)
                  + x("", 3) + x("REMARKS", 40) + x("", 7))

SUMMARY_COLHEAD = (x("", 2) + x("CODE", 4) + x("", 2) + x("DEPARTMENT", 32)
                   + x("", 2) + x("ACCEPTED", 8) + x("", 2) + x("REFUSED", 7)
                   + x("", 3) + x("     CREDITS", 12) + x("", 3)
                   + x("      DEBITS", 12) + x("", 3) + x("         NET ", 13)
                   + x("", 27))

CLOSING_COLHEAD = x("", 2) + x("SCHEDULE OF REFUSALS, AND CERTIFICATION", 130)

UNDERLINE = x("", 55) + "-" * 12 + x("", 3) + "-" * 12 + x("", 50)


class Printer:
    """The line printer: WRITE-LINE and PAGE-HEADER."""

    def __init__(self):
        self.out = []
        self.page = 0
        self.line_count = 99
        self.colhead = DETAIL_COLHEAD

    def page_header(self):
        self.page += 1
        if self.page > 1:
            self.out.append(" ")
        header_1 = (x("", 2) + x(HEADER_1_TITLE, 50) + x("", 66)
                    + x("PAGE ", 5) + z9(self.page) + x("", 6))
        for line in (RULE_EQ, header_1, HEADER_2, RULE_EQ, self.colhead, RULE_DASH):
            self.out.append(line)
        self.line_count = 6

    def write(self, line=""):
        if self.line_count >= LINES_PER_PAGE:
            self.page_header()
        line = line or x("", 132)
        assert len(line) == 132, f"record is {len(line)} wide, not 132: {line!r}"
        self.out.append(line)
        self.line_count += 1

    def new_page(self, colhead):
        self.colhead = colhead
        self.line_count = 99


def read_ledger(path):
    for raw in Path(path).read_text().splitlines():
        rec = raw.ljust(47)[:47]
        if rec[0] == "*":
            continue
        yield rec[0:4], rec[5], int(rec[7:16]), rec[17:47]


def main(path):
    p = Printer()
    acc = {i: dict(accepted=0, refused=0, cr=0, db=0) for i in range(8)}
    refusals = []
    recno = 0
    grand_cr = grand_db = 0
    sub_cr = sub_db = 0
    prev = None
    cur_ix = None
    accepted_total = refused_total = 0

    def lookup(code):
        found = 0
        for i, (c, _) in enumerate(DEPTS[:7], start=1):
            if c == code and found == 0:
                found = i
        return (found or 8) - 1

    def dept_break():
        code, name = DEPTS[cur_ix]
        p.write(UNDERLINE)
        p.write(x("", 2) + x("SUBTOTAL  ", 10) + x(prev, 4) + x("", 2) + x(name, 32)
                + x("", 5) + amt(sub_cr) + x("", 3) + amt(sub_db) + x("", 3)
                + x("NET ", 4) + net(sub_cr - sub_db) + x("", 30))
        p.write()

    for dept, typ, amount, desc in read_ledger(path):
        if dept != prev:
            if prev is not None:
                dept_break()
            prev = dept
            cur_ix = lookup(dept)
            sub_cr = sub_db = 0
            p.write(x("", 2) + x("DEPARTMENT: ", 12) + x(dept, 4) + x(" - ", 3)
                    + x(DEPTS[cur_ix][1], 32) + x("", 79))
        recno += 1
        credit = debit = ""
        remark = ""
        reason = None
        if typ == "C" and amount == 0:
            tender, credit, remark = "CREDIT", amt(0), "NOTHING PAID. IT HAS BEEN NOTED."
        elif typ == "C":
            tender, credit = "CREDIT", amt(amount)
        elif typ == "D":
            tender, debit = "DEBIT", amt(amount)
        elif typ == "H":
            value = int((Decimal(amount) * HONK_RATE).quantize(Decimal(1), ROUND_HALF_UP))
            tender, credit, remark = "HONKS", amt(value), "CONVERTED AT 0.05 SEMICOLONS PER HONK"
            amount = value
        elif typ == "K":
            tender, reason = "KALE", "KALE IS NOT LEGAL TENDER"
        elif typ == "S":
            tender, reason = "SOUP", "SOUP IS BANNED, AND NOT LEGAL TENDER"
        else:
            tender, reason = "UNKNOWN", "UNRECOGNISED FORM OF TENDER"

        a = acc[cur_ix]
        if reason:
            remark = "*** REFUSED ***"
            a["refused"] += 1
            refused_total += 1
            refusals.append((reason, recno, dept, desc))
        else:
            a["accepted"] += 1
            accepted_total += 1
            if credit:
                a["cr"] += amount
                sub_cr += amount
                grand_cr += amount
            else:
                a["db"] += amount
                sub_db += amount
                grand_db += amount

        p.write(x("", 2) + x(dept, 4) + x("", 2) + z9(recno) + x("", 2) + x(desc, 30)
                + x("", 2) + x(tender, 8) + x("", 2) + x(credit, 12) + x("", 3)
                + x(debit, 12) + x("", 3) + x(remark, 40) + x("", 7))

    if recno > 0:
        dept_break()

    # GRAND-TOTAL
    p.write(RULE_EQ)
    p.write(x("", 2) + x("GRAND TOTAL, ALL DEPARTMENTS", 53) + amt(grand_cr) + x("", 3)
            + amt(grand_db) + x("", 3) + x("NET ", 4) + net(grand_cr - grand_db) + x("", 30))
    p.write(RULE_EQ)

    # DEPT-SUMMARY
    p.new_page(SUMMARY_COLHEAD)
    p.write(x("", 2) + x("DEPARTMENTAL SUMMARY", 130))
    p.write()

    def summary_row(code, name, a):
        return (x("", 2) + x(code, 4) + x("", 2) + x(name, 32) + x("", 2) + x("", 5)
                + z9(a["accepted"]) + x("", 2) + x("", 4) + z9(a["refused"]) + x("", 3)
                + amt(a["cr"]) + x("", 3) + amt(a["db"]) + x("", 3)
                + net(a["cr"] - a["db"]) + x("", 27))

    for i in range(8):
        a = acc[i]
        if i < 7 or a["accepted"] + a["refused"] > 0:
            p.write(summary_row(DEPTS[i][0], DEPTS[i][1], a))
    p.write(RULE_DASH)
    p.write(summary_row("", "ALL DEPARTMENTS",
                        dict(accepted=accepted_total, refused=refused_total,
                             cr=grand_cr, db=grand_db)))
    p.write(RULE_DASH)
    p.write()

    # REFUSAL-LIST
    p.colhead = CLOSING_COLHEAD
    p.write(x("", 2) + x("SCHEDULE OF REFUSALS", 130))
    p.write()
    for reason, rn, dept, desc in refusals:
        p.write(x("", 2) + x("REFUSED: ", 9) + x(reason, 36) + x("", 2) + x("RECORD ", 7)
                + z9(rn) + x("", 2) + x(dept, 4) + x("", 2) + x(desc, 30) + x("", 35))
    if not refusals:
        p.write(x("", 2) + x("NONE. THE EXCHEQUER IS QUITE SATISFIED.", 130))
    p.write()
    p.write(x("", 2) + x("ENTRIES REFUSED AND ENTERED IN THE BOOK OF SHAME: ", 50)
            + z9(refused_total) + x("", 77))
    p.write()

    # CERTIFICATION
    p.write(RULE_DASH)
    p.write(x("", 2) + x("CERTIFICATION", 130))
    p.write()
    p.write(x("", 2) + x("I DO HEREBY CERTIFY THAT THE FOREGOING IS A TRUE AND PROPER ", 60)
            + x("ACCOUNT OF THE MUSEUM'S SEMICOLONS FOR FISCAL YEAR 2026;", 70))
    p.write(x("", 2) + x("THAT EVERY SUM TENDERED IN KALE OR SOUP HAS BEEN REFUSED ", 57)
            + x("WITH THE UTMOST DIGNITY; AND THAT GERALD STILL OWES BUS FARE.", 73))
    p.write()
    p.write(x("", 2) + x("TRANSACTIONS READ: ", 19) + z9(recno)
            + x("   ACCEPTED: ", 13) + z9(accepted_total)
            + x("   REFUSED: ", 12) + z9(refused_total) + x("", 77))
    p.write()
    p.write(x("", 6) + x("SIGNED:  ", 9) + "_" * 30 + x("", 87))
    p.write(x("", 15) + x("S.B.W. III", 117))
    p.write(x("", 15) + x("SIR BARTHOLOMEW WIGGLESWORTH III, ", 34)
            + x("LORD HIGH EXCHEQUER (MOTH, HEREDITARY)", 83))
    p.write(x("", 15) + x("GIVEN UNDER MY WING AND SEAL, THE GALLERY OF ACCOUNTS", 117))
    p.write(RULE_EQ)
    p.write(x("", 2) + x("*** END OF STATEMENT ***", 130))

    return "".join(line.rstrip() + "\n" for line in p.out)


if __name__ == "__main__":
    args = sys.argv[1:]
    check = "--check" in args
    args = [a for a in args if a != "--check"]
    report = main(args[0] if args else HERE / "ledger.dat")
    for line in report.splitlines():
        assert len(line) <= 132, f"line too wide ({len(line)}): {line!r}"
    if check:
        expected = (HERE / "expected-report.txt").read_text()
        if report != expected:
            import difflib
            sys.stdout.writelines(difflib.unified_diff(
                expected.splitlines(True), report.splitlines(True),
                "expected-report.txt", "reference.py"))
            sys.exit(1)
        print("reference.py agrees with expected-report.txt")
    else:
        sys.stdout.write(report)

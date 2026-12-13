#!/usr/bin/env python3
"""The Lost-Property Auction of One Left Glove. A silent auction over HTTP.

    python3 auction.py serve [--port N] [--seed S]   open the auction room (127.0.0.1 only)
    python3 auction.py look  --port N                read the bid sheet
    python3 auction.py bid   --port N NAME AMOUNT    write a bid on the sheet (in buttons)
    python3 auction.py gavel --port N                tap the felt gavel: the auction closes
    python3 auction.py demo  [--pace S] [--seed S]   a scripted, quiet evening in one terminal

Python standard library only. The auction room is a little http.server on 127.0.0.1;
the bidders are http.client. Nothing leaves the machine and nothing makes a sound.
The auctioneer only whispers (lowercase, in brackets, and an X-Volume: whisper header).

Gallery CXCV. By Dusty.
"""

import argparse
import html
import http.client
import json
import random
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs

LOOPBACK = {"127.0.0.1", "localhost", "::1"}
MAX_BODY = 4096
MAX_NAME = 40

LOT = {
    "lot": 1,
    "of": 1,
    "title": "One left glove",
    "description": "grey wool, one darned thumb, faintly smells of the cloakroom. "
                   "found on the third step of the Basement stairs, 2 December. unclaimed.",
    "currency": "buttons",
    "reserve": 1,
}

# Where the right glove might be, if it turns up. A seeded draw decides whether it does.
HIDING_PLACES = (
    "in the umbrella stand, holding an umbrella",
    "inside the Baron's hat, which the Baron denies",
    "in Mom's knitting basket, being used as a pincushion",
    "in the pocket of the very coat that came to collect it",
)


def whisper(text):
    """The auctioneer's voice: lowercase, in brackets, no exclamation marks."""
    return "(" + text.lower().replace("!", ".") + ")"


class Auction:
    """The bid sheet. One lot, one sheet, one felt gavel. Thread-safe."""

    def __init__(self, seed=None):
        self.lock = threading.Lock()
        self.bids = []                 # [{"name", "amount"}], highest last
        self.closed = False
        self.winner = None
        self.right_glove = None        # None = not found (yet); a string = where it turned up
        self.rng = random.Random(seed)
        self.last_whisper = whisper("good evening. lot one of one. please bid quietly.")

    def highest(self):
        return self.bids[-1] if self.bids else None

    def sheet(self):
        with self.lock:
            return {
                "lot": LOT,
                "bids": list(self.bids),
                "highest": self.highest(),
                "closed": self.closed,
                "winner": self.winner,
                "whisper": self.last_whisper,
            }

    def bid(self, name, amount):
        """Returns (status, body). Status is an HTTP status code."""
        name = " ".join(str(name or "").split())[:MAX_NAME]
        raw = str(amount if amount is not None else "").strip()
        notes = []
        if ";" in raw:
            n = raw.count(";")
            raw = raw.replace(";", "").strip()
            notes.append(whisper(f"bloop ate {n} semicolon{'s' if n != 1 else ''} off the bid card"))
        with self.lock:
            if self.closed:
                return self._say(409, "the gavel has been tapped. the auction is closed.", notes)
            if not name:
                return self._say(400, "a bid needs a name. a quiet one will do.", notes)
            if raw.isalpha() and raw.isupper() or "!" in raw:
                return self._say(400, "shh. this is a silent auction. numbers only, and softly.", notes)
            try:
                value = int(raw)
            except ValueError:
                return self._say(400, f"we can only accept buttons. '{raw[:20]}' is not a number of buttons.", notes)
            floor = self.highest()["amount"] + 1 if self.bids else LOT["reserve"]
            if value < floor:
                return self._say(409, f"thank you. the sheet already needs at least {floor} buttons.", notes)
            if value > 1000:
                return self._say(400, "that is more buttons than the museum owns. please sit down.", notes)
            self.bids.append({"name": name, "amount": value})
            return self._say(201, f"{name}, {value} buttons. noted in pencil.", notes)

    def gavel(self):
        with self.lock:
            if self.closed:
                return self._say(409, "the gavel has already been tapped. it is felt, so nobody heard.")
            self.closed = True
            top = self.highest()
            self.winner = top
            if self.rng.random() < 0.5:
                self.right_glove = self.rng.choice(HIDING_PLACES)
            if top is None:
                return self._say(200, "no bids. the glove goes back in the lost-property box, quite content.")
            text = f"sold, very quietly, to {top['name']} for {top['amount']} buttons."
            if self.right_glove:
                text += " and the right glove has turned up. it comes with the lot."
            return self._say(200, text)

    def right(self):
        with self.lock:
            if self.right_glove:
                return 200, {"found": True, "where": self.right_glove,
                             "whisper": whisper(f"the right glove. it was {self.right_glove}.")}
            return 404, {"found": False,
                         "whisper": whisper("not found. it is lost property. that is rather the point.")}

    def _say(self, status, text, notes=()):
        self.last_whisper = whisper(text)
        return status, {"ok": status < 300, "whisper": self.last_whisper, "notes": list(notes)}


# --------------------------------------------------------------------------
# The auction room (http.server)
# --------------------------------------------------------------------------

PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lot 1 of 1: one left glove</title>
<style>
  :root {{ color-scheme: light; }}
  body {{ margin: 0; background: #efeae2; color: #3d3a36; font: 17px/1.6 Georgia, serif; }}
  main {{ max-width: 34rem; margin: 3rem auto; padding: 0 1.2rem; }}
  h1 {{ font-weight: normal; font-size: 1.5rem; margin: 0 0 .2rem; }}
  .lot {{ font-size: .85rem; letter-spacing: .12em; text-transform: uppercase; color: #8a8378; }}
  .glove {{ font-size: 3rem; margin: 1rem 0; color: #8a8378; }}
  .whisper {{ font-style: italic; color: #7a756c; margin: 1.5rem 0; }}
  table {{ width: 100%; border-collapse: collapse; margin: 1rem 0; }}
  td, th {{ text-align: left; padding: .35rem .2rem; border-bottom: 1px solid #d9d2c6; font-weight: normal; }}
  th {{ color: #8a8378; font-size: .85rem; }}
  form {{ display: flex; gap: .5rem; flex-wrap: wrap; margin: 1rem 0; }}
  input, button {{ font: inherit; padding: .35rem .6rem; border: 1px solid #c9c1b4; background: #f7f4ef; color: inherit; border-radius: 3px; }}
  button {{ cursor: pointer; }}
  a {{ color: #6d675e; }}
  * {{ animation: none !important; transition: none !important; }}
</style>
</head>
<body>
<main>
  <div class="lot">Museum lost property · lot 1 of 1 · a silent auction</div>
  <h1>One left glove</h1>
  <div class="glove" aria-hidden="true">&#x1F9E4;</div>
  <p>{description}</p>
  <p class="whisper">{whisper}</p>
  <table>
    <tr><th>Bidder</th><th>Buttons</th></tr>
    {rows}
  </table>
  {form}
  <p class="whisper">The right glove: {right}</p>
  <p><a href="/">Look at the sheet again</a> (it does not refresh itself; take your time).</p>
</main>
</body>
</html>
"""

FORM = """<form method="post" action="/bid">
    <input name="name" placeholder="your name" maxlength="40" required>
    <input name="amount" placeholder="buttons" inputmode="numeric" maxlength="12" required>
    <button>Write it on the sheet</button>
  </form>"""


def render_page(auction):
    s = auction.sheet()
    rows = "\n    ".join(
        f"<tr><td>{html.escape(b['name'])}</td><td>{b['amount']}</td></tr>" for b in s["bids"]
    ) or '<tr><td colspan="2"><i>no bids yet</i></td></tr>'
    if s["closed"]:
        form = "<p>The felt gavel has been tapped. The auction is closed.</p>"
    else:
        form = FORM
    status, right = auction.right()
    return PAGE.format(
        description=html.escape(LOT["description"].capitalize()),
        whisper=html.escape(s["whisper"]),
        rows=rows,
        form=form,
        right=html.escape("turned up, " + right["where"] if status == 200 else "still lost."),
    )


class Room(BaseHTTPRequestHandler):
    server_version = "GloveAuction/1"

    def version_string(self):
        return self.server_version

    def log_message(self, fmt, *args):  # it is a silent auction
        pass

    @property
    def auction(self):
        return self.server.auction

    def _send(self, status, body, ctype="application/json; charset=utf-8", extra=()):
        if isinstance(body, bytes):
            data = body
        elif isinstance(body, str):
            data = body.encode()
        else:
            data = json.dumps(body, indent=1).encode() + b"\n"
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Volume", "whisper")
        self.send_header("Cache-Control", "no-store")
        for k, v in extra:
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/":
            self._send(200, render_page(self.auction), "text/html; charset=utf-8")
        elif path == "/lot":
            self._send(200, LOT)
        elif path == "/sheet":
            self._send(200, self.auction.sheet())
        elif path == "/right-glove":
            self._send(*self.auction.right())
        else:
            self._send(404, {"whisper": whisper("there is nothing here. this is a small room.")})

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        length = self.headers.get("Content-Length")
        try:
            length = int(length or 0)
        except ValueError:
            length = -1
        if length < 0 or length > MAX_BODY:
            self.close_connection = True
            return self._send(413, {"whisper": whisper("that bid card is far too long.")})
        raw = self.rfile.read(length).decode("utf-8", "replace")
        ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if ctype == "application/json":
            try:
                fields = json.loads(raw or "{}")
                if not isinstance(fields, dict):
                    raise ValueError
            except ValueError:
                return self._send(400, {"whisper": whisper("the bid card is smudged. please write it as json.")})
        else:
            fields = {k: v[0] for k, v in parse_qs(raw).items()}
        from_form = ctype == "application/x-www-form-urlencoded" and "text/html" in (self.headers.get("Accept") or "")

        if path == "/bid":
            status, body = self.auction.bid(fields.get("name"), fields.get("amount"))
        elif path == "/gavel":
            status, body = self.auction.gavel()
        else:
            return self._send(404, {"whisper": whisper("there is nothing here. this is a small room.")})
        if from_form:  # a browser: back to the sheet, gently
            return self._send(303, b"", "text/plain", extra=(("Location", "/"),))
        self._send(status, body)

    def do_PUT(self):
        self._send(405, {"whisper": whisper("we do not put things here. we only take bids.")}, extra=(("Allow", "GET, HEAD, POST"),))

    do_DELETE = do_PATCH = do_PUT


def open_room(port=0, host="127.0.0.1", seed=None):
    """Open the auction room on loopback. Returns the server (already serving, in a thread)."""
    if host not in LOOPBACK:
        raise ValueError(f"the auction room is on 127.0.0.1 only, not {host!r}")
    server = ThreadingHTTPServer((host, port), Room)
    server.daemon_threads = True
    server.auction = Auction(seed)
    t = threading.Thread(target=server.serve_forever, name="glove-auction", daemon=True)
    t.start()
    server.thread = t
    return server


def close_room(server):
    server.shutdown()
    server.server_close()
    server.thread.join(timeout=5)


# --------------------------------------------------------------------------
# A bidder (http.client)
# --------------------------------------------------------------------------

def ask(port, method, path, fields=None, host="127.0.0.1"):
    """One quiet request. Returns (status, reason, json body or text, headers)."""
    if host not in LOOPBACK:
        raise ValueError("bidders only visit 127.0.0.1")
    conn = http.client.HTTPConnection(host, port, timeout=5)
    try:
        body, headers = None, {"Accept": "application/json"}
        if fields is not None:
            body = json.dumps(fields)
            headers["Content-Type"] = "application/json"
        conn.request(method, path, body=body, headers=headers)
        res = conn.getresponse()
        data = res.read().decode("utf-8", "replace")
        try:
            data = json.loads(data)
        except ValueError:
            pass
        return res.status, res.reason, data, dict(res.getheaders())
    finally:
        conn.close()


# --------------------------------------------------------------------------
# The demo: a quiet evening, scripted
# --------------------------------------------------------------------------

EVENING = (
    ("Dusty", "2", "writes 2 buttons in pencil, neatly"),
    ("Baron Gerald", "HONK", "bids HONK"),
    ("Baron Gerald", "3", "is handed a pencil, and writes 3 with his beak"),
    ("Bloop", "4;", "writes 4; (a semicolon, for later)"),
    ("Mayor Mittens", "one fish", "offers one fish"),
    ("Mayor Mittens", "5", "sits on the bid sheet until it says 5"),
    ("Flutter", "5", "bids 5, a moment too late"),
    ("Flutter", "6", "bids 6, and does not bonk into anything"),
    ("Baron Gerald", "7", "bids 7, very quietly, for a goose"),
)


def demo(pace=0.6, seed=4, out=print):
    def say(line=""):
        out(line)
        if pace:
            time.sleep(pace)

    server = open_room(0, seed=seed)
    port = server.server_address[1]
    try:
        say("The Lost-Property Auction of One Left Glove")
        say(f"a silent auction, held over HTTP on 127.0.0.1:{port}. nothing here makes a sound.")
        say()
        _, _, lot, headers = ask(port, "GET", "/lot")
        say(f"GET /lot  -> {lot['title']}, lot {lot['lot']} of {lot['of']}. reserve: {lot['reserve']} button.")
        say(f"  X-Volume: {headers.get('X-Volume')}")
        say(f"  {whisper('good evening. ' + lot['description'])}")
        say()
        for name, amount, doing in EVENING:
            status, reason, body, _ = ask(port, "POST", "/bid", {"name": name, "amount": amount})
            say(f"{name} {doing}.")
            say(f"  POST /bid  -> {status} {reason}")
            for note in body.get("notes", []):
                say(f"  {note}")
            say(f"  {body['whisper']}")
        say()
        status, reason, body, _ = ask(port, "GET", "/right-glove")
        say(f"Somebody asks after the right glove.  GET /right-glove  -> {status} {reason}")
        say(f"  {body['whisper']}")
        say()
        status, reason, body, _ = ask(port, "POST", "/gavel", {})
        say(f"The auctioneer taps the felt gavel.  POST /gavel  -> {status} {reason}")
        say(f"  {body['whisper']}")
        status, reason, body, _ = ask(port, "GET", "/right-glove")
        say(f"GET /right-glove  -> {status} {reason}")
        say(f"  {body['whisper']}")
        status, reason, body, _ = ask(port, "POST", "/bid", {"name": "Wick", "amount": "8"})
        say(f"Wick arrives with 8 buttons.  POST /bid  -> {status} {reason}")
        say(f"  {body['whisper']}")
        say()
        _, _, sheet, _ = ask(port, "GET", "/sheet")
        w, pair = sheet["winner"], status == 200
        took = "the pair of gloves" if pair else "the glove"
        goose = " (one on each foot)." if pair else " (he will wear it on his head)."
        say(f"The sheet: {len(sheet['bids'])} bids in pencil. {w['name']} takes {took} home"
            + (goose if w["name"] == "Baron Gerald" else "."))
        say("Everyone leaves on tiptoe.")
    finally:
        close_room(server)


# --------------------------------------------------------------------------

def main(argv=None):
    p = argparse.ArgumentParser(description="A silent auction of one left glove, over HTTP on 127.0.0.1.")
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("serve", help="open the auction room")
    s.add_argument("--port", type=int, default=0, help="port (default 0: any free one)")
    s.add_argument("--seed", type=int, default=None, help="seed for whether the right glove turns up")
    for name in ("look", "gavel", "right-glove"):
        c = sub.add_parser(name)
        c.add_argument("--port", type=int, required=True)
    b = sub.add_parser("bid")
    b.add_argument("--port", type=int, required=True)
    b.add_argument("name")
    b.add_argument("amount")
    d = sub.add_parser("demo", help="a scripted, quiet evening in one terminal")
    d.add_argument("--pace", type=float, default=0.6, help="seconds between lines (calm; 0 for none)")
    d.add_argument("--seed", type=int, default=4)
    a = p.parse_args(argv)

    if a.cmd == "demo":
        demo(a.pace, a.seed)
        return 0
    if a.cmd == "serve":
        server = open_room(a.port, seed=a.seed)
        port = server.server_address[1]
        print(f"the auction room is open, quietly, at http://127.0.0.1:{port}/")
        print(f"  bid:   curl -d name=Gerald -d amount=3 http://127.0.0.1:{port}/bid")
        print(f"  or:    python3 {sys.argv[0]} bid --port {port} Gerald 3")
        print("ctrl-c to close the room (the glove will wait).")
        try:
            while server.thread.is_alive():
                server.thread.join(1)
        except KeyboardInterrupt:
            print("\n(the room is closed. everyone leaves on tiptoe.)")
        finally:
            close_room(server)
        return 0
    try:
        if a.cmd == "look":
            status, reason, body, _ = ask(a.port, "GET", "/sheet")
        elif a.cmd == "right-glove":
            status, reason, body, _ = ask(a.port, "GET", "/right-glove")
        elif a.cmd == "gavel":
            status, reason, body, _ = ask(a.port, "POST", "/gavel", {})
        else:
            status, reason, body, _ = ask(a.port, "POST", "/bid", {"name": a.name, "amount": a.amount})
    except OSError as e:
        print(f"(nobody is there: {e})", file=sys.stderr)
        return 1
    print(f"{status} {reason}")
    print(json.dumps(body, indent=1) if not isinstance(body, str) else body)
    return 0 if status < 400 else 1


if __name__ == "__main__":
    sys.exit(main())

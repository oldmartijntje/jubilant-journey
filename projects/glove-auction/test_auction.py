"""The glove auction, examined: the bid sheet on its own, then a real auction room on 127.0.0.1.

    python3 -m unittest discover -s projects/glove-auction

Every room here opens on 127.0.0.1 with an ephemeral port (0), and every test closes
what it opened (the last test checks no auction thread is left running).
"""

import http.client
import io
import os
import subprocess
import sys
import threading
import unittest
from contextlib import redirect_stdout

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import auction as ga  # noqa: E402


class TheSheet(unittest.TestCase):
    def test_bids_must_go_up(self):
        a = ga.Auction(seed=1)
        self.assertEqual(a.bid("Dusty", "2")[0], 201)
        self.assertEqual(a.bid("Flutter", "2")[0], 409)
        self.assertEqual(a.bid("Flutter", "3")[0], 201)
        self.assertEqual(a.sheet()["highest"], {"name": "Flutter", "amount": 3})

    def test_reserve_is_one_button(self):
        a = ga.Auction()
        self.assertEqual(a.bid("Dusty", "0")[0], 409)
        self.assertEqual(a.bid("Dusty", "1")[0], 201)

    def test_honk_is_too_loud(self):
        status, body = ga.Auction().bid("Baron Gerald", "HONK")
        self.assertEqual(status, 400)
        self.assertIn("shh", body["whisper"])
        self.assertEqual(ga.Auction().bid("Baron Gerald", "5!")[0], 400)

    def test_bloop_eats_the_semicolons(self):
        a = ga.Auction()
        status, body = a.bid("Bloop", ";4;;")
        self.assertEqual(status, 201)
        self.assertIn("bloop ate 3 semicolons", body["notes"][0])
        self.assertEqual(a.highest()["amount"], 4)

    def test_fish_is_not_buttons(self):
        status, body = ga.Auction().bid("Mayor Mittens", "one fish")
        self.assertEqual(status, 400)
        self.assertIn("buttons", body["whisper"])

    def test_names_and_absurd_sums(self):
        a = ga.Auction()
        self.assertEqual(a.bid("   ", "3")[0], 400)
        self.assertEqual(a.bid("Wick", "1001")[0], 400)
        a.bid("x" * 500, "3")
        self.assertEqual(len(a.highest()["name"]), ga.MAX_NAME)

    def test_the_auctioneer_only_whispers(self):
        a = ga.Auction(seed=3)
        replies = [a.bid("Baron Gerald", "HONK")[1], a.bid("Dusty", "2")[1], a.gavel()[1], a.bid("Wick", "9")[1]]
        for r in replies:
            w = r["whisper"]
            self.assertEqual(w, w.lower())
            self.assertNotIn("!", w)
            self.assertTrue(w.startswith("(") and w.endswith(")"), w)

    def test_gavel_closes_once(self):
        a = ga.Auction(seed=2)
        a.bid("Dusty", "2")
        status, body = a.gavel()
        self.assertEqual(status, 200)
        self.assertIn("dusty for 2 buttons", body["whisper"])
        self.assertEqual(a.gavel()[0], 409)
        self.assertEqual(a.bid("Wick", "50")[0], 409)

    def test_no_bids_goes_back_in_the_box(self):
        status, body = ga.Auction().gavel()
        self.assertEqual(status, 200)
        self.assertIn("lost-property box", body["whisper"])

    def test_the_right_glove_may_or_may_not_turn_up(self):
        outcomes = set()
        for seed in range(12):
            a = ga.Auction(seed)
            self.assertEqual(a.right()[0], 404)   # never before the gavel
            a.bid("Dusty", "2")
            a.gavel()
            status, body = a.right()
            outcomes.add(status)
            if status == 200:
                self.assertIn(body["where"], ga.HIDING_PLACES)
        self.assertEqual(outcomes, {200, 404})


class TheRoom(unittest.TestCase):
    def setUp(self):
        self.server = ga.open_room(0, seed=3)
        self.host, self.port = self.server.server_address[:2]

    def tearDown(self):
        ga.close_room(self.server)

    def raw(self, method, path, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            conn.request(method, path, body=body, headers=headers or {})
            res = conn.getresponse()
            return res, res.read().decode()
        finally:
            conn.close()

    def test_it_is_on_loopback_with_a_port_of_its_own(self):
        self.assertEqual(self.host, "127.0.0.1")
        self.assertNotEqual(self.port, 0)
        with self.assertRaises(ValueError):
            ga.open_room(0, host="0.0.0.0")
        with self.assertRaises(ValueError):
            ga.ask(80, "GET", "/", host="example.org")

    def test_lot_and_whisper_header(self):
        status, reason, body, headers = ga.ask(self.port, "GET", "/lot")
        self.assertEqual((status, body["lot"], body["of"]), (200, 1, 1))
        self.assertEqual(headers["X-Volume"], "whisper")

    def test_bidding_over_http(self):
        self.assertEqual(ga.ask(self.port, "POST", "/bid", {"name": "Dusty", "amount": "2"})[0], 201)
        self.assertEqual(ga.ask(self.port, "POST", "/bid", {"name": "Baron Gerald", "amount": "HONK"})[0], 400)
        self.assertEqual(ga.ask(self.port, "POST", "/bid", {"name": "Flutter", "amount": "1"})[0], 409)
        # curl -d name=... -d amount=... sends a form; it gets JSON back
        res, text = self.raw("POST", "/bid", "name=Bloop&amount=3%3B",
                             {"Content-Type": "application/x-www-form-urlencoded", "Accept": "*/*"})
        self.assertEqual(res.status, 201)
        self.assertIn("bloop ate 1 semicolon", text)
        sheet = ga.ask(self.port, "GET", "/sheet")[2]
        self.assertEqual([b["name"] for b in sheet["bids"]], ["Dusty", "Bloop"])

    def test_a_browser_form_goes_back_to_the_sheet(self):
        res, _ = self.raw("POST", "/bid", "name=Luna&amount=4",
                          {"Content-Type": "application/x-www-form-urlencoded", "Accept": "text/html"})
        self.assertEqual((res.status, res.getheader("Location")), (303, "/"))
        res, page = self.raw("GET", "/")
        self.assertIn("<td>Luna</td><td>4</td>", page)

    def test_the_page_is_quiet_and_still(self):
        ga.ask(self.port, "POST", "/bid", {"name": "<b>Baron</b>", "amount": "2"})
        res, page = self.raw("GET", "/")
        self.assertEqual(res.status, 200)
        self.assertIn("text/html", res.getheader("Content-Type"))
        low = page.lower()
        for loud in ("<audio", "<video", "audiocontext", "<script", "@keyframes", "http-equiv=\"refresh\"", "autoplay"):
            self.assertNotIn(loud, low)
        self.assertIn("animation: none", page)
        self.assertIn("&lt;b&gt;Baron&lt;/b&gt;", page)
        self.assertNotIn("<b>Baron</b>", page)

    def test_the_right_glove_is_404_until_it_is_not(self):
        status, reason, body, _ = ga.ask(self.port, "GET", "/right-glove")
        self.assertEqual((status, reason), (404, "Not Found"))
        ga.ask(self.port, "POST", "/bid", {"name": "Dusty", "amount": "2"})
        self.assertEqual(ga.ask(self.port, "POST", "/gavel", {})[0], 200)
        self.assertEqual(ga.ask(self.port, "GET", "/right-glove")[0], 200)  # seed 3: it turns up
        self.assertEqual(ga.ask(self.port, "POST", "/bid", {"name": "Wick", "amount": "8"})[0], 409)

    def test_nonsense_is_shown_out_politely(self):
        self.assertEqual(self.raw("GET", "/cloakroom")[0].status, 404)
        self.assertEqual(self.raw("DELETE", "/sheet")[0].status, 405)
        res, _ = self.raw("POST", "/bid", "{not json", {"Content-Type": "application/json"})
        self.assertEqual(res.status, 400)
        res, _ = self.raw("POST", "/bid", "[1, 2]", {"Content-Type": "application/json"})
        self.assertEqual(res.status, 400)
        res, _ = self.raw("POST", "/bid", "x" * (ga.MAX_BODY + 1), {"Content-Type": "application/json"})
        self.assertEqual(res.status, 413)
        self.assertEqual(self.raw("HEAD", "/")[0].status, 200)

    def test_many_bidders_at_once(self):
        results = []
        def bidder(i):
            results.append(ga.ask(self.port, "POST", "/bid", {"name": f"moth {i}", "amount": str(i + 1)})[0])
        threads = [threading.Thread(target=bidder, args=(i,)) for i in range(12)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        amounts = [b["amount"] for b in ga.ask(self.port, "GET", "/sheet")[2]["bids"]]
        self.assertEqual(amounts, sorted(amounts))
        self.assertEqual(len(set(amounts)), len(amounts))
        self.assertEqual(results.count(201), len(amounts))


class TheEvening(unittest.TestCase):
    def test_the_demo(self):
        buf = io.StringIO()
        with redirect_stdout(buf):
            ga.demo(pace=0, seed=4)
        text = buf.getvalue()
        for line in ("400 Bad Request", "bloop ate 1 semicolon", "409 Conflict",
                     "GET /right-glove  -> 404 Not Found", "sold, very quietly, to baron gerald for 7 buttons",
                     "Everyone leaves on tiptoe."):
            self.assertIn(line, text)
        self.assertNotIn("\x1b", text)   # no colours, no motion
        self.assertNotIn("\a", text)     # no bell

    def test_the_command_line(self):
        out = subprocess.run([sys.executable, os.path.join(HERE, "auction.py"), "demo", "--pace", "0", "--seed", "2"],
                             capture_output=True, text=True, timeout=20)
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertIn("takes the glove home", out.stdout)   # seed 2: the right glove stays lost

    def test_zz_no_auction_left_running(self):
        self.assertFalse([t for t in threading.enumerate() if t.name == "glove-auction"])


if __name__ == "__main__":
    unittest.main()

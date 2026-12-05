import io
import json
import os
import unittest
import urllib.error
from contextlib import redirect_stdout
from unittest import mock

import desk

HERE = os.path.dirname(os.path.abspath(__file__))


def fixture(name):
    return os.path.join(HERE, "fixtures", name)


def load(name):
    with open(fixture(name)) as f:
        return json.load(f)


class FakeResp:
    def __init__(self, data):
        self.data = json.dumps(data).encode()

    def read(self):
        return self.data

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class TestParsing(unittest.TestCase):
    def test_parse_form_body(self):
        form = desk.parse_form_body(load("gerald.json")["issue"]["body"])
        self.assertEqual(form["Which resident?"], "Gerald the goose")
        self.assertEqual(form["Severity"], "HONK")
        self.assertIn("soup", form["Your complaint"])
        self.assertTrue(desk.kale_declared(form["Kale declaration"]))

    def test_no_response_and_crlf(self):
        form = desk.parse_form_body("### Which resident?\r\n\r\nDusty\r\n\r\n### Your complaint\r\n\r\n_No response_")
        self.assertEqual(form, {"Which resident?": "Dusty", "Your complaint": ""})

    def test_kale_unticked(self):
        self.assertFalse(desk.kale_declared("- [ ] I have not offered Bloop any kale"))


class TestReplies(unittest.TestCase):
    def test_every_resident_replies(self):
        for key, r in desk.RESIDENTS.items():
            for sev in ("mild tut", "strongly worded", "formal grievance", "HONK"):
                body = (f"### Which resident?\n\n{r['name'][0].upper() + r['name'][1:] if key != 'ghost' else 'the Polite Ghost'}"
                        f"\n\n### Your complaint\n\nsoup kale semicolon lamp noise honk\n\n### Severity\n\n{sev}")
                got, text = desk.build_reply({"number": 5, "body": body})
                self.assertEqual(got, key)
                self.assertIn(r["severity"][desk.severity_key(sev)], text)
                self.assertIn("CMP-0005-", text)

    def test_form_options_all_map(self):
        with open(os.path.join(HERE, "..", "..", ".github", "ISSUE_TEMPLATE", "complaint.yml")) as f:
            yml = f.read()
        for r in desk.RESIDENTS.values():
            self.assertIn(f"- {r['name']}", yml)
            self.assertIsNotNone(desk.resident_key(r["name"]))

    def test_deterministic(self):
        issue = load("gerald.json")["issue"]
        self.assertEqual(desk.build_reply(issue), desk.build_reply(issue))

    def test_unknown_resident_goes_to_ghost(self):
        key, text = desk.build_reply({"number": 1, "body": "### Which resident?\n\nThe Kraken"})
        self.assertEqual(key, "ghost")
        self.assertIn("unclaimed post", text)

    def test_mentions_neutralised(self):
        _, text = desk.build_reply(load("bloop.json")["issue"])
        self.assertIn("@​someone", text)
        self.assertNotRegex(text, r"@(?!​)")

    def test_excerpt_truncated(self):
        ex = desk.make_excerpt("x" * 500 + "\n\n@admin")
        self.assertLessEqual(len(ex), 140)
        self.assertTrue(ex.endswith("…"))
        _, text = desk.build_reply({"number": 2, "body": "### Your complaint\n\n" + "blah " * 400})
        self.assertNotIn("blah " * 40, text)

    def test_excerpt_single_line(self):
        self.assertEqual(desk.make_excerpt("a\n\n> b\r\nc"), "a > b c")


class TestEligibility(unittest.TestCase):
    def test_ignores_non_complaint(self):
        self.assertFalse(desk.should_reply(load("not_complaint.json"))[0])

    def test_ignores_non_opened(self):
        self.assertFalse(desk.should_reply(load("edited.json"))[0])

    def test_accepts_complaint(self):
        self.assertTrue(desk.should_reply(load("gerald.json"))[0])

    def test_accepts_capital_c_complaint(self):
        # The human's real label is "Complaint". The desk must still open.
        event = load("gerald.json")
        event["issue"]["labels"] = [{"name": "Complaint"}]
        self.assertTrue(desk.should_reply(event)[0])


class TestDryRun(unittest.TestCase):
    def test_dry_run_no_network(self):
        out = io.StringIO()
        with mock.patch("urllib.request.urlopen", side_effect=AssertionError("network!")), redirect_stdout(out):
            self.assertEqual(desk.main(["--dry-run", fixture("gerald.json")]), 0)
        self.assertIn("resident: gerald", out.getvalue())
        self.assertIn("HONK", out.getvalue())

    def test_dry_run_non_complaint(self):
        out = io.StringIO()
        with redirect_stdout(out):
            desk.main(["--dry-run", fixture("not_complaint.json")])
        self.assertIn("no reply", out.getvalue())


class TestNetwork(unittest.TestCase):
    def env(self, name):
        return {"GITHUB_EVENT_PATH": fixture(name), "GITHUB_TOKEN": "t0ken",
                "GITHUB_REPOSITORY": "example/claude-sandbox"}

    def test_posts_comment_and_label(self):
        calls = []

        def fake(req, timeout=None):
            calls.append((req.get_method(), req.full_url, req.data))
            return FakeResp([] if req.get_method() == "GET" else {})

        with mock.patch.dict(os.environ, self.env("gerald.json")), \
                mock.patch("urllib.request.urlopen", side_effect=fake), redirect_stdout(io.StringIO()):
            self.assertEqual(desk.main([]), 0)
        methods = [(m, u.split("/repos/")[1]) for m, u, _ in calls]
        self.assertEqual(methods[0], ("GET", "example/claude-sandbox/issues/7/comments?per_page=100"))
        self.assertEqual(methods[1], ("POST", "example/claude-sandbox/issues/7/comments"))
        self.assertEqual(methods[2], ("POST", "example/claude-sandbox/issues/7/labels"))
        self.assertEqual(json.loads(calls[2][2]), {"labels": ["resident: gerald"]})

    def test_never_replies_twice(self):
        calls = []

        def fake(req, timeout=None):
            calls.append(req.get_method())
            return FakeResp([{"user": {"login": "github-actions[bot]"}}])

        with mock.patch.dict(os.environ, self.env("gerald.json")), \
                mock.patch("urllib.request.urlopen", side_effect=fake), redirect_stdout(io.StringIO()):
            desk.main([])
        self.assertEqual(calls, ["GET"])

    def test_label_errors_ignored(self):
        def fake(req, timeout=None):
            if req.full_url.endswith("/labels"):
                raise urllib.error.HTTPError(req.full_url, 422, "nope", {}, None)
            return FakeResp([])

        with mock.patch.dict(os.environ, self.env("gerald.json")), \
                mock.patch("urllib.request.urlopen", side_effect=fake), \
                redirect_stdout(io.StringIO()), mock.patch("sys.stderr", io.StringIO()):
            self.assertEqual(desk.main([]), 0)

    def test_non_complaint_makes_no_calls(self):
        with mock.patch.dict(os.environ, self.env("not_complaint.json")), \
                mock.patch("urllib.request.urlopen", side_effect=AssertionError("network!")), \
                redirect_stdout(io.StringIO()):
            self.assertEqual(desk.main([]), 0)

    def test_bad_repo_rejected(self):
        with self.assertRaises(ValueError):
            desk.GitHub("evil/../x; rm -rf", "t")


if __name__ == "__main__":
    unittest.main()

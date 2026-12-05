#!/usr/bin/env python3
"""The Residents' Complaints Desk.

Reads a GitHub `issues` event, works out which museum resident a complaint was
addressed to, and replies in that resident's voice. Standard library only.

    python3 desk.py                     # in Actions: reads $GITHUB_EVENT_PATH, posts the reply
    python3 desk.py --dry-run EVENT.json  # prints the reply, touches no network

SECURITY: issue titles and bodies are written by strangers. They are treated as
data only: never passed to a shell, never evaluated, and only a short,
mention-neutralised excerpt of the body is ever quoted back.
"""

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
import zlib

COMPLAINT_LABEL = "complaint"
BOT_LOGIN = "github-actions[bot]"
EXCERPT_LIMIT = 140
ZWSP = "​"

H_RESIDENT = "Which resident?"
H_COMPLAINT = "Your complaint"
H_SEVERITY = "Severity"
H_KALE = "Kale declaration"

SEVERITIES = {
    "mild tut": "mild",
    "strongly worded": "strong",
    "formal grievance": "formal",
    "honk": "honk",
}

KEYWORDS = ("soup", "kale", "semicolon", "lamp", "noise", "honk")

# Generic reactions to keywords, used when a resident has no opinion of their own.
KEYWORD_FALLBACK = {
    "soup": "I note the word 'soup'. Soup matters are forwarded to Marjorie, who will deny everything.",
    "kale": "Kale has been mentioned. Somewhere in the basement, Bloop has sat bolt upright.",
    "semicolon": "Semicolon disputes are referred to Bloop's Census, which is still counting.",
    "lamp": "Lamp-related incidents are, statistically, the moths' fault.",
    "noise": "Regarding the noise: the museum is not quiet, and never promised to be.",
    "honk": "Your use of the word 'honk' has been reported to Gerald, who is delighted.",
}

RESIDENTS = {
    "gerald": {
        "match": "gerald the goose",
        "name": "Gerald the goose",
        "signature": "HONK,\nGerald\nGoose, Head of Security (self-appointed)",
        "openers": [
            "HONK. I have read your complaint. I read it standing on your coat.",
            "Gerald here. I have reviewed your grievance and I have chosen violence (paperwork).",
            "Your complaint has been received, inspected, and gently pecked.",
        ],
        "severity": {
            "mild": "A mild tut? I tut at breakfast. Try harder.",
            "strong": "Strongly worded. I respect that. I am also strongly worded. HONK.",
            "formal": "A formal grievance. I have put on my formal neck. It is the same neck.",
            "honk": "HONK severity. Finally, someone who speaks the language. HONK HONK.",
        },
        "keywords": {
            "honk": "You said honk. I said honk. We are now legally bonded.",
            "lamp": "I do not go near the lamps. The lamps belong to the moths. The moths fear me.",
            "soup": "There is no goose in the soup. Please stop asking. There never was.",
        },
        "closers": [
            "I will now stand in the doorway until this is resolved.",
            "Case closed. Case opened again. Case honked.",
            "Please collect your hat from the pond.",
        ],
    },
    "bloop": {
        "match": "bloop the gremlin",
        "name": "Bloop the gremlin",
        "signature": "blorp,\nBloop\nGremlin, Semicolon Census enumerator",
        "openers": [
            "bloop got ur complaint. bloop ate the envelope. complaint still legible. mostly.",
            "hello complaint person. bloop is under the desk. bloop is always under the desk.",
            "bloop has read this 4 times. bloop does not understand. bloop is however sorry.",
        ],
        "severity": {
            "mild": "a tut. bloop has been tutted at before. bloop survived.",
            "strong": "strong words!! bloop hiding in the semicolon drawer now",
            "formal": "formal grievance?? bloop put on tiny tie. tie is a shoelace.",
            "honk": "HONK severity. bloop thought gerald wrote this. bloop is shaking.",
        },
        "keywords": {
            "kale": "you said KALE. bloop has bitten the desk. desk has been informed of your rights.",
            "semicolon": "semicolons are bloop's. bloop counted them. bloop will count them again;",
            "soup": "bloop did not put the semicolons in the soup. (bloop put the semicolons in the soup.)",
            "noise": "the noise was bloop. bloop was counting out loud.",
        },
        "closers": [
            "bloop will now go back to counting. one; two; three;",
            "pls do not give bloop kale. that is all bloop asks.",
            "bloop sends a crumb as apology. crumb is from a biscuit. probably.",
        ],
    },
    "mittens": {
        "match": "mayor mittens",
        "name": "Mayor Mittens",
        "signature": "Yours in civic duty and naps,\nMayor Mittens\nMayor (re-elected, unopposed, by a show of paws)",
        "openers": [
            "Citizen. Your complaint has reached my desk, where I was asleep on it.",
            "The Office of the Mayor acknowledges your grievance with a slow blink.",
            "I have convened an emergency session of the council (me, on a cushion).",
        ],
        "severity": {
            "mild": "A mild tut has been entered into the minutes, which I then knocked off the table.",
            "strong": "Strong words. The council is impressed and has turned to face the wall.",
            "formal": "A formal grievance requires a formal response. I have washed one paw.",
            "honk": "HONK? This is a goose matter. The Mayor does not negotiate with geese.",
        },
        "keywords": {
            "noise": "Noise after hours is forbidden by Ordinance 9, except purring, which is music.",
            "lamp": "The lamps are warm. The Mayor sits near the lamps. This is policy.",
            "kale": "The Mayor's position on kale is the same as on baths: no.",
        },
        "closers": [
            "This matter will be addressed after my 3 o'clock nap, and my 4 o'clock nap.",
            "Motion carried. Motion then batted under the sofa.",
            "Please accept this commemorative hairball as a token of goodwill.",
        ],
    },
    "marjorie": {
        "match": "marjorie at the café",
        "name": "Marjorie at the café",
        "signature": "Mind how you go, love,\nMarjorie\nThe Museum Café (cash only, card machine 'resting')",
        "openers": [
            "Oh, love. Sit down. I'll put the kettle on and we'll sort this out.",
            "Marjorie here, from the café. I've read your note with my good glasses.",
            "Right then, petal. Let's have a look at what's upset you.",
        ],
        "severity": {
            "mild": "Just a tut? You're very kind. Have a biscuit, the plain ones.",
            "strong": "Strong words, love. I've heard worse from the coffee machine.",
            "formal": "A formal grievance. Ooh. I'll write it in the big book next to the lost umbrellas.",
            "honk": "HONK severity? That'll be Gerald again. I'll put a tea towel over him.",
        },
        "keywords": {
            "soup": "The soup is soup of the day. Which day, I couldn't tell you, love.",
            "kale": "We don't do kale. Bloop saw it once and we had to close for the afternoon.",
            "noise": "The noise is the milk frother. It's been like that since the war (the semicolon war).",
        },
        "closers": [
            "There's a scone with your name on it. Not literally, Bloop licked the icing pen.",
            "Pop back tomorrow, I'll have heard about it from everyone by then.",
            "Tea's on the house. The house is unhappy about it.",
        ],
    },
    "quireworth": {
        "match": "mrs quireworth the librarian",
        "name": "Mrs Quireworth the librarian",
        "signature": "Shhh,\nMrs E. Quireworth\nKeeper of the Reading Room, Fines Department",
        "openers": [
            "Shhh. I have received your complaint. Kindly lower your voice, even in writing.",
            "Your grievance has been catalogued under 'G', between 'Geese' and 'Gremlins'.",
            "I have read your complaint, twice, and corrected the spelling in pencil.",
        ],
        "severity": {
            "mild": "A mild tut is the only acceptable volume in this building. Thank you.",
            "strong": "Strongly worded. Please note that strong words are due back in fourteen days.",
            "formal": "A formal grievance. Excellent. Please complete forms B, B-2 and the other B.",
            "honk": "HONK severity is far too loud for the Reading Room. A fine has been issued.",
        },
        "keywords": {
            "noise": "Noise. Yes. I am aware. I have been aware since 1987.",
            "semicolon": "A semicolon is a perfectly respectable mark; it simply needs a firm hand.",
            "honk": "Honking in the stacks is a fineable offence. Gerald owes us eleven pounds.",
        },
        "closers": [
            "Your complaint is now overdue. Please return it at your earliest convenience.",
            "This correspondence may not be removed from the library.",
            "Shhh.",
        ],
    },
    "ghost": {
        "match": "the polite ghost",
        "name": "the Polite Ghost",
        "signature": "With the utmost apologies (and a faint chill),\nThe Polite Ghost\nResident since before the foundations, Corridor B",
        "openers": [
            "Oh dear. Oh, I am so terribly sorry. I do hope I didn't startle you by replying.",
            "Good evening. I have read your complaint and I am mortified, in the old sense.",
            "Please forgive the cold draught; that is merely me, being sorry at you.",
        ],
        "severity": {
            "mild": "A mild tut. I shall think about it for the next two hundred years.",
            "strong": "Strongly worded. Quite right. I shall rattle my chains more quietly.",
            "formal": "A formal grievance. I shall drift through the appropriate wall at once.",
            "honk": "HONK severity. Goodness. Even the dead heard that one.",
        },
        "keywords": {
            "noise": "If the noise was a low moaning at 3am, that was me practising an apology.",
            "lamp": "I may have flickered the lamps. It is the only way I can say hello.",
            "soup": "I cannot eat soup, but I hover over it fondly. I hope that is permitted.",
        },
        "closers": [
            "I shall leave now, through the ceiling, if that's all right.",
            "Do let me know if I can be of any further assistance, or less haunting.",
            "Sorry. Sorry again. One more for luck: sorry.",
        ],
    },
    "dusty": {
        "match": "dusty",
        "name": "Dusty",
        "signature": "Dustily,\nDusty\nMoth, Archivist of Small Fluff",
        "openers": [
            "Dusty here! Moth! I read your complaint by the light of a very good lamp.",
            "Hello! I am a moth and I have received your complaint. I have also received some fluff.",
            "Your complaint arrived and I flew at it, which is how moths say 'thank you'.",
        ],
        "severity": {
            "mild": "A mild tut! I shall dust it and file it in the cosy drawer.",
            "strong": "Strong words! I am small and powdery and I felt every one.",
            "formal": "A formal grievance! I've put on my formal wings. They're the same wings, but brushed.",
            "honk": "HONK severity?! I hid behind a lampshade for a bit. I'm better now.",
        },
        "keywords": {
            "lamp": "About the lamp: I wasn't bonking it, I was admiring it at speed.",
            "noise": "The noise may have been my wings. They go 'fff'. I'm working on it.",
        },
        "closers": [
            "I'll keep an antenna on it!",
            "Off to sit near something bright and think about what I've done.",
            "Thank you for your patience, and your porch light.",
        ],
    },
    "flutter": {
        "match": "flutter",
        "name": "Flutter",
        "signature": "Flappily (and only slightly concussed),\nFlutter\nMoth, Builder of Tea Trolleys and Census Machines",
        "openers": [
            "Flutter here! I read your complaint so fast I bonked into the monitor. Twice.",
            "Hi!! It's Flutter! I'm so sorry! *bonk* That was a lamp. Sorry to the lamp too.",
            "Complaint received! I am flapping at it enthusiastically, which is how I process feelings.",
        ],
        "severity": {
            "mild": "Only a mild tut? Phew! I've had worse from the tea trolley's healthcheck.",
            "strong": "Strongly worded! Ow! Right in the antennae!",
            "formal": "A formal grievance! I've written a unit test for my apology. It passes. Mostly.",
            "honk": "HONK severity. Gerald has seen this. Gerald is looking at me. Please send help.",
        },
        "keywords": {
            "lamp": "In my defence, the lamp was very bright and I was very interested in it.",
            "semicolon": "I helped Bloop count them all, so if one is missing, it's probably stuck to my wing;",
            "noise": "The noise was the tea trolley. Or me. Bonking into the tea trolley.",
            "soup": "I fell in the soup once. Marjorie still calls it 'moth broth'. It's not on the menu. Anymore.",
        },
        "closers": [
            "I'll fix it right away! *bonk* ...right after this lamp.",
            "Thank you for flying with Flutter! (Please don't, I'm terrible at landings.)",
            "Filed, committed, and very nearly pushed. (Not pushed. Wick does the pushing.)",
        ],
    },
    "bartholomew": {
        "match": "sir bartholomew wigglesworth iii",
        "name": "Sir Bartholomew Wigglesworth III",
        "signature": ("I remain, Sir, Madam, or Other, your most obedient servant,\n"
                      "Sir Bartholomew Wigglesworth III, Bt.\nMoth, Knight of the Order of the Lampshade"),
        "openers": [
            "Good heavens. A complaint. Delivered to me. At this hour. Most irregular. Do go on.",
            "Sir Bartholomew Wigglesworth the Third presents his compliments and acknowledges your grievance.",
            "I have perused your communiqué over a thimble of nectar, and I am quite beside myself.",
        ],
        "severity": {
            "mild": "A mild tut. How refreshingly restrained. One's grandfather tutted once, in 1911.",
            "strong": "Strongly worded! I have not been so addressed since the Great Lampshade Affair.",
            "formal": "A formal grievance. Splendid. I shall convene a tribunal of three moths and a doily.",
            "honk": "HONK severity? I shall not dignify the goose with a response. (HONK.) Pardon me.",
        },
        "keywords": {
            "lamp": "One does not 'bonk' into a lamp, madam. One pays it one's respects, vigorously.",
            "kale": "Kale is the food of peasants and gremlins, and I say that with love for neither.",
            "semicolon": "The semicolon is the most aristocratic of punctuation; I shall hear no slander of it.",
        },
        "closers": [
            "The matter shall be raised at the next meeting of the Lamp Society.",
            "I bid you good day. I said good day.",
            "Wigglesworths have resolved worse with less. Usually by fluttering off.",
        ],
    },
}

FALLBACK_RESIDENT = "ghost"


# --------------------------------------------------------------------------- parsing

def parse_form_body(body):
    """Parse a GitHub issue-form body into {heading: value}.

    GitHub renders forms as '### Heading\\n\\nvalue\\n\\n### Next...'. Empty
    answers become '_No response_', which we turn into ''.
    """
    sections = {}
    current = None
    lines = []
    for line in (body or "").replace("\r\n", "\n").split("\n"):
        if line.startswith("### "):
            if current is not None:
                sections[current] = _clean_value(lines)
            current = line[4:].strip()
            lines = []
        elif current is not None:
            lines.append(line)
    if current is not None:
        sections[current] = _clean_value(lines)
    return sections


def _clean_value(lines):
    value = "\n".join(lines).strip()
    return "" if value == "_No response_" else value


def kale_declared(value):
    """True if the 'I have not offered Bloop any kale' box was ticked."""
    return bool(re.search(r"-\s*\[[xX]\]", value or ""))


def resident_key(value):
    v = (value or "").strip().lower()
    for key, r in RESIDENTS.items():
        if v == r["match"]:
            return key
    for key, r in RESIDENTS.items():  # lenient: "Gerald", "sir bartholomew", ...
        first = r["match"].replace("the ", "").replace("mrs ", "").replace("sir ", "").split()[0]
        if first in v:
            return key
    return None


def severity_key(value):
    return SEVERITIES.get((value or "").strip().lower(), "mild")


def find_keywords(text):
    low = (text or "").lower()
    return [k for k in KEYWORDS if k in low]


# --------------------------------------------------------------------------- safety

def neutralise_mentions(text):
    """Put a zero-width space after every '@' so nobody gets pinged."""
    return (text or "").replace("@", "@" + ZWSP)


def make_excerpt(text, limit=EXCERPT_LIMIT):
    """A short, single-line, mention-free excerpt of untrusted text."""
    flat = re.sub(r"[\x00-\x1f\x7f]+", " ", text or "")
    flat = re.sub(r"\s+", " ", flat).strip()
    flat = neutralise_mentions(flat)
    if len(flat) > limit:
        flat = flat[: limit - 1].rstrip() + "…"
    return flat


# --------------------------------------------------------------------------- composing

def _pick(options, number, salt):
    return options[(number * 7 + salt) % len(options)]


def reference_number(number, key):
    crc = zlib.crc32(f"{number}:{key}".encode()) % 10000
    return f"CMP-{number:04d}-{key[:3].upper()}-{crc:04d}"


def build_reply(issue):
    """Build the reply markdown for an issue dict. Returns (resident_key, text)."""
    number = int(issue.get("number") or 0)
    form = parse_form_body(issue.get("body") or "")
    key = resident_key(form.get(H_RESIDENT))
    misaddressed = key is None
    if misaddressed:
        key = FALLBACK_RESIDENT
    r = RESIDENTS[key]
    complaint = form.get(H_COMPLAINT, "")
    sev = severity_key(form.get(H_SEVERITY))
    kale_ok = kale_declared(form.get(H_KALE, ""))

    parts = []
    if misaddressed:
        parts.append("_Your complaint was not addressed to any resident we could find, "
                     "so it has been handed to the Polite Ghost, who handles the unclaimed post._")
    parts.append(_pick(r["openers"], number, 0))

    excerpt = make_excerpt(complaint)
    if excerpt:
        parts.append(f"> {excerpt}")

    parts.append(r["severity"][sev])

    kws = find_keywords(complaint)
    if kws:
        # at most two keyword reactions, rotated by issue number
        start = number % len(kws)
        chosen = (kws[start:] + kws[:start])[:2]
        for kw in chosen:
            parts.append(r["keywords"].get(kw, KEYWORD_FALLBACK[kw]))

    if not kale_ok:
        if key == "bloop":
            parts.append("bloop notices u did not tick the kale box. bloop is watching u. bloop is always watching.")
        else:
            parts.append("P.S. You did not declare that you have not offered Bloop any kale. "
                         "Bloop has been informed and is reviewing your file.")

    parts.append(_pick(r["closers"], number, 1))
    parts.append(r["signature"].replace("\n", "  \n"))
    parts.append(f"<sub>Complaint reference: `{reference_number(number, key)}` "
                 f"· The Residents' Complaints Desk, The Sandbox Museum of Questionable Software</sub>")
    return key, "\n\n".join(parts)


# --------------------------------------------------------------------------- eligibility

def should_reply(event):
    """Return (ok, reason) based on the event payload alone (no network)."""
    if event.get("action") != "opened":
        return False, f"action is {event.get('action')!r}, not 'opened'"
    issue = event.get("issue")
    if not isinstance(issue, dict):
        return False, "no issue in event"
    if issue.get("pull_request"):
        return False, "this is a pull request"
    labels = [l.get("name") if isinstance(l, dict) else l for l in issue.get("labels") or []]
    # The human made the label as "Complaint" (capital C). GitHub treats label
    # names case-insensitively, so the desk does too.
    if COMPLAINT_LABEL not in [str(n).casefold() for n in labels if n]:
        return False, "issue has no 'complaint' label"
    if not isinstance(issue.get("number"), int):
        return False, "issue number missing"
    return True, "ok"


# --------------------------------------------------------------------------- network

class GitHub:
    def __init__(self, repo, token, api_url="https://api.github.com"):
        if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo or ""):
            raise ValueError(f"suspicious repository name: {repo!r}")
        self.repo = repo
        self.token = token
        self.api_url = api_url.rstrip("/")

    def request(self, method, path, data=None):
        body = None if data is None else json.dumps(data).encode()
        req = urllib.request.Request(
            f"{self.api_url}/repos/{self.repo}{path}",
            data=body,
            method=method,
            headers={
                "Authorization": f"Bearer {self.token}",
                "Accept": "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
                "User-Agent": "residents-complaints-desk",
                "Content-Type": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read()
        return json.loads(raw) if raw else None

    def already_replied(self, number):
        comments = self.request("GET", f"/issues/{number}/comments?per_page=100") or []
        return any((c.get("user") or {}).get("login") == BOT_LOGIN for c in comments)

    def comment(self, number, text):
        return self.request("POST", f"/issues/{number}/comments", {"body": text})

    def label(self, number, name):
        try:
            self.request("POST", f"/issues/{number}/labels", {"labels": [name]})
            return True
        except urllib.error.HTTPError as e:
            if e.code in (404, 422):
                print(f"could not add label {name!r} (HTTP {e.code}); carrying on", file=sys.stderr)
                return False
            raise


def resident_label(key):
    return f"resident: {key}"


# --------------------------------------------------------------------------- main

def load_event(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def main(argv=None):
    ap = argparse.ArgumentParser(description="The Residents' Complaints Desk")
    ap.add_argument("--dry-run", metavar="EVENT.json",
                    help="print the reply for this event file; no network")
    args = ap.parse_args(argv)

    if args.dry_run:
        event = load_event(args.dry_run)
        ok, reason = should_reply(event)
        if not ok:
            print(f"[dry run] no reply: {reason}")
            return 0
        key, text = build_reply(event["issue"])
        print(f"[dry run] would add label: {resident_label(key)}")
        print(text)
        return 0

    path = os.environ.get("GITHUB_EVENT_PATH")
    token = os.environ.get("GITHUB_TOKEN")
    if not path or not token:
        print("GITHUB_EVENT_PATH and GITHUB_TOKEN are required (or use --dry-run EVENT.json)",
              file=sys.stderr)
        return 2
    event = load_event(path)
    ok, reason = should_reply(event)
    if not ok:
        print(f"no reply: {reason}")
        return 0

    issue = event["issue"]
    number = issue["number"]
    repo = os.environ.get("GITHUB_REPOSITORY") or (event.get("repository") or {}).get("full_name")
    gh = GitHub(repo, token, os.environ.get("GITHUB_API_URL", "https://api.github.com"))

    if gh.already_replied(number):
        print(f"issue #{number} already has a reply from {BOT_LOGIN}; staying quiet")
        return 0

    key, text = build_reply(issue)
    gh.comment(number, text)
    print(f"replied to complaint #{number} as {RESIDENTS[key]['name']}")
    gh.label(number, resident_label(key))
    return 0


if __name__ == "__main__":
    sys.exit(main())

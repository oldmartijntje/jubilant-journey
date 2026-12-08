"""exchange.py -- the brains of the Museum Switchboard.

Everything here is plain Python with no curses in it: the residents, their
call scripts and scandals, the call queue, the scoring, the screen layout and
the hit-testing. switchboard.py does the drawing. The tests in
test_exchange.py poke at this file without a terminal in sight.

Time is always passed in from outside (seconds since the shift began), so the
tests can run a whole evening shift in a few microseconds.
"""

import random
from dataclasses import dataclass, field

# --------------------------------------------------------------------------
# Constants of the exchange
# --------------------------------------------------------------------------

SHIFT_LENGTH = 180.0     # real seconds in one shift (18:00 to midnight)
PATIENCE = 24.0          # seconds a caller will ring before hanging up in a huff
URGENT_AT = 0.6          # fraction of patience after which the lamp flashes
ANSWERED_DRAIN = 0.5     # an answered caller loses patience at half speed
HOLD_TIME = 12.0         # seconds of hold music
CLEAR_GRACE = 8.0        # seconds to pull a finished cord before it auto-clears
LINE_GAP = 1.9           # seconds between lines of conversation
MAX_PENDING = 4          # most calls ringing (or on hold) at once
NIGHT_CONFIRM = 3.0      # seconds in which a second NIGHT SERVICE press counts

PTS_CONNECT = 10
PTS_SPEED_MAX = 10
PTS_WRONG = -8
PTS_ABANDON = -6
PTS_CUT = -5
PTS_PROMPT_CLEAR = 3
PTS_LAZY_CLEAR = -2
PTS_UNANSWERED = -2

# Call states
RINGING = "ringing"      # lamp lit, waiting for the operator (may be answered)
HOLD = "hold"            # listening to hold music
CONNECTED = "connected"  # cord in, the right party, conversation playing
SCANDAL = "scandal"      # cord in, the WRONG party, gossip playing
CLEARED = "cleared"      # conversation over, cord waiting to be pulled
DONE = "done"            # finished, one way or another

CORD_STATES = (CONNECTED, SCANDAL, CLEARED)
PENDING_STATES = (RINGING, HOLD)

# --------------------------------------------------------------------------
# The residents (one jack each)
# --------------------------------------------------------------------------


@dataclass(frozen=True)
class Resident:
    key: str
    label: str      # jack label, for wide boards
    short: str      # jack label, for narrow boards (max 6 characters)
    name: str       # how one refers to them in a sentence
    speaker: str    # name in the earpiece transcript
    colour: str     # colour of their speech in the earpiece


RESIDENTS = (
    Resident("gerald", "GERALD", "GERALD", "Gerald", "Gerald", "yellow"),
    Resident("bloop", "BLOOP", "BLOOP", "Bloop", "Bloop", "green"),
    Resident("mayor", "MAYOR", "MAYOR", "Mayor Mittens", "Mayor", "white"),
    Resident("cafe", "CAFE", "CAFE", "the Cafe", "Marjorie", "red"),
    Resident("dusty", "DUSTY", "DUSTY", "Dusty", "Dusty", "yellow"),
    Resident("flutter", "FLUTTER", "FLUTTR", "Flutter", "Flutter", "magenta"),
    Resident("library", "MRS Q", "MRS Q", "Mrs Quireworth", "Mrs Q", "blue"),  # the librarian: callers ask for her, so her jack says her name
    Resident("ghost", "GHOST", "GHOST", "the Polite Ghost", "Ghost", "cyan"),
    Resident("chamb", "LORD CH", "LORD C", "the Lord Chamberlain", "Chamberlain", "magenta"),
    Resident("tram", "TRAM 0", "TRAM 0", "Tram No. 0", "Conductor", "cyan"),
)
BY_KEY = {r.key: r for r in RESIDENTS}
JACK_KEYS = tuple(r.key for r in RESIDENTS)

# --------------------------------------------------------------------------
# Call scripts: who rings, whom they want, and what they say
# --------------------------------------------------------------------------


@dataclass(frozen=True)
class Script:
    caller: str
    wants: str
    request: str
    lines: tuple  # ((speaker_key, text), ...)


SCRIPTS = (
    Script("gerald", "cafe", "HONK. Cafe. HONK honk.", (
        ("cafe", "Cafe, Marjorie speaking. Soup of the day is leek."),
        ("gerald", "HONK."),
        ("cafe", "One bread roll, no soup, to the pond. Again."),
        ("gerald", "honk. (gratefully)"),
    )),
    Script("bloop", "cafe", "hullo operator. cafe please. i am peckish ;)", (
        ("bloop", "do you have any semicolons"),
        ("cafe", "We have kale, love."),
        ("bloop", "NEVER KALE."),
        ("cafe", "I'll see what's in the tea-towel drawer."),
    )),
    Script("mayor", "chamb", "This is the Mayor. Get me the Lord Chamberlain. Mrrp.", (
        ("mayor", "I wish to ban soup."),
        ("chamb", "Again, Your Worship?"),
        ("mayor", "Retroactively."),
        ("chamb", "I shall draft a decree and fetch the paw-ink."),
    )),
    Script("cafe", "mayor", "Marjorie here, love. The Mayor, please. It's about soup.", (
        ("cafe", "Your Worship, the minestrone is getting lonely."),
        ("mayor", "Soup is banned."),
        ("cafe", "You had a bowl yesterday when I looked away."),
        ("mayor", "No comment. *tail flick*"),
    )),
    Script("flutter", "dusty", "Ow. Bonked a lamp. Dusty, please!", (
        ("flutter", "Dusty! I found the most beautiful lamp."),
        ("dusty", "Did you bonk into it?"),
        ("flutter", "Only eleven times."),
        ("dusty", "Personal best!"),
    )),
    Script("dusty", "library", "Dusty here. Mrs Q, please. About a book.", (
        ("library", "Shhh."),
        ("dusty", "(whispering) I may have nibbled page forty."),
        ("library", "SHHHHHH."),
        ("dusty", "(whispering) sorry."),
    )),
    Script("library", "ghost", "(whispering) The Polite Ghost, please. Quietly.", (
        ("library", "Someone is rattling chains in Reference."),
        ("ghost", "Terribly sorry, that was me. I shall rattle more softly."),
        ("library", "Shh. Thank you."),
        ("ghost", "Boo. (Quietly.) (Sorry.)"),
    )),
    Script("ghost", "chamb", "So sorry to trouble you. The Lord Chamberlain? Only if it's no bother.", (
        ("ghost", "I'd like to apologise for haunting the East Wing."),
        ("chamb", "You haven't haunted it yet."),
        ("ghost", "Pre-emptively, then."),
        ("chamb", "Apology accepted, filed, and stamped."),
    )),
    Script("chamb", "gerald", "The Lord Chamberlain requires the goose. Forthwith.", (
        ("chamb", "Gerald, you are summoned to the investiture."),
        ("gerald", "HONK."),
        ("chamb", "That is not an RSVP."),
        ("gerald", "HONK HONK."),
        ("chamb", "I shall put you down as a maybe."),
    )),
    Script("tram", "mayor", "Conductor, Tram No. 0! The Mayor, please, it's urgent!", (
        ("tram", "Your Worship, you are napping on the tracks."),
        ("mayor", "It is a sunbeam."),
        ("tram", "It is the 4:15."),
        ("mayor", "The 4:15 may go around."),
    )),
    Script("gerald", "ghost", "HONK. (He seems to want the ghost.)", (
        ("gerald", "HONK!"),
        ("ghost", "AAAH! Oh. Sorry. You startled me. Sorry. Hello."),
        ("gerald", "honk."),
        ("ghost", "Lovely to chat. Do call again. Sorry."),
    )),
    Script("bloop", "library", "can i talk to mrs q. the library lady. it's about punctuation", (
        ("bloop", "do you have books with lots of semicolons"),
        ("library", "Shh. Victorian novels. Section C."),
        ("bloop", "*crunch crunch crunch*"),
        ("library", "BLOOP. SHHH. PUT DICKENS DOWN."),
    )),
    Script("mayor", "flutter", "Mrrp. The fluttery one. The one who bonks.", (
        ("mayor", "You bonked my lamp during my nap."),
        ("flutter", "It looked so warm!"),
        ("mayor", "Lamp-bonking is hereby banned."),
        ("flutter", "Can I bonk the soup instead?"),
        ("mayor", "...Permitted."),
    )),
    Script("cafe", "tram", "Marjorie! Get me the tram, love. Someone's left a hat.", (
        ("cafe", "Is this your hat? Small, grey, slightly singed."),
        ("tram", "That's not a hat, that's Dusty."),
        ("dusty", "(from the counter) hello!"),
        ("cafe", "I'll give him a scone and send him back."),
    )),
    Script("dusty", "bloop", "Dusty again. Bloop, please. I think he ate my semicolon.", (
        ("dusty", "Bloop, did you eat the semicolon off my shopping list?"),
        ("bloop", "define 'eat'"),
        ("dusty", "Now it says 'eggs, milk kale'."),
        ("bloop", "kale. ew. that one's on you."),
    )),
    Script("chamb", "library", "The Lord Chamberlain wishes to speak to Mrs Quireworth. A book on precedence.", (
        ("chamb", "I require 'Who Sits Next To The Goose', third edition."),
        ("library", "Shh. It's out. The goose has it."),
        ("chamb", "Of course he does."),
    )),
    Script("flutter", "ghost", "Flutter here! The glowy one, please! The ghost!", (
        ("flutter", "Do you glow? May I bonk into you?"),
        ("ghost", "I'm afraid you'd go straight through. Sorry."),
        ("flutter", "BEST. DAY. EVER."),
    )),
    Script("tram", "cafe", "DING DING! Conductor here. The Cafe, if you please!", (
        ("tram", "Twelve teas for the 6:40, Marjorie!"),
        ("cafe", "The 6:40 has one passenger and it's a goose."),
        ("tram", "He's very thirsty."),
        ("gerald", "(faintly) HONK."),
    )),
    Script("ghost", "cafe", "Ever so sorry. Might I be put through to the Cafe? No rush.", (
        ("ghost", "One soup, please. Not to eat. Just to haunt."),
        ("cafe", "Leek or tomato?"),
        ("ghost", "Whichever is less trouble. Sorry."),
    )),
    Script("library", "bloop", "(whispering) Put me through to Bloop. He has my commas.", (
        ("library", "Bloop. The commas. Return them."),
        ("bloop", "commas are fine. i only eat semicolons"),
        ("library", "Then where are they?"),
        ("bloop", "...ask the goose"),
    )),
)

# Particular scandals for particular wrong numbers: (caller, wrong) -> ...
SCANDALS = {
    ("gerald", "library"): ("GOOSE HONKS IN LIBRARY; STALEMATE ENTERS THIRD HOUR", (
        ("gerald", "HONK!!!"),
        ("library", "SHHHHHHHHHHHHHHHH."),
        ("gerald", "HONK!!!!"),
    )),
    ("mayor", "cafe"): ("MAYOR PUT THROUGH TO SOUP IN SHOCK MIX-UP", (
        ("mayor", "Is this... the soup place?"),
        ("cafe", "Leek and potato today, Your Worship!"),
        ("mayor", "I have been ambushed by soup."),
    )),
    ("bloop", "mayor"): ("GREMLIN COVETS MAYOR'S SEMICOLON ON A STRING", (
        ("bloop", "hi. do you have semicolons"),
        ("mayor", "I have a semicolon on a string."),
        ("bloop", "...give it"),
    )),
    ("ghost", "gerald"): ("GHOST HAUNTED BY GOOSE, FOR ONCE", (
        ("ghost", "Hello? Sorry?"),
        ("gerald", "HONK."),
        ("ghost", "AAAAH. Sorry. AAAAAH."),
    )),
    ("tram", "library"): ("TRAM BELL RUNG IN READING ROOM; SEVEN SHUSHED", (
        ("tram", "DING DING! ALL ABOARD!"),
        ("library", "SHHHHHHHH."),
        ("tram", "(whispering) ding ding."),
    )),
    ("dusty", "mayor"): ("MOTH BANNED BY MAYOR FOR BEING A MOTH", (
        ("mayor", "You are not soup and you are not a sunbeam. State your business."),
        ("dusty", "I'm a moth?"),
        ("mayor", "Banned."),
    )),
    ("flutter", "tram"): ("MOTH BONKS INTO TRAM HEADLAMP; TRAM APOLOGISES", (
        ("flutter", "Ooh, are you a lamp?"),
        ("tram", "I'm a headlamp, madam, on a moving tram."),
        ("flutter", "*bonk*"),
    )),
    ("cafe", "bloop"): ("CAFE OFFERS GREMLIN KALE; GREMLIN HANGS UP SCREAMING", (
        ("cafe", "Ooh, Bloop! Fancy a kale smoothie?"),
        ("bloop", "AAAAAAAAAAAAA"),
        ("cafe", "I'll take that as a no."),
    )),
}

GENERIC_SCANDALS = (
    ("{CALLER} RINGS {WRONG} BY MISTAKE; TONGUES WAG", (
        ("caller", "Hello, is that {wanted}?"),
        ("wrong", "No, it's {wrong}."),
        ("caller", "How terribly embarrassing."),
        ("wrong", "I shall be telling everyone."),
    )),
    ("{CALLER} AND {WRONG} 'NOT ON SPEAKING TERMS', SAYS OPERATOR", (
        ("wrong", "Hello?"),
        ("caller", "...You are not {wanted}."),
        ("wrong", "And you are not welcome."),
    )),
    ("CROSSED LINES! {WRONG} SPILLS GOSSIP TO {CALLER}", (
        ("wrong", "Oh, it's you! Have you heard about {other}?"),
        ("caller", "I asked for {wanted}!"),
        ("wrong", "Apparently {other} {gossip}."),
        ("caller", "...Go on."),
    )),
)

GOSSIP = (
    "ate a whole semicolon at the gala",
    "has been napping in the lost property box",
    "bonked into the Chamberlain's chandelier",
    "honked all the way through the minute's silence",
    "was seen eating soup when nobody was looking",
    "returned a library book four hundred years late",
    "has a secret second hat",
    "once said 'boo' without apologising",
)

# --------------------------------------------------------------------------
# A single call
# --------------------------------------------------------------------------


@dataclass
class Call:
    id: int
    script: Script
    rang_at: float
    state: str = RINGING
    waited: float = 0.0
    answered: bool = False
    held_once: bool = False
    hold_until: float = 0.0
    target: str = None
    colour: int = 0
    queue: list = field(default_factory=list)
    next_line_at: float = 0.0
    cleared_at: float = 0.0
    outcome: str = None

    @property
    def caller(self):
        return self.script.caller

    @property
    def wants(self):
        return self.script.wants

    @property
    def urgent(self):
        return self.state == RINGING and self.waited >= PATIENCE * URGENT_AT

    @property
    def patience_left(self):
        return max(0.0, PATIENCE - self.waited)


def clock(now, shift_length=SHIFT_LENGTH):
    """Seconds into the shift -> 'HH:MM' between 18:00 and 24:00."""
    frac = min(1.0, max(0.0, now / shift_length))
    minutes = 18 * 60 + int(frac * 6 * 60)
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


# --------------------------------------------------------------------------
# The game
# --------------------------------------------------------------------------


class Game:
    def __init__(self, seed=None, shift_length=SHIFT_LENGTH, scripts=SCRIPTS):
        self.rng = random.Random(seed)
        self.shift_length = shift_length
        self.scripts = tuple(scripts)
        self.now = 0.0
        self.calls = []
        self.selected = None          # a jack key, or None
        self.score = 0
        self.stats = {k: 0 for k in (
            "offered", "connected", "scandals", "abandoned", "cut", "prompt",
            "lazy", "holds", "unanswered")}
        self.waits = []               # seconds waited by each connected call
        self.headlines = []
        self.transcript = []          # (speaker, text, colour)
        self.log = []                 # (clock, text)
        self.message = "Number, please? The lamps will light when someone rings."
        self.events = []              # things the UI might like to know ('ring')
        self.next_spawn = 1.5
        self.over = False
        self.end_reason = None
        self.night_armed_until = -1.0
        self._deck = []
        self._next_id = 1
        self._next_colour = 0

    # ---- queries ---------------------------------------------------------

    @property
    def active(self):
        return [c for c in self.calls if c.state != DONE]

    @property
    def pending(self):
        return [c for c in self.calls if c.state in PENDING_STATES]

    @property
    def cords(self):
        return [c for c in self.calls if c.state in CORD_STATES]

    def cord_at(self, key):
        for c in self.cords:
            if key in (c.caller, c.target):
                return c
        return None

    def ringing_at(self, key):
        for c in self.calls:
            if c.state == RINGING and c.caller == key:
                return c
        return None

    def held_at(self, key):
        for c in self.calls:
            if c.state == HOLD and c.caller == key:
                return c
        return None

    def busy(self, key):
        return self.cord_at(key) is not None

    def engaged(self, key):
        """Is this resident tied up in any call at all (or about to be)?"""
        for c in self.active:
            if key in (c.caller, c.target):
                return True
            if c.state in PENDING_STATES and c.wants == key:
                return True
        return False

    def selected_call(self):
        if self.selected is None:
            return None
        return self.ringing_at(self.selected) or self.cord_at(self.selected)

    def lamp(self, key):
        """What the lamp on this jack is doing: (state, urgent)."""
        cord = self.cord_at(key)
        if cord is not None:
            return cord.state, False
        r = self.ringing_at(key)
        if r is not None:
            return ("answered" if r.answered else RINGING), r.urgent
        if self.held_at(key) is not None:
            return HOLD, False
        return "idle", False

    # ---- little helpers ---------------------------------------------------

    def _log(self, text):
        self.log.append((clock(self.now, self.shift_length), text))

    def _say(self, speaker_key, text):
        r = BY_KEY.get(speaker_key)
        if r is None:
            self.transcript.append(("", text, "dim"))
        else:
            self.transcript.append((r.speaker, text, r.colour))

    def _note(self, text):
        self.transcript.append(("", text, "dim"))

    def _finish(self, call, outcome):
        call.state = DONE
        call.outcome = outcome
        call.queue = []
        if self.selected is not None and self.selected_call() is None:
            self.selected = None

    def _unplug_to_ringing(self, call):
        call.state = RINGING
        call.target = None
        call.queue = []
        if self.selected is not None and self.selected_call() is None:
            self.selected = None

    # ---- the passage of time ---------------------------------------------

    def tick(self, now):
        dt = max(0.0, now - self.now)
        self.now = now
        if self.over:
            return
        if now >= self.shift_length:
            self.end_shift("closing")
            return
        for c in list(self.active):
            if c.state == RINGING:
                c.waited += dt * (ANSWERED_DRAIN if c.answered else 1.0)
                if c.waited >= PATIENCE:
                    self._abandon(c)
            elif c.state == HOLD:
                if now >= c.hold_until:
                    c.state = RINGING
                    self.message = f"{BY_KEY[c.caller].name} is off hold and ringing again."
                    self.events.append("ring")
            elif c.state in (CONNECTED, SCANDAL):
                while c.queue and now >= c.next_line_at:
                    speaker, text = c.queue.pop(0)
                    self._say(speaker, text)
                    c.next_line_at += LINE_GAP
                if not c.queue and now >= c.next_line_at:
                    self._conversation_over(c)
            elif c.state == CLEARED:
                if now - c.cleared_at >= CLEAR_GRACE:
                    self.score += PTS_LAZY_CLEAR
                    self.stats["lazy"] += 1
                    self._log(f"Cord {BY_KEY[c.caller].label}-{BY_KEY[c.target].label} "
                              f"left up; it fell out ({PTS_LAZY_CLEAR})")
                    self._finish(c, "completed")
        if now >= self.next_spawn:
            if len(self.pending) < MAX_PENDING and self.spawn() is not None:
                frac = now / self.shift_length
                gap = 8.5 - 4.5 * frac + self.rng.uniform(-1.0, 1.0)
                self.next_spawn = now + max(2.5, gap)
            else:
                self.next_spawn = now + 1.0

    def _conversation_over(self, c):
        if c.state == CONNECTED:
            c.state = CLEARED
            c.cleared_at = min(self.now, c.next_line_at)
            self._note("*click* (they've rung off; pull the cord)")
            self.message = (f"{BY_KEY[c.caller].name} and {BY_KEY[c.target].name} have rung off. "
                            f"Pull the cord promptly for a bonus.")
        else:  # SCANDAL
            self._note(f"*click* {BY_KEY[c.target].name} hung up. "
                       f"{BY_KEY[c.caller].name} is still waiting.")
            self._unplug_to_ringing(c)

    def _abandon(self, c):
        self.score += PTS_ABANDON
        self.stats["abandoned"] += 1
        name = BY_KEY[c.caller].name
        self._log(f"{name} hung up in a huff ({PTS_ABANDON})")
        self.message = f"{name} got tired of waiting and hung up in a huff."
        self._finish(c, "abandoned")

    def spawn(self):
        """Ring a new call, if any script fits the residents who are free."""
        if not self._deck:
            self._deck = list(self.scripts)
            self.rng.shuffle(self._deck)
        for i, s in enumerate(self._deck):
            if not self.engaged(s.caller) and not self.engaged(s.wants) and s.caller != s.wants:
                del self._deck[i]
                call = Call(self._next_id, s, self.now)
                self._next_id += 1
                self.calls.append(call)
                self.stats["offered"] += 1
                self.events.append("ring")
                return call
        return None

    # ---- the operator's hands ---------------------------------------------

    def click_jack(self, key):
        """The operator clicks (or drops a cord on) a jack. Returns what happened."""
        if self.over or key not in BY_KEY:
            return None
        sc = self.selected_call()
        if sc is None:
            self.selected = None
            return self._pick(key)
        if sc.state == RINGING:
            if key == self.selected:
                self.selected = None
                self.message = f"You let go of {BY_KEY[key].name}'s line."
                return "released"
            if self.ringing_at(key) is not None:
                return self._pick(key)
            if self.busy(key):
                self.message = f"{BY_KEY[key].name}'s line is engaged. Try again shortly."
                return "engaged"
            if self.held_at(key) is not None:
                self.message = f"{BY_KEY[key].name} is on hold, humming along. Not now."
                return "engaged"
            return self._plug(sc, key)
        # a cord is selected
        if key in (sc.caller, sc.target):
            return self.disconnect(sc)
        self.selected = None
        return self._pick(key)

    def _pick(self, key):
        r = BY_KEY[key]
        c = self.ringing_at(key)
        if c is not None:
            self.selected = key
            want = BY_KEY[c.wants].name
            if not c.answered:
                c.answered = True
                self._say(key, c.script.request)
                self._log(f"Answered {r.name}")
            self.message = f"{r.name} wants {want}. Click their jack to plug the cord in."
            return "answered"
        if self.held_at(key) is not None:
            self.message = f"{r.name} is on hold, listening to the hold music."
            return "on-hold"
        cord = self.cord_at(key)
        if cord is not None:
            self.selected = key
            self.message = "Cord in hand. Click DISCONNECT (or the jack again) to pull it."
            return "cord"
        self.message = f"No one is ringing on {r.name}'s line."
        return "idle"

    def _plug(self, c, key):
        c.target = key
        c.colour = self._next_colour
        self._next_colour += 1
        c.next_line_at = self.now
        self.selected = None
        who, to = BY_KEY[c.caller], BY_KEY[key]
        if key == c.wants:
            pts = PTS_CONNECT + max(0, PTS_SPEED_MAX - int(c.waited // 2))
            self.score += pts
            self.stats["connected"] += 1
            self.waits.append(c.waited)
            c.state = CONNECTED
            c.queue = list(c.script.lines)
            self._log(f"{who.label} > {to.label}: connected (+{pts})")
            self.message = f"Putting {who.name} through to {to.name}. Splendid."
            return "connected"
        self.score += PTS_WRONG
        self.stats["scandals"] += 1
        c.state = SCANDAL
        headline, lines = self._scandal(c.caller, key, c.wants)
        self.headlines.append(headline)
        c.queue = list(lines)
        self._log(f"WRONG NUMBER {who.label} > {to.label} ({PTS_WRONG})")
        self.message = f"Oh dear. That was not {BY_KEY[c.wants].name}. A scandal is brewing."
        return "scandal"

    def _scandal(self, caller, wrong, wanted):
        if (caller, wrong) in SCANDALS:
            return SCANDALS[(caller, wrong)]
        headline, lines = self.rng.choice(GENERIC_SCANDALS)
        others = [r for r in RESIDENTS if r.key not in (caller, wrong)]
        fill = {
            "caller": BY_KEY[caller].name,
            "wrong": BY_KEY[wrong].name,
            "wanted": BY_KEY[wanted].name,
            "other": self.rng.choice(others).name,
            "gossip": self.rng.choice(GOSSIP),
            "CALLER": BY_KEY[caller].name.upper(),
            "WRONG": BY_KEY[wrong].name.upper(),
        }
        out = []
        for who, text in lines:
            speaker = {"caller": caller, "wrong": wrong}[who]
            out.append((speaker, text.format(**fill)))
        return headline.format(**fill), tuple(out)

    def disconnect(self, c=None):
        """Pull a cord. With no argument, the selected one."""
        if c is None:
            c = self.selected_call()
            if c is None or c.state not in CORD_STATES:
                self.message = "Select a cord first (click a plugged jack), then DISCONNECT."
                return None
        self.selected = None
        who = BY_KEY[c.caller]
        if c.state == CONNECTED:
            self.score += PTS_CUT
            self.stats["cut"] += 1
            self._note(f"*CLICK* {who.name} was cut off mid-sentence!")
            self._log(f"Cut off {who.name} ({PTS_CUT})")
            self.message = "You cut them off mid-sentence. How rude."
            self._finish(c, "cut")
            return "cut"
        if c.state == CLEARED:
            self.score += PTS_PROMPT_CLEAR
            self.stats["prompt"] += 1
            self._log(f"Cleared {who.label}-{BY_KEY[c.target].label} promptly (+{PTS_PROMPT_CLEAR})")
            self.message = "Cord cleared. Tidy work."
            self._finish(c, "completed")
            return "cleared"
        # SCANDAL: yank it; the caller goes back to ringing
        self._note("*yank* The scandal is cut short.")
        self.message = f"Cord yanked. {who.name} is still waiting for {BY_KEY[c.wants].name}."
        self._unplug_to_ringing(c)
        return "yanked"

    def hold(self):
        c = self.selected_call()
        if c is None or c.state != RINGING:
            self.message = "Select a ringing caller first, then HOLD."
            return None
        name = BY_KEY[c.caller].name
        if c.held_once:
            self.message = f"{name} refuses to be held twice. Put them through!"
            return "refused"
        c.state = HOLD
        c.held_once = True
        c.hold_until = self.now + HOLD_TIME
        self.selected = None
        self.stats["holds"] += 1
        self._note(f"~ {name} is on hold: a kazoo rendition of Greensleeves ~")
        self._log(f"{name} on hold")
        self.message = f"{name} is on hold for {int(HOLD_TIME)} seconds. Their patience is paused."
        return "held"

    def night_service(self):
        if self.over:
            return None
        if self.now <= self.night_armed_until:
            self.end_shift("night")
            return "ended"
        self.night_armed_until = self.now + NIGHT_CONFIRM
        self.message = "Press NIGHT SERVICE again to close the exchange early."
        return "armed"

    def end_shift(self, reason):
        if self.over:
            return
        for c in self.active:
            if c.state in PENDING_STATES:
                self.score += PTS_UNANSWERED
                self.stats["unanswered"] += 1
                self._finish(c, "unanswered")
            else:
                self._finish(c, "completed" if c.state != SCANDAL else "scandal")
        self.over = True
        self.end_reason = reason
        self.selected = None
        self._log("Night service. The exchange is closed." if reason == "night"
                  else "Midnight. The exchange is closed.")

    # ---- the report card ----------------------------------------------------

    def report(self):
        s = self.stats
        offered = max(1, s["offered"])
        conduct = 100.0 * s["connected"] / offered
        conduct -= 5 * s["scandals"] + 3 * s["cut"] + 2 * s["lazy"]
        conduct = max(0.0, min(100.0, conduct))
        if conduct >= 85:
            grade, verdict = "A", "Operator of the Year. The Lord Chamberlain sends a rosette."
        elif conduct >= 70:
            grade, verdict = "B", "A fine shift. Gerald honked approvingly (we think)."
        elif conduct >= 55:
            grade, verdict = "C", "Adequate. The Mayor has neither praised nor banned you."
        elif conduct >= 40:
            grade, verdict = "D", "The Polite Ghost says it was 'very nearly fine'. Sorry."
        else:
            grade, verdict = "E", "Reassigned to the Ministry of Geese, effective immediately."
        avg = sum(self.waits) / len(self.waits) if self.waits else 0.0
        return {
            "grade": grade,
            "verdict": verdict,
            "conduct": round(conduct),
            "score": self.score,
            "avg_wait": avg,
            "headlines": list(self.headlines),
            "stats": dict(s),
            "reason": self.end_reason,
        }


# --------------------------------------------------------------------------
# Layout and hit-testing (pure geometry, no curses)
# --------------------------------------------------------------------------

MIN_W, MIN_H = 80, 24

BUTTONS = (
    ("hold", "HOLD"),
    ("disconnect", "DISCONNECT"),
    ("night", "NIGHT SERVICE"),
    ("bell", "BELL: OFF"),
    ("quit", "QUIT"),
)


@dataclass(frozen=True)
class Rect:
    x: int
    y: int
    w: int
    h: int

    def contains(self, x, y):
        return self.x <= x < self.x + self.w and self.y <= y < self.y + self.h


class Layout:
    """Where everything goes on a w x h terminal.

    Rows from the bottom: buttons, the jack frame's bottom edge, labels,
    lamps, sockets, the jack frame's top edge; above that the cable run;
    above that the earpiece and the logbook; and the title on row 0.
    """

    def __init__(self, w, h, keys=JACK_KEYS):
        self.w, self.h = w, h
        self.keys = tuple(keys)
        self.too_small = w < MIN_W or h < MIN_H
        self.jacks, self.jack_x, self.buttons = {}, {}, {}
        if self.too_small:
            return
        self.button_y = h - 1
        self.frame_bottom = h - 2
        self.labels_y = h - 3
        self.lamps_y = h - 4
        self.sockets_y = h - 5
        self.frame_top = h - 6
        self.cable_rows = min(10, 6 + max(0, (h - MIN_H) // 3))
        self.cable_top = self.frame_top - self.cable_rows
        panel_h = self.cable_top - 1
        ear_w = (w * 3) // 5
        self.earpiece = Rect(0, 1, ear_w, panel_h)
        self.logbook = Rect(ear_w, 1, w - ear_w, panel_h)
        n = len(self.keys)
        self.slot = (w - 2) // n
        left = 1 + ((w - 2) - self.slot * n) // 2
        for i, k in enumerate(self.keys):
            r = Rect(left + i * self.slot, self.sockets_y, self.slot, 3)
            self.jacks[k] = r
            self.jack_x[k] = r.x + self.slot // 2
        x = 2
        for name, label in BUTTONS:
            width = len(label) + 4   # "[ " label " ]"
            self.buttons[name] = Rect(x, self.button_y, width, 1)
            x += width + 2

    def label_for(self, resident):
        return resident.label if len(resident.label) < self.slot else resident.short

    def hit(self, x, y):
        """What is at cell (x, y)? Returns ('jack', key), ('button', name),
        ('logbook',), ('earpiece',) or None."""
        if self.too_small:
            return None
        for k, r in self.jacks.items():
            if r.contains(x, y):
                return ("jack", k)
        for name, r in self.buttons.items():
            if r.contains(x, y):
                return ("button", name)
        if self.logbook.contains(x, y):
            return ("logbook",)
        if self.earpiece.contains(x, y):
            return ("earpiece",)
        return None


def assign_levels(spans, rows):
    """Give each cable a row in the cable run: wider spans hang higher, so
    cords nest instead of tangling. spans: list of (a_x, b_x). Returns a list
    of levels (0 = lowest), same order as spans."""
    order = sorted(range(len(spans)), key=lambda i: abs(spans[i][1] - spans[i][0]))
    levels = [0] * len(spans)
    for rank, i in enumerate(order):
        levels[i] = rank % max(1, rows)
    return levels


def cable_cells(layout, a_key, b_key, level, dashed=False):
    """The cells of one cord from jack a to jack b, as (x, y, char).

    The cord rises from each socket, crosses the jack frame, and runs along
    row (frame_top - 1 - level), like an upside-down U.
    """
    xa, xb = layout.jack_x[a_key], layout.jack_x[b_key]
    lo, hi = min(xa, xb), max(xa, xb)
    top = layout.frame_top - 1 - (level % layout.cable_rows)
    vert = "┆" if dashed else "│"     # ┆ or │
    horiz = "┄" if dashed else "─"    # ┄ or ─
    cells = []
    for x in (lo, hi):
        for y in range(top + 1, layout.frame_top + 1):
            cells.append((x, y, vert))
    if lo == hi:
        cells.append((lo, top, vert))
        return cells
    cells.append((lo, top, "╭"))           # ╭
    cells.append((hi, top, "╮"))           # ╮
    for x in range(lo + 1, hi):
        cells.append((x, top, horiz))
    return cells


# --------------------------------------------------------------------------
# The pointer: turns mouse presses, releases and motion into clicks
# --------------------------------------------------------------------------


class Pointer:
    """Abstract mouse events in, actions out.

    kinds: 'press', 'release', 'click' (press+release merged by curses),
    'motion', 'wheel_up', 'wheel_down'. A press acts at once (so a click
    works), and a release over a *different* jack acts too (so a drag from
    caller to callee plugs the cord). Click-then-click works just the same.
    """

    def __init__(self):
        self.down_on = None
        self.hover = None
        self.pos = None

    def event(self, kind, x, y, layout):
        target = layout.hit(x, y)
        self.pos = (x, y)
        if kind == "press":
            self.down_on = target
            self.hover = target
            return [("click", target)] if target else []
        if kind == "release":
            start, self.down_on = self.down_on, None
            if (target and start and target != start
                    and target[0] == "jack" and start[0] == "jack"):
                return [("click", target)]
            return []
        if kind == "click":
            self.down_on = None
            return [("click", target)] if target else []
        if kind == "motion":
            self.hover = target
            return []
        if kind == "wheel_up":
            return [("scroll", 1)]
        if kind == "wheel_down":
            return [("scroll", -1)]
        return []

    @property
    def dragging(self):
        return self.down_on is not None and self.down_on[0] == "jack"

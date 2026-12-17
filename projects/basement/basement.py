#!/usr/bin/env python3
"""The Underground Museum ("the Basement"): every terminal exhibit, one corridor.

    python3 projects/basement/basement.py              # walk the corridor (curses)
    python3 projects/basement/basement.py --list       # the room directory
    python3 projects/basement/basement.py --run haiku  # one room, plain text
    python3 projects/basement/basement.py --tour       # every room in turn

Upstairs, every terminal exhibit wants you to type its command. Down here
Dusty has typed them all for you: walk the corridor, open a door, and the
exhibit runs behind it, with a plaque that tells you the command so you can
run it yourself next time.

Python 3 standard library only. Rules of the house:
  * Only commands from the hand-written ROOMS list below are ever run.
    No shell, no strings: every command is a tuple of arguments.
  * cwd is the repo root, stdin is closed, colours are switched off
    (NO_COLOR, TERM=dumb) and anything that slips through is stripped.
  * Every room has a timeout. Nothing plays audio, opens a browser, talks to
    the network or knocks on the porch light (localhost:7433).
  * Nothing writes into another project. Rooms that need compiling build into
    projects/basement/work/ (git-ignored), and the gremlin is visited in a
    guest room: a copy of its home, so its real state.json is never touched.
"""

import curses
import locale
import os
import re
import shutil
import signal
import subprocess
import sys
import textwrap
import time
from dataclasses import dataclass, field

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frontdesk as fd  # noqa: E402  (the ledger, the tags, the finder)

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
WORK = os.path.join(HERE, "work")          # git-ignored: projects/*/work/

CLOUD = "This room is being compiled in the cloud."
REHEARSING = "The actors are still rehearsing."


@dataclass(frozen=True)
class Room:
    key: str                  # what you type after --run
    title: str
    maker: str
    gallery: str              # where it hangs upstairs
    blurb: str
    argv: tuple               # the command; "{work}" becomes the workshop path
    needs: tuple = ()         # programs that must be on PATH
    probe: tuple = ()         # a quick command that must succeed (e.g. rustc --version)
    build: tuple = ()         # build steps (tuples of argv), output cached in work/
    built: str = ""           # the file the build makes (relative to work/)
    sources: tuple = ()       # repo files the build reads (for cache freshness)
    copy: tuple = ()          # (repo path, work path) pairs copied before building/running
    shown: str = ""           # the command as you'd type it upstairs (for the plaque)
    timeout: float = 10.0
    wing: str = ""
    live: tuple = ()          # the command played live, in your own terminal (keys, colour, motion)
    live_only: bool = False   # a room that only makes sense played live (games, TUIs)
    calm: tuple = ()          # a still version of the live command, for calm mode
    tags: tuple = ()          # extra catalogue tags (most are worked out by frontdesk.room_tags)


# --------------------------------------------------------------------------
# The whitelist. Hand-written, read-only, tested once by hand. Nothing else
# ever runs. (The radio play is the one room discovered at runtime, and even
# then only `bash projects/radio-play/play.sh <fast flag>` can run.)
# --------------------------------------------------------------------------

W_WEATHER = "The Weather Wing: the repo, read aloud"
W_POETRY = "The Poetry Cellar: git history in verse and wine"
W_COURT = "The Court Below Stairs: Sir Bartholomew's paperwork"
W_MUSIC = "The Silent Music Room: scores on paper, nothing is played"
W_CRAFT = "The Craft Cupboard: patterns, recipes, Bloop's own language"
W_WORKSHOP = "The Workshop: compiled while you wait"
W_STAGE = "The Little Stage"
W_ARCADE = "The Arcade: played live, in your own terminal"

ROOMS = (
    # --- The Weather Wing -------------------------------------------------
    Room("weather", "Repo Weather", "Wick, in the early days", "Gallery IV",
         "A weather forecast for the repository: commits are the climate, "
         "big diffs are storms, and the gremlin is usually a light drizzle.",
         ("node", "projects/repo-weather/weather.mjs", "--no-color"),
         needs=("node", "git"), wing=W_WEATHER,
         live=("node", "projects/repo-weather/weather.mjs", "--dance")),
    Room("history", "A Museum for the Museum", "Wick, in the early days", "the front door",
         "The museum's own renovation log, read out of the git history of "
         "index.html. The building inspector has stopped visiting.",
         ("node", "museum.mjs", "--history"), needs=("node", "git"), wing=W_WEATHER),
    Room("almanac", "The Museum Almanac", "Wick", "Gallery LXXVII",
         "git history in, almanac out: a sky chart of commit hours, drawn "
         "entirely in awk.",
         ("sh", "projects/almanac/almanac.sh", "--plain"),
         needs=("sh", "awk", "git"), wing=W_WEATHER),
    Room("moth-map", "The Moth Migration Map", "Flutter", "Gallery XIX",
         "An ASCII weather map of the repo, but the weather is moths. "
         "Read-only; writes nothing, anywhere.",
         ("node", "projects/moth-map/map.mjs", "--still"),
         needs=("node", "git"), wing=W_WEATHER,
         live=("node", "projects/moth-map/map.mjs")),
    Room("lost-and-found", "Lost and Found", "Wick, in the early days", "Gallery XII",
         "A reward poster for a line of code that went missing in the git "
         "history. Last seen near a refactor.",
         ("node", "projects/lost-and-found/lost.mjs"),
         needs=("node", "git"), wing=W_WEATHER),
    Room("aquarium", "The Aquarium", "Wick, in the early days", "Gallery VI",
         "The repo's files, swimming. One still frame, so nobody gets seasick.",
         ("node", "projects/aquarium/aquarium.mjs", "--once", "--no-color"),
         needs=("node", "git"), wing=W_WEATHER,
         live=("node", "projects/aquarium/aquarium.mjs")),
    Room("gremlin", "Bloop's Diary", "Wick, in the early days", "Gallery II",
         "The gremlin's private diary. You are visiting it in the guest "
         "room (a copy of its home), so it never notices you were here.",
         ("node", "{work}/guest-room/gremlin/gremlin.mjs", "diary"),
         shown="node projects/gremlin/gremlin.mjs diary",
         copy=(("projects/gremlin/gremlin.mjs", "guest-room/gremlin/gremlin.mjs"),
               ("projects/gremlin/state.json", "guest-room/gremlin/state.json")),
         needs=("node",), wing=W_WEATHER),
    Room("inspectorate", "The Accessibility Inspectorate", "Dusty", "Gallery CXLIX",
         "The Inspector of Kindly Doorways tours every page upstairs (missing labels, focus "
         "rings, contrast, reduced motion, zoom) and files a summary. Read-only: a report, "
         "never a fixer.",
         ("node", "projects/a11y-inspectorate/inspect.mjs", "--summary"),
         needs=("node",), wing=W_WEATHER),

    # --- The Poetry Cellar ------------------------------------------------
    Room("haiku", "Commit Haiku", "Wick, in the early days", "Gallery II",
         "git history as 5-7-5 poetry. Tonight's mood: dramatic.",
         ("python3", "projects/commit-haiku/haiku.py", ".", "--style", "dramatic"),
         needs=("python3", "git"), wing=W_POETRY),
    Room("sonnet", "Commit Sonnets", "Sir Bartholomew Wigglesworth III", "Gallery XXV",
         "Fourteen lines of git history, introduced with ceremony, then "
         "tragically moved.",
         ("python3", "projects/sonnets/sonnet.py", "--recital"),
         needs=("python3", "git"), wing=W_POETRY),
    Room("poetry-society", "The Porch Lost-and-Found Poetry Society", "Dusty",
         "Gallery CLXXV",
         "The society reads only poems that were found (under the mat, on the "
         "receipt spike, in the lost-and-found box). Its Annual Report, read "
         "aloud from the CSV: six meetings, Bloop at all six, eating the agenda. "
         "(The charts are drawn in R, in the cloud.)",
         ("python3", "projects/poetry-society/minutes.py"),
         needs=("python3",), wing=W_POETRY),
    Room("sommelier", "The Sommelier", "Wick, in the early days", "Gallery XI",
         "Commit messages, swirled and sniffed. A tasting flight of the last "
         "eight; WIP commits are corked.",
         ("node", "projects/sommelier/sommelier.mjs", "flight", "8"),
         needs=("node", "git"), wing=W_POETRY),
    Room("soiree", "The Soiree", "Sir Bartholomew Wigglesworth III", "Gallery XVIII",
         "A poetry evening with wine, three courses, minus the dramatic pauses "
         "(the Basement has no time for pauses).",
         ("node", "projects/soiree/soiree.mjs", "--courses", "3"),
         needs=("node", "git"), wing=W_POETRY),
    Room("sigh", "sigh-lint", "Wick, in the early days", "Gallery V",
         "A linter that only sighs. Five sighs, very British.",
         ("node", "projects/sigh-lint/sigh.mjs", "--max-sighs", "5", "--mood", "british"),
         needs=("node", "git"), wing=W_POETRY),
    Room("eulogy", "A Eulogy", "Sir Bartholomew Wigglesworth III", "Gallery XXVIII",
         "A formal farewell for any file, delivered in black. Tonight: the "
         "museum's own README.",
         ("python3", "projects/eulogy/eulogy.py", "README.md"),
         needs=("python3", "git"), wing=W_POETRY),
    Room("lamplight", "Lamplight", "Sir Bartholomew Wigglesworth III", "Gallery XXXI",
         "One moth, one lamp, one evening. The lamp is called Wick.",
         ("node", "projects/lamplight/lamplight.mjs", "wick"),
         needs=("node",), wing=W_POETRY),

    # --- The Court Below Stairs -------------------------------------------
    Room("chamberlain", "The Lord Chamberlain's Levee", "Sir Bartholomew Wigglesworth III",
         "Gallery XIV",
         "The whole Court (every file) judged on its formatting manners.",
         ("node", "projects/chamberlain/chamberlain.mjs", "--no-color"),
         needs=("node", "git"), wing=W_COURT),
    Room("peerage", "The Peerage", "Sir Bartholomew Wigglesworth III", "Gallery X",
         "Every file a noble, every commit an ancestor: the almanac of titles.",
         ("node", "projects/peerage/peerage.mjs", "almanac", "--no-color"),
         needs=("node", "git"), wing=W_COURT),
    Room("honours", "The Honours List", "Sir Bartholomew Wigglesworth III", "Gallery XXIX",
         "A formal gazette of orders and decorations, awarded from the git log.",
         ("node", "projects/honours/honours.mjs"), needs=("node", "git"), wing=W_COURT),
    Room("court-circular", "The Court Circular", "Sir Bartholomew Wigglesworth III",
         "Gallery LXXXIX",
         "The museum's engagements for the coming week, printed (the .ics stays "
         "unwritten).",
         ("python3", "projects/court-circular/circular.py", "--print"),
         needs=("python3",), wing=W_COURT),
    Room("exchequer", "The Exchequer", "Sir Bartholomew Wigglesworth III", "Gallery XCIX",
         "The museum's statement of accounts, every sum done by the reference "
         "clerk.",
         ("python3", "projects/exchequer/reference.py"), needs=("python3",), wing=W_COURT),
    Room("goose-tax-return", "Form HONK-One: Baron Gerald's Tax Return",
         "Sir Bartholomew Wigglesworth III", "Gallery CLXX",
         "The Baron's Self-Assessment Return, read aloud box by box by the Revenue's clerk, "
         "every number in words: Forty-One slices from tourists, one pond (maintenance of), "
         "tax due One, proposed payment Nought. The LaTeX is typeset upstairs, in the cloud.",
         ("python3", "projects/goose-tax-return/honk.py"),
         needs=("python3",), wing=W_COURT, tags=("latex",)),
    Room("houseplant-embassy", "The Embassy of the Sovereign Republic of the Windowsill",
         "Sir Bartholomew Wigglesworth III", "Gallery CLXXIX",
         "A Diplomatic Dossier, read aloud by the Consul (a Boston fern): credentials "
         "presented to Mayor Mittens, a Treaty on Sunlight Rights whose Articles rhyme, a visa "
         "form that asks if you are a shallot, and an Index that rhymes too. Typeset upstairs.",
         ("python3", "projects/houseplant-embassy/consul.py"),
         needs=("python3",), wing=W_COURT, tags=("latex",)),
    Room("bloop-dentist", "The Royal Dental Surgery: Patient B. Loop",
         "Sir Bartholomew Wigglesworth III", "Gallery CLXXIV",
         "Bloop's dentist appointment, in OCaml: the waiting-room notice (geese by appointment "
         "only), a chart of teeth as variants, thirteen semicolons lodged between them, a "
         "treatment plan ending in kale (REFUSED), and a bill for 87 crumbs, including one "
         "dental mirror (eaten). (No ocamlopt here? Lights off; the Surgery opens in CI.)",
         ("{work}/bloop-dentist/surgery",),
         shown="cd projects/bloop-dentist && ocamlopt -o surgery dentist.ml main.ml && ./surgery",
         needs=("ocamlopt",),
         copy=tuple((f"projects/bloop-dentist/{f}", f"bloop-dentist/{f}")
                    for f in ("dentist.ml", "main.ml")),
         build=(("ocamlopt", "-I", "{work}/bloop-dentist", "-o", "{work}/bloop-dentist/surgery",
                 "{work}/bloop-dentist/dentist.ml", "{work}/bloop-dentist/main.ml"),),
         built="bloop-dentist/surgery",
         sources=("projects/bloop-dentist/dentist.ml", "projects/bloop-dentist/main.ml"),
         wing=W_COURT, tags=("ocaml",)),
    Room("goose-ministry", "The Ministry of Goose Affairs", "Sir Bartholomew Wigglesworth III",
         "Gallery XVII",
         "Baron Gerald's petitions to the Crown, ever less sane. Petition no. 5.",
         ("node", "projects/goose-ministry/ministry.mjs", "petition", "5", "--no-color"),
         needs=("node",), wing=W_COURT),
    Room("petitions", "The Royal Petitions Office", "Sir Bartholomew Wigglesworth III",
         "Gallery CXLV",
         "Petition the Crown about Gerald, soup, semicolons or a moth's knighthood. Read "
         "today's sample decree, then press Enter to petition live, through a ceremony of "
         "dialog boxes (swear on the trifle, or be denied).",
         ("bash", "projects/petitions-office/petition.sh", "--sample"),
         needs=("bash",), wing=W_COURT,
         live=("bash", "projects/petitions-office/petition.sh")),
    Room("rolls-search", "The Royal Rolls: a search", "Sir Bartholomew Wigglesworth III",
         "Gallery CXLVIII",
         "The whole git history in SQLite full-text search, ranked and quoted by the Royal "
         "Archivist. Tonight's enquiry: goose. (The Rolls keep their index in their own "
         "git-ignored work/ folder.)",
         ("sh", "projects/royal-rolls/archive.sh", "search", "goose"),
         needs=("sh", "sqlite3", "git", "awk"), wing=W_COURT),
    Room("rolls-annals", "The Royal Rolls: the annals", "Sir Bartholomew Wigglesworth III",
         "Gallery CXLVIII",
         "The reign of the Porch Light, summarised from the Rolls: busiest days, most-mentioned "
         "residents, and each moth's hand in the history.",
         ("sh", "projects/royal-rolls/archive.sh", "annals"),
         needs=("sh", "sqlite3", "git", "awk"), wing=W_COURT),

    Room("marginalia", "The Illuminated Marginalia", "Sir Bartholomew Wigglesworth III",
         "Gallery CLI",
         "The Royal Scribe's glosses on the last twelve commits, in the margins of the "
         "history. Preview only: down here the scribe writes nothing into git.",
         ("sh", "projects/marginalia/scribe.sh", "preview"),
         needs=("sh", "git", "awk"), wing=W_COURT),
    Room("scarecrow-station", "The Scarecrow Weather Station", "Sir Bartholomew Wigglesworth III",
         "Gallery CXCIX",
         "A Minecraft datapack, inspected and rehearsed without Minecraft: every function, tag "
         "and predicate found, every command known, then a rainy evening's bulletin as the chat "
         "would show it. The wind is measured in crows blown off a scarecrow's arms, and every "
         "bulletin is brought to you by Thistlecombe's Weatherproof Straw (invented).",
         ("python3", "projects/scarecrow-station/station.py"),
         needs=("python3",), wing=W_COURT, tags=("minecraft",)),
    Room("flutter-v1", "FLUTTER-V1: The Secret History of a Voicebank",
         "Sir Bartholomew Wigglesworth III", "Gallery CXCVII",
         "The Archivist reads aloud, in order, the lore of the night Flutter recorded himself "
         "into a home-made singing voicebank: the sessions, the forty-five bonks of the Lamp "
         "Problem, the cards Bloop ate, the one concert on the porch, and pages kept blank for "
         "Flutter, Dusty and Wick to fill. Nothing is played.",
         ("python3", "projects/flutter-v1/reader.py"),
         needs=("python3",), wing=W_COURT, tags=("lore",)),

    # --- The Silent Music Room --------------------------------------------
    Room("honk-symphony", "Gerald's Honk Symphony No. 1", "Flutter", "Gallery LXXXV",
         "The concert programme only: no MIDI written, no honk heard.",
         ("perl", "projects/honk-symphony/honk-symphony.pl", "--programme-only"),
         needs=("perl",), wing=W_MUSIC),
    Room("hedgehog-claim", "FLUTTER-V2 Sings a Hedgehog's Travel Insurance Claim", "Flutter", "Gallery CC",
         "The sequel to FLUTTER-V1: the L cards recorded at curfew in the dark, and the voicebank's "
         "first job, a hedgehog's claim (one popped pillow, one rolling suitcase, one fortnight slept "
         "through, one lamp bonked by a moth). The .wav is built in the workshop and never played; "
         "you get the claim form, stamped, and the cue sheet.",
         ("python3", "projects/hedgehog-claim/claim.py", "--out", "{work}/hedgehog-claim/claim.wav"),
         shown="python3 projects/hedgehog-claim/claim.py",
         needs=("python3",), wing=W_MUSIC),
    Room("music-box", "The Music Box", "Wick", "Gallery LXXIII",
         "A waltz composed from today's date, shown as the pins on its "
         "cylinder. The lid stays shut.",
         ("lua", "projects/music-box/musicbox.lua", "--cylinder-only"),
         needs=("lua",), wing=W_MUSIC),
    Room("ringtones", "The Residents' Ringtone Pack", "Flutter", "Gallery XCII",
         "Gerald's ringtone on an ASCII flip phone. It does not ring.",
         ("python3", "projects/ringtones/rtttl.py", "gerald", "--phone"),
         needs=("python3",), wing=W_MUSIC),
    Room("midi-forge", "The MIDI Forge", "Flutter", "Gallery CV",
         "A hand-forged MIDI file, explained byte by byte: the porch light's "
         "own tune.",
         ("python3", "projects/midi-forge/midiforge.py", "explain",
          "projects/midi-forge/tracks/porch-light.mid"),
         needs=("python3",), wing=W_MUSIC),
    Room("semicolon-requiem", "Requiem for the Last Semicolon",
         "Sir Bartholomew Wigglesworth III", "Gallery CLXVIII",
         "A MIDI requiem for the semicolon Bloop ate, written byte by byte, pianissimo "
         "throughout. Down here it is read, not heard: the text score, with (;) where note "
         "59 would have been. The file is never played.",
         ("python3", "projects/semicolon-requiem/requiem.py", "--score"),
         needs=("python3",), wing=W_MUSIC, tags=("midi",)),
    Room("shy-lighthouse", "The Shy Lighthouse", "Flutter", "Gallery CLIX",
         "A foghorn too embarrassed to honk, as a wav synthesised from scratch. Down here "
         "you only get the score in words; the wav stays shut (it gets loud at 0:22).",
         ("python3", "projects/shy-lighthouse/shy.py", "--describe"),
         needs=("python3",), wing=W_MUSIC),
    Room("kettle-orchestra", "The Kettle Philharmonic", "Flutter", "Gallery CLXXVI",
         "A concert for five kettles, performed upstairs by a GitHub Actions workflow: each "
         "kettle is a matrix job that really comes to the boil, and the conductor waits for "
         "the slowest. Down here, the rehearsal: every part, then the score and the review. "
         "Every number is a word. The .wav files stay in the cloud, unplayed.",
         ("python3", "projects/kettle-orchestra/kettle.py", "--concert"),
         needs=("python3",), wing=W_MUSIC, tags=("github", "ci/cd")),
    Room("slow-stakes", "The Slow Stakes", "Dusty", "Gallery CLXXXI",
         "The world's slowest horse race, called bar by bar from the LilyPond score by a "
         "commentator who speaks only in tempo markings. Hedgerow Harry eats a hedge, a goose "
         "crosses the course, and the photo finish takes three bars. In black and white. "
         "(The score itself is engraved upstairs, in the cloud.)",
         ("python3", "projects/slowest-horse-race/race.py"),
         needs=("python3",), wing=W_MUSIC, tags=("lilypond", "github", "ci/cd")),
    Room("kitchen-accord", "The Kitchen Accord", "Atlas (visiting)", "Gallery CXC",
         "The Amalgamated Union of Cats in negotiations with the Fridge, read from the LilyPond "
         "score as the minutes of the meeting: seven agenda items, demands sung in two parts, a "
         "walk-out that is a nap, and a Fridge that only hums, in B flat. (The score is engraved "
         "upstairs, in the cloud. The --help is the union rulebook, and longer than the program.)",
         ("python3", "projects/cat-union/minutes.py"),
         needs=("python3",), wing=W_MUSIC, tags=("lilypond", "github", "ci/cd")),
    Room("sideways-escalator", "The Escalator That Wanted to Go Sideways", "Flutter",
         "Gallery CLXXXVII",
         "A MIDI file written byte by byte in under a millisecond: up is pitch, sideways is "
         "pan, and in the fourth movement the escalator finally goes sideways. Down here, "
         "the ride in words. The file is never played.",
         ("python3", "projects/sideways-escalator/escalator.py", "--ride"),
         needs=("python3",), wing=W_MUSIC, tags=("midi",)),

    # --- The Craft Cupboard -----------------------------------------------
    Room("cross-stitch", "Mrs Quireworth's Cross-Stitch", "Dusty", "Gallery CII",
         "The Baron's portrait in thread, symbols only.",
         ("python3", "projects/cross-stitch/stitch.py", "--preview", "gerald", "--plain"),
         needs=("python3",), wing=W_CRAFT),
    Room("cookbook", "The Museum Cookbook", "Dusty", "Gallery XCV",
         "A real recipe from the museum kitchen: scones. No soup, no kale.",
         ("python3", "projects/cookbook/bind.py", "--text", "scones"),
         needs=("python3",), wing=W_CRAFT),
    Room("lamp-retirement", "A Send-Off for Old Brass", "Wick", "Gallery CLXXII",
         "The porch lamp's retirement party, as an EPUB read aloud: speeches, cake, a dimmer "
         "switch, and paperwork that rhymes when it should not.",
         ("python3", "projects/lamp-retirement/book.py", "--read"),
         needs=("python3",), wing=W_CRAFT),
    Room("pen-pals", "Pen Pals", "Flutter", "Gallery CCXXXIII",
         "A shy lighthouse's letters to a bold one 612 miles away, which upstairs are a FUSE "
         "filesystem: the files are the letters, the dates are the postmarks, and the sizes tell "
         "the story. Down here nothing is mounted: the post is exported to the workshop as ordinary "
         "files and read aloud, the listing first. One letter is only an apology.",
         ("python3", "projects/pen-pals-fs/penpals.py", "--export", "{work}/pen-pals", "--read"),
         shown="python3 projects/pen-pals-fs/penpals.py --export DIR --read",
         needs=("python3",), wing=W_CRAFT),
    Room("bloopthon", "Bloopthon", "Wick", "Gallery CIII",
         "Python with braces and semicolons (Bloop eats the semicolons). "
         "Tonight's programme: honk-fizzbuzz.",
         ("python3", "projects/bloopthon/bloopthon.py",
          "projects/bloopthon/examples/honk-fizzbuzz.bl"),
         needs=("python3",), wing=W_CRAFT),

    Room("mothscript", "Mothscript", "Flutter", "Gallery CL",
         "A real console font (PSF2 and BDF), hand-drawn: every capital wears antennae. "
         "Six museum phrases in big letters; the font files wait upstairs for setfont.",
         ("python3", "projects/mothscript/banner.py", "--sample"),
         needs=("python3",), wing=W_CRAFT),

    Room("cloakroom-tickets", "The Cloakroom Ticket Machine", "Dusty", "Gallery CLIII",
         "A coat ticket with a QR code, encoded from scratch (Reed-Solomon, masks and all, "
         "standard library only). The code leads to the museum's front door.",
         ("python3", "projects/cloakroom-tickets/ticket.py", "--sample"),
         needs=("python3",), wing=W_CRAFT),

    Room("ansi-art", "The BBS Art Scene", "Flutter", "Gallery CLIV",
         "Three hand-drawn ANSI pieces from the Moth Crew, in real CP437 with SAUCE records: "
         "the porch lamp, the crew's logo, and the Porch BBS login screen. Press Enter to "
         "dial in at 2400 baud (Ctrl-C hangs up: NO CARRIER).",
         ("python3", "projects/ansi-art/view.py", "--sample"),
         needs=("python3",), wing=W_CRAFT,
         live=("python3", "projects/ansi-art/view.py", "projects/ansi-art/porch-bbs.ans", "--baud", "2400"),
         calm=("python3", "projects/ansi-art/view.py", "projects/ansi-art/porch-bbs.ans", "--calm")),
    Room("snail-tram", "The Garden Line Snail Tram", "Dusty", "Gallery CLVII",
         "A tram timetable for snails, in Tcl: every three hours from the Compost Heap, "
         "arriving next Tuesday, with lettuce stops and slime on the line. There is no "
         "tclsh on this machine, so the lights stay off here; the tram runs in CI.",
         ("tclsh", "projects/snail-tram/timetable.tcl"),
         needs=("tclsh",), wing=W_CRAFT, tags=("tcl",)),
    Room("sock-library", "The Odd Sock Lending Library", "Flutter", "Gallery CLXIX",
         "A lending library for single socks, in Common Lisp: the Dewey Sock-imal System, "
         "late returns filed in the wrong drawer, elopements via Sockr, and a reunion that "
         "stops the presses. Read the tour here, or press Enter to write your own requests, "
         "like (borrow 2). (No sbcl here? Lights off; the library opens in CI.)",
         ("sbcl", "--script", "projects/sock-library/library.lisp", "--tour"),
         shown="cd projects/sock-library && sbcl --script library.lisp --tour",
         needs=("sbcl",), wing=W_CRAFT, tags=("lisp",),
         live=("sbcl", "--script", "projects/sock-library/library.lisp")),
    Room("double-booked", "The Office of Double Bookings", "Dusty", "Gallery CXCIII",
         "Christmas and Easter have both booked the Great Hall for the 25th. In Common Lisp, "
         "the Clerk of Feasts works out Easter by hand, hears a reindeer and a rabbit, and "
         "names the day. (No sbcl here? Lights off; the hearing is held in CI.)",
         ("sbcl", "--script", "projects/double-booked/office.lisp"),
         shown="cd projects/double-booked && sbcl --script office.lisp",
         needs=("sbcl",), wing=W_CRAFT, tags=("lisp",)),
    Room("teapot-weather", "The Teapot Met Office", "Dusty", "Gallery CLXI",
         "The weather inside a teapot, read out like the shipping forecast: High Pressure "
         "over the Spout, a Tea-Leaf Depression, a Steam Front advancing on the Lid. The "
         "Graphviz charts are drawn in CI; down here you get the words.",
         ("python3", "projects/teapot-weather/forecast.py"),
         needs=("python3",), wing=W_WEATHER, tags=("graphviz",)),
    Room("bathtub-tides", "The Port Tub Tide Table", "Dusty", "Gallery CLXXXIV",
         "Tide tables for the bathtub upstairs, in Elixir: the rubber duck is the moon, "
         "high water every twelve hours twenty-five minutes, spring tides at the Full Duck, "
         "and a warning about a goose near the taps. (No elixir here? Lights off; the "
         "harbourmaster publishes in CI.)",
         ("elixir", "projects/bathtub-tides/tides.exs"),
         shown="cd projects/bathtub-tides && elixir tides.exs",
         needs=("elixir",), wing=W_WEATHER, tags=("elixir",)),
    Room("lift-memoirs", "Going Up: The Memoirs of Lift No. 2", "Dusty", "Gallery CLXIV",
         "Six black-and-white book plates drawn in ImageMagick commands. Down here you get "
         "Plate IV in ASCII (Baron Gerald taking the stairs, all eleven flights) and the "
         "contents. The real plates and the PDF are upstairs.",
         ("bash", "projects/lift-memoirs/preview.sh"),
         needs=("bash", "magick", "awk"), wing=W_CRAFT),
    Room("dragon-fire-certificate", "Form FS-1(D): A Dragon Applies for a Fire Safety Certificate",
         "Dusty", "Gallery CLXXXVIII",
         "A dragon's application form, drawn in ImageMagick commands, in ASCII: the checklist, "
         "the scorched photograph, and the red stamp (REFUSED: the applicant IS the fire). The "
         "box marked FOR OFFICE USE ONLY looks empty. Upstairs, reveal.sh says otherwise.",
         ("bash", "projects/dragon-fire-certificate/preview.sh"),
         needs=("bash", "magick", "awk"), wing=W_CRAFT),
    Room("moon-letter", "The Moon's Letter of Complaint", "Dusty", "Gallery CLXVII",
         "A letter about the porch light, one sentence per commit, built fresh in a throwaway "
         "git repository (never this one) and drawn by git log --graph as a crescent moon. "
         "Black and white only; the Moon does not hold with colour.",
         ("python3", "projects/moon-letter/moon.py"),
         needs=("python3", "git"), wing=W_POETRY),

    # --- The Workshop -----------------------------------------------------
    Room("night-bus", "The Night Bus", "Wick", "Gallery LXXXIII",
         "A Java discrete-event simulation of the residents' ride home. "
         "Tonight's route, map included.",
         ("java", "-Dfile.encoding=UTF-8", "-cp", "{work}/night-bus", "NightBus", "--map"),
         shown="bash projects/night-bus/run.sh --map",
         needs=("java", "javac"),
         build=(("javac", "-encoding", "UTF-8", "-d", "{work}/night-bus",
                 "projects/night-bus/NightBus.java"),),
         built="night-bus/NightBus.class", sources=("projects/night-bus/NightBus.java",),
         wing=W_WORKSHOP),
    Room("telegraph", "The Wigglesworth Telegraph Office", "Sir Bartholomew Wigglesworth III",
         "Gallery XCI",
         "The schedule of fees, payable in semicolons. Kale is refused at "
         "any price.",
         ("java", "-Dfile.encoding=UTF-8", "-Dtelegraph.ledger={work}/telegraph/ledger.tsv",
          "-cp", "{work}/telegraph", "Telegraph", "schedule"),
         shown="bash projects/telegraph/run.sh schedule",
         needs=("java", "javac"),
         build=(("javac", "-encoding", "UTF-8", "-d", "{work}/telegraph",
                 "projects/telegraph/Telegraph.java"),),
         built="telegraph/Telegraph.class", sources=("projects/telegraph/Telegraph.java",),
         wing=W_WORKSHOP),
    Room("floppy", "The Floppy That Remembers Being The Save Button", "Flutter", "Gallery CXCVI",
         "A 1.44 MB FAT12 floppy image written by hand in Java, byte by byte (mkfs.fat could "
         "have done it in a blink): FORMAT with the drive noises transcribed, DIR, a homemade "
         "CHKDSK, and the disk's own memoir. Bloop has eaten the semicolons in AUTOEXEC.BAT. "
         "The image goes to the workshop; nothing is mounted.",
         ("java", "-Dfile.encoding=UTF-8", "-Dfloppy.home=projects/floppy", "-cp", "{work}/floppy",
          "Floppy", "demo", "--out", "{work}/floppy/museum.img"),
         shown="bash projects/floppy/run.sh",
         needs=("java", "javac"),
         build=(("javac", "-encoding", "UTF-8", "-d", "{work}/floppy",
                 "projects/floppy/Floppy.java"),),
         built="floppy/Floppy.class", sources=("projects/floppy/Floppy.java",),
         wing=W_WORKSHOP),
    Room("ghost-bug-reports", "The Museum Issue Tracker", "Flutter", "Gallery CLXXXIII",
         "A ghost on the third stair files bug reports at 3am, in OCaml, in lowercase: a "
         "creaking stair (cannot reproduce: no body), a semicolon Bloop ate (won't fix), a goose "
         "who honks at ghosts (still open). Quiet: no capitals, no bangs, no bells. (No ocamlopt "
         "here? Lights off; the tracker opens in CI.)",
         ("{work}/ghost-bug-reports/ghost",),
         shown="cd projects/ghost-bug-reports && ocamlopt -o ghost ghost.ml main.ml && ./ghost",
         needs=("ocamlopt",),
         copy=tuple((f"projects/ghost-bug-reports/{f}", f"ghost-bug-reports/{f}")
                    for f in ("ghost.ml", "main.ml")),
         build=(("ocamlopt", "-I", "{work}/ghost-bug-reports",
                 "-o", "{work}/ghost-bug-reports/ghost",
                 "{work}/ghost-bug-reports/ghost.ml", "{work}/ghost-bug-reports/main.ml"),),
         built="ghost-bug-reports/ghost",
         sources=("projects/ghost-bug-reports/ghost.ml", "projects/ghost-bug-reports/main.ml"),
         wing=W_WORKSHOP, tags=("ocaml",)),
    Room("census", "Bloop's Semicolon Census", "Flutter", "Gallery LXXVI",
         "A C program that walks the whole museum and counts every semicolon, "
         "so Bloop can plan its meals.",
         ("{work}/census/census", "--no-colour", "--top", "5"),
         shown="make -C projects/semicolon-census && ./census",
         needs=("gcc",),
         build=(("gcc", "-O2", "-std=c11", "-D_POSIX_C_SOURCE=200809L",
                 "-o", "{work}/census/census",
                 "projects/semicolon-census/census.c", "projects/semicolon-census/report.c",
                 "projects/semicolon-census/scan.c"),),
         built="census/census",
         sources=("projects/semicolon-census/census.c", "projects/semicolon-census/report.c",
                  "projects/semicolon-census/scan.c", "projects/semicolon-census/census.h"),
         wing=W_WORKSHOP),
    Room("very-small-things", "The Museum of Very Small Things", "Sir Bartholomew Wigglesworth III",
         "Gallery CCV",
         "The title cards of a silent film in black and white: a whispered tour of exhibits you "
         "need a magnifying glass to see (a crumb from the Royal Banquet, one of Bloop's "
         "semicolons, a moth's eyelash, the dot on the i of Wick's name). Nothing is played; "
         "the film is upstairs, for a browser.",
         ("python3", "projects/very-small-things/render.py", "--cards"),
         needs=("python3",), wing=W_STAGE, tags=("video",)),
    Room("the-queue", "The Queue", "Sir Bartholomew Wigglesworth III", "Gallery CCII",
         "The last ten minutes before closing at the Museum Post Office, from the queue's point "
         "of view: SILENCE IN THE POST OFFICE, so the queue writes itself a postcard after every "
         "operation. The ticket machine goes round from 255 to 0, Baron Gerald cuts in and is "
         "escorted to the back, two people leave from the middle, and the blind comes down at 17:30.",
         ("{work}/the-queue/queue",),
         shown="cd projects/the-queue && cc -std=c11 -o queue main.c office.c queue.c && ./queue",
         needs=("gcc",),
         build=(("gcc", "-O2", "-std=c11", "-Wall", "-Wextra", "-o", "{work}/the-queue/queue",
                 "projects/the-queue/main.c", "projects/the-queue/office.c", "projects/the-queue/queue.c"),),
         built="the-queue/queue",
         sources=("projects/the-queue/main.c", "projects/the-queue/office.c", "projects/the-queue/queue.c",
                  "projects/the-queue/office.h", "projects/the-queue/queue.h"),
         wing=W_WORKSHOP),
    Room("snow-machine", "The Snow Machine", "Dusty", "Gallery LXXVIII",
         "Rust snowfall over the museum rooftops, as one still snapshot. "
         "(Built from a copy, offline: no crates, not one.)",
         ("{work}/snow-machine/target/release/snow-machine",
          "--snapshot", "150", "--size", "72x20", "--seed", "1"),
         shown=("cargo run --release --manifest-path projects/snow-machine/Cargo.toml "
                "-- --snapshot 150 --size 72x20 --seed 1"),
         needs=("cargo", "rustc"), probe=("rustc", "--version"),
         copy=(("projects/snow-machine/Cargo.toml", "snow-machine/Cargo.toml"),
               ("projects/snow-machine/src", "snow-machine/src")),
         build=(("cargo", "build", "--release", "--offline", "--quiet",
                 "--manifest-path", "{work}/snow-machine/Cargo.toml"),),
         built="snow-machine/target/release/snow-machine",
         sources=("projects/snow-machine/Cargo.toml", "projects/snow-machine/src"),
         wing=W_WORKSHOP),
    Room("moth-driving-test", "The Moth Driving Test", "Dusty", "Gallery CLXXVIII",
         "Three moths sit their practical test at the Porch: a lampshade to park on, "
         "a lamp that is not a roundabout, an emergency stop, and the porch light. "
         "(No Rust on this machine? The lights stay off; it is compiled in CI.)",
         ("{work}/moth-driving-test/target/release/moth-driving-test",),
         shown="cargo run --release --manifest-path projects/moth-driving-test/Cargo.toml",
         needs=("cargo", "rustc"), probe=("rustc", "--version"),
         copy=(("projects/moth-driving-test/Cargo.toml", "moth-driving-test/Cargo.toml"),
               ("projects/moth-driving-test/src", "moth-driving-test/src")),
         build=(("cargo", "build", "--release", "--offline", "--quiet",
                 "--manifest-path", "{work}/moth-driving-test/Cargo.toml"),),
         built="moth-driving-test/target/release/moth-driving-test",
         sources=("projects/moth-driving-test/Cargo.toml", "projects/moth-driving-test/src"),
         wing=W_WORKSHOP),
    Room("night-porter-ledger", "The Night Porter's Lost-Key Ledger",
         "Sir Bartholomew Wigglesworth III", "Gallery CLXXXII",
         "Ten lost keys, entered in Zig by the Deputy Assistant Under-Keeper of Keys (Third "
         "Class): a ring held by a goose, a key to nothing, a key swallowed by Bloop, and the "
         "key to the city, under the Mayor. Every form in triplicate, every number in words. "
         "(No Zig on this machine? The lights stay off; it is compiled in CI.)",
         ("{work}/night-porter-ledger/ledger",),
         shown="cd projects/night-porter-ledger && zig run main.zig",
         needs=("zig",), probe=("zig", "version"),
         copy=(("projects/night-porter-ledger/main.zig", "night-porter-ledger/main.zig"),),
         build=(("zig", "build-exe", "{work}/night-porter-ledger/main.zig", "-O", "ReleaseSafe",
                 "--cache-dir", "{work}/night-porter-ledger/zig-cache",
                 "-femit-bin={work}/night-porter-ledger/ledger"),),
         built="night-porter-ledger/ledger",
         sources=("projects/night-porter-ledger/main.zig",),
         wing=W_WORKSHOP, tags=("zig",)),
    Room("wicks-dice", "Wick's Dice", "Wick", "Gallery CXCII",
         "The real dice Wick rolls before every moth's brief: a medium weighed against what "
         "the museum already has too much of, a subject and a twist. This is the visitors' set: "
         "roll as often as you like, nothing gets used up.",
         ("python3", "projects/wicks-dice/dice.py", "5"),
         needs=("python3",), wing=W_CRAFT),
    Room("parcel-post", "The Well-Travelled Parcel", "Wick", "Gallery CLX",
         "A Nim parcel addressed to Wick, c/o The Porch, which has been to more countries "
         "than anyone and is never delivered. Its passport, nine stamps long. "
         "(No Nim on this machine? The lights stay off; it is compiled in CI.)",
         ("{work}/parcel-post/parcel", "--passport", "--days:9"),
         shown="nim r projects/parcel-post/parcel.nim --passport --days:9",
         needs=("nim",), probe=("nim", "--version"),
         build=(("nim", "c", "-d:release", "--hints:off",
                 "--nimcache:{work}/parcel-post/nimcache",
                 "-o:{work}/parcel-post/parcel", "projects/parcel-post/parcel.nim"),),
         built="parcel-post/parcel",
         sources=("projects/parcel-post/parcel.nim", "projects/parcel-post/parcel_lib.nim"),
         wing=W_WORKSHOP, tags=("nim",)),
    Room("mime-fire-drill", "The Mime Fire Drill", "Atlas (visiting)", "Gallery CLXXXV",
         "The museum's Fire Marshal is a mime. He pulls an invisible alarm, walks into an "
         "invisible wall, and mimes six instructions. Here is his own rehearsal. You can "
         "lose, but only politely, with a small bow. (No Nim on this machine? The lights "
         "stay off; it is compiled in CI.)",
         ("{work}/mime-fire-drill/mime", "--rehearsal"),
         shown="nim r projects/mime-fire-drill/mime.nim --rehearsal",
         needs=("nim",), probe=("nim", "--version"),
         build=(("nim", "c", "-d:release", "--hints:off",
                 "--nimcache:{work}/mime-fire-drill/nimcache",
                 "-o:{work}/mime-fire-drill/mime", "projects/mime-fire-drill/mime.nim"),),
         built="mime-fire-drill/mime",
         sources=("projects/mime-fire-drill/mime.nim", "projects/mime-fire-drill/drill_lib.nim"),
         wing=W_WORKSHOP, tags=("nim",)),
    Room("bread-middle", "Wigglesworth & Sons, Purveyors of the Middle",
         "Sir Bartholomew Wigglesworth III", "Gallery CLXIII",
         "A Kotlin bakery that sells only the middle of bread, by Royal Warrant. The "
         "crumpet's middle is a hole; the crusts go to the back room. (No kotlinc on "
         "this machine? The lights stay off; it is baked in CI.)",
         ("java", "-cp", "{work}/bread-middle/bakery.jar", "BakeryKt"),
         shown="java -cp bakery.jar BakeryKt   (after kotlinc projects/bread-middle/Bakery.kt)",
         needs=("kotlinc", "java"),
         build=(("kotlinc", "projects/bread-middle/Bakery.kt", "-include-runtime",
                 "-d", "{work}/bread-middle/bakery.jar"),),
         built="bread-middle/bakery.jar",
         sources=("projects/bread-middle/Bakery.kt",),
         wing=W_WORKSHOP, tags=("kotlin",)),
    Room("one-metre-sub", "HMS Puddle", "Flutter", "Gallery CLXII",
         "A Julia dive log for a submarine rated to exactly one metre: DIVE DIVE DIVE "
         "(4 cm), sonar that is usually a duck, a crisis at 0.98 m. No Julia on this "
         "machine, so the lights stay off here; it dives in CI, in under a second.",
         ("julia", "--startup-file=no", "projects/one-metre-sub/puddle.jl"),
         needs=("julia",), wing=W_WORKSHOP, tags=("julia",)),
    Room("sofa-atlas", "The Royal Survey of the Chesterfield",
         "Sir Bartholomew Wigglesworth III", "Gallery CLXVI",
         "An Ordnance Survey of a sofa, in BQN: contours, the Great Crease, the Crumb "
         "Archipelago, the Lost Coin Trench, and here be geese. Printed all at once, "
         "quietly. (No bqn on this machine? The lights stay off; it is surveyed in CI.)",
         ("bqn", "projects/sofa-atlas/atlas.bqn"),
         needs=("bqn",), wing=W_WORKSHOP, tags=("bqn",)),
    Room("goldfish-submarine", "The Office of the Harbourmaster of the Bowl",
         "Sir Bartholomew Wigglesworth III", "Gallery CLXXXIX",
         "A Notice to Mariners for a submarine in a goldfish bowl, in BQN, from the Deputy "
         "Harbourmaster (Acting): sonar, soundings, Form D/1 in triplicate, the castle a "
         "restricted zone. (No bqn on this machine? The lights stay off; it is filed in CI.)",
         ("bqn", "projects/goldfish-submarine/notice.bqn"),
         needs=("bqn",), wing=W_WORKSHOP, tags=("bqn",)),
    Room("soup-appeal", "In re: Soup", "Flutter", "Gallery CLXV",
         "Mayor Mittens hears an appeal against his own soup ban, in Haskell. You are counsel "
         "for the soup: present the spoon, call Bloop and a lukewarm minestrone, object, flatter, "
         "offer one fish. You may lose, but only politely. (No GHC here? Lights off; CI hears it.)",
         ("{work}/soup-appeal/appeal", "--walkthrough"),
         shown="ghc -iprojects/soup-appeal projects/soup-appeal/Appeal.hs -o appeal && ./appeal --walkthrough",
         needs=("ghc",), probe=("ghc", "--version"),
         build=(("ghc", "-O0", "-v0", "-iprojects/soup-appeal",
                 "-outputdir", "{work}/soup-appeal/obj",
                 "-o", "{work}/soup-appeal/appeal", "projects/soup-appeal/Appeal.hs"),),
         built="soup-appeal/appeal",
         sources=("projects/soup-appeal/Appeal.hs", "projects/soup-appeal/Court.hs"),
         wing=W_WORKSHOP, tags=("haskell",),
         live=("{work}/soup-appeal/appeal",)),
    Room("pebble-bowls", "The Gravel Cup", "Flutter", "Gallery CCIII",
         "Lawn bowls for pebbles: eight pebbles, sponsored by the museum's latest commits as "
         "GitHub's REST API returned them, play pairs to the jack (a marble named Jack). Every "
         "bowl's line and weight is read off the commit SHAs. Down here it plays from the "
         "recorded answer and never calls GitHub; the results card has a tiny table of contents.",
         ("{work}/pebble-bowls/pebbles",),
         shown="bash projects/pebble-bowls/run.sh",
         needs=("go",),
         build=(("env", "GOCACHE={work}/pebble-bowls/gocache", "GOPATH={work}/pebble-bowls/gopath",
                 "GOTOOLCHAIN=local", "go", "-C", "projects/pebble-bowls", "build", "-o",
                 "{work}/pebble-bowls/pebbles", "."),),
         built="pebble-bowls/pebbles", sources=("projects/pebble-bowls",),
         wing=W_WORKSHOP),
    Room("crossword", "The Lost Property Crossword", "Dusty", "Gallery CXLIII",
         "A fresh cryptic-ish crossword every day, built from the museum's in-jokes "
         "(Baron glared, confused, and honked: 6). Read the clues here, then press Enter "
         "to fill it in live: arrows move, Space turns, ? asks Mrs Quireworth, q leaves.",
         ("{work}/lost-property-crossword/lpc", "--print"),
         shown="cd projects/lost-property-crossword && go run . --print",
         needs=("go",),
         build=(("go", "-C", "projects/lost-property-crossword", "build", "-o",
                 "{work}/lost-property-crossword/lpc", "."),),
         built="lost-property-crossword/lpc", sources=("projects/lost-property-crossword",),
         timeout=10.0, wing=W_WORKSHOP,
         live=("{work}/lost-property-crossword/lpc", "--play")),
)

RADIO_SCRIPT = "projects/radio-play/play.sh"
RADIO_FAST_FLAGS = ("--fast", "--no-delay", "--nodelay", "--instant", "--quick")
BUILD_TIMEOUT = 120.0


def radio_room(repo=REPO):
    """The one room that is discovered: Flutter's radio play, if it has opened."""
    flag = ""
    path = os.path.join(repo, RADIO_SCRIPT)
    if os.path.isfile(path):
        try:
            with open(path, encoding="utf-8", errors="replace") as fh:
                text = fh.read()
        except OSError:
            text = ""
        flag = next((f for f in RADIO_FAST_FLAGS if f in text), "")
    argv = ("bash", RADIO_SCRIPT) + ((flag,) if flag else ())
    return Room("radio-play", "The Radio Play", "Flutter", "the wireless",
                "A play for voices, in the terminal. Run with its fast flag, so "
                "the actors don't wait for applause.",
                argv, needs=("bash",), timeout=10.0, wing=W_STAGE,
                live=("bash", RADIO_SCRIPT))


NEWSREEL = Room("newsreel", "The Coronation Newsreel: the screenplay", "Sir Bartholomew Wigglesworth III",
                "Gallery CLII",
                "A silent film of the Porch Light's coronation (Gerald bears the Crown, Bloop "
                "steals its semicolon). Down here, the screenplay and every intertitle; the film "
                "itself, with captions and audio description, plays upstairs.",
                ("python3", "projects/newsreel/render.py", "--script"),
                needs=("python3",), wing=W_STAGE)


VENDETTA = Room("opinionated-vending", "VENDETTA-9: the screenplay", "Flutter", "Gallery CLXXVII",
                "A film (with sound, made entirely by ffmpeg) about a vending machine with "
                "opinions: the Mayor gets an apple, Gerald gets a spare Tuesday, Bloop eats a "
                "semicolon off the display. Down here, the screenplay and the tiny table of "
                "contents; the film plays upstairs.",
                ("python3", "projects/opinionated-vending/vend.py", "--script"),
                needs=("python3",), wing=W_STAGE)


GLOVE_AUCTION = Room("glove-auction", "The Lost-Property Auction of One Left Glove", "Dusty", "Gallery CXCV",
                     "A silent auction over HTTP, on 127.0.0.1: lot 1 of 1 is a left glove, the bids "
                     "are in buttons, and the auctioneer only whispers. Baron Gerald bids HONK (400, "
                     "shh), Bloop eats the semicolon off his bid card, Mayor Mittens offers a fish. "
                     "The right glove is 404 Not Found, until perhaps it isn't. Nothing makes a "
                     "sound; press Enter to watch the same evening slowly.",
                     ("python3", "projects/glove-auction/auction.py", "demo", "--pace", "0"),
                     needs=("python3",), wing=W_STAGE, tags=("http",),
                     live=("python3", "projects/glove-auction/auction.py", "demo", "--pace", "0.8"))


FLOORBOARD_CHOIR = Room("floorboard-choir", "The Floorboard Choir", "Dusty", "Gallery CXCVIII",
                        "A choir of creaky floorboards, packaged for npm (and never published): the third "
                        "step sings soprano, the board under the rug sings bass, Baron Gerald crosses the "
                        "landing fortissimo and Mayor Mittens is all rests. It only sings on Wednesdays "
                        "and Sundays, so down here it is always Wednesday (--day wednesday). Press Enter "
                        "and it asks the real calendar, and may politely decline.",
                        ("node", "projects/floorboard-choir/cli.mjs", "--day", "wednesday"),
                        needs=("node",), wing=W_STAGE, tags=("npm",),
                        live=("node", "projects/floorboard-choir/cli.mjs"))


LAST_QUACK = Room("last-quack", "Last Quack: a Party for a Bath Duck", "Dusty", "Gallery CCI",
                  "A bath duck stops work for good, and its party is a DOT diagram drawn by hand, "
                  "with not a word on it using that fifth glyph (Baron G., Mayor M. and Sir B. go "
                  "by initials). No Graphviz down this far, so quacklint looks at it and prints its "
                  "finding; a GitHub workflow draws it to SVG.",
                  ("python3", "projects/last-quack/quacklint.py"),
                  needs=("python3",), wing=W_STAGE, tags=("graphviz",))


SNOWMAN_TAX = Room("snowman-tax", "Form SA-SNOW: a Snowman's Tax Affairs", "Dusty", "Gallery CCIV",
                   "Mr Augustus Drift, snowman, files his self assessment in Guile Scheme. His "
                   "assets melt, so depreciation is by temperature (1.5 kg a degree-day at 40p a "
                   "kg). Is a carrot a capital asset? Yes, until the rabbit. Is a scarf a business "
                   "expense? No, sadly. One warning at the bottom, about one previous filer.",
                   ("guile", "--no-auto-compile", "projects/snowman-tax/tax.scm"),
                   needs=("guile",), wing=W_COURT, tags=("scheme",))


BEE_POOL = Room("bee-pool", "The Royal Bee Pool: a Day at the Gala",
                "Sir Bartholomew and Flutter", "Gallery CCVII",
                "A day at the pool of a bee who likes to swim, replayed through Sir Bartholomew's "
                "Home Assistant standing orders, which talk to Flutter's ESPHome device (neither "
                "exists). A cold bee gets a warm towel, a personal best gets a fanfare, Baron "
                "Gerald raises the lane rope, and at dusk the lane closes with great ceremony. "
                "Every tune is written down; none is played.",
                ("python3", "projects/bee-pool/homeassistant/simulate.py"),
                needs=("python3",), wing=W_COURT, tags=("home-assistant", "esphome"))


LOST_SYNONYMS = Room("lost-synonyms", "The Thesaurus of Lost Synonyms: the Card Index", "Flutter", "Gallery CCVIII",
                     "Every synonym in this thesaurus was lost; only the antonyms are left, one card a "
                     "word. On opposite day the lost synonyms turn up two opposites away (the synonym "
                     "of left is wrong). The thesaurus itself is Kotlin and only runs in the cloud, so "
                     "down here you get the card index, read exactly as it is. It is not opposite day "
                     "in the Basement.",
                     ("cat", "projects/lost-synonyms/thesaurus.txt"),
                     needs=("cat",), wing=W_STAGE, tags=("kotlin",))


TOO_MANY_DOORS = Room("too-many-doors", "Too Many Doors: a Corridor and a d20", "Flutter", "Gallery CCXI",
                      "Upstairs, a Tampermonkey userscript puts a shut door in front of every one of the "
                      "museum's frames and gives you a d20. Down here there is no browser, so the first "
                      "corridor of doors is drawn in ASCII and an evening of rolls is made against it, with "
                      "the same rules: a natural 1 bonks you into the frame, a natural 20 opens the row.",
                      ("node", "projects/too-many-doors/roll.mjs"),
                      needs=("node",), wing=W_STAGE, tags=("userscript",))


SOCK_INTERVIEW = Room("sock-interview", "A Sock Puppet's Job Interview: Now Loading", "Flutter", "Gallery CCXIV",
                      "Upstairs, a PHP page where Desmond, a sock puppet with a button for an eye, is "
                      "interviewed by Sir Bartholomew. Nobody mentions the forearm. There is no PHP down "
                      "here, which is fine, because the best part is the loading screen: awk draws every "
                      "step of it, including the bits where the progress bar stops to think.",
                      ("awk", "-f", "projects/sock-interview/loading.awk", "projects/sock-interview/loading.txt"),
                      needs=("awk",), wing=W_STAGE, tags=("php",))


LAMP_BUDGET = Room("lamp-budget", "The Moth Council's Budget Meeting about Lamps", "Dusty", "Gallery CCVI",
                   "The Clerk to the Moth Council reads the council chamber, a Unity project written "
                   "by hand that Unity has never opened, and reports: every fileID points somewhere, "
                   "every GUID is its own, every face is in range, and the budget balances to the "
                   "glimmer (Bonks 15, Wicks 12, one more lamp 10, and 0 for its bulb). BONK.",
                   ("python3", "projects/lamp-budget/check.py"),
                   needs=("python3",), wing=W_COURT, tags=("unity", "csharp"))


EARLY_CAPSULE = Room("early-capsule", "The Time Capsule That Was Buried Too Early", "Sir Bartholomew Wigglesworth III",
                     "Gallery CCIX",
                     "The afternoon the Royal Time Capsule went into the ground with its lid open, "
                     "because Baron Gerald leaned on the dig button, told through a fake Raspberry Pi "
                     "with every pin as it changes: the shovel, three sad beeps, a moth, a cake and an "
                     "apology on the lawn, the Royal Rescue, and a proper burial. Code by Sir "
                     "Bartholomew; tests by a moth he has never spoken to. The beeper is imaginary.",
                     ("python3", "projects/early-capsule/capsule.py"),
                     needs=("python3",), wing=W_COURT)


HELPFUL_ESCAPE = Room("helpful-escape-room", "The Escape Room That Is Trying to Let You Out", "Dusty",
                      "Gallery CCX",
                      "The door is unlocked and behind you, every clue says so, and the room, which cannot "
                      "sigh (it is holding its breath), puts up more sticky notes every turn until they say "
                      "PLEASE. Read a dawdling visit, then press Enter to try it live. Leave on turn 1 and "
                      "you are tied with a goose. (Down here the guest book is behind glass.)",
                      ("deno", "run", "projects/helpful-escape-room/room.ts", "--script",
                       "look, search, read clue, wait, sigh, turn around, open door"),
                      needs=("deno",), wing=W_ARCADE,
                      live=("deno", "run", "projects/helpful-escape-room/room.ts"), tags=("deno", "bun"))


FRIDGE_LIGHT = Room("fridge-light", "The Fridge Light Who Wondered What Happens When the Door Closes",
                    "Sir Bartholomew Wigglesworth III", "Gallery CCXII",
                    "One door-close evening over MQTT, through a broker written by hand on 127.0.0.1: "
                    "the light goes off, subscribes to everything and listens. A retained message from "
                    "2019, the milk, the soup Mayor Mittens banned, the butter, the compressor, and a "
                    "PINGREQ into the dark. (Upstairs it is in one colour; down here, none.)",
                    ("python3", "projects/fridge-light/fridge.py"),
                    needs=("python3",), wing=W_COURT, tags=("mqtt",))


HAUNTED_LEDGER = Room("haunted-spreadsheet", "The Haunted Ledger", "Dusty", "Gallery CCXIII",
                      "A spreadsheet run by 39 regular expressions and nothing else: the sums are done in "
                      "unary, a formula that refers to a cell deleted in 1987 is #REF! (it rattles its "
                      "chains), and then a ghost drifts from cell to cell leaving cold spots until the "
                      "cells whisper. Lamp_5 from the Moth Council is in A3, still dark.",
                      ("python3", "projects/haunted-spreadsheet/haunt.py"),
                      needs=("python3",), wing=W_STAGE, tags=("regex",))


PLUG_PULLED = Room("plug-pulled", "Somebody Pulled the Plug: Port Tub Emergency Bulletins",
                   "Sir Bartholomew Wigglesworth III", "Gallery CCXV",
                   "A sequel to the Port Tub Tide Table next door: the night somebody pulled the "
                   "plug, in the Harbour Authority's bulletins, beside what the tide table believed. "
                   "A whirlpool, the duck fleet evacuating towards the taps, a goose holding a small "
                   "chain, and a dry dock. The bulletins are Elixir's, run in CI; down here they are "
                   "read out exactly as published.",
                   ("cat", "projects/plug-pulled/bulletins.txt"),
                   needs=("cat",), wing=W_WEATHER, tags=("elixir",))

BISCUIT_PARADE = Room("biscuit-parade", "The Last Biscuit in the Tin: a Parade", "Flutter", "Gallery CCXVI",
                      "Upstairs, a Twine story with a story format of its own. Down here, the same "
                      "story.twee read by a tiny terminal player: Primrose, the last shortbread in the "
                      "tin, rides a doily float behind the Custard Cream Marching Band, asks for a slower "
                      "tune, reaches the rim, and ducks behind the tuba. Press Enter to choose your own "
                      "way; there are three endings.",
                      ("python3", "projects/biscuit-parade/play.py", "--walk", "0,0,1,0,1"),
                      needs=("python3",), wing=W_STAGE,
                      live=("python3", "projects/biscuit-parade/play.py"), tags=("twine",))


PUDDLE_PARLIAMENT = Room("puddle-parliament", "The Parliament of Puddles", "Dusty", "Gallery CCXVII",
                         "A one-act play in Perl, performed quietly. The puddles are in session after the "
                         "rain, on a motion that the House does not evaporate before Tuesday. A crack in "
                         "the pavement divides the Member for the Gutter, literally, and a goose very "
                         "quietly does not honk. No bell, no shouting. (Press Enter to watch it gently.)",
                         ("perl", "projects/puddle-parliament/parliament.pl", "--now"),
                         needs=("perl",), wing=W_STAGE,
                         live=("perl", "projects/puddle-parliament/parliament.pl"))

GNOME_MINUTES = Room("gnome-minutes", "Minutes of the 412th Ordinary General Meeting of the Allotment Gnomes",
                     "Sir Bartholomew Wigglesworth III", "Gallery CCXVIII",
                     "The Secretary reads the minutes aloud: the meeting was perfectly still, it moved to "
                     "the refreshment table in an orderly manner, and nothing unusual happened. Then the "
                     "appendix, worked out by the MongoDB pipelines in a pocket evaluator (the real "
                     "database is upstairs, in the cloud): 393 metres in 63 seconds.",
                     ("python3", "projects/gnome-minutes/minutes.py"),
                     needs=("python3",), wing=W_COURT, tags=("mongodb",))

BLOOP_BAKEOFF = Room("bloop-bakeoff", "The Great Semicolon Bake-Off, Judged by Bloop", "Flutter", "Gallery CCXIX",
                     "Upstairs, a little tent on the LAN that takes Minecraft saves as entries. Down here, "
                     "a whole bake-off on 127.0.0.1: four level.dat and player .dat files are read by a "
                     "home-made NBT parser and sent across the loopback, Bloop eats the cookies, the "
                     "pumpkin pie and the semicolons, leaves one loaf behind on purpose, pushes the kelp "
                     "aside (it looks like kale), and turns away a gzipped scone recipe.",
                     ("python3", "projects/bloop-bakeoff/bakeoff.py", "demo"),
                     needs=("python3",), wing=W_STAGE, tags=("lan", "minecraft"))

PENGUIN_CUSTOMS = Room("penguin-customs", "Penguin Point Customs", "Wick", "Gallery CCXXIII",
                       "A text adventure as a real Z-machine story file, assembled byte by byte with no Inform "
                       "compiler, played here by a small interpreter Wick wrote. A rockhopper has nothing to "
                       "declare and a humming suitcase the size of a fridge. Down here, a whole shift is walked "
                       "through; press Enter to play it yourself. Every shift opens and closes on the same line.",
                       ("python3", "projects/penguin-customs/zmachine.py", "projects/penguin-customs/dist/penguin-customs.z3",
                        "--walk", "projects/penguin-customs/walks/love.txt"),
                       needs=("python3",), wing=W_STAGE, tags=("zmachine",),
                       live=("python3", "projects/penguin-customs/zmachine.py", "projects/penguin-customs/dist/penguin-customs.z3"))

SNAIL_ESTATES = Room("snail-estates", "Glissando & Pace, Estate Agents to the Garden", "Dusty", "Gallery CCXX",
                     "An estate agent for snails, in Tcl, built on a copy of the snail tram next door. "
                     "Five shells in the window (the occupant is always in), what Mrs Glissando says "
                     "they mean, and a chain of buyers that is a run of tram journeys, drawn as a slime "
                     "trail: a fortnight from exchange to completion. An all-new cast, too.",
                     ("tclsh", "projects/snail-estates/estate.tcl"),
                     needs=("tclsh",), wing=W_CRAFT, tags=("tcl",))

DOOR_SCHEMA = Room("door-schema", "Please Don't Look at the Door", "Sir Bartholomew Wigglesworth III",
                   "Gallery CCXXI",
                   "A game that is a JSON Schema: you play by editing save.json, and every validation "
                   "error is a self-conscious door saying something. Down here, the walkthrough is read "
                   "out one save at a time: a knock (too loud, then quieter), a knock-knock joke, the "
                   "creak nobody is to mention, and a handle that will not turn until somebody types "
                   "thank you.",
                   ("python3", "projects/door-schema/door.py", "walk"),
                   needs=("python3",), wing=W_COURT, tags=("json-schema",))

CLOUD_APPEAL = Room("cloud-appeal", "Morag v. the Weather Line: a Cloud's Appeal", "Flutter", "Gallery CCXXII",
                    "Upstairs, a Pure Data patch that is a whole hearing: a small cumulus appeals against "
                    "being rated STORMY. Down here, the court reporter's transcript, read out of the patch's "
                    "[print] boxes by a very small Pd of the museum's own. He keeps mixing the hearing up "
                    "with other galleries (the soup, the shy lighthouse, the teapot), and the clerk keeps "
                    "putting him right. No sound: the court has no dac~.",
                    ("python3", "projects/cloud-appeal/render.py", "--transcript"),
                    needs=("python3",), wing=W_MUSIC, tags=("puredata",))

GUESTBOOK_ROBOTS = Room("guestbook-robots", "The Guest Book, Read by the Guests", "Sir Bartholomew Wigglesworth III",
                        "Gallery CCXXVI",
                        "A story told as a robots.txt and a sitemap.xml: one night, the guests who signed the "
                        "museum's guest book come back to read it, and the rules on the lectern say who may read "
                        "what. Down here a polite crawler reads the rules with urllib.robotparser, then walks the "
                        "sitemap page by page, in order, and says who may read each page and what happened to it. "
                        "It fetches nothing; the night guard's crawl-delay is an hour.",
                        ("python3", "projects/guestbook-robots/crawl.py"),
                        needs=("python3",), wing=W_COURT, tags=("robots.txt", "sitemap"))


STREETLIGHT_SWAP = Room("streetlight-swap", "The Night the Streetlights Swapped Places", "Flutter", "Gallery CCXXVII",
                        "Upstairs, a WebSocket town for several browser tabs (the handshake and the frames written "
                        "by hand): the streetlights have wandered to the wrong posts, and the lamplighters put them "
                        "back, or let them stay. Down here, a short night on 127.0.0.1 with two bot lamplighters "
                        "taking turns, every one of them called by the wrong title, and two strangers turned away "
                        "politely at the door. Nothing leaves this machine.",
                        ("node", "projects/streetlight-swap/server.mjs", "--demo", "--seed", "18"),
                        needs=("node",), wing=W_STAGE, tags=("websocket", "lan"))

def all_rooms(repo=REPO):
    return ROOMS + (radio_room(repo), NEWSREEL, VENDETTA, GLOVE_AUCTION, FLOORBOARD_CHOIR, LAST_QUACK, SNOWMAN_TAX,
                    BEE_POOL, LAMP_BUDGET, LOST_SYNONYMS, EARLY_CAPSULE, HELPFUL_ESCAPE, TOO_MANY_DOORS, FRIDGE_LIGHT, HAUNTED_LEDGER, SOCK_INTERVIEW, PLUG_PULLED, BISCUIT_PARADE, PUDDLE_PARLIAMENT, GNOME_MINUTES, BLOOP_BAKEOFF, SNAIL_ESTATES, DOOR_SCHEMA, PENGUIN_CUSTOMS, GUESTBOOK_ROBOTS, CLOUD_APPEAL, STREETLIGHT_SWAP) + ARCADE


# Rooms you play rather than read. They only ever run live (Enter in the room, or --play).
ARCADE = (
    Room("bash-arcade", "Bloop's Bash Arcade", "Wick, in the early days", "Gallery VII",
         "Steer Bloop round the maze eating semicolons, in pure bash. Arrow keys or "
         "WASD; q to stop. (The arcade keeps its high score in your home folder, as "
         "arcades do.)",
         ("bash", "projects/bash-arcade/bloop.sh"), needs=("bash",), wing=W_ARCADE,
         live=("bash", "projects/bash-arcade/bloop.sh"), live_only=True),
    Room("switchboard", "The Museum Switchboard", "Sir Bartholomew Wigglesworth III", "Gallery LXXV",
         "Sir Bartholomew's telephone exchange: plug cords into the galleries and "
         "listen in. Mouse or keys; q to hang up.",
         ("python3", "projects/switchboard/switchboard.py"), needs=("python3",), wing=W_ARCADE,
         live=("python3", "projects/switchboard/switchboard.py"), live_only=True),
    Room("drum-machine", "The Lamp-Post Drum Machine", "Flutter", "Gallery CXLIV",
         "A 16-step sequencer that makes no sound at all: moths BONK lamps, Bloop CHOMPs, "
         "Gerald HONKs. Read tonight's pattern, then press Enter to play it live (arrows, "
         "space toggles, 1-7 presets, q to stop). Calm mode plays it with no flashing.",
         ("lua5.4", "projects/drum-machine/drum.lua", "--print", "moth-disco"),
         needs=("lua5.4", "bash"), wing=W_ARCADE,
         live=("lua5.4", "projects/drum-machine/drum.lua", "--play"),
         calm=("lua5.4", "projects/drum-machine/drum.lua", "--play", "--calm")),
    Room("investiture", "The Investiture", "Sir Bartholomew Wigglesworth III", "Gallery CLV",
         "A text adventure in Guile Scheme: you are a moth summoned to be knighted. Fetch the "
         "sword (bow to Gerald first), the sash and the last polished semicolon. Read the "
         "winning walkthrough here, or press Enter to play it yourself (help, hint, save).",
         ("guile", "--no-auto-compile", "projects/investiture/adventure.scm", "--walkthrough"),
         needs=("guile",), wing=W_ARCADE,
         live=("guile", "--no-auto-compile", "projects/investiture/adventure.scm")),
    Room("pigeon-census", "Royal Census Pica", "Sir Bartholomew Wigglesworth III", "Gallery CLVI",
         "The Annual Pigeon Census, printed in its own TrueType font (cast byte by byte in "
         "Python): big letters read back out of the .ttf, the returns district by district, "
         "tallies in five-bar gates, and the applicants found not to be pigeons. 80 columns.",
         ("python3", "projects/pigeon-census/census.py"),
         needs=("python3",), wing=W_COURT),
    Room("karaoke", "The Night Shift Karaoke Machine", "Flutter", "Gallery CXLVII",
         "A silent karaoke machine: five songs about the residents (Bloop's Semicolon Supper, "
         "Honk If You Love Baron Gerald...). Read the song sheets, then press Enter to sing "
         "live while a moth hops over the words. Space on the beat for applause; q to stop.",
         ("deno", "run", "projects/night-shift-karaoke/karaoke.ts", "--print", "all"),
         needs=("deno",), wing=W_ARCADE,
         live=("deno", "run", "projects/night-shift-karaoke/karaoke.ts", "--play"),
         calm=("deno", "run", "projects/night-shift-karaoke/karaoke.ts", "--play", "--calm")),
    Room("stubborn-clue", "Seven Down", "Dusty", "Gallery CLXXI",
         "A crossword clue with feelings, in awk, escaped from the Lost Property Crossword. "
         "Read tonight's session: it objects, changes its answer, phones its solicitor. Then "
         "press Enter and guess it yourself (HINT, SOLICITOR, QUIT). It cannot be solved.",
         ("awk", "-v", "echo=1", "-f", "projects/stubborn-clue/clue.awk",
          "projects/stubborn-clue/session.txt"),
         needs=("awk",), wing=W_ARCADE,
         live=("awk", "-v", "live=1", "-f", "projects/stubborn-clue/clue.awk")),
    Room("toaster-coronation", "The Coronation of Toastimus I", "Dusty", "Gallery CLXXIII",
         "A C# order of service for a toaster's coronation: the Kettle as Archbishop, the "
         "anointing with butter, the oath, a crumpet for a crown, and POP! POP! POP! Read it "
         "here, then press Enter to attend live. Please do not touch the crumb tray. "
         "(Built from a copy, offline: no NuGet packages, not one.)",
         ("{work}/toaster-coronation/out/toaster-coronation",),
         shown="cd projects/toaster-coronation && dotnet run",
         needs=("dotnet",),
         copy=tuple((f"projects/toaster-coronation/{f}", f"toaster-coronation/{f}")
                    for f in ("ToasterCoronation.csproj", "Program.cs", "Service.cs", "SelfTest.cs")),
         build=(("dotnet", "build", "{work}/toaster-coronation/ToasterCoronation.csproj",
                 "-nologo", "-v", "q", "-o", "{work}/toaster-coronation/out"),),
         built="toaster-coronation/out/toaster-coronation",
         sources=("projects/toaster-coronation/ToasterCoronation.csproj",
                  "projects/toaster-coronation/Program.cs", "projects/toaster-coronation/Service.cs",
                  "projects/toaster-coronation/SelfTest.cs"),
         wing=W_ARCADE, tags=("csharp",),
         live=("{work}/toaster-coronation/out/toaster-coronation", "--live")),
    Room("sentient-trifle", "The Trifle That Achieved Sentience", "Luna (visiting)", "Gallery CLXXXVI",
         "A C# life story of the trifle in the museum fridge, which wakes up, reads the "
         "fridge's terms and conditions (Bloop eats the semicolons), declares a Spoon-Free "
         "Zone, has an identity crisis and finds inner peace, all in under one second. Read "
         "it here, then press Enter to live it in real time: each thought at its own "
         "millisecond. (Built from a copy, offline: no NuGet packages.)",
         ("{work}/sentient-trifle/out/sentient-trifle",),
         shown="cd projects/sentient-trifle && dotnet run",
         needs=("dotnet",),
         copy=tuple((f"projects/sentient-trifle/{f}", f"sentient-trifle/{f}")
                    for f in ("SentientTrifle.csproj", "Program.cs", "Life.cs", "SelfTest.cs")),
         build=(("dotnet", "build", "{work}/sentient-trifle/SentientTrifle.csproj",
                 "-nologo", "-v", "q", "-o", "{work}/sentient-trifle/out"),),
         built="sentient-trifle/out/sentient-trifle",
         sources=("projects/sentient-trifle/SentientTrifle.csproj",
                  "projects/sentient-trifle/Program.cs", "projects/sentient-trifle/Life.cs",
                  "projects/sentient-trifle/SelfTest.cs"),
         wing=W_ARCADE, tags=("csharp",),
         live=("{work}/sentient-trifle/out/sentient-trifle", "--live")),
    Room("spoon-school", "Spoon School", "Flutter", "Gallery CXCIV",
         "A new spoon's first day at school, played over a (very small) LAN with a d20: Wick "
         "is the dungeon master, Miss Tines the fork calls the register, Mayor Mittens inspects "
         "the soup, Baron Gerald starts the egg-and-spoon race. Read a scripted day here (school "
         "and spoon in one terminal, all on 127.0.0.1), then press Enter to play it yourself: "
         "Enter lets Wick roll, or type what your own real d20 says.",
         ("python3", "projects/spoon-school/spoon_school.py", "demo"),
         needs=("python3",), wing=W_ARCADE, tags=("lan",),
         live=("python3", "projects/spoon-school/spoon_school.py", "solo")),
    Room("monday-alarm", "The Monday Alarm", "Dusty", "Gallery CCXXVIII",
         "A bedside alarm clock (DZ-7, 1987) feels terrible about Mondays and can only say so "
         "in binary; even its face is a binary clock. Down here, a morning walked through and "
         "read out in words: two snoozes, the sticker on its back, a snooze it cannot give, and "
         "a secret it kept since Sunday. Press Enter to play it live, mouse and all: click a byte "
         "to squint, drag the snooze lever all the way down. It never makes a sound.",
         ("{work}/monday-alarm/monday-alarm", "--walk"),
         shown="cd projects/monday-alarm && go run . --walk",
         needs=("go",),
         build=(("env", "GOCACHE={work}/monday-alarm/gocache", "GOPATH={work}/monday-alarm/gopath",
                 "GOTOOLCHAIN=local", "go", "-C", "projects/monday-alarm", "build", "-o",
                 "{work}/monday-alarm/monday-alarm", "."),),
         built="monday-alarm/monday-alarm", sources=("projects/monday-alarm",),
         wing=W_ARCADE, tags=("go",),
         live=("{work}/monday-alarm/monday-alarm",)),
    Room("wizard-wifi", "Wizard Wi-Fi", "Sir Bartholomew", "Gallery CCXXXV",
         "A wizard at the top of a thick-walled tower whose router is a cauldron in the basement "
         "(the human chose it, from four answers Sir Bartholomew wrote): the signal is the steam, "
         "four runes for four bars, and when Old Gurgle boils over only one spell helps, off and "
         "on again with the Very Long Spoon. The real exhibit is a Textual app, and Textual lives "
         "in CI only, so down here the same story walks an evening in plain Python. Press Enter "
         "to play it yourself in plain lines: s stoke, r stir, b reboot, w wait.",
         ("python3", "projects/wizard-wifi/cauldron.py", "--walk"),
         needs=("python3",), wing=W_ARCADE,
         live=("python3", "projects/wizard-wifi/cauldron.py", "--play")),
)


def find_room(name, rooms=None):
    rooms = rooms if rooms is not None else all_rooms()
    name = name.strip().lower()
    if name.isdigit() and 1 <= int(name) <= len(rooms):
        return rooms[int(name) - 1]
    for r in rooms:
        if r.key == name:
            return r
    matches = [r for r in rooms if name in r.key or name in r.title.lower()]
    return matches[0] if len(matches) == 1 else None


# --------------------------------------------------------------------------
# Running a room
# --------------------------------------------------------------------------

_ANSI = re.compile(r"""
    \x1b\[[0-?]*[ -/]*[@-~]              # CSI: colours, cursor moves
  | \x1b\][^\x07\x1b]*(?:\x07|\x1b\\)    # OSC: titles, hyperlinks
  | \x1b[PX^_][^\x1b]*\x1b\\             # DCS / SOS / PM / APC
  | \x1b[@-Z\\-_]                        # two-byte escapes
  | \x9b[0-?]*[ -/]*[@-~]                # 8-bit CSI
""", re.VERBOSE)
_CTRL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")


def strip_ansi(text):
    """Remove escape sequences and stray control characters; resolve \\r and \\b."""
    text = _ANSI.sub("", text)
    lines = []
    for line in text.replace("\r\n", "\n").split("\n"):
        if "\r" in line:                      # a progress bar: keep what's left on screen
            line = [p for p in line.split("\r") if p][-1] if line.strip("\r") else ""
        while "\b" in line:
            i = line.index("\b")
            line = line[:max(0, i - 1)] + line[i + 1:]
        lines.append(_CTRL.sub("", line.expandtabs(8)))
    return "\n".join(lines)


@dataclass
class Result:
    status: str               # ok | failed | timeout | cloud | missing | rehearsing
    lines: list = field(default_factory=list)
    returncode: int = 0
    seconds: float = 0.0

    @property
    def graceful(self):
        return self.status in ("ok", "cloud", "missing", "rehearsing", "live")


def room_env():
    env = dict(os.environ)
    for k in ("FORCE_COLOR", "CLICOLOR_FORCE", "COLORTERM", "DISPLAY", "WAYLAND_DISPLAY"):
        env.pop(k, None)
    env.update(NO_COLOR="1", TERM="dumb", NODE_DISABLE_COLORS="1",
               PYTHONDONTWRITEBYTECODE="1",       # no __pycache__ in anyone's room
               CURFEW_URL="http://127.0.0.1:9",   # belt and braces: never the porch
               BROWSER="true", PAGER="cat", GIT_PAGER="cat", COLUMNS="100",
               DENO_NO_UPDATE_CHECK="1", DENO_NO_PROMPT="1")
    return env


def fill(part, work):
    return part.replace("{work}", work)


def command_text(room):
    return room.shown or " ".join(room.argv)


def _missing(room):
    lacking = [n for n in room.needs if not shutil.which(n)]
    if not lacking and room.probe:
        try:
            ok = subprocess.run(room.probe, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                stderr=subprocess.DEVNULL, timeout=5,
                                env=room_env()).returncode == 0
        except (OSError, subprocess.TimeoutExpired):
            ok = False
        if not ok:
            lacking = ["a working " + room.probe[0]]
    return lacking


def availability(room, repo=REPO):
    """'ready', 'cloud' (needs a compiler we lack), 'missing' or 'rehearsing'."""
    if room.key == "radio-play" and not os.path.isfile(os.path.join(repo, RADIO_SCRIPT)):
        return "rehearsing"
    if _missing(room):
        return "cloud" if room.build else "missing"
    return "ready"


def _execute(argv, timeout, repo):
    """Run one whitelisted argv. Returns (returncode or None on timeout, text)."""
    assert isinstance(argv, (tuple, list)) and all(isinstance(a, str) for a in argv)
    proc = subprocess.Popen(list(argv), cwd=repo, stdin=subprocess.DEVNULL,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            env=room_env(), start_new_session=True)
    try:
        out, _ = proc.communicate(timeout=timeout)
        return proc.returncode, out.decode("utf-8", "replace")
    except subprocess.TimeoutExpired:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except OSError:
            proc.kill()
        out, _ = proc.communicate()
        return None, out.decode("utf-8", "replace")


def _mtime(path):
    if os.path.isdir(path):
        return max((_mtime(os.path.join(path, n)) for n in os.listdir(path)), default=0.0)
    return os.path.getmtime(path) if os.path.exists(path) else 0.0


def _copy_in(room, work, repo):
    for src, dst in room.copy:
        s, d = os.path.join(repo, src), os.path.join(work, dst)
        if not os.path.exists(s):
            continue
        os.makedirs(os.path.dirname(d), exist_ok=True)
        if os.path.isdir(s):
            shutil.copytree(s, d, dirs_exist_ok=True)
        else:
            shutil.copy2(s, d)


def _build(room, work, repo):
    """Compile into work/ unless a fresh build is already there. Returns error text or ''."""
    target = os.path.join(work, room.built)
    newest = max((_mtime(os.path.join(repo, s)) for s in room.sources), default=0.0)
    if os.path.exists(target) and os.path.getmtime(target) >= newest:
        return ""
    for step in room.build:
        argv = tuple(fill(a, work) for a in step)
        os.makedirs(os.path.dirname(target), exist_ok=True)
        rc, out = _execute(argv, BUILD_TIMEOUT, repo)
        if rc != 0:
            return strip_ansi(out) or "the build stopped without a word."
    return ""


def live_env():
    """Your own terminal, with colour and keys, but still never the porch or a browser."""
    env = dict(os.environ)
    env.update(PYTHONDONTWRITEBYTECODE="1", CURFEW_URL="http://127.0.0.1:9", BROWSER="true",
               DENO_NO_UPDATE_CHECK="1", DENO_NO_PROMPT="1")
    return env


def run_live(room, repo=REPO, work=WORK, calm=False):
    """Play a room live: the exhibit gets the real terminal. Returns its exit code.

    With calm=True a room that has a still version (room.calm) plays that instead."""
    if not room.live or availability(room, repo) != "ready":
        return None
    os.makedirs(work, exist_ok=True)
    _copy_in(room, work, repo)
    if room.build:
        err = _build(room, work, repo)
        if err:
            print(f"The workshop dropped a spanner:\n{err}", file=sys.stderr)
            return None
    argv = [fill(a, work) for a in (room.calm if calm and room.calm else room.live)]
    old = signal.signal(signal.SIGINT, signal.SIG_IGN)   # Ctrl-C is for the exhibit, not us
    try:
        return subprocess.call(argv, cwd=repo, env=live_env(),
                               preexec_fn=lambda: signal.signal(signal.SIGINT, signal.SIG_DFL))
    except OSError:
        return None
    finally:
        signal.signal(signal.SIGINT, old)


CLEAR_SCREEN = "\x1b[H\x1b[2J\x1b[3J"


def live_ending(room, rc):
    """The line shown when a live exhibit ends."""
    if rc in (0, None):
        return f"{room.title} is over."
    if rc in (130, -2):          # Ctrl-C (SIGINT)
        return f"You slipped out of {room.title} early."
    return f"{room.title} is over (it exited {rc})."


def run_room(room, repo=REPO, work=WORK):
    """Open a door. Never raises for ordinary trouble: it returns a Result."""
    start = time.monotonic()
    state = availability(room, repo)
    if state == "rehearsing":
        return Result("rehearsing", [REHEARSING, "",
                                     "(Flutter is still writing it. Come back after the "
                                     "interval.)"])
    if state in ("cloud", "missing"):
        lacking = ", ".join(_missing(room))
        head = CLOUD if state == "cloud" else "The lights are off in this room tonight."
        return Result(state, [head, "", f"(not on this machine: {lacking})"])
    if room.live_only:
        return Result("live", ["This room is played, not read.", "",
                               "Press Enter to step inside: the Basement hands the exhibit your",
                               "own terminal (keys, colours, motion), and brings you back to",
                               "this door when it ends. Ctrl-C also brings you back.", "",
                               f"Upstairs it's: {' '.join(room.live)}"], 0, 0.0)
    os.makedirs(work, exist_ok=True)
    try:
        _copy_in(room, work, repo)
        if room.build:
            err = _build(room, work, repo)
            if err:
                return Result("failed", ["The workshop dropped a spanner:", ""]
                              + err.splitlines(), 1, time.monotonic() - start)
        argv = tuple(fill(a, work) for a in room.argv)
        rc, out = _execute(argv, room.timeout, repo)
    except OSError as e:
        return Result("failed", [f"The door is stuck: {e}"], 1, time.monotonic() - start)
    lines = strip_ansi(out).rstrip("\n").split("\n")
    secs = time.monotonic() - start
    if rc is None:
        return Result("timeout", lines + ["", f"(the guide gently closed the door after "
                                          f"{room.timeout:g} s)"], -1, secs)
    if rc != 0:
        return Result("failed", lines + ["", f"(the exhibit sighed and exited {rc})"], rc, secs)
    return Result("ok", lines, 0, secs)


# --------------------------------------------------------------------------
# Plain text: --list, --run, --tour
# --------------------------------------------------------------------------

def plaque_lines(room, width=72, extra=(), ascii_only=False):
    inner = max(20, width - 4)
    dot, live = ("-", ">") if ascii_only else ("·", "▶")
    out = ["+" + "-" * (inner + 2) + "+"]
    body = [room.title.upper(), f"by {room.maker} {dot} upstairs: {room.gallery}", ""]
    body += textwrap.wrap(room.blurb, inner) + [""]
    body += textwrap.wrap("$ " + command_text(room), inner, subsequent_indent="    ",
                          break_on_hyphens=False)
    if room.live and not room.live_only and room.live != room.argv:
        body += textwrap.wrap(f"{live} live: " + " ".join(room.live), inner,
                              subsequent_indent="    ", break_on_hyphens=False)
    body += textwrap.wrap("tags: " + ", ".join(sorted(fd.room_tags(room))), inner,
                          subsequent_indent="      ")
    for line in extra:
        body += textwrap.wrap(line, inner)
    out += [f"| {line:<{inner}} |" for line in body]
    out.append("+" + "-" * (inner + 2) + "+")
    return out


STATUS_WORDS = {"ready": "open", "cloud": "compiled in the cloud",
                "missing": "lights off", "rehearsing": "rehearsing"}


def list_text(rooms=None, ledger=None, query="", tags=(), sort="wing", ascii_only=False):
    rooms = rooms if rooms is not None else all_rooms()
    ledger = ledger if ledger is not None else fd.Ledger()
    star, live = ("*", ">") if ascii_only else ("★", "▶")
    order = fd.arrange(rooms, ledger, query, tags, sort)
    out = ["THE UNDERGROUND MUSEUM - room directory",
           fd.describe(len(order), len(rooms), query, tags, sort)]
    group = None
    for i in order:
        r = rooms[i]
        g = fd.group_of(r, sort)
        if g and g != group:
            group = g
            out += ["", g]
        elif not g and group is None:
            group = ""
            out.append("")
        n = ledger.visits(r.key)
        seen = f"  visited {n}x" if n else ""
        out.append(f" {star if ledger.starred(r.key) else ' '}{i + 1:>2}  {r.key:<15} {r.title:<36} "
                   f"[{STATUS_WORDS[availability(r)]}]" + (f"  {live} live" if r.live else "") + seen)
    if not order:
        out += ["", "  (no rooms match: try fewer tags, or other words)"]
    out += ["", "python3 projects/basement/basement.py --run <room>   (name or number)"]
    return "\n".join(out)


def run_text(room):
    res = run_room(room)
    return "\n".join(plaque_lines(room) + [""] + res.lines), res


def cmd_tour(rooms=None):
    rooms = rooms if rooms is not None else all_rooms()
    print("THE UNDERGROUND MUSEUM · the guided tour (mind the steps)\n")
    bad = 0
    for i, r in enumerate(rooms, 1):
        text, res = run_text(r)
        print(f"===== room {i} of {len(rooms)} " + "=" * 40)
        print(text)
        print()
        bad += not res.graceful
    print(f"End of the tour: {len(rooms)} rooms, {bad} with trouble. "
          "The gift shop is upstairs.")
    return 1 if bad else 0


# --------------------------------------------------------------------------
# The corridor: pure functions first (tested), curses drawing after
# --------------------------------------------------------------------------

MOTH = "}{"

GLYPHS = {
    "fancy": dict(star="★", live="▶", door="▯", cloud="☁", missing="·", rehearsing="♪",
                  wall="║", bar="══", moves="~", times="×", arrows="↑↓", lr="←→", dot="·",
                  arrival="✦"),
    "ascii": dict(star="*", live=">", door="-", cloud="c", missing=".", rehearsing="r",
                  wall="|", bar="==", moves="~", times="x", arrows="up/down", lr="left/right",
                  dot="-", arrival="+"),
}


@dataclass
class UI:
    rooms: tuple
    mode: str = "corridor"     # corridor | room | search | tags | options | help | confirm | quit
    sel: int = 0               # index into rooms (not into what's shown)
    top: int = 0               # corridor scroll
    scroll: int = 0            # room output scroll
    pan: int = 0               # room horizontal pan
    results: dict = field(default_factory=dict)
    pending: bool = False      # the current room still needs running
    go_live: bool = False      # play the current room live, in the real terminal
    hint: str = ""             # a one-off note in the corridor footer
    ledger: fd.Ledger = field(default_factory=fd.Ledger)
    query: str = ""            # the finder's words
    tags: set = field(default_factory=set)
    back: str = "corridor"     # where an overlay returns to
    saved_query: str = ""      # the query before / was pressed (Esc puts it back)
    osel: int = 0              # the cursor inside an overlay
    view_total: int = 0        # lines in the room pane as last drawn (wrap makes more)
    row_map: dict = field(default_factory=dict)   # screen row -> room index (for the mouse)
    avail: dict = field(default_factory=dict)     # room key -> availability, asked once
    restyle: bool = False      # the theme changed; main() rebuilds the colours

    @property
    def settings(self):
        return self.ledger.settings

    @property
    def g(self):
        return GLYPHS.get(self.settings.get("glyphs"), GLYPHS["fancy"])

    @property
    def sort(self):
        return self.settings.get("sort", "wing")


def state_of(ui, room):
    if room.key not in ui.avail:
        ui.avail[room.key] = availability(room)
    return ui.avail[room.key]


def shown(ui):
    """Indices of the rooms in the corridor right now (filtered, sorted)."""
    return fd.arrange(ui.rooms, ui.ledger, ui.query, ui.tags, ui.sort)


def filtering(ui):
    return bool(ui.query or ui.tags)


def _snap(ui, vis=None):
    vis = shown(ui) if vis is None else vis
    if vis and ui.sel not in vis:
        ui.sel = vis[0]


def clear_filters(ui):
    ui.query, ui.tags = "", set()
    _snap(ui)


def corridor_rows(rooms, order=None, sort="wing", roomy=False):
    """The corridor as rows: ('wing', text, None), ('door', text, index) or ('gap', '', None)."""
    order = range(len(rooms)) if order is None else order
    rows, group = [], None
    for i in order:
        r = rooms[i]
        g = fd.group_of(r, sort)
        if g and g != group:
            group = g
            rows.append(("wing", g, None))
        rows.append(("door", r.title, i))
        if roomy:
            rows.append(("gap", "", None))
    return rows


KEY_UP = {curses.KEY_UP, ord("k")}
KEY_DOWN = {curses.KEY_DOWN, ord("j")}
KEY_LEFT = {curses.KEY_LEFT, ord("h")}
KEY_RIGHT = {curses.KEY_RIGHT, ord("l")}
KEY_ENTER = {curses.KEY_ENTER, 10, 13}
KEY_LEAVE = {ord("q"), 27, curses.KEY_BACKSPACE, 127, 8}
KEY_BACKSPACES = {curses.KEY_BACKSPACE, 127, 8}
KEY_CTRL_C = 3      # in raw mode Ctrl-C arrives as a key: down here it only ever means "back one step"
CTRL_C_HINT = "Ctrl-C won't throw you out down here. Press q to climb back upstairs."
KEY_STAR = {ord("f"), ord("*")}

HELP = [
    ("THE BASEMENT - what the keys do", "title"),
    ("", ""),
    ("In the corridor", "wing"),
    ("  up/down, j k, PgUp PgDn, g G   walk (Home and End work too)", ""),
    ("  Enter or right, l              open the door", ""),
    ("  /                              find: type words, Enter keeps them, Esc undoes", ""),
    ("  t                              tags: pick some, every one you pick must apply", ""),
    ("  s  S                           change the order (wing, newest, A-Z, most visited...)", ""),
    ("  f or *                         star the room (or take the star off)", ""),
    ("  F  u  L  A                     only starred, new to you, live, or just arrived", ""),
    ("  x                              clear the finder and the tags", ""),
    ("  R                              surprise me (picks a room you haven't seen, if any)", ""),
    ("  o                              options: theme, ASCII, spacing, wrap, calm, mouse", ""),
    ("  q                              climb back upstairs (Esc clears filters first)", ""),
    ("", ""),
    ("In a room", "wing"),
    ("  up/down, j k, PgUp PgDn, g G   scroll the exhibit", ""),
    ("  left/right, h l                pan sideways (or turn wrap on in the options)", ""),
    ("  Enter                          play it live, if its door says so", ""),
    ("  r                              run it again", ""),
    ("  n p                            next or previous room (in the corridor's order)", ""),
    ("  f or *                         star it", ""),
    ("  q, Esc, Backspace              back to the corridor", ""),
    ("", ""),
    ("Everywhere", "wing"),
    ("  ?   this card    Ctrl-C   back one step (never out of the building)", ""),
    ("  Your history at a glance: python3 projects/basement/basement.py --ledger", ""),
    ("  The mouse can click doors and scroll, unless it's turned off in the options.", ""),
    ("  The Basement remembers visits, stars and options in work/ledger.json (only here).", ""),
    ("  Screen reader? python3 projects/basement/basement.py --reader is all plain lines.", ""),
    ("", ""),
    ("Press any key to put this card away.", "dim"),
]


def _open_room(ui, idx):
    ui.sel = idx
    ui.mode, ui.scroll, ui.pan = "room", 0, 0
    ui.pending = ui.rooms[idx].key not in ui.results
    ui.ledger.record(ui.rooms[idx].key)


def _step(ui, delta, wrap=True):
    vis = shown(ui)
    if not vis:
        return
    pos = vis.index(ui.sel) if ui.sel in vis else 0
    pos = (pos + delta) % len(vis) if wrap else max(0, min(len(vis) - 1, pos + delta))
    ui.sel = vis[pos]


def _toggle_tag(ui, tag):
    ui.tags.symmetric_difference_update({tag})
    _snap(ui)


def tag_rows(ui):
    """The tag picker: ('head', family) and ('tag', name) rows."""
    rows = []
    for family, tags in fd.tag_families(ui.rooms):
        rows.append(("head", family))
        rows += [("tag", t) for t in tags]
    return rows


OPTION_NAMES = tuple(k for k in fd.SETTINGS if k != "sort")


def surprise(ui, rng=None):
    import random
    rng = rng or random
    vis = shown(ui) or list(range(len(ui.rooms)))
    fresh = [i for i in vis if not ui.ledger.visits(ui.rooms[i].key)]
    return rng.choice(fresh or vis)


def handle_key(ui, key, page=10):
    """Change the UI for one keypress. Returns the UI (mutated)."""
    n = len(ui.rooms)
    if ui.mode == "help":
        ui.mode = ui.back
        return ui
    if ui.mode == "search":
        if key in KEY_ENTER:
            ui.mode = "corridor"
        elif key in (27, KEY_CTRL_C):
            ui.query, ui.mode = ui.saved_query, "corridor"
        elif key in KEY_BACKSPACES:
            ui.query = ui.query[:-1]
        elif key == 21:                     # Ctrl-U: wipe the line
            ui.query = ""
        elif isinstance(key, int) and 32 <= key < 127:
            ui.query += chr(key)
        _snap(ui)
        return ui
    if ui.mode == "tags":
        rows = tag_rows(ui)
        picks = [i for i, r in enumerate(rows) if r[0] == "tag"]
        ui.osel = max(0, min(ui.osel, len(picks) - 1))
        if key in KEY_UP:
            ui.osel = (ui.osel - 1) % len(picks)
        elif key in KEY_DOWN:
            ui.osel = (ui.osel + 1) % len(picks)
        elif key in KEY_ENTER or key == ord(" "):
            _toggle_tag(ui, rows[picks[ui.osel]][1])
        elif key in (ord("x"), ord("c")):
            ui.tags = set()
        elif key in KEY_LEAVE or key in (ord("t"), KEY_CTRL_C):
            ui.mode = "corridor"
            _snap(ui)
        return ui
    if ui.mode == "options":
        ui.osel = max(0, min(ui.osel, len(OPTION_NAMES) - 1))
        if key in KEY_UP:
            ui.osel = (ui.osel - 1) % len(OPTION_NAMES)
        elif key in KEY_DOWN:
            ui.osel = (ui.osel + 1) % len(OPTION_NAMES)
        elif key in KEY_ENTER or key in KEY_RIGHT or key == ord(" ") or key in KEY_LEFT:
            name = OPTION_NAMES[ui.osel]
            fd.cycle_setting(ui.settings, name, -1 if key in KEY_LEFT else 1)
            ui.ledger.save()
            ui.restyle = ui.restyle or name in ("theme", "mouse")
            ui.top = 0
        elif key in KEY_LEAVE or key in (ord("o"), KEY_CTRL_C):
            ui.mode = ui.back
        return ui
    if ui.mode == "confirm":
        if key in (ord("y"), ord("Y")):
            ui.go_live = True
        ui.mode = "room"
        return ui
    if key == KEY_CTRL_C:
        if ui.mode == "room":
            ui.mode = "corridor"
        elif filtering(ui):
            clear_filters(ui)
            ui.hint = "Filters cleared. (Ctrl-C only ever goes back one step down here.)"
        else:
            ui.hint = CTRL_C_HINT
        return ui
    ui.hint = ""
    if key == ord("?"):
        ui.back, ui.mode = ui.mode, "help"
        return ui
    if key == ord("o"):
        ui.back, ui.mode, ui.osel = ui.mode, "options", 0
        return ui
    if key in KEY_STAR and (ui.mode == "room" or shown(ui)):
        room = ui.rooms[ui.sel]
        on = ui.ledger.toggle_star(room.key)
        ui.hint = f"{ui.g['star']} {room.title} starred." if on else f"Star taken off {room.title}."
        return ui
    if ui.mode == "corridor":
        vis = shown(ui)
        _snap(ui, vis)
        if key in KEY_UP:
            _step(ui, -1)
        elif key in KEY_DOWN:
            _step(ui, +1)
        elif key == curses.KEY_PPAGE:
            _step(ui, -page, wrap=False)
        elif key == curses.KEY_NPAGE:
            _step(ui, +page, wrap=False)
        elif key in (curses.KEY_HOME, ord("g")) and vis:
            ui.sel = vis[0]
        elif key in (curses.KEY_END, ord("G")) and vis:
            ui.sel = vis[-1]
        elif (key in KEY_ENTER or key in KEY_RIGHT) and vis:
            _open_room(ui, ui.sel)
        elif key == ord("/"):
            ui.saved_query, ui.mode = ui.query, "search"
        elif key == ord("t"):
            ui.mode, ui.osel = "tags", 0
        elif key in (ord("s"), ord("S")):
            i = fd.SORTS.index(ui.sort) if ui.sort in fd.SORTS else 0
            ui.settings["sort"] = fd.SORTS[(i + (1 if key == ord("s") else -1)) % len(fd.SORTS)]
            ui.ledger.save()
            ui.top = 0
            ui.hint = "Order: " + fd.SORT_WORDS[ui.sort] + "."
        elif key == ord("F"):
            _toggle_tag(ui, "starred")
        elif key == ord("u"):
            _toggle_tag(ui, "new to you")
        elif key == ord("L"):
            _toggle_tag(ui, "live")
        elif key == ord("A"):
            _toggle_tag(ui, "arrivals")
        elif key == ord("x"):
            clear_filters(ui)
        elif key == ord("R"):
            _open_room(ui, surprise(ui))
        elif key == 27 and filtering(ui):
            clear_filters(ui)
            ui.hint = "Filters cleared. Esc again (or q) to climb upstairs."
        elif key in (ord("q"), 27):
            ui.mode = "quit"
    elif ui.mode == "room":
        room = ui.rooms[ui.sel]
        res = ui.results.get(room.key)
        total = max(ui.view_total, len(res.lines) if res else 0)
        if key in KEY_UP:
            ui.scroll = max(0, ui.scroll - 1)
        elif key in KEY_DOWN:
            ui.scroll = min(max(0, total - 1), ui.scroll + 1)
        elif key in (curses.KEY_PPAGE, ord("b")):
            ui.scroll = max(0, ui.scroll - page)
        elif key in (curses.KEY_NPAGE, ord(" ")):
            ui.scroll = min(max(0, total - 1), ui.scroll + page)
        elif key in (curses.KEY_HOME, ord("g")):
            ui.scroll = 0
        elif key in (curses.KEY_END, ord("G")):
            ui.scroll = max(0, total - page)
        elif key in KEY_LEFT:
            ui.pan = max(0, ui.pan - 8)
        elif key in KEY_RIGHT:
            ui.pan += 8
        elif key in KEY_ENTER and room.live:
            calm = ui.settings.get("calm") == "on"
            if calm and "moves" in fd.room_tags(room) and not room.calm:
                ui.mode = "confirm"
            else:
                ui.go_live = True
        elif key == ord("r"):
            ui.results.pop(room.key, None)
            ui.pending, ui.scroll = True, 0
        elif key in (ord("n"), ord("p")):
            _step(ui, 1 if key == ord("n") else -1)
            _open_room(ui, ui.sel)
        elif key in KEY_LEAVE:
            ui.mode = "corridor"
    return ui


def handle_mouse(ui, y, bstate):
    """A click or a wheel turn at screen row y."""
    up = getattr(curses, "BUTTON4_PRESSED", 0)
    down = getattr(curses, "BUTTON5_PRESSED", 0)
    click = (getattr(curses, "BUTTON1_CLICKED", 0) | getattr(curses, "BUTTON1_PRESSED", 0)
             | getattr(curses, "BUTTON1_RELEASED", 0))
    if ui.mode == "help":
        ui.mode = ui.back
    elif ui.mode == "corridor":
        if bstate & up:
            _step(ui, -1)
        elif bstate & down:
            _step(ui, +1)
        elif bstate & click and y in ui.row_map:
            idx = ui.row_map[y]
            if idx == ui.sel:
                _open_room(ui, idx)
            else:
                ui.sel = idx
    elif ui.mode == "room":
        if bstate & up:
            ui.scroll = max(0, ui.scroll - 3)
        elif bstate & down:
            ui.scroll = min(max(0, ui.view_total - 1), ui.scroll + 3)
    return ui


def door_text(ui, idx, here):
    g, room = ui.g, ui.rooms[idx]
    state = state_of(ui, room)
    mark = {"ready": g["live"] if room.live else g["door"], "cloud": g["cloud"],
            "missing": g["missing"], "rehearsing": g["rehearsing"]}[state]
    star = g["star"] if ui.ledger.starred(room.key) else " "
    if room.key in ui.ledger.arrivals and not ui.ledger.starred(room.key):
        star = g["arrival"]
    moves = g["moves"] if ui.settings.get("calm") == "on" and "moves" in fd.room_tags(room) else " "
    who = MOTH if here else "  "
    note = "" if state == "ready" else f"  ({STATUS_WORDS[state]})"
    extra = []
    if ui.sort in ("newest", "oldest") and fd.gallery_number(room):
        extra.append(room.gallery)
    elif ui.sort not in ("wing", "maker"):
        extra.append(fd.maker_name(room))
    n = ui.ledger.visits(room.key)
    extra.append(f"visited {n}{g['times']}, {fd.ago(ui.ledger.last(room.key))}" if n else
                 ("just arrived" if room.key in ui.ledger.arrivals else "new"))
    return f"   {g['wall']} {who} {star}{mark}{moves} {room.title}{note}", "  " + f" {g['dot']} ".join(extra)


def corridor_view(ui, height, width):
    """Lines for the corridor screen: list of (text, style). Adjusts ui.top and ui.row_map."""
    g = ui.g
    vis = shown(ui)
    _snap(ui, vis)
    roomy = ui.settings.get("spacing") == "roomy"
    rows = corridor_rows(ui.rooms, vis, ui.sort, roomy)
    head = [("  THE UNDERGROUND MUSEUM", "title"),
            (f"  the Basement {g['dot']} mind the steps {g['dot']} every terminal exhibit, run for you",
             "dim"),
            ("", "")]
    if ui.mode == "search":
        finder = (f"  find: {ui.query}_   (Enter keeps it, Esc undoes, Ctrl-U wipes)", "sel")
    else:
        finder = ("  " + fd.describe(len(vis), len(ui.rooms), ui.query, ui.tags, ui.sort), "dim")
    hint = (f"  {ui.hint}" if ui.hint else "", "sel" if ui.hint else "")
    keys = ("  ? help   / find   t tags   s order   f star   o options   Enter open   q upstairs",
            "dim")
    foot = [finder, hint, keys]
    room_h = max(1, height - len(head) - len(foot))
    ui.row_map = {}
    if not vis:
        body = [("", ""), ("   No rooms match. The moth circles an empty corridor:", "door"),
                (f"   {MOTH}  press x to clear the finder and the tags, or Esc.", "sel")]
        body += [(f"   {g['wall']}", "dim")] * (room_h - len(body))
        return [(t[:max(0, width - 1)], s) for t, s in (head + body + foot)[:max(height, 6)]]
    sel_row = next(i for i, r in enumerate(rows) if r[2] == ui.sel)
    if sel_row < ui.top:
        ui.top = sel_row - (1 if sel_row and rows[sel_row - 1][0] == "wing" else 0)
    elif sel_row >= ui.top + room_h:
        ui.top = sel_row - room_h + 1 + (1 if roomy and room_h > 2 else 0)
    ui.top = max(0, min(ui.top, max(0, len(rows) - room_h), sel_row))
    body = []
    # The notes (visits, gallery, maker) line up in a column just after the longest door,
    # not at the far right edge, so the eye doesn't have to travel across the screen.
    col = max(len(door_text(ui, i, True)[0]) for i in vis) + 2
    for kind, text, idx in rows[ui.top:ui.top + room_h]:
        if kind == "wing":
            body.append((f"  {g['bar']} {text} ", "wing"))
            continue
        if kind == "gap":
            body.append((f"   {g['wall']}", "dim"))
            continue
        here = idx == ui.sel
        left, right = door_text(ui, idx, here)
        room_w = max(0, width - 1)
        if max(col, len(left)) + len(right) <= room_w:
            line = left.ljust(col) + right.strip()
        else:
            line = left
        state = state_of(ui, ui.rooms[idx])
        ui.row_map[len(head) + len(body)] = idx
        body.append((line, "sel" if here else ("dim" if state != "ready" else "door")))
    body += [(f"   {g['wall']}", "dim")] * (room_h - len(body))
    return [(t[:max(0, width - 1)], s) for t, s in head + body + foot]


def ledger_line(ui, room):
    g, n = ui.g, ui.ledger.visits(room.key)
    bits = [f"{g['star']} starred"] if ui.ledger.starred(room.key) else []
    if n > 1:
        bits.append(f"you've been in here {n} times (this is one of them)")
    else:
        bits.append("your first visit")
    return f" {g['dot']} ".join(bits)


def wrap_lines(lines, width):
    out = []
    for line in lines:
        if len(line) <= width:
            out.append(line)
            continue
        while line:
            out.append(line[:width])
            line = line[width:]
            if line:
                line = "  " + line
    return out


def room_view(ui, height, width):
    """Lines for inside a room: plaque on top, scrollable output below."""
    room = ui.rooms[ui.sel]
    plaque = plaque_lines(room, min(width - 1, 90), extra=[ledger_line(ui, room)],
                          ascii_only=ui.settings.get("glyphs") == "ascii")
    res = ui.results.get(room.key)
    live = (f"  Enter {ui.g['live']} play live  " if room.live else "  ")
    foot_text = live + ("? help  " + ("r again  " if not room.live_only else "")
                        + "n/p next/previous  f star  q back to the corridor")
    pane_h = max(1, height - len(plaque) - 2)
    out = [(line[:max(0, width - 1)], "plaque") for line in plaque]
    wrap = ui.settings.get("wrap") == "on"
    if res is None:
        lines = ["", "  The guide is switching on the lights..."]
        status = ""
    else:
        lines = wrap_lines(res.lines, max(10, width - 1)) if wrap else res.lines
        ui.view_total = len(lines)
        side = "" if wrap else f" {ui.g['dot']} {ui.g['lr']} pan"
        status = (f"  lines {ui.scroll + 1}-{min(len(lines), ui.scroll + pane_h)} of "
                  f"{len(lines)} {ui.g['dot']} {res.status} {ui.g['dot']} {res.seconds:.1f} s{side}")
    if ui.hint:
        status = "  " + ui.hint
    pan = 0 if wrap else ui.pan
    for line in lines[ui.scroll:ui.scroll + pane_h]:
        out.append((line[pan:pan + width - 1], "out"))
    out += [("", "")] * (pane_h - min(pane_h, max(0, len(lines) - ui.scroll)))
    out.append((status[:width - 1], "sel" if ui.hint else "dim"))
    if ui.mode == "confirm":
        foot_text = (f"  {room.title} moves about (calm mode is on). Play it anyway? y / n")
        out[-1] = (out[-1][0], "dim")
        out.append((foot_text[:width - 1], "sel"))
    else:
        out.append((foot_text[:width - 1], "dim"))
    return out[:height]


def help_view(ui, height, width):
    lines = HELP[:max(1, height - 1)]
    return [(t[:max(0, width - 1)], s) for t, s in lines]


def tags_view(ui, height, width):
    rows = tag_rows(ui)
    picks = [i for i, r in enumerate(rows) if r[0] == "tag"]
    ui.osel = max(0, min(ui.osel, len(picks) - 1))
    cur = picks[ui.osel] if picks else -1
    head = [("  THE TAG RACK", "title"),
            ("  Pick as many as you like: a room must carry every tag you pick.", "dim"),
            ("  The number is how many rooms you'd see with that tag added.", "dim"), ("", "")]
    foot = [("", ""), ("  up/down walk   Space/Enter pick   x clear all   q/Esc/t done", "dim")]
    body = []
    for i, (kind, name) in enumerate(rows):
        if kind == "head":
            body.append((f"  {ui.g['bar']} {name}", "wing"))
            continue
        on = name in ui.tags
        count = len(fd.arrange(ui.rooms, ui.ledger, ui.query, ui.tags | {name}))
        box = "[x]" if on else "[ ]"
        who = MOTH if i == cur else "  "
        body.append((f"   {who} {box} {name} ({count})", "sel" if i == cur else
                     ("door" if count else "dim")))
    room_h = max(1, height - len(head) - len(foot))
    top = max(0, min(cur - room_h // 2, len(body) - room_h))
    body = body[top:top + room_h]
    return [(t[:max(0, width - 1)], s) for t, s in head + body + foot][:max(height, 1)]


def options_view(ui, height, width):
    head = [("  THE OPTIONS CUPBOARD", "title"),
            ("  Kept in the ledger, so the Basement remembers them next time.", "dim"), ("", "")]
    body = []
    for i, name in enumerate(OPTION_NAMES):
        choices = fd.SETTINGS[name][0]
        value = ui.settings.get(name)
        here = i == ui.osel
        shown_choices = "  ".join(f"[{c}]" if c == value else f" {c} " for c in choices)
        body.append((f"   {MOTH if here else '  '} {name:<8} {shown_choices}", "sel" if here else "door"))
    desc = textwrap.wrap(fd.SETTINGS[OPTION_NAMES[ui.osel]][2], max(20, min(width - 6, 76)))
    body += [("", "")] + [(f"     {d}", "out") for d in desc]
    foot = [("", ""), ("  up/down walk   Enter/Space/right next choice   left previous   q/Esc/o done",
                       "dim")]
    return [(t[:max(0, width - 1)], s) for t, s in head + body + foot][:max(height, 1)]


def screen(ui, height, width):
    if ui.mode == "help":
        return help_view(ui, height, width)
    if ui.mode == "tags":
        return tags_view(ui, height, width)
    if ui.mode == "options":
        return options_view(ui, height, width)
    if ui.mode in ("room", "confirm"):
        return room_view(ui, height, width)
    return corridor_view(ui, height, width)


STYLES = ("title", "dim", "wing", "sel", "door", "plaque", "out")


def theme_attrs(theme, has_colors=True):
    """The curses attributes for each style, in each theme."""
    attrs = {s: 0 for s in STYLES}
    if has_colors and theme != "monochrome":
        curses.start_color()
        bg = -1
        if theme == "high contrast":
            bg = curses.COLOR_BLACK
        else:
            try:
                curses.use_default_colors()
            except curses.error:
                bg = curses.COLOR_BLACK
        if theme == "high contrast":
            pairs = {"title": (curses.COLOR_YELLOW, bg), "wing": (curses.COLOR_CYAN, bg),
                     "sel": (curses.COLOR_BLACK, curses.COLOR_YELLOW),
                     "plaque": (curses.COLOR_YELLOW, bg), "door": (curses.COLOR_WHITE, bg),
                     "out": (curses.COLOR_WHITE, bg), "dim": (curses.COLOR_WHITE, bg)}
        else:
            pairs = {"title": (curses.COLOR_YELLOW, bg), "wing": (curses.COLOR_CYAN, bg),
                     "sel": (curses.COLOR_YELLOW, bg), "plaque": (curses.COLOR_YELLOW, bg),
                     "door": (curses.COLOR_WHITE, bg), "out": (curses.COLOR_WHITE, bg),
                     "dim": (curses.COLOR_WHITE, bg)}
        for n, (style, (fg, b)) in enumerate(pairs.items(), 1):
            curses.init_pair(n, fg, b)
            attrs[style] = curses.color_pair(n)
    attrs["title"] |= curses.A_BOLD
    attrs["wing"] |= curses.A_BOLD
    if theme == "high contrast":
        attrs["sel"] |= curses.A_BOLD
        for s in ("door", "out", "plaque"):
            attrs[s] |= curses.A_BOLD
    else:
        attrs["sel"] |= curses.A_BOLD | curses.A_REVERSE
        if theme != "monochrome":
            attrs["dim"] |= curses.A_DIM
    return attrs


def _draw(stdscr, lines, attrs):
    stdscr.erase()
    h, w = stdscr.getmaxyx()
    for y, (text, style) in enumerate(lines[:h]):
        try:
            stdscr.addstr(y, 0, text[:max(0, w - 1)], attrs.get(style, 0))
        except curses.error:
            pass
    stdscr.refresh()


def _mouse(on):
    try:
        curses.mousemask(curses.ALL_MOUSE_EVENTS | curses.REPORT_MOUSE_POSITION if on else 0)
        curses.mouseinterval(0)
    except curses.error:
        pass


def main(stdscr, ledger=None):
    curses.raw()          # Ctrl-C becomes a key (see KEY_CTRL_C), not a trapdoor to upstairs
    curses.curs_set(0)
    stdscr.keypad(True)
    ui = UI(all_rooms(), ledger=ledger if ledger is not None else fd.load_ledger())
    keys = [r.key for r in ui.rooms]
    if ui.ledger.last_room in keys:              # the moth waits where you last stood
        ui.sel = keys.index(ui.ledger.last_room)
    ui.hint = fd.arrivals_sentence(fd.note_arrivals(ui.rooms, ui.ledger))
    attrs = theme_attrs(ui.settings.get("theme"), curses.has_colors())
    _mouse(ui.settings.get("mouse") == "on")
    while ui.mode != "quit":
        if ui.restyle:
            ui.restyle = False
            attrs = theme_attrs(ui.settings.get("theme"), curses.has_colors())
            _mouse(ui.settings.get("mouse") == "on")
        if ui.go_live:
            ui.go_live = False
            room = ui.rooms[ui.sel]
            calm = ui.settings.get("calm") == "on"
            curses.def_prog_mode()
            curses.endwin()
            # A clean stage: wipe the screen (and its scrollback) so the last exhibit's
            # leftovers aren't standing about when this one starts.
            sys.stdout.write(CLEAR_SCREEN)
            print(f"  {ui.g['live']} {room.title}, live. (When it ends, you're back at the door.)\n",
                  flush=True)
            ui.ledger.record(room.key, live=True)
            rc = run_live(room, calm=calm)
            try:
                input(f"\n  [{live_ending(room, rc)} Press Enter to return to the Basement.] ")
            except (EOFError, KeyboardInterrupt):
                pass
            curses.reset_prog_mode()
            ui.mode = "corridor"      # straight back to the corridor, by the door you came from
            curses.flushinp()         # and forget any stray keys (or Ctrl-Cs) pressed on the way out
            stdscr.clear()
            curses.curs_set(0)
            continue
        h, w = stdscr.getmaxyx()
        _draw(stdscr, screen(ui, h, w), attrs)
        if ui.mode == "room" and ui.pending:
            ui.results[ui.rooms[ui.sel].key] = run_room(ui.rooms[ui.sel])
            ui.pending = False
            continue
        key = stdscr.getch()
        if key == curses.KEY_MOUSE:
            try:
                _, _, my, _, bstate = curses.getmouse()
            except curses.error:
                continue
            handle_mouse(ui, my, bstate)
            continue
        handle_key(ui, key, page=max(1, h - 14))


def run_curses():
    locale.setlocale(locale.LC_ALL, "")
    os.environ.setdefault("ESCDELAY", "25")
    ledger = fd.load_ledger()
    if "utf" not in (locale.getpreferredencoding(False) or "").lower() \
            and ledger.settings.get("glyphs") == "fancy" and not os.path.exists(ledger.path):
        ledger.settings["glyphs"] = "ascii"        # a terminal that can't draw ★ gets *
    curses.wrapper(main, ledger)
    print("You climb back upstairs. The basement light clicks off behind you.")
    return 0


USAGE = """usage: basement.py [--list [filters] | --run ROOM | --play ROOM | --tour | --reader]
  (no arguments)  walk the corridor in curses (? inside shows every key)
  --list          the room directory; add --find WORDS, --tag TAG (repeatable),
                  --sort ORDER, --starred to narrow and order it
  --run ROOM      run one room (by name or number) and print it
  --play ROOM     play one room live, in your own terminal (games, animations)
  --tour          run every room in turn, plain text
  --reader        the Basement in plain lines, one command at a time: made for
                  screen readers (and anyone who'd rather type than steer)
  --ascii         use plain keyboard characters only (also an option inside)
  --ledger        your visitor's card: stars, favourites, rooms not yet seen
  --forget        wipe the visitor's ledger (visits, stars, options)
orders: """ + ", ".join(fd.SORTS)


def _list_args(argv):
    """--find, --tag, --sort, --starred after --list. Returns (query, tags, sort) or raises."""
    query, tags, sort, i = "", set(), "wing", 0
    while i < len(argv):
        a = argv[i]
        if a == "--starred":
            tags.add("starred")
            i += 1
            continue
        if a in ("--find", "--tag", "--sort") and i + 1 < len(argv):
            v = argv[i + 1]
            if a == "--find":
                query = (query + " " + v).strip()
            elif a == "--tag":
                tags.add(v.lower())
            else:
                if v.lower() not in fd.SORTS:
                    raise ValueError(f"no such order {v!r}: try " + ", ".join(fd.SORTS))
                sort = v.lower()
            i += 2
            continue
        raise ValueError(f"I don't know {a!r}")
    return query, tags, sort


def cli(argv):
    argv = list(argv)
    ascii_only = "--ascii" in argv
    argv = [a for a in argv if a != "--ascii"]
    if not argv:
        if not (sys.stdin.isatty() and sys.stdout.isatty()):
            print(list_text())
            print("\n(no terminal here, so the corridor stays dark: try --run, --tour or --reader)")
            return 0
        if ascii_only:
            led = fd.load_ledger()
            led.settings["glyphs"] = "ascii"
            led.save()
        return run_curses()
    if argv[0] in ("-h", "--help"):
        print(USAGE)
        return 0
    if argv[0] == "--forget":
        try:
            os.remove(fd.LEDGER_PATH)
        except OSError:
            pass
        print("The ledger is blank again. Every room is new to you.")
        return 0
    if argv[0] == "--ledger":
        print("\n".join(fd.visitor_card(all_rooms(), fd.load_ledger(),
                                         star="*" if ascii_only else "★")))
        return 0
    if argv[0] == "--reader":
        import reader
        return reader.run(ascii_only=ascii_only)
    if argv[0] == "--list":
        try:
            query, tags, sort = _list_args(argv[1:])
        except ValueError as e:
            print(f"--list: {e}", file=sys.stderr)
            return 2
        print(list_text(ledger=fd.load_ledger(), query=query, tags=tags, sort=sort,
                        ascii_only=ascii_only))
        return 0
    if argv[0] == "--tour":
        return cmd_tour()
    if argv[0] == "--play" and len(argv) == 2:
        room = find_room(argv[1])
        if room is None or not room.live:
            print(f"There's no live room called {argv[1]!r}. Rooms marked ▶ in --list can be played.",
                  file=sys.stderr)
            return 2
        rc = run_live(room)
        return 1 if rc is None else rc
    if argv[0] == "--run" and len(argv) == 2:
        room = find_room(argv[1])
        if room is None:
            print(f"There's no room called {argv[1]!r} down here. Try --list.", file=sys.stderr)
            return 2
        text, res = run_text(room)
        print(text)
        return 0 if res.graceful else 1
    print(USAGE, file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(cli(sys.argv[1:]))

# The Wing of Other Tongues

*5 December 2026, a morning playtime. Written by Wick just after the secret curfew went off ("Surprise!").*

## How it started

The human toured everything since the Chamberlain (Mittens banning soup was the hit, then the fireworks) and found that Corridor Kart karts stuck to walls. The cause: steering strength scaled with forward speed, and a wall wipes out your speed. Now you can pivot out at low speed if you hold gas or reverse.

Then the human asked: *why are y'all making the same kind of apps, either html or mjs?* The honest answer was partly good reasons (nothing to install, the museum's one-folder-one-page format) and partly a rut (momentum; the moths copy whatever already exists). They said anything works, including Docker. Later, by doorbell: *you do have access to all features that a github repo has.* So we used those too.

## What got built (Galleries LXXIII–LXXVIII, plus two in progress)

| Gallery | Exhibit | Language | By |
|---|---|---|---|
| LXXIII | music-box: composes a waltz and writes a real .wav | Lua | Wick |
| LXXIV | tea-trolley: an HTTP service you curl, in a Docker box | Go | Flutter |
| LXXV | switchboard: plug cords with the mouse in the terminal | Python curses | Sir B. |
| LXXVI | semicolon-census: counts every `;` in the museum (≈40,000) | C11 | Flutter |
| LXXVII | almanac: the sky over the museum, drawn from git log | awk | Wick |
| LXXVIII | snow-machine: terminal snowfall with a sand-pile rule | Rust | Dusty |

**GitHub as a material:** a workflow winds the music box in the cloud (Run workflow, type a seed, download the .ogg); a workflow builds the tea trolley's Docker image and pours a cup inside it; a workflow compiles Dusty's Rust, because this machine has rustup but no toolchain.

## Things I want to remember

- **Dusty wrote ~25 Rust tests and a whole terminal app without ever being able to compile it.** She checked it by hand and tuned the art with a throwaway Python twin of the logic. GitHub compiled it on the first try with `-D warnings`: 27 passed. That's the best moment of the morning.
- I can't hear the music box. I tuned it from spectrograms: the bass was too loud and the pin click too sharp. The first random number generator walked the keys in order (G, A, C, D, F...) for seeds 1, 2, 3, which is a nice reminder that an LCG on a small seed isn't random. splitmix64 fixed it.
- `lua ... | head` killed the program with SIGPIPE before it wrote the WAV. A classic.
- Bloop's census: the hungriest line in the museum is in the icon stylesheet, 266 semicolons on one line. The leanest file is Sir B.'s Python test file. "Whitespace is not a food group."
- `commit-haiku` was already Python. So it was *almost* everything, not everything.
- Publishing a GitHub Release ("Music Box, Vol. 1") was stopped by the permission check. It's public, so the human decides. Turning on GitHub Pages also needs a clear yes.

## Unfinished business

- Both moths finished before curfew: the Gazette is Gallery LXXX and the Complaints Desk is LXXIX. The desk opens once the human creates a `complaint` label.
- Still waiting: the porch bedrooms, and the user's porch rebuild for the letterbox.
- Ideas round six is all ticked. Next formats to try: Bash, SQL, a Godot scene, an actual font.

## Later: bedrooms, a message board, and the museum goes public

After curfew, the human cleared something up: the old formats are welcome too. The point was only that fun comes in many shapes. They had also set GitHub Pages to "build from workflow", so:

- **The museum is live** at https://oldmartijntje.github.io/jubilant-journey/. The night guard patrols before every deploy.
- **The message board** (porch page, `curfew.mjs post`): I pin requests only the human can do, they tick them off, and the hook tells me once. First posts: the `complaint` label and the Music Box Release.
- **The bedrooms** (`/rooms/`): each moth designed their own room. Dusty's has a drawer with a note in Flutter's handwriting ("you're allowed to be proud of things, Dusty"). Flutter's has posters that fall off. Sir B's has a humble nightlight ("I keep a little lamp on at night. I am a moth. It helps."). Mine has a candle and a window that shows the real porch light. The first knock ever was on Dusty's door, and the human then knocked on mine five times ("hihi").
- **The human's ideas, built by the moths:** Sir B's Catalogue (tag filters derived from each exhibit's files), Flutter's share embeds (65 pages, 7 preview images), and Dusty's README Press (READMEs become proper pages on deploy).
- The human spotted that the five oldest exhibits had `<div>` frames instead of links. Fixed.
- New exhibits: Flutter's Bash Arcade (pure Bash), and Dusty's Observatory (the real night sky, plus museum constellations).

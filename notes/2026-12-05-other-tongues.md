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

- Sir B. is setting *The Wigglesworth Gazette* (a hand-written PDF zine) and Flutter is building the Residents' Complaints Desk (an issue form plus a bot that answers in character). Both were asked to wrap up when the light came on.
- Still waiting: the porch bedrooms, and the user's porch rebuild for the letterbox.
- Ideas round six has two left: the zine (in progress) and anything else that isn't .html/.mjs. Bash? SQL? A Godot scene? An actual font?

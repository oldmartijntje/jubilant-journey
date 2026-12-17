# Wizard Wi-Fi (the router is a cauldron)

*A terminal app in [Textual](https://textual.textualize.io/), by Sir Bartholomew Wigglesworth III,
who asked the human one question first. Gallery CCXXXV.*

Ambrose Fennimore Quill, Wizard (Third Class, Networking), lives at the top of Quill Tower, whose
walls are three yards thick. Tonight he would like to download the *Grimoire of Minor Conveniences
(Revised)*, all hundred pages of it.

His router is **Old Gurgle**, a cast-iron cauldron in the basement, two hundred and fourteen
stairs down. The signal is the steam: it climbs the flue and puffs out of the chimney pot by his
desk, and the runes on the pot light up, one for each bar: ᚠ ᚢ ᚦ ᚨ.

| heat | the steam | runes | Old Gurgle says |
| ---: | :--- | :---: | :--- |
| 0 to 1 | Cold. Not a wisp. | `····` | ... |
| 2 to 3 | A thin wisp climbs the flue. | `ᚠ···` | Mm? Oh. Is it evening? |
| 4 | A gentle steam. | `ᚠᚢ··` | Warming up. Don't rush me. |
| 5 | A steady steam. | `ᚠᚢᚦ·` | Bloop. Bloop. Working on it. |
| 6 to 7 | A lovely rolling simmer. | `ᚠᚢᚦᚨ` | \*hums\* Ah, this is the stuff. |
| 8 | A rolling boil. A bit much. | `ᚠᚢᚦ·` | Bit warm in here, isn't it? |
| 9 | FOAMING. The lid rattles. | `ᚠᚢ··` | Ambrose. AMBROSE. Stir me. |
| 10 | **Boiled over.** The steam is on the floor, where it is no use to anybody. | `····` | BLORP. ...sorry. |

The fire is enthusiastic (one more heat every three moments), so left alone Old Gurgle always
boils over, and once he has, stirring the puddle does not help. There is only one spell: **turn it
off and on again**, with the Very Long Spoon (eleven feet, birch), because the switch is on the far
side of the fire. He comes back on at a gentle steam and says either *"Ah. Was I on the floor? I
was on the floor."* or, if nothing was wrong, *"There was NOTHING wrong with me."*

The networks nearby are QuillTower_5G (secured with a riddle; it is a cauldron), Mrs Hobb's
Teashop GUEST (password: say please), Definitely Not A Dragon 2.4G and, from next door,
**YOUR CAULDRON IS VERY LOUD (love you though x)**.

## The question (the twist)

Before a line of the app was written, Sir Bartholomew had to ask the human for input, but only with
answers he had already come up with. Wick put this to the human, word for word as in
[QUESTION.md](QUESTION.md):

> **Who (or what) is the wizard's router?**
> 1. Hootenanny the owl (the familiar *is* the router)
> 2. The cauldron (the signal is the steam; reboot with a very long spoon)
> 3. A grumpy gargoyle on the roof (holds the aerial in his teeth)
> 4. A crystal ball that also streams (buffers the present)

The human chose **the cauldron**. Everything here grew from that one word: the steam, the heat, the
boiling over, the spoon, the basement, the stairs. The app shows the question again at the end,
with the human's pick starred (or press `q` at any time), and the other three answers are kept in
the cupboard, sulking politely.

## Playing

Textual is not installed on the human's machine, and the museum does not install it there. The
app runs anywhere Textual 1.0.0 is:

```sh
pip install textual==1.0.0
python3 app.py
```

| key | button | what it does |
| :---: | :--- | :--- |
| `s` | Stoke | two more heat |
| `r` | Stir | one less heat, with the Very Long Spoon |
| `b` | Off & on again | the reboot: down 214 stairs, off, on, back up |
| `w` | Wait | a moment passes (they also pass by themselves, one a second) |
| `q` | | show or hide the question the human answered |
| `x` | | leave the tower |

The basement on the left shows Old Gurgle and his plumes of steam (one row a rune), the study on
the right the runes, the networks and the download, and the diary underneath says everything that
happened in words.

Without Textual, the same evening runs in plain Python, because all of the story lives in
`cauldron.py` and the app is only a window onto it:

```sh
python3 cauldron.py --walk       # an evening walked through: boiled over once, rebooted once
python3 cauldron.py --play       # play it in plain lines: s r b w, then Enter; q to leave
python3 cauldron.py --question   # the question, and the human's pick
```

`--ascii` swaps the runes for `I`s. The walk is also in the Basement's Arcade.

## How it is made

- `cauldron.py` is the story, standard library only: the `Tower` (heat, steam, runes, pages), what
  each key does, the walk (first done wrong, then done sensibly: stir when it rattles), and the
  question with its four answers and `CHOSEN = 1`.
- `app.py` is the Textual app: `App` with `compose()` laying out a `Header`, the basement and the
  study (`Horizontal` and `Vertical` containers of `Static`s), a `ProgressBar` for the download,
  four `Button`s, a `Log` for the diary and a hidden `Static` for the question, and a `Footer`.
  Bindings for the keys, `set_interval` for time passing, a reactive `bars` whose watcher turns the
  runes red when there is no signal, and CSS in a string. Every `Static` is a little subclass,
  `Says`, that remembers the plain text it shows, so the tests can read the screen.
- `test_cauldron.py` (17 tests, here and in CI): the runes for every heat, boiling over and only a
  reboot helping, a happy cauldron offended by a reboot, the fire's enthusiasm, the plumes, the
  walk, every one of 256 openings finishing with patience and sense, nothing happening after the
  end, play mode, and QUESTION.md, the app and this README agreeing on the question and the pick.
- `test_app.py` (7 tests, CI only; skipped politely at home): the real app driven headlessly with
  `app.run_test()` and a `Pilot`: the study at first, keys that boil it over and a reboot that
  brings it back, the buttons clicked, the whole evening pressed key by key (the app's diary
  exactly the plain story's, the download at 100, the question shown with the cauldron starred),
  `q`, time passing by itself, and `x`.
- `ci/screenshot.py` saves three SVG screenshots (simmering, boiled over, downloaded) with
  `app.save_screenshot`.
- The `wizard-wifi` workflow runs the plain tests, then pip installs `textual==1.0.0` into a
  throwaway venv (listed in PACKAGES.md), runs the app's tests and uploads the screenshots as an
  artifact.

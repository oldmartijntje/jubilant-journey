# The Planetarium

The Sandbox Museum of Questionable Software now has a dome. Lean back, mind
Gerald (he takes two seats), and look up.

Open `index.html` in a browser. It's one self-contained file with no build and
no dependencies, apart from the house icon pack in `../fa-omp`.

## The show

1. **Dim the lights.** The house lights are warm and amber until you press the
   button. They then fade to night, and a calm narrator reminds you there is no
   hurry.
2. **The sky.** A canvas dome full of stars: a faint Milky Way, about a
   thousand field stars, and a few hundred brighter ones that twinkle. The whole
   sky turns slowly around the centre of the dome, one full turn every fourteen
   minutes. The audience sits in silhouette along the bottom (look for a goose
   neck and two gremlin ears).
3. **Constellations.** Rest the pointer on a cluster of bright stars and its
   lines are traced in, one after another. A soft chime plays, and the star chart
   on the right shows its name, a Latin-ish designation, a few facts and its
   mythology. Click to keep it lit. Click the sky or press Escape to let it go.
   You can also pick a constellation from the buttons in the chart (good for
   keyboards). **Show names** labels the whole sky.
4. **Shooting stars.** Every twenty-odd seconds one streaks across the dome.
   Click it (or just type in the box that appears) to make a wish. Leave the box
   blank and the star chooses for you. Wishes go on the **Wish list**, and
   somebody in the audience always wishes too. Bloop's wish is always
   "more semicolons".

## The constellations

| Constellation   | Designation             | In short                                         |
|-----------------|-------------------------|--------------------------------------------------|
| The Great Goose | Anser Geraldus Maximus  | Gerald was promised a pond. The sky gave him a place instead. |
| Bloop Minor     | Gremlinus Semicolonifer | Bloop held on to a semicolon so hard that Bloop went up with it. |
| The Soup Bowl   | Patera Tomatica         | Lost from the tram's soup car on a corner. Still warm. |
| The Tram        | Currus Ferreus Lentus   | Kept going on the late shift. Stops at every star. |
| The Rubber Duck | Anas Debuggatrix        | Listened to so many bugs it floated up out of politeness. |
| The Velvet Rope | Funis Holosericus       | Guards the space between two stars. Do not touch. |
| The Lost Sock   | Soccus Solitarius       | Its partner is in the Lost and Found downstairs. |
| The Snow Globe  | Globus Nivalis          | Shaken too hard in the gift shop. The snow is still settling. |

Meet all eight and the narrator has a word for you.

## Sound

Everything you hear is made live with the Web Audio API. Nothing plays until you
press **Dim the lights**.

- **Pads:** slow, detuned triangle and sine chords drifting through Dmaj9, Bm11,
  Gmaj7 and Asus. They pass through a breathing low-pass filter and a homemade
  hall reverb (decaying noise in a convolver). Each chord fades into the next.
- **Chimes:** a three-note bell arpeggio in D major pentatonic when a
  constellation lights up. Each constellation has its own notes.
- **Shooting star:** a soft band-passed whoosh with a tiny high bell. Making a
  wish adds a pentatonic sparkle.

The **♪ Sound** button (top right) mutes and unmutes with a gentle fade.

## Small print

- `prefers-reduced-motion` is respected: the sky turns at a quarter of the
  speed, and twinkling and Gerald's bobbing are calmed.
- The sky is generated from a fixed seed, so it is the same sky every visit.
- For curious visitors (and tests), the console has `planetarium.shootingStar()`,
  `planetarium.wish('a pond')`, and `planetarium.pin('goose')`.

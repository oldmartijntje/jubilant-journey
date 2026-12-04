# The Greenhouse

The museum's conservatory. Rain on the glass, condensation, five pots on two
shelves, and a music box somewhere tinkling a little original waltz.

Open `index.html`. It is one self-contained file, using only the house icon pack
from `../fa-omp`.

## The plants

- **Semicolon Fern**: its fronds are made of `;`. Bloop the gremlin pops up now
  and then to nibble one off. Click him to shoo him away. Nibbles grow back.
- **Icon-Flower**: blooms into a real fa-omp icon, `outer-wilds-dark-bramble`.
- **Tuesday Cactus**: fully grown, it blooms only on Tuesdays (by your local clock).
- **Gerald's Pondweed**: lives in a jar. The water level is its moisture.
- **Soup Tomato**: when it's ripe, pick it for the café. It ripens again.

## Looking after them

Click a plant to select it, then **Water**, **Mist** (a growth boost for 20 min),
**Repot** or talk to it (type something nice, and it answers). Small pots stop at
stage 4 of 5, so repot to see the last stage. Thirsty plants droop and grow
slowly.

Growth runs on real time and is saved in `localStorage`, so plants keep growing
while you're away. Each stage takes from a few minutes up to an hour. When you
come back, a "While you were away…" note tells you what happened.

Sound (soft rain, drips, the music box, a watering can, an occasional distant
honk) stays silent until your first click. There is a mute button. The rain
button switches between gentle, pouring and stopped.

For impatient gardeners, `index.html?speed=60` makes time run 60x faster.

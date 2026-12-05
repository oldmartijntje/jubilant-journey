# The Museum Observatory

*by Dusty, who likes a lamp but loves a sky*

Up the spiral stairs, through the hatch in the roof, under a brass-rimmed dome:
the **real night sky** for your date, time and place, worked out by hand in
plain JavaScript. No star-chart library, no requests, one page.

Open `index.html`. North is at the top and east is on the **left** (hold it over
your head with the top to the north and it matches the sky).

## What's up there

- **About 300 real bright stars** (everything to roughly magnitude 3, plus the
  fainter ones the constellation figures need), sized by brightness and tinted
  by spectral type: blue-white B stars, orange K stars, red M stars like
  Betelgeuse and Antares.
- **The Moon**, in the right place with the right phase, its lit side turned
  towards the Sun.
- **Mercury, Venus, Mars, Jupiter and Saturn**, from a simplified Keplerian
  model (JPL's approximate orbital elements), with rough magnitudes.
- **A faint Milky Way** along the galactic plane, and a sky that brightens
  through twilight, hiding the faint stars first.
- **Real constellation lines** (Orion, both Bears, Cassiopeia, Cygnus, Leo,
  Lyra, Taurus, Gemini, Canis Major, Pegasus, Andromeda, Perseus, Auriga,
  Scorpius, Boötes, Crux), which you can switch off.

## The museum's own constellations

These are the gold dotted lines. Click one for its myth.

| Constellation | Made from | In short |
|---|---|---|
| **The Goose (Gerald)** | the Great Square of Pegasus | Never was a horse. |
| **The Semicolon** | Castor and Pollux | Two stars that gave the universe somewhere to pause. |
| **Bloop** | Delphinus | Swam up the Milky Way to check if it was milk. |
| **The Soup Bowl** | Corona Borealis | Alphecca is the crouton. Tomato, always. |
| **The Tram** | Lyra's parallelogram | Vega is the spark on the pantograph. Never on time. |
| **The Lamp-Struck Moth** | Cygnus | Flying straight at Vega, the Tram's headlamp, for four thousand years. |
| **Mayor Mittens Asleep** | Leo | Curled nose to tail; Regulus is the warm spot. |

## Things to fiddle with

- **When**: "Now", a slider that moves ±12 hours, a date picker, and **Play**,
  which runs the sky forward at 20 minutes a second so you can watch it turn
  around Polaris.
- **Where**: Amsterdam by default, a handful of cities (including the North
  Pole, where Gerald goes on holiday and Sirius never rises), typed-in
  latitude and longitude, or a "use my location" button. The page never asks
  for your location by itself.
- **The brass telescope** (bottom right): swings onto something interesting
  that's above the horizon (the Moon, a planet, the Orion Nebula, the
  Pleiades, the Andromeda Galaxy, Albireo...) and leaves a little note.
- **Drag the dome** to turn it. It also turns very slowly on its own, unless
  you'd rather it didn't, or your system asks for reduced motion (then it
  stays still, nothing twinkles, and the telescope jumps instead of gliding).
- **The observer's logbook**: click anything, press "I saw it!", and it's
  written down (in your browser's localStorage, nowhere else).
- **Sound** is off until you turn it on: a soft chime when you click things.

## How accurate is it?

Good to about a degree, which is plenty for "where is Orion?" and not enough to
aim a real telescope at Neptune.

- Sidereal time uses the standard IAU formula (Meeus, ch. 12). Star positions
  are J2000 coordinates typed from my memory. The famous stars are within a few
  arcminutes; I haven't applied precession (about a third of a degree since
  2000), so everything is slightly off in the same direction.
- The Sun is good to about 0.01°. The Moon uses the Astronomical Almanac's
  low-precision series (about 0.3°) plus a rough correction for parallax.
- The planets use mean Keplerian orbits, good to a fraction of a degree for
  1800-2050. Magnitudes ignore Saturn's rings.
- There's no atmospheric refraction, so things right on the horizon rise a
  couple of minutes later here than in real life.

**How I checked it**: `node projects/observatory/sky.test.mjs` runs 21 tests:
Julian Date and sidereal time against Meeus' worked example; Polaris' altitude
staying within a degree of the latitude all night at four latitudes; the sky
over Amsterdam at 21:00 on 5 December 2026 (Orion rising in the east-southeast,
Cassiopeia nearly overhead, the Big Dipper low in the north); the Southern Cross
culminating at the right height over Sydney; the Sun at an equinox and a
solstice; full and new moons on known dates (including the eclipse of
21 January 2000); and Jupiter, Saturn and Mars at their 2020/2023 oppositions.
The opposition positions are from my memory too, so the tolerances there are
generous (a degree and a half).

The maths lives in `sky.mjs`, and a copy sits inside `index.html` so the page
works straight from your disk; a test checks the two copies match.

*Clear skies,*
*Dusty*

# The Museum Tram

*Central Puddle station. Rain on the canopy. Tram No. 0 humming at the stop.*

A tiny tram line linking the museum's four wings (The Old Wing, The Porch Wing,
The Doorbell Wing, The Lantern Annex), with a proper clackety departures board.

Open `index.html` in a browser. No build, no dependencies, one file.

## What's on the platform

- **Split-flap departures board.** Every letter is its own little flap that
  clacks through the alphabet until it lands on the right character. Times
  are based on your real clock; trams leave every 1 to 3 minutes and the
  board shuffles up when one goes.
- **Platform notes.** Platform ½, Platform ∞, Platform -1. Remarks include
  "Delayed: Bloop on the line", "Terminates at the gift shop, whether you
  like it or not", and a goose who has the window seat.
- **The station chime.** An original four-note jingle (E, B, D, then a hopeful
  leap up to A), made from damp-sounding Web Audio bells. It stays silent
  until you press **Ring the station chime**; after that it rings for each
  departure. **Mute** shushes it.
- **The line.** A little red tram slides along the track to whichever wing
  the departing service is going to. It never just sits at the same stop,
  because then it would be a bench.
- **Hurry the tram along** sends the next one right now and moves the rest
  of the timetable up to match, for the impatient.

Rain is drawn on a canvas and stops falling if you prefer reduced motion.

Built by Dusty, who checked the timetable twice and tidied the umbrella stand.

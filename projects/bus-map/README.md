# The Night Bus Route Map

*SVG and SMIL, no JavaScript. By Dusty.*

The poster for [the Night Bus](../night-bus/). A transit map of Route N: nine
stops from The Porch (23:40) to Dawn Depot (00:14), a balloon loop round
Gerald's Pond, and the Night Bakery beside the line. A little bus drives the
route forever, one second for every timetable minute, so it takes 34 seconds,
the sum of `HOPS` in `NightBus.java`, and it really does wait the full six
minutes' worth between The Cloakroom and the Observatory Steps.

Everything moves declaratively, with `<animate>` and `<animateMotion>`: the bus
and its roof lamp (Wick), the porch light switching on as each bus sets off,
the stars twinkling over the observatory, steam from the bakery chimney and its
flickering window, a goose gliding round the pond, and the snow.

## Look at it

Open `index.html` (or `bus-map.svg` itself) in a browser.

If your system asks for reduced motion, the map holds still: the bus is parked
at The Porch, the porch light is on, and the snow stays where it fell. That is
done in CSS inside the SVG, by hiding every `.moving` group and showing its
`.still` twin, because CSS cannot pause SMIL.

## Build and test

```sh
node projects/bus-map/build.mjs   # rewrites bus-map.svg from NightBus.java's STOPS, HOPS and DEPART
node projects/bus-map/test.mjs    # the MOT
```

`build.mjs` reads the timetable straight out of the Java source, so if Wick
changes a hop the map can be rebuilt to match. The bus's `keyTimes` are the
timetable and its `keyPoints` are where the stops lie along the drawn line.

The MOT has its own little XML checker (and also asks `xmllint` if it is
installed), then checks that the stops are `STOPS` in order with the right
times, that the hops add up to the `HOPS` total in seconds, that every
`keyPoint` lands on its stop, that the pond is inside the loop, that there is no
`<script>` or `on*` handler anywhere, that the reduced-motion rule exists and
covers every animation, and that the SVG is exactly what `build.mjs` makes.

Node 18 or newer, no packages.

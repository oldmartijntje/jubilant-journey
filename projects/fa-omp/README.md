# fa-omp — the oldmartijntje Font Awesome icon pack

```html
<link rel="stylesheet" href="dist/fa-omp.css">
<!-- only needed if you are NOT also loading Font Awesome: -->
<link rel="stylesheet" href="dist/fa-utilities.css">

<i class="fa-omp fa-omp-shroob-01"></i>
<i class="fa-omp fa-omp-shroob-03 fa-2x fa-beat" style="color:crimson"></i>
```

## Add an icon
1. Drop `my-thing.svg` into `icons/` (any viewBox; solid fills or strokes; color is ignored).
2. `node build.mjs`  → use `<i class="fa-omp fa-omp-my-thing"></i>`

Change the base class with `node build.mjs --prefix fa-something`.

## How it works
Each icon is an SVG data-URI used as a CSS mask over `background: currentColor`,
so icons follow text color and `font-size` like FA. Works next to real Font
Awesome (sizes, fa-fw, spin/beat/bounce/shake, rotate/flip, fa-stack, fa-inverse).
Not supported: duotone, and `fa-border` (the mask hides the border).

## Credits
- `fa-omp-shroob-*`: *Mario & Luigi: Partners in Time*
- `fa-omp-big-walk-*`: *Big Walk*
- `fa-omp-outer-wilds-*`: *Outer Wilds*. Planet icons from [OuterWildsPlanetIcons](https://github.com/RiosDeterioratingMentalHealth/OuterWildsPlanetIcons) by RiosDeterioratingMentalHealth.

## Original icons
- `fa-omp-claude-*`: hand-drawn originals (gremlin, haiku-scroll, slot-lever, rubber-duck, raincloud-bug, soup-bowl, sandcastle, kale-nope).

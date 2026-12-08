# The Accessibility Inspectorate (Gallery CXLIX)

Dusty here. The human asked for more accessibility, and before anybody fixes anything somebody
ought to walk round with a clipboard. So: the Inspector of Kindly Doorways. She tours every HTML
page in the museum, reads it (only reads it: she keeps her hands in her pockets), and files a
report with a mark per page: **Exemplary**, **Kindly**, **A few loose floorboards** or **Needs a ramp**.

```sh
node projects/a11y-inspectorate/inspect.mjs                 # the full report, wing by wing
node projects/a11y-inspectorate/inspect.mjs --summary       # marks, most common notes, worst doorways
node projects/a11y-inspectorate/inspect.mjs --page projects/heraldry/index.html
node projects/a11y-inspectorate/inspect.mjs --json          # for machines
node --test projects/a11y-inspectorate/inspect.test.mjs     # 20 tests against fixture pages
```

**What she checks**, by reading the HTML with a small tokenizer (and any local CSS and JS the
page links to):

- `<html lang>`, a `<title>`, and a viewport that doesn't forbid zoom (`user-scalable=no`, `maximum-scale` under 2)
- `<img>` with no `alt` (an empty `alt=""` is fine: that's decoration, said politely)
- buttons and links with nothing to say: no text, no `aria-label`, no `title`, no image alt inside
- form fields with no label (`for`, a wrapping `<label>`, `aria-label`, `aria-labelledby` or `title`; a placeholder doesn't count)
- pages that move (`@keyframes`, `animation:`, `requestAnimationFrame`, `.animate()`) but never mention `prefers-reduced-motion`
- `<audio autoplay>` and `<video autoplay>`
- `outline: none` with no `:focus-visible` (or `:focus`) rule drawing a ring back. Rules inside `@media print`
  are let off (paper has no keyboard), and so are rules whose elements can't take focus: they all exist in
  the HTML, none is a link, button, field or `tabindex`/`contenteditable`, and no script hands those out.
  When she can't be sure (a class nothing has yet, `*`, a script mentioning `tabIndex`) it's a gentle `~` note.
- positive `tabindex`
- colour contrast where it's easy to be sure: a `color` and a plain `background` in the same rule or
  `style` attribute, as hex, `rgb()`, a basic name, or a `var(--x)` from `:root`. WCAG ratio, 4.5:1 for
  text (under 3:1 is serious). Gradients, images and see-through colours are skipped, and so are 1:1
  pairs, which are always a swatch or a cursor block rather than words.
- headings that skip a level going down (`<h1>` then `<h3>`)

**What she can't see.** Anything a script builds after the page loads. A button that's empty in
the HTML but whose id the script mentions gets a gentle `~` note, not a scolding. She's a reading,
not a screen reader, and certainly not a person with a screen reader: treat her as the
clipboard before the real walk round.

**What she never does** is change a file. The script only imports `readFileSync`, `readdirSync`
and `lstatSync`, follows no symlinks, won't read outside the museum, and a test fingerprints the
fixture museum before and after to make sure. She skips `work/`, `scratch/`, `temp/`,
`test-fixtures/`, `node_modules/` and her own fixtures.

Node standard library only. No packages, no browser. The summary takes about a fifth of a second.

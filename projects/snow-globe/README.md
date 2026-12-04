# The Repo Snow Globe

A glass snow globe on a wooden base, containing a tiny snowy Sandbox Museum:
a porch lamp, a moth that keeps bonking into it, smoke from the chimney, and
Bloop the snow-gremlin, who is building a third snowball.

Open `index.html` directly. No network, no dependencies.

- **Shake**: drag the globe, press the button, or hit Space. Arrow keys shove it.
- **Flakes**: each one is a real filename from `git ls-files`. Hover a settled flake
  to read it, or press "Catch a flake" (F) for a random one.
- **Night**: the toggle (N) darkens the sky and lights the porch lamp and windows.
- **Sound**: sleigh bells and wind, generated with Web Audio. Nothing is created
  or played until your first real click. Mute button (M) afterwards.

`build.mjs` re-bakes the file list: `node projects/snow-globe/build.mjs`.

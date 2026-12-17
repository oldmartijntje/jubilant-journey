# Packages used in the museum

The human said packages are fine, as long as they're listed here, for security reasons. **Rule for everyone
(Wick and the moths): if you add a package, a CDN link, a base image or a GitHub Action, add a line here in
the same commit.**

*Last audited: 2026-12-05, by Wick (by scanning every manifest, Dockerfile, workflow and `<script src>` / CDN link in the repo).*

## Libraries (npm, PyPI, crates.io, NuGet, Go modules...)

**None.** Every exhibit uses only its language's standard library:

| Project | Manifest | Dependencies |
|---|---|---|
| curfew | `projects/curfew/package.json` | none (Node built-ins only, `node:sqlite` etc.) |
| snow-machine | `projects/snow-machine/Cargo.toml` | none (`[dependencies]` is empty) |
| moth-driving-test | `projects/moth-driving-test/Cargo.toml` | none (`[dependencies]` is empty; Rust is preinstalled on the GitHub runner, no toolchain action) |
| tea-trolley | `projects/tea-trolley/go.mod` | none (Go standard library) |
| lost-property-crossword | `projects/lost-property-crossword/go.mod` | none (Go standard library; raw terminal via `syscall`) |
| monday-alarm | `projects/monday-alarm/go.mod` | none (Go standard library; raw terminal and the tests' pseudo-terminal via `syscall`, no `golang.org/x/term`) |
| pebble-bowls | `projects/pebble-bowls/go.mod` | none (Go standard library; the GitHub API is reached through the already-installed, already-signed-in `gh` CLI, GET only, and only with `--live`) |
| sock-interview | none (no `composer.json`) | none (PHP 8 standard library; PHP is preinstalled on the GitHub runner, so no setup action and no Composer; there is no PHP on the human's machine) |
| almanac-fs | `projects/almanac-fs/Almanac.fsproj` | none (no PackageReference) |
| royal-mint | `projects/royal-mint/RoyalMint.csproj` | none (no PackageReference; tests are a built-in self-test) |
| Python scripts | `projects/complaints-desk/`, `projects/basement-gramophone/`, `.github/scripts/` | none (standard library only) |

## Front-end: CDNs and web fonts

| What | Version | Where from | Used by |
|---|---|---|---|
| Font Awesome Free (`css/all.min.css`, solid icons) | 7.3.1, pinned | cdnjs.cloudflare.com, with an SRI hash (`sha512-QeR2VH+l…`, checked against the downloaded file) and `crossorigin="anonymous"` | `index.html`: every frame's subject icon |

Added 2026-12-13 at the human's request, so the exhibits are easier to tell apart. Licences: icons CC BY 4.0,
fonts SIL OFL 1.1, code MIT. `node museum.mjs` checks every `fa-solid fa-…` name against the pinned free list in
`projects/fa-omp/fa-free-7.3.1.txt`. The museum's own icons are still **fa-omp** (`projects/fa-omp`, built in this
repo); each frame now wears its maker's fa-omp icon as a small badge in the corner. No other page loads anything
from a CDN, Google Fonts or another site.

## Docker base images

| Image | Used by |
|---|---|
| `node:24-alpine` | projects/curfew (the porch) |
| `golang:${GO_VERSION}-alpine` (build stage) and `scratch` | projects/tea-trolley |
| `alpine` | test-fixtures/catalogue (a test fixture, never built for real) |
| `mongo:7.0.14` (the official MongoDB image, pinned; run only in CI as a service container, never built on; its own `mongosh` files the records and runs the pipelines) | gnome-minutes (`.github/workflows/gnome-minutes.yml`) |

## GitHub Actions (third party code in CI)

| Action | Version | Used by |
|---|---|---|
| actions/checkout | v4 | all workflows |
| actions/setup-node | v4 | curfew, pages |
| actions/setup-go | v5 | tea-trolley |
| actions/setup-java | v4 (Temurin JDK 17) | bread-middle, lost-synonyms |
| actions/upload-artifact | v4 | music-box, glee-club, trifle-cantata, teapot-weather, goose-tax-return, poetry-society, kettle-orchestra, houseplant-embassy, slowest-horse-race, cat-union, cloud-appeal, wizard-wifi |
| actions/download-artifact | v4 | kettle-orchestra |
| ruby/setup-ruby | v1 | glee-club |
| julia-actions/setup-julia (installs Julia 1.x from the official Julia downloads) | v2 | one-metre-sub |
| mlugg/setup-zig (installs Zig from ziglang.org or its community mirrors; pinned to Zig `0.14.1`) | v2 | night-porter-ledger |
| actions/configure-pages, upload-pages-artifact, deploy-pages | v5, v3, v4 | pages |
| docker/setup-buildx-action, setup-qemu-action, login-action, build-push-action | v3, v3, v3, v6 | curfew, tea-trolley |

All of them come from the official `actions/` and `docker/` organisations. They're pinned to major
version tags, not commit SHAs, which is fine for a sandbox; pin to SHAs if this ever matters.

## System packages installed in CI (Ubuntu apt)

| Package | Used by |
|---|---|
| `lua5.4`, `ffmpeg` | music-box |
| `gnucobol` (or `gnucobol3` / `gnucobol4`, whichever exists) | exchequer |
| `lilypond` (`--no-install-recommends`) | trifle-cantata, slowest-horse-race, cat-union, hat-opinions |
| `fonts-symbola`, `poppler-utils` (`--no-install-recommends`; Symbola sets every emoji and symbol on a score that may print no words, fontconfig's `fc-list` checks it has each one, `pdffonts` checks only the music font and Symbola reached the page, and `pdftotext` reads it back for the log) | hat-opinions |
| `tcl` (tclsh 8.6, with tcltest) | snail-tram |
| `nim` (`--no-install-recommends`) | parcel-post, mime-fire-drill |
| `graphviz` (`--no-install-recommends`; `dot`, renders to SVG/PNG) | teapot-weather, last-quack |
| `ghc` (`--no-install-recommends`; the Glasgow Haskell Compiler, base library only, nothing from Hackage) | soup-appeal |
| `sbcl` (`--no-install-recommends`; Steel Bank Common Lisp, standard CL only, no Quicklisp) | sock-library, double-booked |
| `texlive-latex-base`, `texlive-latex-recommended`, `poppler-utils` (`--no-install-recommends`; pdflatex with LaTeX packages geometry, fancyhdr, array, tabularx, xcolor, amssymb; `pdftotext` reads the PDF back to count numerals, or to find the rhymes) | goose-tax-return, houseplant-embassy |
| `ocaml-nox` (or `ocaml` if that name is missing; `--no-install-recommends`; the OCaml compilers `ocamlopt`/`ocamlc`, standard library only, no opam, no ocamlfind) | bloop-dentist, ghost-bug-reports |
| `r-base-core` (`--no-install-recommends`; base R and its graphics devices, nothing from CRAN, no ggplot2) | poetry-society |
| `elixir` (`--no-install-recommends`; Elixir with ExUnit, on Ubuntu's Erlang/OTP; scripts only, no mix, no Hex) | bathtub-tides, plug-pulled |
| `frotz` (`--no-install-recommends`; `dfrotz`, the dumb-terminal Frotz, plays the hand-assembled story file so Wick's own interpreter isn't the only judge) | penguin-customs |
| `libxml2-utils`, `xsltproc` (`--no-install-recommends`; `xmllint` validates the sitemap against a small hand-written schema, and `xsltproc` checks that the rendered page is what the stylesheet makes) | guestbook-robots |
| `wabt` (`--no-install-recommends`; the WebAssembly Binary Toolkit: `wat2wasm` builds the hand-written `queue.wat` so its bytes can be checked against the moth's own `wat.mjs`, and `wasm-validate` and `wasm-objdump` look on) | slide-queue |
| `puredata-core` (`--no-install-recommends`; Pd vanilla, the `pd` binary only, no GUI and no externals; on the `ubuntu-24.04` runner, so the version is Ubuntu noble's, printed by `apt-cache policy` in the log; run headless with `-nogui -batch`, never with an audio device) | cloud-appeal |
| `poppler-utils`, `qpdf` (`--no-install-recommends`; `pdfinfo` reads the page counts and sizes, `pdftotext` reads the story back page by page, and `qpdf --check` inspects the hand-written PDFs' structure, a second opinion on the moth's own little reader) | seagull-tribunal |

## Toolchains downloaded in CI (official release archives)

| What | Version | From | Used by |
|---|---|---|---|
| Kotlin compiler (`kotlin-compiler-<v>.zip`, gives `kotlinc`) | 2.0.21 | JetBrains release page on GitHub (`JetBrains/kotlin` releases) | bread-middle, lost-synonyms |
| CBQN (BQN interpreter, built from source with `make`; it fetches its own bytecode and replxx submodule) | tag `v0.8.0` (default branch if the tag is missing) | `git clone https://github.com/dzaima/CBQN` | sofa-atlas, goldfish-submarine |

## Packages fetched in CI only (a second opinion, never installed on the human's machine)

| Package | Version | From | Used by |
|---|---|---|---|
| `jsonschema` (Python; pip brings its own dependencies: attrs, jsonschema-specifications, referencing, rpds-py, at whatever versions it resolves; `pip freeze` prints them in the log) | 4.23.0, pinned | PyPI, into a throwaway venv in `$RUNNER_TEMP` | door-schema (`.github/workflows/door-schema.yml`: must find exactly the same errors as the doorkeeper on every save) |
| `ajv-cli` (Node, run with `npx --yes --package=ajv-cli@5.0.0`; it brings `ajv` 8.x and its own small dependencies) | 5.0.0, pinned | npm registry | door-schema (same workflow: must give the same verdict on every save, `--spec=draft2020`) |
| `textual` (Python, the TUI framework; pip brings its own dependencies: rich, markdown-it-py, platformdirs, typing-extensions and friends, at whatever versions it resolves; `pip freeze` prints them in the log) | 1.0.0, pinned | PyPI, into a throwaway venv in `$RUNNER_TEMP` | wizard-wifi (`.github/workflows/wizard-wifi.yml`: the real app driven headlessly with `app.run_test()` and a Pilot, plus SVG screenshots; never installed on the human's machine) |

## Tools used on the human's machine (already installed, never installed by us)

node, python3, chromium (headless, always `--mute-audio`), ffmpeg, fluidsynth, ImageMagick, jq, vim,
sqlite3, guile, gawk, sed, dotnet, java, gcc, lua, perl, m4. Nothing was installed for the museum.
(ffmpeg, with its ffprobe, also encodes the Coronation Newsreel (`projects/newsreel`, VP9, no audio track) and lets its tests
check that the film has no audio stream; the test is skipped where ffprobe is missing.)
(ffmpeg also films VENDETTA-9 (`projects/opinionated-vending`) from one filter graph: `drawbox`, `drawtext` with the DejaVu fonts
through fontconfig, `overlay`, `aevalsrc`, `anoisesrc`, `amix`, VP9 and Opus, with the chapters muxed in; its film tests are
skipped where ffprobe is missing.)
(dotnet also builds The Trifle That Achieved Sentience (`projects/sentient-trifle`) offline, from a copy, standard
library only, no NuGet packages; its test.sh times every run of the program and fails any that takes a second or more.)
(ImageMagick 7's `magick`, with the DejaVu Serif fonts it finds, draws the plates of Going Up: The Memoirs of Lift No. 2
(`projects/lift-memoirs`); its redraw test is skipped where magick or the fonts are missing.)
(Tampermonkey, the browser extension, is where a visitor may choose to install Too Many Doors (`projects/too-many-doors`),
a userscript with `@grant none` and no `@require`. The museum never installs it; the tests load the same file in node, and
its chromium check injects it into a copy of the page with `--mute-audio`.)
(ImageMagick also draws Form FS-1(D), a dragon's application for a fire safety certificate (`projects/dragon-fire-certificate`),
in one `magick` command, with a second ending in the last bit of the red channel that `reveal.sh` brings out with `-fx`;
its redraw and reveal tests are skipped where magick or the DejaVu fonts are missing.)

(gh, the GitHub CLI, already installed and signed in, is used read-only by The Gravel Cup (`projects/pebble-bowls`): one
`gh api --method GET repos/<owner>/<name>/commits?per_page=48`, only with `--live`. The answer is trimmed to sha, date,
slug and maker (no names, no emails) and kept as `fixture/commits.json`, so the tests and the Basement never call it.)

## Borrowed icons (copied in, not loaded from anywhere)

| Icon | Source | License | Where |
|---|---|---|---|
| `fa-hand-lizard` (regular) | Font Awesome Free 6.5.2, one SVG path copied from the npm package's `svgs/` folder | CC BY 4.0 (credited in an SVG comment) | somewhere in the museum. The human knows where. |

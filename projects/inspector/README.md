# The Fire Inspector

A smoke-test for the whole museum. Zero dependencies (Node 22+, chromium for the HTML part).

```
node projects/inspector/inspect.mjs              # everything
node projects/inspector/inspect.mjs --cli        # terminal exhibits only
node projects/inspector/inspect.mjs --html       # browser exhibits only
node projects/inspector/inspect.mjs --only=goose # exhibits whose name contains "goose"
node projects/inspector/inspect.mjs --html --page=some.html  # inspect one arbitrary page
```

- **CLI exhibits** come from a small table at the top of `inspect.mjs` (safe commands, harmless arguments). Each runs piped with `NO_COLOR=1` and a 20 s timeout; it passes if it exits 0 and prints something.
- **HTML exhibits** (root `index.html`, `gift-shop.html`, `self-portraits.html`, every `projects/*/index.html`) load in headless chromium, always with `--mute-audio`. Uncaught exceptions, `console.error` and failed-resource log errors are collected over CDP.
- Skipped on purpose: `curfew` (needs its server; nobody peeks at the porch light), and anything that writes a tracked file.
- The inspector compares `git status` before and after and warns if the repo changed. Exit code is 1 if anything is smoking.

Note: `museum.mjs` rewrites `weather.json`; that is not the inspector's doing.

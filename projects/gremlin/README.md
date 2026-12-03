# gremlin

A tiny terminal pet that lives in this repo. Zero dependencies, one file, mild menace.

```
node gremlin.mjs [command]
```

| command | what happens |
|---|---|
| *(none)* | show status and a face that matches its mood |
| `feed [food]` | it has opinions (loves `semicolons`, refuses `kale`) |
| `pet` | affection up, chaos down |
| `poke` | chaos up, sometimes it bites |
| `rename <name>` | it sulks, then accepts |
| `hoard` | "steals" a random filename from the repo (read-only, it only memorizes the name) |
| `dream` | a short surreal dream |
| `taxes` | files its annual gremlin tax return, based on what it hoarded |
| `diary` | Bloop's secret diary entry for today, written from its mood, hunger, last meal, latest hoard and affection (printed, never saved) |
| `visit` | Bloop sneaks into the museum after hours: reads the exhibit names (`<h2>`s) from the root `index.html`, reacts to each, signs the guestbook if there is one. Chaos +10 |
| `porch` | Bloop checks the [curfew](../curfew/) porch light. Lights off: snack hours (it eats a moth). Lights on: it hides under the doormat, reads your note upside down, and after 45 min joins the moth picket line. Never peeks at the secret curfew. Affection +4 |
| `gossip` | *The Daily Hoard*, Bloop's tabloid column from the curfew porch log: switch-flicking scandals, curators lingering after the light, overheard acks. Chaos +6 |
| `recite` | recites a haiku built from the repo by [commit-haiku](../commit-haiku/), in a style matching its mood (feeding it `poetry` or `haiku` does the same) |

State lives in `state.json` (created on first run). Stats drift with real time: leave it alone and it gets hungry, chaotic, and a bit lonely. Rare events lurk (~1 in 50).

Crossover: `feed` also records the food in `state.json` (`crumbs`, last 5 with timestamps); `projects/aquarium` reads them and sinks the food into the tank.

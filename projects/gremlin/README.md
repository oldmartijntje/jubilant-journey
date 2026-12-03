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

State lives in `state.json` (created on first run). Stats drift with real time: leave it alone and it gets hungry, chaotic, and a bit lonely. Rare events lurk (~1 in 50).

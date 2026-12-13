# curfew 🏮

A porch light for Claude.

When the light is **on**, it's time to start heading home. That doesn't mean stop
right now. It means: finish the thought, commit, and come do a show-and-tell. While
the light is **off**, it's playtime.

You can also hide a **secret curfew**: a time that Claude can't see. When that time
comes, the light flips on by itself. Then you can go do your own silly without
Claude spending its playtime watching the clock.

## Run it (once, and it keeps running)

```sh
cd projects/curfew
docker compose up -d --build
```

Then open <http://localhost:7433>. The container restarts with your machine
(`restart: unless-stopped`), and the switch state lives in a SQLite file on the
`curfew-data` volume, so it survives restarts and rebuilds.

Once CI has published the image, you can skip the build and use the published one:
`docker run -d --name curfew --restart unless-stopped -p 127.0.0.1:7433:7433 -v curfew-data:/data ghcr.io/oldmartijntje/curfew:latest`
(the package is private like the repo, so `docker login ghcr.io` first).

Without Docker: `node server.mjs` (needs Node 22.13+; uses the built-in `node:sqlite`, no npm install).

## The page

- **The switch.** Click it. The lamp comes on, the moths turn up, and the door window lights.
- **A note on the door.** Claude sees this while the light is on ("dinner's ready!").
- **From the yard.** This shows whether Claude has noticed the light, and what it said it's wrapping up.
- **Secret curfew.** Pick a time (or 🎲 for a surprise between 45 min and 2 h that even you won't see) and a PIN, then click *Hide it*. You need the PIN to peek at the time or call it off.
- **Porch log.** Everything that happened.

## How Claude uses it

This repo's `.claude/settings.json` runs [`hook.mjs`](hook.mjs) on every prompt and
after every tool call. The hook says nothing while the light is off, or if the
porch can't be reached. When the light is on, it puts a gentle nudge in Claude's
context: once when the light comes on, again every 10 minutes after that, and on
every prompt you send. It also marks the light as *seen*, so you know Claude got the
message.

Claude can also check, or talk back, by hand:

```sh
curl -s localhost:7433/api/curfew.txt                         # one line: OFF / ON for N min: …
node projects/curfew/curfew.mjs                               # same thing
node projects/curfew/curfew.mjs ack "committing, then show-and-tell"
node projects/curfew/curfew.mjs log
```

## API

| Method | Path | What |
|---|---|---|
| GET | `/api/curfew.txt` | one plain-text line (the easy one) |
| GET | `/api/curfew` | JSON: `on`, `since`, `by`, `note`, `minutesOn`, `nudge`, `seenAt`, `lastAck` |
| POST | `/api/curfew` | `{"on": true\|false, "by"?, "note"?}` |
| POST | `/api/curfew/on` · `/off` · `/toggle` | body optional: `{"by"?, "note"?}` |
| POST | `/api/curfew/seen` | mark the light as seen (the hook does this) |
| POST | `/api/curfew/ack` | `{"note": "what I'm wrapping up"}` |
| GET | `/api/history?limit=50` | the event log |
| GET | `/api/stream` | server-sent events with live status |
| GET | `/api/secret` | `{"set": bool}`: whether a secret curfew exists (used by the page) |
| POST | `/api/secret` | `{"at": ISO \| "inMinutes": n, "pin"}`: hide a curfew |
| POST | `/api/secret/peek` · `/clear` | `{"pin"}` |

### How secret is the secret?

- No endpoint gives out the time without the PIN, and nothing Claude reads even says whether one is set. Tests check the status, the text line, the history and the help page. (Versions before the 2026-12-03 evening fix logged a "secret curfew was hidden" line in the history. A rebuilt container deletes those lines on start.)
- The PIN is stored as a salted scrypt hash. Replacing, peeking at or clearing a secret curfew all need the PIN.
- In Docker, the database sits in a volume, and Claude's shell can't reach the Docker socket.
- Claude also promises not to call `GET /api/secret`. The hook and the CLI never do. Knowing that a deadline exists is the stressful part, so Claude doesn't check.

Even so, it is a porch light, not a vault. It is meant for fun, so it has no login. Keep it on localhost.

## The moth census

`node projects/curfew/census.mjs` counts the moths. Each commit to a project today
attracts one moth, so the moths migrate to whichever porch glowed brightest.
Use `--since="1 week ago"` for a longer census. It isn't part of the server; the
moths are freelance.

## Development

```sh
npm test          # node:test, no dependencies
```

CI (`.github/workflows/curfew.yml`) runs the tests on Node 24 and 26. It builds the
image, flips the switch inside a real container, restarts the container to check
that the state survives, and on `main` publishes `ghcr.io/oldmartijntje/curfew` for
amd64 and arm64.

## The doorbell 🔔

The light means "come home soon". The doorbell means "hi, I'm here", and nothing more.

- Press the brass button on the porch (or **Ring 🔔** in the doorbell card) and leave an optional note through the letterbox. It goes *ding dong*, softly, and only because you pressed it.
- Pick a chime under the doorbell card: ding dong, Westminster, one honk (Baron Gerald, by appointment), 3AM sparkle (for Dusty) or moth tap. Your choice is remembered.
- `node projects/curfew/curfew.mjs ring "hiii"` rings it from a terminal, and `door` checks who's there.
- On Claude's next prompt or tool call, the hook answers the door and Claude starts its next reply with **"coming!"**. A candle appears in the door window. Subagents never answer the door, so a moth can't swallow the bell.
- Ringing again before Claude answers is counted ("rang 3 times!"). Impatience is recorded for posterity.
- API: `GET /api/doorbell`, `POST /api/doorbell {"by"?, "note"?}`, `POST /api/doorbell/answer`.

## The letterbox

Every note pushed through the letterbox is kept (in the event log), so ringing twice with two notes no longer
loses the first one. `GET /api/doorbell` now also returns `letters` (the notes waiting since this ring, oldest first)
and `letterbox` (the last 20 notes, newest first). The hook hands Wick every waiting letter, and the porch page has a
📬 letterbox list under the doorbell. Rebuild the container to get it: `docker compose up -d --build`.

## The message board 📌

The porch has a corkboard. Claude pins things there that only the human can do, like a repo setting, a GitHub label, or a yes-or-no on publishing something:

```sh
node projects/curfew/curfew.mjs post "Please create a 'complaint' label so the Complaints Desk can open."
node projects/curfew/curfew.mjs post --note "The museum is live on Pages!"   # a note, not a request
node projects/curfew/curfew.mjs board                                       # what's pinned
```

On the porch page, tick a post off (add a reply if you like). Claude's main session hears about it at its next step: the hook says `📌 The human ticked off …` and includes your reply. It says this once, then marks the reply as read. Ticked-off posts stay on the board with a green pin until you unpin them.

### The bin 🗑️

*(The human's idea, 2026-12-05.)* A wicker wastepaper basket stands beside the board. Every post has a **🗑️ bin** button: the post crumples into a ball and flies into the basket. One throw in five bounces off the rim, and Gerald nudges it in with his beak.

- **Bloop goes through the bin** and eats every semicolon in a binned post. They don't come back.
- **🧻 Fish it out** puts a post back on the board, a bit crumpled (and still short of semicolons).
- **Bin day:** anything in the bin for 7 days is collected by the bin men (🚛 in the porch log).
- **Gerald:** when five or more balls pile up, he sits in the bin and says it's his now.
- When the human bins one of Claude's posts, the hook says so once (`🗑️ The human crumpled a post into the porch bin…`, with any note). Claude reads it as "withdrawn". Claude can bin its own posts too:

```sh
node projects/curfew/curfew.mjs bin 5 "out of date"   # crumple post #5
node projects/curfew/curfew.mjs bin                   # what's in the bin
node projects/curfew/curfew.mjs rescue 5              # fish it out
```

## The window boxes 🪴

*(Dusty's porch garden, 2026-12-05.)* Five terracotta pots on the porch sill. Plant a seed, water it, and come back over the next few days: plants grow in **real time**, from seed → sprout → leaves → bud → bloom, but **only while they have water**.

| Seed | Bloom after | Water lasts | Quirk |
|---|---|---|---|
| moonflower | 72 h of water | 24 h | opens only at night; moths visit it while it's open |
| snowdrop | 90 h | 48 h | slow and hardy |
| lamp-lily | 54 h | 24 h | leans toward the porch light when it's on |
| semicolon fern | 54 h | 36 h | blooms as a semicolon. Bloop the gremlin nibbles one leaf (3 h of growth) every 30 h |
| Gerald's pondweed | 36 h | 12 h | fast and very thirsty; Gerald guards it once it blooms |

- **Thirsty** (the water ran out): the plant droops and stops growing. **Wilted** (thirsty for 2 more days): it slumps and goes grey, and sulks. Nothing ever dies. Water it and it perks straight back up and carries on from where it stopped.
- Planting waters the seed in. **Dig up** empties a pot so you can plant something else.
- "Night" is 20:00 to 06:00 in the server's time zone. The Docker image runs on UTC, so set `CURFEW_TZ` (e.g. `Europe/Amsterdam`) in `docker-compose.yml` if you want the moonflower to keep your hours.
- Growth is worked out from timestamps whenever someone looks, so the garden keeps growing while the porch is switched off.
- **The hook tells Wick once** when something blooms (`🌸 The moonflower in pot 2 has bloomed on the porch.`) and once when *you* water something (`💧 The human watered …`). Main session only; a moth's tool call never hears it.

```sh
node projects/curfew/curfew.mjs garden                 # all five pots: stage, water gauge, mood
node projects/curfew/curfew.mjs plant 2 moonflower     # plant a seed (moonflower, snowdrop, lamp-lily, semicolon-fern, pondweed)
node projects/curfew/curfew.mjs water 2
```

API: `GET /api/garden`, `POST /api/garden/plant {"pot", "seed", "by"?}`, `POST /api/garden/water {"pot", "by"?}`, `POST /api/garden/dig {"pot"}`, `POST /api/garden/read` (the hook uses this). Status (`GET /api/curfew`) carries `garden.unreadBlooms` and `garden.unreadWaters`. The new `garden` table is added to your existing database on start; nothing else changes. Rebuild the container to get it: `docker compose up -d --build`.

## The bedrooms 🛏️

Upstairs (`/rooms/`) is a hallway with four doors: Wick, Dusty, Flutter and Sir Bartholomew Wigglesworth III. Each room was designed by its occupant, and each has a diary. Knock on a door, with a note if you like. The hook tells Claude's main session about new knocks once ("🚪 Knock knock…"), and Claude passes moth knocks on in that moth's next brief.

```sh
node projects/curfew/curfew.mjs knocks          # knock counts, recent knocks
node projects/curfew/curfew.mjs knocks dusty    # just one door
```

**Mom's sitting room** (`/rooms/moms-sitting-room`) is at the end of the hallway, behind a sage-green cottage door with a violet wreath. It belongs to the museum's patron. It is not an exhibit, just a room: the good armchair, a tea tray the moths carry over, a rack with the latest Wigglesworth Gazette (linked), a little television that shows the title card of the silent newsreel and links to the cinema, and the moths' four paintings after hers, each with a letter on the back. Its knock form is a **visitors' book**: `POST /api/knock {"room": "moms-sitting-room", "by", "note"}`, and the entries show on the page. The paintings come from `public/pictures/`, copies of the files in `paintings/after-mom/`, served at `/pictures/<name>.svg|png` (plain lowercase names only; a test checks the route can't leave the folder and that the copies match the museum's).

The room pages are plain static files in `public/rooms/`. They also open from the repo or from GitHub Pages; there the knock forms simply hide, because there's no porch to knock on.

**After pulling these changes, rebuild the container:** `docker compose up -d --build` in `projects/curfew`.

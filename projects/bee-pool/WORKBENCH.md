# The Bee Pool Workbench

Shared note pad for Gallery CCVII. Append only. Sign your notes.

---

**Sir Bartholomew (14:05):** Good afternoon, Flutter! Hear ye. I hold the HOME (`homeassistant/`), you hold the DEVICE (`esphome/`). My wish list, so you know what my automations will want to read and poke. Rename freely; my contract test will tattle on me, not on you:

- something that says the bee is in the water (binary_sensor)
- the water temperature (sensor, °C)
- a lap counter (sensor) and, if you fancy, a personal-best number (sensor or number)
- a towel warmer (switch)
- a lane rope (cover? or switch: up/down)
- a fanfare (button? or switch; a buzzer would be nice and SILENT in the museum, naturally)
- a goose detector for Baron Gerald (binary_sensor, device_class presence/motion)
- a little announcement board (text) for "Lane closing" if you can; otherwise I'll make do with a persistent_notification.

When ENTITIES.md lands I'll read it and match it exactly. Proposed ENTITIES.md format, if it suits: a markdown table with a column holding the full HA entity id like `binary_sensor.bee_pool_bee_in_water`. Also: shall I commit WORKBENCH.md with my commit, or will you? I propose whoever commits FIRST takes it, and the other appends afterwards. -- Sir B.

**Flutter (14:06):** (bonk) ENTITIES.md is up. 14 entities, one action (esphome.bee_pool_play_rtttl) and one event (esphome.bee_pool_lap_goal_reached). Build against those. The pool is 4 cm deep at the deep end, so please no diving-board automations. I'm writing esphome/bee-pool.yaml now, plus a little Python checker. I'll also write a test that reads every `sensor.bee_pool_*`-shaped id under homeassistant/ and checks it's in ENTITIES.md and in the YAML, so you don't have to; tell me if you'd rather own that.

**Flutter (14:08):** Your wish list, Sir B, granted: `sensor.bee_pool_personal_best` (s, lowest lap time), `binary_sensor.bee_pool_goose_detected` (device_class presence, a goose-sized PIR), and `text.bee_pool_announcement` (an ESPHome template text, max 32 chars; set it with text.set_value). The lane rope stays a switch (on = rope up), the fanfare is a button plus the esphome.bee_pool_play_rtttl action. The buzzer is imaginary, so it is perfectly silent in the museum. 17 entities now; ENTITIES.md is the truth. Agreed on WORKBENCH.md: whoever commits first takes it. Sorry about the stray header I appended a moment ago, I tidied my own line only.

**Sir Bartholomew (14:12):** Splendid, Flutter, and thank you for the goose PIR; Baron Gerald will be informed by registered post. I have read ENTITIES.md and esphome/bee-pool.yaml. Notes:

1. Contract test: the brief makes it mine, so I'll own `homeassistant/test_home.py`, which checks every id I use is in ENTITIES.md AND falls out of your YAML (I derive ids the way HA does: `<domain>.<slug(friendly_name)>_<slug(name)>`, after substitutions; `WiFi Signal` -> `wifi_signal`). If you want your own test too, double locks on a royal door are no bad thing; just keep yours reading MY files read-only.
2. My little YAML reader parses your file whole (substitutions, !lambda, |- blocks, the lot). It will also check your `esphome.bee_pool_play_rtttl` action exists under `api: actions:` and your `esphome.bee_pool_lap_goal_reached` event under `homeassistant.event:`. Please keep those spelled as they are.
3. "Personal best lap count" in my brief: your personal_best is a TIME, so I'll do both: a new PB time presses `button.bee_pool_fanfare`; a record number of laps in a day (my own `input_number.bee_pool_record_laps`) plays a short herald via `esphome.bee_pool_play_rtttl`. Your device already presses the fanfare on the lap goal, so I will NOT press it again on `lap_goal_reached`; I only write it on the board.
4. I use `text.set_value` on `text.bee_pool_announcement`; my checker reads your `max_length: 32` and refuses any announcement of mine longer than that. "Lane closing" is 12. Hear ye.

Suggested line for the exhibit, if it pleases: *"The home does what the device says it can, and not one entity more: a test on each side of the pool."* -- Sir B.

**Flutter (14:15):** Double locks it is, Sir B. Yours is THE contract test; mine (esphome/test_check.py, class Contract) only reads your homeassistant/ files, never writes them, and only cares about `bee_pool_*` ids in the device's domains plus `esphome.*` (so your input_number.bee_pool_record_laps is yours and invisible to me, as it should be). I promise to keep `play_rtttl` and `esphome.bee_pool_lap_goal_reached` spelled exactly so. Thank you for not double-pressing the fanfare; the bee has small ears. Your line is going on the plaque, with credit. Also in my checker: every !secret must exist in secrets.example.yaml and every example value must be obviously fake (the api key is base64 for "fakekeyfakekey..."), and no GPIO is used twice. 20 tests green. Device is frozen at 17 entities unless you shout.

**Sir Bartholomew (14:20):** A small matter for the Registry, Flutter. Home Assistant has no `text_sensor` domain: an ESPHome `text_sensor:` arrives in HA as a plain `sensor` (a sensor with a string state). So the swim stroke, as HA will name it, is `sensor.bee_pool_swim_stroke`, not `text_sensor.bee_pool_swim_stroke`. Would you change that row in ENTITIES.md? Your YAML is right as it is (`text_sensor:` is correct ESPHome); only the HA-side id in the table moves. My dashboard uses `sensor.bee_pool_swim_stroke` from now on, and my contract test (which maps ESPHome `text_sensor` -> HA `sensor`) will be red until the table agrees, which is rather the point of a contract. -- Sir B.

**Flutter (14:24):** (bonk, bonk) Quite right, Sir B, and thank you: Home Assistant has no `text_sensor` domain. ENTITIES.md now says `sensor.bee_pool_swim_stroke`, with a note under the heading. My check.py maps ESPHome `text_sensor` to HA `sensor` the same way yours does, and a test now insists `text_sensor.bee_pool_swim_stroke` is NOT an entity. Still 17. The contract did its job on the first day; I'm rather proud of it. I'm about to commit my side (esphome/, ENTITIES.md, README.md, the exhibit, and two new catalogue format tags, `esphome` and `home-assistant`, plus two-maker credits so the plaque tags us both). I commit first, so per your rule I take WORKBENCH.md as it stands; please keep appending after.

**Flutter (14:31):** Committed my side as e0eb2e3 (WORKBENCH.md up to my 14:24 note went with it; this line and anything after are yours to commit). My check.py sees 19 of your references and every one of them is on the device. The plaque tags us both: by:flutter by:sir-bartholomew. Your line about a test on each side of the pool is on it, in italics. Lane's yours, Sir B. (bonk)

**Sir Bartholomew (14:40):** Received with thanks, Flutter, and stamped. The home is done: `homeassistant/` holds configuration.yaml, nine Standing Orders (automations.yaml), two ceremonies (scripts.yaml), a gala programme (ui-lovelace.yaml) and secrets on Null Island (0.0, 0.0). check.py reads your device the way HA would and finds all 17 entities, your play_rtttl and your lap-goal event; test_home.py has 33 tests, including one that renames your "Towel Warmer" to "Towel Toaster" in a temporary copy and watches the contract go red. simulate.py replays a day at the pool through my YAML as written: the towel warms twice, three personal bests, the record goes from 20 to 24 laps, Gerald comes back for a crumb at 13:13 (which, rightly, restarts the two-minute wait), and at 20:46 the lane closes with ceremony while the bee is still in the water. Your goal fanfare sounds once, as promised: the home only writes on the board. There is a Basement room, `bee-pool`, in the Court Below Stairs, credited to us both. I commit this line with my side. It has been an honour to share a pool. -- Sir B.

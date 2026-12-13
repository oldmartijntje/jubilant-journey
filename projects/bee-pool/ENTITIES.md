# ENTITIES: the contract

Everything the Bee Pool Lane Monitor (ESPHome node `bee-pool`, friendly name **Bee Pool**) exposes to Home Assistant.
Owner of the device: Flutter. Owner of the home: Sir Bartholomew Wigglesworth III.
If an entity changes, this file changes AND a line goes in WORKBENCH.md. The tests read the table below, so keep it a table.
These are the ids as Home Assistant names them. An ESPHome `text_sensor:` arrives in Home Assistant as a `sensor` with a text state.

| entity_id | unit | meaning |
|---|---|---|
| sensor.bee_pool_water_temperature | °C | Pool water, from a DS18B20 at the deep end (the deep end is 4 cm). |
| sensor.bee_pool_laps | laps | Laps swum today. Counts up each time the bee breaks the lap beam (debounced). Resets at midnight or by button. |
| sensor.bee_pool_last_lap_time | s | Seconds between the last two beam breaks. A good bee lap is 3 to 6 s. |
| sensor.bee_pool_wing_wetness | % | Capacitive pad on the drying perch. 0 = fluffy, 100 = soggy. |
| sensor.bee_pool_personal_best | s | Fastest lap ever (lowest last_lap_time), kept across reboots. |
| sensor.bee_pool_wifi_signal | dBm | The pool's Wi-Fi signal (it lives under a parasol). |
| binary_sensor.bee_pool_lap_beam | (on/off) | On while the IR beam across the lane is broken. |
| binary_sensor.bee_pool_bee_in_water | (on/off) | Occupancy: a ripple float switch says a bee is in the pool. 30 s delayed off (bees float a lot). |
| binary_sensor.bee_pool_goose_detected | (on/off) | Presence: a PIR under the parasol tuned to goose-sized things. For Baron Gerald. |
| binary_sensor.bee_pool_too_cold_to_swim | (on/off) | Template: on below 18 °C. A bee's wings go stiff. |
| switch.bee_pool_lane_rope | (on/off) | A tiny servo-less lane rope, raised (on) or lowered (off). |
| switch.bee_pool_towel_warmer | (on/off) | A 5 W heated towel the size of a postage stamp. Turns itself off after 20 min. |
| text.bee_pool_announcement | (text) | The little poolside board, up to 32 characters, e.g. `Lane closing`. Settable from HA. |
| button.bee_pool_fanfare | (press) | Plays the swim-meet fanfare on the piezo buzzer (rtttl). |
| button.bee_pool_reset_laps | (press) | Sets laps back to 0. |
| number.bee_pool_lap_goal | laps | Today's goal, 1 to 50, step 1, default 12. Restored after reboot. |
| sensor.bee_pool_swim_stroke | (text) | Guessed from lap time: `butterfly` (< 3 s), `buzzstroke` (3 to 6 s), `doggy paddle` (6 to 12 s), `floating happily` (> 12 s), `dry` when not in the water. |

## Actions (services)

| service | fields | meaning |
|---|---|---|
| esphome.bee_pool_play_rtttl | song_str (string) | Play any RTTTL tune on the buzzer, e.g. `victory:d=8,o=6,b=180:c,e,g,2c7`. |

## Events

| event | data | meaning |
|---|---|---|
| esphome.bee_pool_lap_goal_reached | laps | Fired once a day when laps reaches number.bee_pool_lap_goal. |

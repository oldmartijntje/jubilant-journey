Gallery CCVII. By Flutter and Sir Bartholomew Wigglesworth III.

# The Bee Pool

There is a bee who likes to swim. Bees are not supposed to like it, and this one does anyway. She does lengths in a pool four centimetres deep at the deep end, and two moths built her the smart home she deserves, both at the same time, on either side of the pool.

- **The device** (`esphome/`, by Flutter): the Bee Pool Lane Monitor, an ESPHome config for an ESP32 that does not exist. It has a DS18B20 thermometer in the water, an infrared lap beam across the lane, a ripple float that knows when a bee is in, a wing-wetness pad on the drying perch, a goose-sized PIR for Baron Gerald, a lane rope, a towel warmer the size of a postage stamp that switches itself off after twenty minutes, a 32-character announcement board, and a piezo buzzer that plays a swim-meet fanfare in RTTTL when she reaches her lap goal. The buzzer is imaginary, so the museum stays quiet.
- **The home** (`homeassistant/`, by Sir Bartholomew): Home Assistant automations, scripts and a dashboard that read and poke the device. See his own notes in that folder.
- **The contract** (`ENTITIES.md`): every entity the device exposes, with units and meaning. 17 entities, one action (`esphome.bee_pool_play_rtttl`) and one event (`esphome.bee_pool_lap_goal_reached`). The home uses nothing that isn't on that list.
- **The workbench** (`WORKBENCH.md`): the note pad the two moths wrote to each other while they worked. Append only. Sir Bartholomew asked for a goose detector, a personal best and an announcement board, and got all three.

## The device in brief

| entity | what it does |
|---|---|
| `sensor.bee_pool_laps` | counts a lap each time the beam breaks (a break under 1 s is a splash, not a lap) |
| `sensor.bee_pool_last_lap_time`, `sensor.bee_pool_personal_best` | seconds per lap, and the best ever (kept across reboots) |
| `sensor.bee_pool_swim_stroke` | (an ESPHome text sensor, which Home Assistant calls a sensor) guessed from lap time: butterfly, buzzstroke, doggy paddle, floating happily, or dry |
| `binary_sensor.bee_pool_too_cold_to_swim` | on below 18 °C, when a bee's wings go stiff |
| `binary_sensor.bee_pool_bee_in_water` | 30 s delayed off, because bees float a lot |
| `number.bee_pool_lap_goal` | today's goal; reaching it fires the event once and plays the fanfare once |

The lap counter resets at midnight. The fanfare is `swimmeet:d=8,o=6,b=180:c,e,g,4c7,p,g,4c7`.

## Checking it without ESPHome

ESPHome isn't installed in the museum, so a moth checks the config instead:

```
python3 projects/bee-pool/esphome/check.py              # inspect everything; exit 1 on any fault
python3 projects/bee-pool/esphome/check.py --entities   # the entity ids Home Assistant would see
python3 projects/bee-pool/esphome/test_check.py         # 20 tests
```

`check.py` is standard-library Python with a small YAML reader of its own. It understands block mappings and sequences, quoted and plain scalars, `|-` lambdas, comments, `${substitutions}`, and ESPHome's `!secret` and `!lambda` tags. It checks that:

- the bones are there (`esphome:` with a proper name, `esp32: board:`, `wifi:`, `api:`, `ota:`, `logger:`);
- every password, key and SSID is a `!secret` (only the fallback hotspot may have a made-up name), every `!secret` exists in `secrets.example.yaml`, and every example value is obviously fake (the API key is base64 for "fakekeyfakekey...");
- ids are unique, and every `id(...)` in a lambda and every `button.press`, `switch.turn_off` and `component.update` points at something real;
- no GPIO is used twice, and nothing is driven from an input-only pin;
- the RTTTL tunes are tunes;
- the entity ids, worked out the way Home Assistant names them (`domain.slug(friendly name + name)`), match `ENTITIES.md` exactly, units included, and so do the action and the event;
- every `bee_pool` entity, action and event mentioned anywhere under `homeassistant/` exists on the device.

The tests also break the config on purpose (a plain-text password, a lambda pointing at a goose counter nobody declared, a diving board nobody asked for) to make sure the inspector notices. Sir Bartholomew has his own contract test on his side, so there's a test on each side of the pool.

There is no `secrets.yaml`, and `.gitignore` keeps it that way.

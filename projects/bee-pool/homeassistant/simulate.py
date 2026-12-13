#!/usr/bin/env python3
"""A day at the Royal Bee Pool, replayed through the home's own automations.

    python3 projects/bee-pool/homeassistant/simulate.py

Home Assistant is not installed, so this is a very small stand-in for it
(Python standard library only). It READS automations.yaml and scripts.yaml
and runs them as written: state, numeric_state, sun and event triggers
(with `for:`), state and numeric_state conditions, actions, delays, `if`,
scripts, and the three little templates the configuration uses. Nothing in
the orders is copied into this file; change the YAML and the day changes.

The device's side is played as Flutter's esphome/bee-pool.yaml describes it:
the lap beam counts laps and keeps the personal best, the goal fires an event
and presses the fanfare, the towel switches itself off after 20 minutes, the
too-cold sensor is on below 18 degrees, and the board holds 32 characters.
The buzzer is imaginary: every tune is written down, none is played.
"""

import heapq
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import check     # noqa: E402
import minyaml   # noqa: E402

E = "bee_pool"
SUNRISE, SUNSET = "06:28:00", "21:01:00"   # 14 August, Amsterdam-ish; the pool is imaginary
TOO_COLD = 18.0
TOWEL_MINUTES = 20


def secs(hms):
    parts = [int(p) for p in hms.split(":")]
    while len(parts) < 3:
        parts.append(0)
    sign = -1 if hms.startswith("-") else 1
    h, m, s = (abs(p) for p in parts)
    return sign * (h * 3600 + m * 60 + s)


def clock(t):
    return f"{t // 3600:02d}:{t % 3600 // 60:02d}:{t % 60:02d}"


def day_at_the_pool():
    """The day's happenings on the device side: (time, what, args)."""
    day = [
        ("05:00:00", "water", 17.6),
        ("07:55:00", "note", "The competitor enters Lane 1."),
        ("07:55:00", "set", (f"binary_sensor.{E}_bee_in_water", "on")),
    ]
    t = secs("07:55:30")
    for lap in (5.1, 4.8, 4.6, 5.0, 4.2, 4.9, 4.5, 5.3, 4.4, 4.7, 4.6, 5.2, 4.8, 5.0):
        t += int(lap * 10)            # a lap, then a little rest at the wall
        day.append((clock(t), "lap", lap))
    day += [
        ("08:20:00", "set", (f"binary_sensor.{E}_bee_in_water", "off")),
        ("08:20:00", "note", "The competitor retires to the perch."),
        ("11:00:00", "water", 18.6),
        ("13:10:00", "note", "A goose-shaped shadow falls across the parasol."),
        ("13:10:00", "set", (f"binary_sensor.{E}_goose_detected", "on")),
        ("13:12:00", "set", (f"binary_sensor.{E}_goose_detected", "off")),
        ("13:13:00", "note", "Baron Gerald returns for a crumb he had forgotten."),
        ("13:13:00", "set", (f"binary_sensor.{E}_goose_detected", "on")),
        ("13:14:00", "set", (f"binary_sensor.{E}_goose_detected", "off")),
        ("14:30:00", "note", "The afternoon session. The competitor has been stretching."),
        ("14:30:00", "set", (f"binary_sensor.{E}_bee_in_water", "on")),
    ]
    t = secs("14:30:30")
    for lap in (4.4, 4.1, 4.3, 3.9, 4.6, 4.2, 4.5, 4.4, 4.7, 4.3):
        t += int(lap * 10)
        day.append((clock(t), "lap", lap))
    day += [
        ("15:10:00", "set", (f"binary_sensor.{E}_bee_in_water", "off")),
        ("20:00:00", "water", 17.9),
        ("20:30:00", "note", "An evening float, against medical advice."),
        ("20:30:00", "set", (f"binary_sensor.{E}_bee_in_water", "on")),
        ("20:48:30", "set", (f"binary_sensor.{E}_bee_in_water", "off")),
    ]
    return day


class Pool:
    """A pocket Home Assistant, plus the Bee Pool Lane Monitor as Flutter built it."""

    def __init__(self, folder=HERE, device_yaml=check.DEVICE_YAML):
        home = check.load_home(folder)
        self.automations = home["automation"]
        self.scripts = home["script"]
        device = check.read_device(device_yaml)
        self.board_limit = device["limits"].get(f"text.{E}_announcement", 32)
        self.record_initial = home["configuration"]["input_number"][f"{E}_record_laps"]["initial"]
        self.states = {
            f"sensor.{E}_water_temperature": "18.4",
            f"sensor.{E}_laps": "0",
            f"sensor.{E}_last_lap_time": "unknown",
            f"sensor.{E}_personal_best": "4.4",       # kept across reboots: yesterday's best
            f"binary_sensor.{E}_bee_in_water": "off",
            f"binary_sensor.{E}_goose_detected": "off",
            f"binary_sensor.{E}_too_cold_to_swim": "off",
            f"switch.{E}_lane_rope": "on",            # closed overnight
            f"switch.{E}_towel_warmer": "off",
            f"text.{E}_announcement": "Lane closed. Goodnight, bee.",
            f"number.{E}_lap_goal": "12",
            f"input_number.{E}_record_laps": str(float(self.record_initial)),
            "sun.sun": "below_horizon",
        }
        self.changed = {k: 0 for k in self.states}
        self.queue, self.seq, self.now, self.last_stamp = [], 0, 0, None
        self.log, self.boards, self.tunes = [], [], []
        self.fired = []                # (time, automation id)
        self.goal_announced = False
        self.running = set()           # automations in mode: single, mid-run

    # --- the clock ------------------------------------------------------
    def at(self, t, kind, payload):
        self.seq += 1
        heapq.heappush(self.queue, (t, self.seq, kind, payload))

    def say(self, text):
        # A step after a delay gets its own time, so the ceremony can be followed.
        lead = f"{clock(self.now)}  " if self.now != self.last_stamp else " " * 10
        self.last_stamp = self.now
        self.log.append(lead + text)

    def stamp(self, text):
        self.last_stamp = self.now
        self.log.append(f"{clock(self.now)}  {text}")

    # --- states ---------------------------------------------------------
    def set_state(self, entity, value):
        old = self.states.get(entity)
        if old == value:
            return
        self.states[entity] = value
        self.changed[entity] = self.now
        if entity == f"sensor.{E}_water_temperature":
            cold = "on" if float(value) < TOO_COLD else "off"
            self.set_state(f"binary_sensor.{E}_too_cold_to_swim", cold)
        if entity == f"switch.{E}_towel_warmer" and value == "on":
            self.at(self.now + TOWEL_MINUTES * 60, "towel_off", None)
        for a in self.automations:
            for trig in check.plural(a, "trigger"):
                self.consider(a, trig, entity, old, value)

    def number(self, entity_or_value):
        if isinstance(entity_or_value, str) and check.ENTITY_ID.match(entity_or_value):
            return float(self.states[entity_or_value])
        return float(entity_or_value)

    def numeric_ok(self, value, rule):
        try:
            v = float(value)
        except (TypeError, ValueError):
            return False
        if "above" in rule and not v > self.number(rule["above"]):
            return False
        if "below" in rule and not v < self.number(rule["below"]):
            return False
        return True

    # --- triggers -------------------------------------------------------
    def consider(self, auto, trig, entity, old, new):
        kind = trig.get("trigger", trig.get("platform"))
        ids = trig.get("entity_id")
        ids = ids if isinstance(ids, list) else [ids]
        if entity not in ids:
            return
        if kind == "state":
            if "to" in trig and new != trig["to"]:
                return
            if "from" in trig and old != trig["from"]:
                return
            if old in (trig.get("not_from") or []) or new in (trig.get("not_to") or []):
                return
            if "for" in trig:
                self.at(self.now + secs(trig["for"]), "for", (auto, trig, entity, new, self.now))
                return
            self.fire(auto, {"entity_id": entity, "from": old, "to": new})
        elif kind == "numeric_state":
            if self.numeric_ok(new, trig) and not self.numeric_ok(old, trig):
                self.fire(auto, {"entity_id": entity, "from": old, "to": new})

    def conditions_hold(self, conditions):
        for c in conditions:
            kind = c["condition"]
            if kind == "state" and self.states.get(c["entity_id"]) != c["state"]:
                return False
            if kind == "numeric_state" and not self.numeric_ok(self.states.get(c["entity_id"]), c):
                return False
            if kind not in ("state", "numeric_state"):
                raise NotImplementedError(f"condition {kind}")
        return True

    def fire(self, auto, trigger):
        if not self.conditions_hold(check.plural(auto, "condition")):
            return
        if auto.get("mode", "single") == "single" and auto["id"] in self.running:
            return
        self.fired.append((self.now, auto["id"]))
        self.stamp(auto["alias"])
        self.running.add(auto["id"])
        self.run(list(check.plural(auto, "action")), {"trigger": trigger, "auto": auto["id"]})

    # --- actions --------------------------------------------------------
    def render(self, value, ctx):
        if not isinstance(value, str) or "{{" not in value:
            return value

        def one(m):
            expr = m.group(1).strip()
            s = re.fullmatch(r"states\('([a-z_.0-9]+)'\)(\s*\|\s*int)?", expr)
            if s:
                v = self.states[s.group(1)]
                return str(int(float(v))) if s.group(2) else v
            ev = re.fullmatch(r"trigger\.event\.data\.(\w+)", expr)
            if ev:
                return str(ctx["trigger"]["data"][ev.group(1)])
            raise NotImplementedError(f"template {expr}")
        return re.sub(r"\{\{(.*?)\}\}", one, value)

    def run(self, steps, ctx):
        while steps:
            step = steps.pop(0)
            if "delay" in step:
                self.at(self.now + secs(step["delay"]), "resume", (steps, ctx))
                return
            if "if" in step:
                branch = step["then"] if self.conditions_hold(step["if"]) else step.get("else") or []
                steps[:0] = list(branch)
                continue
            name = step.get("action", step.get("service"))
            target = (step.get("target") or {}).get("entity_id")
            data = {k: self.render(v, ctx) for k, v in (step.get("data") or {}).items()}
            self.call(name, target, data, ctx)
        self.running.discard(ctx.get("auto"))

    def call(self, name, target, data, ctx):
        if name.startswith("script."):
            self.say(f"the ceremony begins: {self.scripts[name[7:]]['alias']}")
            self.run(list(self.scripts[name[7:]]["sequence"]), dict(ctx, auto=None))
            return
        if name in ("switch.turn_on", "switch.turn_off"):
            want = "on" if name.endswith("on") else "off"
            words = {f"switch.{E}_lane_rope": ("lane rope RAISED", "lane rope lowered"),
                     f"switch.{E}_towel_warmer": ("towel warming", "towel off")}[target]
            if self.states[target] != want:
                self.say(f"-> {words[0] if want == 'on' else words[1]}")
            self.set_state(target, want)
        elif name == "text.set_value":
            text = str(data["value"])
            if len(text) > self.board_limit:
                raise ValueError(f"the board holds {self.board_limit} characters: {text!r}")
            self.boards.append(text)
            self.say(f'-> the board: "{text}"')
            self.set_state(target, text)
        elif name == "button.press" and target == f"button.{E}_fanfare":
            self.fanfare("home")
        elif name == "input_number.set_value":
            self.say(f"-> entered in the Royal Registry: {data['value']} laps")
            self.set_state(target, str(float(data["value"])))
        elif name == "esphome.bee_pool_play_rtttl":
            self.tunes.append(data["song_str"].split(":")[0])
            self.say(f"-> the buzzer plays '{data['song_str'].split(':')[0]}' (silently; it is imaginary)")
        elif name == "persistent_notification.create":
            self.say(f"-> a notice is pinned: {data['message']}")
        else:
            raise NotImplementedError(name)

    def fanfare(self, who):
        self.tunes.append("swimmeet")
        self.say(f"-> FANFARE ({'pressed by the home' if who == 'home' else 'the device, for the goal'}; silently)")

    # --- the device -----------------------------------------------------
    def lap(self, seconds):
        laps = int(self.states[f"sensor.{E}_laps"]) + 1
        self.set_state(f"sensor.{E}_last_lap_time", str(seconds))
        best = self.states[f"sensor.{E}_personal_best"]
        if best in ("unknown", "unavailable") or seconds < float(best):
            self.set_state(f"sensor.{E}_personal_best", str(seconds))
        self.set_state(f"sensor.{E}_laps", str(laps))
        if not self.goal_announced and laps >= int(self.states[f"number.{E}_lap_goal"]):
            self.goal_announced = True
            self.stamp(f"the device: lap {laps}, today's goal!")
            self.fanfare("device")
            self.event("esphome.bee_pool_lap_goal_reached", {"laps": laps})

    def event(self, event_type, data):
        for a in self.automations:
            for trig in check.plural(a, "trigger"):
                if trig.get("trigger", trig.get("platform")) == "event" and trig.get("event_type") == event_type:
                    self.fire(a, {"event": {"event_type": event_type, "data": data}, "data": data})

    # --- the day --------------------------------------------------------
    def replay(self, day=None):
        for t, what, arg in day or day_at_the_pool():
            self.at(secs(t), what, arg)
        for event, when in (("sunrise", SUNRISE), ("sunset", SUNSET)):
            self.at(secs(when), "sun_state", "above_horizon" if event == "sunrise" else "below_horizon")
            for a in self.automations:
                for trig in check.plural(a, "trigger"):
                    if trig.get("trigger", trig.get("platform")) == "sun" and trig.get("event") == event:
                        self.at(secs(when) + secs(trig.get("offset", "00:00:00")), "sun", (a, event))
        while self.queue:
            self.now, _, kind, payload = heapq.heappop(self.queue)
            if kind == "note":
                self.stamp(payload)
            elif kind == "set":
                self.set_state(*payload)
            elif kind == "water":
                self.stamp(f"the water is {payload} degrees")
                self.set_state(f"sensor.{E}_water_temperature", str(payload))
            elif kind == "lap":
                self.lap(payload)
            elif kind == "sun_state":
                self.set_state("sun.sun", payload)
            elif kind == "sun":
                self.fire(payload[0], {"event": payload[1]})
            elif kind == "for":
                auto, trig, entity, state, since = payload
                if self.states[entity] == state and self.changed[entity] == since:
                    self.fire(auto, {"entity_id": entity, "to": state})
            elif kind == "resume":
                self.run(*payload)
            elif kind == "towel_off":
                if self.states[f"switch.{E}_towel_warmer"] == "on":
                    self.stamp("the towel switches itself off (20 minutes)")
                    self.set_state(f"switch.{E}_towel_warmer", "off")
        return self


def main(argv=None):
    pool = Pool().replay()
    print("THE ROYAL SWIMMING GALA: a day at the Bee Pool, replayed")
    print(f"through {len(pool.automations)} standing orders and {len(pool.scripts)} ceremonies "
          f"(sunrise {SUNRISE[:5]}, sunset {SUNSET[:5]})")
    print()
    for line in pool.log:
        print(line)
    s = pool.states
    print()
    print("RESULTS")
    print(f"  laps today:      {s[f'sensor.{E}_laps']} (goal {s[f'number.{E}_lap_goal']}, "
          f"record now {int(float(s[f'input_number.{E}_record_laps']))}, was {pool.record_initial})")
    print(f"  personal best:   {s[f'sensor.{E}_personal_best']} s")
    print(f"  tunes written:   {len(pool.tunes)} (none played)")
    print(f"  orders obeyed:   {len(pool.fired)}")
    print(f"  the board says:  \"{s[f'text.{E}_announcement']}\"")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

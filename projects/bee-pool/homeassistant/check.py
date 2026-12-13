#!/usr/bin/env python3
"""The Royal Inspection of the Bee Pool's Home Assistant configuration.

    python3 projects/bee-pool/homeassistant/check.py

Home Assistant is not installed, so the Postmaster General inspects the
configuration himself (Python standard library only, with minyaml.py):

  * every file parses, and configuration.yaml's !include files exist
  * every automation has an id (unique), an alias, trigger(s) and action(s)
  * every script has an alias and a sequence
  * states in triggers and conditions are quoted strings ("on", not on:
    YAML 1.1 reads a bare on as True, and Home Assistant never matches it)
  * THE CONTRACT: every device entity used here is listed in ../ENTITIES.md
    AND comes out of Flutter's ../esphome/bee-pool.yaml (ids derived the way
    Home Assistant names ESPHome entities); every esphome.* action and event
    used is declared in both too
  * every helper or script used is defined here
  * a service's domain fits its target (switch.turn_on targets switches)
  * every announcement fits the board (the device's max_length)
  * every !secret is in secrets.example.yaml, with an obviously fake value
  * the dashboard has a title, views and cards that all have a type

Exit status 0 means the pool may open.
"""

import os
import re
import sys
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import minyaml  # noqa: E402

POOL = os.path.dirname(HERE)
ENTITIES_MD = os.path.join(POOL, "ENTITIES.md")
DEVICE_YAML = os.path.join(POOL, "esphome", "bee-pool.yaml")

# ESPHome component -> the Home Assistant domain its entities land in.
ESPHOME_DOMAINS = {
    "sensor": "sensor", "binary_sensor": "binary_sensor", "switch": "switch",
    "button": "button", "number": "number", "text": "text", "select": "select",
    "text_sensor": "sensor",          # HA has no text_sensor domain
    "cover": "cover", "light": "light", "fan": "fan", "climate": "climate",
    "lock": "lock", "valve": "valve", "event": "event", "datetime": "datetime",
}
DEVICE_DOMAINS = set(ESPHOME_DOMAINS.values())
# Entities that belong to Home Assistant itself (or to this configuration).
NATIVE = {"sun.sun"}
HELPERS = ("input_number", "input_boolean", "input_text", "input_select", "counter", "timer")
TRIGGERS = {"state", "numeric_state", "sun", "event", "time", "time_pattern", "template",
            "homeassistant", "zone", "device", "mqtt", "webhook"}
CONDITIONS = {"state", "numeric_state", "sun", "time", "template", "and", "or", "not",
              "zone", "trigger", "device"}
MODES = {"single", "restart", "queued", "parallel"}
# Services and the entity domain they act on (None: no entity target).
SERVICES = {
    "switch.turn_on": "switch", "switch.turn_off": "switch", "switch.toggle": "switch",
    "button.press": "button", "text.set_value": "text", "number.set_value": "number",
    "input_number.set_value": "input_number", "persistent_notification.create": None,
}
ENTITY_ID = re.compile(r"^[a-z_]+\.[a-z0-9_]+$")
STATES_CALL = re.compile(r"states\(\s*'([a-z_]+\.[a-z0-9_]+)'\s*\)")


def slugify(text):
    """Home Assistant's slugify, near enough: 'WiFi Signal' -> 'wifi_signal'."""
    text = unicodedata.normalize("NFKD", str(text)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")


# --------------------------------------------------------------------------
# The other side of the pool: ENTITIES.md and Flutter's device
# --------------------------------------------------------------------------

def read_entities_tables(path=ENTITIES_MD):
    """{'entities', 'actions', 'events'}: the ids in ENTITIES.md's tables, sorted by section heading."""
    found = {"entities": set(), "actions": set(), "events": set()}
    section = "entities"
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            if line.startswith("#"):
                low = line.lower()
                section = ("actions" if "action" in low or "service" in low
                           else "events" if "event" in low else "entities")
                continue
            m = re.match(r"^\|\s*`?([a-z_]+\.[a-z0-9_]+)`?\s*\|", line)
            if m:
                found[section].add(m.group(1))
    return found


def substitute(value, subs):
    if isinstance(value, str):
        return re.sub(r"\$\{(\w+)\}|\$(\w+)", lambda m: str(subs.get(m.group(1) or m.group(2), m.group(0))), value)
    return value


def walk(node):
    """Every (key, value) pair in a parsed YAML tree."""
    if isinstance(node, dict):
        for k, v in node.items():
            yield k, v
            yield from walk(v)
    elif isinstance(node, list):
        for item in node:
            yield from walk(item)


def read_device(path=DEVICE_YAML):
    """What Flutter's ESPHome device gives Home Assistant: entities, actions, events, board size."""
    doc = minyaml.load(path)
    subs = doc.get("substitutions") or {}
    core = doc.get("esphome") or {}
    node = substitute(core.get("name", ""), subs)
    friendly = substitute(core.get("friendly_name") or "", subs)
    prefix = slugify(friendly) + "_" if friendly else ""
    entities, limits = set(), {}
    for component, domain in ESPHOME_DOMAINS.items():
        for entry in doc.get(component) or []:
            if not isinstance(entry, dict):
                continue
            named = [entry] + [v for v in entry.values() if isinstance(v, dict) and "name" in v]
            for e in named:
                if "name" not in e or e.get("internal") is True:
                    continue
                name = substitute(e["name"], subs)
                ident = f"{domain}.{prefix}{slugify(name)}" if name else f"{domain}.{slugify(friendly or node)}"
                entities.add(ident)
                if component == "text" and "max_length" in e:
                    limits[ident] = int(e["max_length"])
    actions = {f"esphome.{slugify(node)}_{a['action']}"
               for a in ((doc.get("api") or {}).get("actions") or []) if isinstance(a, dict) and "action" in a}
    events = {substitute(v.get("event"), subs) for k, v in walk(doc)
              if k == "homeassistant.event" and isinstance(v, dict) and v.get("event")}
    return {"entities": entities, "actions": actions, "events": events, "limits": limits, "node": node}


# --------------------------------------------------------------------------
# This side of the pool: the home
# --------------------------------------------------------------------------

def load_home(folder=HERE):
    """Parse configuration.yaml and its includes, plus the dashboard and example secrets."""
    home = {"problems": []}
    config = minyaml.load(os.path.join(folder, "configuration.yaml"))
    home["configuration"] = config
    for key, default in (("automation", []), ("script", {})):
        value = config.get(key)
        if isinstance(value, minyaml.Tag) and value.name == "!include":
            path = os.path.join(folder, value.value)
            if not os.path.exists(path):
                home["problems"].append(f"configuration.yaml includes {value.value}, which is missing")
                home[key] = default
            else:
                home[key] = minyaml.load(path) or default
        else:
            home[key] = value or default
    home["dashboard"] = minyaml.load(os.path.join(folder, "ui-lovelace.yaml"))
    home["secrets"] = minyaml.load(os.path.join(folder, "secrets.example.yaml")) or {}
    return home


def plural(block, name):
    """HA accepts trigger/triggers, condition/conditions, action/actions."""
    value = block.get(name + "s", block.get(name))
    if value is None:
        return []
    return value if isinstance(value, list) else [value]


def entity_refs(node):
    """Every entity id a piece of configuration mentions."""
    refs = set()
    for key, value in walk(node):
        if key in ("entity_id", "entity", "entities") or key in ("above", "below"):
            values = value if isinstance(value, list) else [value]
            for v in values:
                if isinstance(v, dict):
                    v = v.get("entity")
                if isinstance(v, str) and ENTITY_ID.match(v):
                    refs.add(v)
        if isinstance(value, str):
            refs.update(STATES_CALL.findall(value))
    return refs


def service_calls(node):
    """Every service/action a piece of configuration calls: (name, step)."""
    calls = []
    for key, value in walk(node):
        if isinstance(value, list):
            for step in value:
                if isinstance(step, dict):
                    name = step.get("action", step.get("service"))
                    if isinstance(name, str) and "." in name:
                        calls.append((name, step))
    for key, value in walk(node):
        if key == "perform_action" and isinstance(value, str):
            calls.append((value, {}))
    return calls


def check_states_quoted(where, node, problems):
    for key, value in walk(node):
        if key in ("to", "from", "state", "not_from", "not_to"):
            for v in value if isinstance(value, list) else [value]:
                if isinstance(v, bool):
                    problems.append(f"{where}: {key}: is a bare {'on' if v else 'off'}, which YAML reads as "
                                    f"{v}; write \"{'on' if v else 'off'}\" in quotes")


def check(home, device, contract):
    """Return a list of problems (strings). Empty means the pool may open."""
    problems = list(home["problems"])
    autos, scripts = home["automation"], home["script"]
    used = set()

    if not isinstance(autos, list) or not autos:
        problems.append("automations.yaml must be a non-empty list")
        autos = []
    seen = set()
    for n, a in enumerate(autos, 1):
        where = f"automation #{n} ({a.get('id', '?') if isinstance(a, dict) else '?'})"
        if not isinstance(a, dict):
            problems.append(f"{where}: not a mapping")
            continue
        for field in ("id", "alias"):
            if not a.get(field):
                problems.append(f"{where}: no {field}")
        if a.get("id") in seen:
            problems.append(f"{where}: duplicate id")
        seen.add(a.get("id"))
        if a.get("mode", "single") not in MODES:
            problems.append(f"{where}: unknown mode {a.get('mode')!r}")
        triggers, conditions, actions = plural(a, "trigger"), plural(a, "condition"), plural(a, "action")
        if not triggers:
            problems.append(f"{where}: no triggers")
        if not actions:
            problems.append(f"{where}: no actions")
        for t in triggers:
            kind = t.get("trigger", t.get("platform")) if isinstance(t, dict) else None
            if kind not in TRIGGERS:
                problems.append(f"{where}: unknown trigger {kind!r}")
        for c in conditions:
            kind = c.get("condition") if isinstance(c, dict) else None
            if kind not in CONDITIONS:
                problems.append(f"{where}: unknown condition {kind!r}")
        check_states_quoted(where, a, problems)
        used |= entity_refs(a)

    if not isinstance(scripts, dict):
        problems.append("scripts.yaml must be a mapping of script ids")
        scripts = {}
    for key, s in scripts.items():
        where = f"script {key}"
        if not isinstance(s, dict) or not s.get("alias") or not s.get("sequence"):
            problems.append(f"{where}: needs an alias and a sequence")
            continue
        check_states_quoted(where, s, problems)
        used |= entity_refs(s)

    dash = home["dashboard"] or {}
    if not dash.get("title") or not dash.get("views"):
        problems.append("ui-lovelace.yaml: needs a title and views")
    for v in dash.get("views") or []:
        if not v.get("cards"):
            problems.append(f"dashboard view {v.get('title')!r}: no cards")
        for key, value in walk(v):
            if key == "cards":
                for card in value or []:
                    if not isinstance(card, dict) or not card.get("type"):
                        problems.append(f"dashboard view {v.get('title')!r}: a card without a type")
    used |= entity_refs(dash)

    # --- the contract ---------------------------------------------------
    helpers = {f"{d}.{k}" for d in HELPERS for k in (home["configuration"].get(d) or {})}
    mine = helpers | {f"script.{k}" for k in scripts} | NATIVE
    for ident in sorted(used):
        domain = ident.split(".")[0]
        if ident in mine:
            continue
        if domain in DEVICE_DOMAINS:
            if ident not in contract["entities"]:
                problems.append(f"contract: {ident} is not in ENTITIES.md")
            if ident not in device["entities"]:
                problems.append(f"contract: {ident} does not come out of esphome/bee-pool.yaml")
        else:
            problems.append(f"{ident}: not defined in this configuration")

    calls = service_calls({"a": autos, "s": list(scripts.values()), "d": dash.get("views") or []})
    for name, step in calls:
        domain = name.split(".")[0]
        if domain == "esphome":
            if name not in contract["actions"]:
                problems.append(f"contract: action {name} is not in ENTITIES.md")
            if name not in device["actions"]:
                problems.append(f"contract: action {name} is not under api: actions: in the device")
        elif domain == "script":
            if name.split(".", 1)[1] not in scripts:
                problems.append(f"{name}: no such script")
        elif name not in SERVICES:
            problems.append(f"{name}: a service the inspection does not know")
        else:
            want = SERVICES[name]
            targets = entity_refs(step.get("target") or {})
            if want and not targets:
                problems.append(f"{name}: no target entity")
            for t in targets:
                if t.split(".")[0] != want:
                    problems.append(f"{name} cannot act on {t}")
        if name == "text.set_value":
            value = (step.get("data") or {}).get("value", "")
            for t in entity_refs(step.get("target") or {}):
                limit = device["limits"].get(t)
                if limit and "{{" not in str(value) and len(str(value)) > limit:
                    problems.append(f"announcement {value!r} is {len(str(value))} characters; "
                                    f"the board holds {limit}")

    for a in autos:
        for t in plural(a, "trigger") if isinstance(a, dict) else []:
            if isinstance(t, dict) and t.get("trigger", t.get("platform")) == "event":
                ev = t.get("event_type")
                if ev not in contract["events"]:
                    problems.append(f"contract: event {ev} is not in ENTITIES.md")
                if ev not in device["events"]:
                    problems.append(f"contract: event {ev} is never fired by the device")

    # --- secrets --------------------------------------------------------
    for key, value in walk([home["configuration"], autos, scripts]):
        if isinstance(value, minyaml.Tag) and value.name == "!secret":
            if value.value not in home["secrets"]:
                problems.append(f"!secret {value.value} is not in secrets.example.yaml")
    for key, value in home["secrets"].items():
        if not obviously_fake(value):
            problems.append(f"secrets.example.yaml: {key} does not look obviously fake")
    return problems


def obviously_fake(value):
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return value == 0          # Null Island: nobody's pool is there
    return isinstance(value, str) and bool(re.search(r"fake|example|not[-_ ]a[-_ ]real|changeme", value, re.I))


def inspect(folder=HERE, entities_md=ENTITIES_MD, device_yaml=DEVICE_YAML):
    home = load_home(folder)
    device = read_device(device_yaml)
    contract = read_entities_tables(entities_md)
    return home, device, contract, check(home, device, contract)


def main(argv=None):
    home, device, contract, problems = inspect()
    autos, scripts = home["automation"], home["script"]
    print("THE ROYAL INSPECTION OF THE BEE POOL")
    print("by Sir Bartholomew Wigglesworth III, Postmaster General")
    print()
    print(f"  Standing orders (automations): {len(autos)}")
    for a in autos:
        print(f"    - {a['alias']}")
    print(f"  Ceremonies (scripts):          {len(scripts)}")
    print(f"  Device entities in the contract: {len(contract['entities'])} "
          f"(ENTITIES.md) / {len(device['entities'])} (esphome/bee-pool.yaml)")
    used = set()
    for part in (autos, scripts, home["dashboard"]):
        used |= entity_refs(part)
    used_dev = sorted(u for u in used if u.split(".")[0] in DEVICE_DOMAINS)
    print(f"  Device entities the home uses:  {len(used_dev)}")
    print()
    if problems:
        print(f"  {len(problems)} matter(s) for the attention of the Registry:")
        for p in problems:
            print(f"    x {p}")
        print()
        print("  The pool may NOT open.")
        return 1
    print("  Every entity accounted for, every order signed and sealed.")
    print("  The pool may open. Mind the bee.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

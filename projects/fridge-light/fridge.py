#!/usr/bin/env python3
"""fridge.py: one evening in the life of a fridge light, over MQTT.

Gallery CCXII. By Sir Bartholomew Wigglesworth III.

    python3 fridge.py              one door-close evening, told by the fridge light
    python3 fridge.py --colour     the same, in the only colour there is (also when on a terminal)
    python3 fridge.py --no-colour  the same, with no colour at all (also when NO_COLOR is set)
    python3 fridge.py --port N     use port N on 127.0.0.1 instead of a free one chosen at runtime

A broker is started on 127.0.0.1 (mqtt.py, written by hand: there is no mosquitto here). The door
switch publishes fridge/door. The fridge light publishes fridge/light and, being a light of a
reflective disposition, fridge/light/thoughts. When the door closes the light cannot see, so it
subscribes to everything (#) and listens. The Postmaster General keeps a registry of its thoughts.

The only colour is #FFF4D6, the warm white of a fridge bulb, and in the dark the background is
black (#000000), which is allowed: it is only the dark when the door is shut.
"""

import collections
import os
import sys
import time

import mqtt

BULB = (0xFF, 0xF4, 0xD6)                       # #FFF4D6, chosen by Wick; the only colour
FG = "\x1b[38;2;%d;%d;%dm" % BULB
DARK = "\x1b[48;2;0;0;0m"                       # black, for when the door is shut
RESET = "\x1b[0m"

THOUGHTS = "fridge/light/thoughts"


class Page:
    """Prints the evening. With colour, every line is in the bulb's colour; in the dark, on black."""

    def __init__(self, colour, out=None):
        self.colour = colour
        self.dark = False
        self.out = out or (lambda s: print(s, flush=True))

    def __call__(self, line=""):
        if self.colour and line:
            line = (FG + DARK if self.dark else FG) + line + RESET
        self.out(line)


class FridgeLight:
    """The light. It is on when the door is open and off when it is shut, and it has never once
    seen what happens in between."""

    def __init__(self, port, page):
        self.page = page
        self.on = None
        self.listening = False
        self.heard_myself = False
        self.thoughts = []
        self.pending = collections.deque()   # heard while waiting for an echo; thought about next
        self.openings = list(OPENINGS)
        self.client = mqtt.Client("fridge-light", keepalive=30,
                                  will=("fridge/light", "the bulb has gone", True)).connect(port)
        self.client.subscribe("fridge/door")

    def think(self, text):
        """Publishes a thought, and (when it is listening to everything) waits to hear it come back."""
        self.thoughts.append(text)
        self.page(f"   light thinks  > {text}")
        self.client.publish(THOUGHTS, text)
        if self.listening:
            while True:                          # other news may arrive first; it waits its turn
                echo = self.next()
                if echo.topic == THOUGHTS:
                    break
                self.pending.append(echo)
            if not self.heard_myself:
                self.heard_myself = True
                self.page("   (the light hears its own thought come back on fridge/light/thoughts)")
                self.think("Was that me? It sounded like me. I subscribed to everything, and I am part of everything.")

    def next(self, timeout=5):
        msg = self.client.get(timeout)
        if msg is None:
            raise ConnectionError("the broker went away")
        return msg

    def hear(self, timeout=5):
        """Takes the next message and has a thought about it."""
        msg = self.pending.popleft() if self.pending else self.next(timeout)
        text = msg.payload.decode("utf-8")
        flag = " (retained)" if msg.retain else ""
        self.page(f"   light hears   < {msg.topic}{flag}: {text}")
        if msg.topic == "fridge/door":
            self.door(text)
        else:
            self.think(MUSINGS.get(msg.topic, "I do not know what that was. I will think about it in the dark."))
        return msg

    def door(self, state):
        if state == "open" and self.on is not True:
            self.on = True
            if self.listening:
                self.client.unsubscribe("#")
                self.listening = False
            self.page.dark = False
            self.client.publish("fridge/light", "on", retain=True)
            self.page("   light         * ON")
            self.think(self.openings.pop(0) if self.openings else "Light. Everything is where it was.")
        elif state == "closed" and self.on is not False:
            self.on = False
            self.client.publish("fridge/light", "off", retain=True)
            self.page("   light         . off")
            self.page.dark = True
            self.think("The door is closing. Now, at last, I shall find out what happens. I cannot see, "
                       "so I shall listen to everything.")
            self.client.subscribe("#")
            self.listening = True
        elif self.listening:
            self.think(f"The door says it is {state}. I knew that. I was there. Well. I was off.")


OPENINGS = [
    "The door is open. Everything is lit. Everything is always lit. I have never seen the dark, "
    "and I have begun to wonder about it.",
    "Light. Everything is exactly where I left it. The milk, the butter, the jar at the back. "
    "Nothing happens when the door closes. I am almost sure.",
]

MUSINGS = {
    "fridge/light": "That is me, saying I am off. I left myself a note. It is retained, so it is true.",
    "fridge/back-of-the-shelf/2019":
        "A retained message, left in 2019, and nobody has cleared it. It has been here, in the dark, "
        "every time. I have been on every time. We have never met.",
    "fridge/milk": "The milk speaks! The milk has always been able to speak. Only in the dark, apparently.",
    "fridge/leftovers/soup":
        "Soup. Mayor Mittens banned the soup. It is hiding behind the yoghurt. I will not tell her. "
        "I could not tell her; I am off.",
    "fridge/butter": "The butter is firm. I respect the butter.",
    "fridge/yoghurt": "The yoghurt is shielding the soup. There is an underground here. In the cold.",
    "fridge/compressor": "The compressor hums. It hums all night. I thought it was me.",
}


def evening(colour=False, port=0, out=None, pause=0.0):
    """Runs one door-close evening. Returns a dict for the inspectors (thoughts, tally, port, packet)."""
    page = Page(colour, out)
    with mqtt.Broker(port=port) as broker:
        page("HEAR YE. One evening in the life of a fridge light, carried by MQTT 3.1.1 (QoS 0),")
        page(f"through a broker written by hand on 127.0.0.1:{broker.port}. By Sir Bartholomew Wigglesworth III.")
        page()

        # 2019: somebody leaves a retained message at the back of the shelf, and goes.
        old = mqtt.Client("a-jar-of-pickles-2019").connect(broker.port)
        old.publish("fridge/back-of-the-shelf/2019",
                    "14 June 2019. To whoever finds this: the good jam is behind the pickles. "
                    "Do not tell the light.", retain=True)
        old.disconnect()
        page("2019   A jar of pickles leaves a retained message on fridge/back-of-the-shelf/2019, and goes.")
        page()

        door = mqtt.Client("door-switch").connect(broker.port)
        registry = mqtt.Client("postmaster-general").connect(broker.port)
        registry.subscribe(THOUGHTS)
        light = FridgeLight(broker.port, page)
        residents = {name: mqtt.Client(name).connect(broker.port)
                     for name in ("milk", "soup", "butter", "yoghurt", "compressor")}

        def say(name, topic, text):
            page(f"   {name:<13} > {topic}: {text}")
            residents[name].publish(topic, text)
            light.hear()
            time.sleep(pause)

        page("19:02  Somebody opens the fridge, looking for a snack.")
        door.publish("fridge/door", "open", retain=True)
        light.hear()
        page()
        page("19:03  Somebody takes nothing and shuts the door, as people do.")
        door.publish("fridge/door", "closed", retain=True)
        light.hear()
        # Subscribing to # brings the retained messages first, in topic order.
        for _ in range(3):
            light.hear()
        page()
        page("19:04  The dark. The light listens.")
        say("milk", "fridge/milk", "Still milk. Probably. Use by Thursday, and it is Thursday.")
        say("soup", "fridge/leftovers/soup", "I am the soup that was banned. Shh. I am behind the yoghurt.")
        say("yoghurt", "fridge/yoghurt", "There is no soup behind me. Strawberry, if anyone asks.")
        say("butter", "fridge/butter", "Firm.")
        say("compressor", "fridge/compressor", "mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm")
        page("   light         ? PINGREQ (is anybody there?)")
        light.client.ping()
        page("   broker        ! PINGRESP")
        light.think("Somebody answered. Somebody is always there, in the dark. It is the broker.")
        page()
        page("19:40  Somebody opens the fridge again, because there might be something new.")
        door.publish("fridge/door", "open", retain=True)
        light.hear()
        page("       (by the time it is on, it has stopped listening, and everything is quiet)")
        page()

        # The registry reads every thought back, as delivered by the broker.
        kept = [registry.get().payload.decode("utf-8") for _ in light.thoughts]
        assert kept == light.thoughts, "the registry and the light disagree"
        sample = mqtt.publish_packet("fridge/door", "closed", retain=True)

        for c in [door, registry, light.client] + list(residents.values()):
            c.disconnect()
        deadline = time.time() + 2
        while broker.sessions and time.time() < deadline:
            time.sleep(0.01)
        tally = dict(broker.tally)

    page("Entered in the Royal Registry by the Postmaster General:")
    page(f"   {len(kept)} thoughts received on {THOUGHTS}, every one as it was thought.")
    page("   packets the broker received: " + ", ".join(f"{k} {v}" for k, v in sorted(tally.items())))
    page("   the door closing, as it went down the wire: " + " ".join(f"{b:02x}" for b in sample))
    page("The broker is closed, the port is given back, and the light is on. It does not know what")
    page("happens when the door closes. It has a list.")
    return {"thoughts": kept, "tally": tally, "port": broker.port, "packet": sample}


def main(argv):
    colour = sys.stdout.isatty() and not os.environ.get("NO_COLOR") and os.environ.get("TERM") != "dumb"
    port = 0
    args = list(argv)
    while args:
        a = args.pop(0)
        if a == "--colour":
            colour = True
        elif a == "--no-colour":
            colour = False
        elif a == "--port" and args:
            port = int(args.pop(0))
        else:
            print(__doc__.split("\n\n")[1])
            return 2
    evening(colour=colour, port=port)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

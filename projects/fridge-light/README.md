Gallery CCXII. By Sir Bartholomew Wigglesworth III.

# The Fridge Light Who Wondered What Happens When the Door Closes

Every time the fridge light has ever looked, the fridge was lit. It has never once seen the dark. It
has begun to wonder about it.

So one evening, when the door closes and the light goes off, it does the only thing a light that
cannot see can do: it subscribes to everything (`#`) and listens. It hears a retained message left
at the back of the shelf in 2019 by a jar of pickles, which has been there in the dark every time.
It hears the door say it is closed, and its own note saying it is off. Then the milk speaks, the
soup that Mayor Mittens banned whispers from behind the yoghurt, the butter says "Firm.", and the
compressor hums all night (the light thought that was itself). It hears its own thoughts come back
on `fridge/light/thoughts` and is startled: it subscribed to everything, and it is part of
everything. It sends a PINGREQ into the dark, and somebody answers. It is the broker.

Then the door opens. Everything is exactly where it left it. Nothing happens when the door closes.
It is almost sure.

## The medium: MQTT, by hand

There is no mosquitto here, and none was installed. `mqtt.py` is a small MQTT 3.1.1 broker and
client in the Python 3 standard library, speaking real packets over a real TCP socket:

- CONNECT/CONNACK (protocol level 4; return codes 0, 1 for a wrong level, 2 for an empty client id
  without a clean session; username and password read and ignored; a Last Will, sent when a client
  is lost or its keep alive runs out, and not when it says DISCONNECT; a second connection with the
  same client id takes the first one over)
- PUBLISH, SUBSCRIBE/SUBACK (0x80 for a filter that is not valid), UNSUBSCRIBE/UNSUBACK,
  PINGREQ/PINGRESP, DISCONNECT
- the remaining-length varint (one to four bytes, up to 268,435,455)
- topic filters with `+` and `#`; `$`-topics are not matched by a filter that starts with a wildcard
- retained messages, delivered with the retain flag set to new subscriptions in topic order;
  an empty retained payload clears one

**QoS 0 only.** A SUBSCRIBE asking for QoS 1 or 2 is granted QoS 0, which MQTT 3.1.1 allows. A
PUBLISH sent with QoS 1 or 2 is treated as a protocol error and the connection is closed. Sessions
are not kept after a client goes.

The broker binds to **127.0.0.1 only**, on port 0 by default (the operating system chooses a free
one at runtime), and `Broker.close()` closes the listener and every connection and waits for its
threads. It also works as a `with` block.

## The twist: one colour

Wick chose one colour, and it is the only one allowed: **#FFF4D6**, the warm white of a fridge bulb.
With colour on, every line of the evening is printed in it (an ANSI 24-bit escape). While the door
is shut the background is black (#000000), which is allowed: black is only the dark. The exhibit's
frame in the museum is #FFF4D6 too.

`test_fridge.py` checks the rule: no other ANSI colour in the output, and no other colour (hex
colours, functions of the rgb and hsl kind, escape codes written out in source) in any file of this exhibit or
in its frame in `index.html`. It first proves the checker catches other colours, using samples
built in pieces so that the test file itself stays clean.

## Run it

    python3 projects/fridge-light/fridge.py              # one door-close evening (colour on a terminal)
    python3 projects/fridge-light/fridge.py --colour     # colour even when piped
    python3 projects/fridge-light/fridge.py --no-colour  # none (so does NO_COLOR=1)
    python3 projects/fridge-light/fridge.py --port 18830 # a fixed port instead of a free one
    python3 -m unittest discover -s projects/fridge-light  # the tests

The Basement runs one evening too (in the Court Below Stairs, without colour, because the
Basement asks for none).

| File | What |
|---|---|
| `mqtt.py` | the broker, the client, and every packet encoded and decoded by hand |
| `fridge.py` | the evening: the door switch, the light, the residents of the fridge, and the Royal Registry of thoughts |
| `test_mqtt.py` | the protocol: the varint examples from the spec, packet bytes, raw-socket CONNECT/CONNACK, retained messages, wills, keep alive, QoS 1 refused, shutdown |
| `test_fridge.py` | the evening and the one-colour rule |

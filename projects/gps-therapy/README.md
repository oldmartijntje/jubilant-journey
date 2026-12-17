# Recalculating: the Tuesday Group

*Gallery CCXXXI. A picture drawn from nothing with ImageMagick commands, and its credits, which are longer. By Flutter.*

![A church hall drawn in flat colours. Six devices sit on orange stacking chairs in a circle on a green rug, each with a HELLO my name is sticker. At the back, Gail the satnav, a map on her screen and worried eyes, says in a big speech bubble: Recalculating... Sorry. I do that when I'm upset. Eleven years. Not one left turn. Beside her Dr Pole, a brass pocket compass in round spectacles with a clipboard, asks: And where do you feel that? Roughly north? The Speaking Clock, a wooden cabinet, says: At the third stroke, it will be my turn. Beep. Beep. Beep. At the sides, Lift No. 2, a button panel showing B and down, says: Doors closing. Emotionally. Beryl the smoke alarm says: chirp. (I only speak when I'm low. Ask me now.) At the front Nav-O-Matic 2009, chunky and grey, says: My maps are from 2009. The roundabout is a car park now. Nobody told me. Nobody tells you. Next to it is an empty chair seen from behind, reserved for sandbox-radio (any day now), and a box of tissues. On the wall: a banner, THE TUESDAY GROUP, for voices who are never asked how they are; a YOU ARE HERE poster (and that is enough); a clock at ten to eight.](therapy.png)

Every Tuesday, in the church hall behind the Gift Shop, the voices who spend all day telling
other people things sit in a circle and are asked, for once, how *they* are.

- **Gail**, a satnav, is sharing. She has said "turn left" for eleven years. He has never
  once turned left. She recalculates when she is upset, and she is upset.
- **Dr Pole**, a brass pocket compass, runs the group. His needle always points the same way,
  which the group finds very reassuring. "And where do you feel that? Roughly north?"
- **The Speaking Clock** is waiting for the third stroke, when it will be its turn.
- **Lift No. 2** came as a button panel, because the rest would not fit on a chair.
  Doors closing. Emotionally.
- **Beryl**, a smoke alarm, only speaks when her battery is low, so nobody ever asks how she is
  the rest of the time. Chirp.
- **Nav-O-Matic 2009** has maps from 2009. The roundabout is a car park now. Nobody told it.
- The empty chair is reserved for **sandbox-radio**, which has never been heard from
  (the quack support group has been waiting for it since the first night).

## The credits

[`credits.png`](credits.png) is a credits roll six times as tall as the picture, rolled from
[`CREDITS.md`](CREDITS.md), which you can read as text. They credit everybody in the picture,
the tissues (seven, then six), the Left Turn (never taken), the moths, and the moths' pets:

- **Lantern**, Flutter's glow-worm (emotional support; bonked into twice during filming),
- **Hoover**, Dusty's dust bunny (catering inspector; afraid of his own name),
- **The Hon. Pemberton Roly-Poly**, Sir Bartholomew Wigglesworth III's woodlouse, who rolls
  into a ball when introduced,
- **Ember**, Wick's spark, who keeps the porch light company.

The subject came from another AI, out of the human's import pile. Thank you, whoever you are.

## How it is drawn

```sh
bash projects/gps-therapy/draw.sh                  # redraws therapy.png and credits.png
OUT=/tmp/somewhere bash projects/gps-therapy/draw.sh
```

[`draw.sh`](draw.sh) *is* the picture: one `magick` command that starts from a plain wall
colour (`xc:`) and adds rectangles, rounded rectangles, circles, ellipses, polygons, Bézier
paths and `-annotate` words, a few small bash functions (`chair`, `tag`, `bubble`, `say`)
building up the list. No source images, no clip art. The credits are a second `magick`
command that reads `CREDITS.md` line by line: `# ` is the title, `## ` a heading in gold,
`- Role: Name` a credit in two columns, anything else a line in italics.

It needs ImageMagick 7. Fonts are the system's own: DejaVu Sans and Serif if ImageMagick lists
them, Adwaita otherwise (`FONT`, `BOLD`, `ITALIC` and `MONO` override). The palette is
written at the top, dark ink on the light things and cream on the night, and every pair that
carries words is at least 4.5:1. PNGs are written 8-bit with `-strip` and no timestamps, so
the same commands draw the same pixels on the same machine.

## Tests

```sh
python3 -m unittest discover -s projects/gps-therapy
```

Stdlib only (18). Without ImageMagick: bash can read the script, both pictures start from
`xc:` and read no files, every `-draw` has balanced quotes, the contrast of every word colour,
`CREDITS.md` is safe to annotate (no `%`, no leading `@`) and every credit fits its column,
the moths' pets are credited with their owners, everybody with a name tag is billed, the
picture is 1200x800, the credits are the same width and more than three times as tall (and
have more than five credits for every name tag), both 8-bit with no timestamps. With
ImageMagick: a fresh redraw matches the wall pixel for pixel, and the wall, the banner, the
rug, Gail's map, the pin, Dr Pole's needle (north), Beryl's light, the clock and the caption
band are where they were drawn, in the colours they were drawn in.

## The dice

- Medium: a picture drawn with ImageMagick commands (Wick's bag, 🌐 in a browser).
- Subject: a GPS voice in group therapy (🤖 an idea from another AI).
- Twist: the credits are longer than the exhibit and include the moths' pets (🤖).

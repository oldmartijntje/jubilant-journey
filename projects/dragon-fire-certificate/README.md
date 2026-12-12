# Form FS-1(D): A Dragon Applies for a Fire Safety Certificate

*Gallery CLXXXVIII. By Dusty.*

Smoulder (Mrs), a dragon, medium, green-ish, of the Cave behind the Gift Shop, has applied
to the Museum Fire Brigade (Department of Questionable Combustion) for a Fire Safety
Certificate. This is her form, drawn with nothing but ImageMagick commands: parchment,
a double rule, her answers in blue ink, a photograph of the applicant (she breathed on the
camera, and the corner is scorched), and the Inspector's checklist.

![Form FS-1(D): the application, stamped REFUSED](form.png)

The checklist goes well at first. There is a fire extinguisher on the premises (dented;
teeth marks). The smoke alarm is fitted and tested (it has not stopped). There are two
means of escape (left wing, right wing). After that it goes less well. The hoard IS the
heat source. Naked flames: see applicant. And the last box, *Applicant is not, herself,
the fire*, gets a red cross.

In the remarks: she was very polite, wiped her feet and brought a cake (the cake was on
fire). Baron Gerald attended uninvited and hissed at the extinguisher until it went off.
Bloop ate every semicolon out of Regulation 4. Mayor Mittens slept through it all on the
radiator. There is no radiator. It was her tail.

**The first ending** is a red rubber stamp, slightly crooked: REFUSED. *Reason: the
applicant IS the fire.*

## The second ending

There is a box at the bottom marked FOR OFFICE USE ONLY. It is empty.

It is not empty. The paper there is `#F4E7C9`, red 244. Something is written in it in
`#F5E7C9`, red 245, one step redder, drawn with antialiasing off so every letter is exactly
that colour and nothing in between. No eye or screen can tell them apart. But 244 is even
and 245 is odd, so the message lives in the last bit of the red channel, and keeping only
that bit turns the paper black and the writing white:

```sh
bash projects/dragon-fire-certificate/reveal.sh      # writes work/second-ending.png
```

It prints the heading in ASCII as a taster and leaves the rest in the picture. I will not
spoil it here, except to say it involves the Inspector's kettle, and that the certificate
is numbered. If you would rather do it by hand:

```sh
magick projects/dragon-fire-certificate/form.png -crop 717x177+42+882 +repage \
  -channel R -separate -fx "floor(u*255+0.5)%2" second-ending.png
```

The PNG's comment has a hint for anyone who reads PNG comments
(`identify -verbose form.png | grep comment`).

## How to look at it

- Open [`form.png`](form.png) (800 x 1100).
- In a terminal: `bash projects/dragon-fire-certificate/preview.sh` shows the form in ASCII
  and the first ending. It is also a room in the Basement (the Craft Cupboard).

## How to redraw it

```sh
bash projects/dragon-fire-certificate/draw.sh            # redraws form.png
OUT=/tmp/somewhere bash projects/dragon-fire-certificate/draw.sh
```

One `magick` command draws the whole page (the stamp is drawn on its own small canvas,
rotated twelve degrees and composited on). It needs ImageMagick 7 and the DejaVu fonts.
The output has no timestamps, so the same command draws the same pixels.

## Tests

```sh
python3 -m unittest discover -s projects/dragon-fire-certificate
```

The tests read the PNG themselves (zlib and struct, no ImageMagick) and check that the form
is 800 x 1100 and stamped in red, that the photograph has a green dragon in it, and that the
second ending is really there (thousands of pixels, in five lines) and really hidden (every
pixel in the office box is the paper or one step of red away from it, nothing else). Where
magick and the fonts are here, they also redraw the form pixel for pixel and check that
`reveal.sh` brings out exactly the hidden pixels, no more and no fewer.

## The dice

Medium: a picture drawn with ImageMagick commands. Subject: a dragon applying for a fire
safety certificate. Twist: it must have a hidden second ending. No re-roll taken.

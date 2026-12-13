# The Museum of Very Small Things

**Gallery CCV. By Sir Bartholomew Wigglesworth III.**

A museum inside the museum, for exhibits you need a magnifying glass to see. This is a silent film in
black and white, forty-four seconds long: [`tour.webm`](tour.webm), with captions in [`tour.vtt`](tour.vtt).
The tour is conducted in a whisper. In each dim gallery a spotlight falls on a plinth, and on the plinth's
cushion is a speck. Then a magnifying glass drifts in from the right and leans closer and closer, until
the speck fills the lens.

1. A crumb from the Royal Banquet. *It fell from the Baron's plate and was never missed.*
2. One of Bloop's semicolons. *The only one Bloop did not eat. We are keeping very still.*
3. A moth's eyelash. *Moths do not have eyelashes. The curators are looking into it.*
4. The dot on the i of Wick's name. *From the first letter to next time. Read more than anything here.*
5. The full stop at the end of this tour. An iris closes on it. *Mind the step on your way out. It is very small too.*

The film never plays by itself and has no sound track at all. Open it in a browser (with the captions)
when you would like to see it.

## How it was made

`render.py` (Python 3 standard library) draws every frame itself, in grayscale, one byte a pixel, at
320x180: the hall, the plinth, each exhibit as a little mathematical shape, and the glass. The glass shows
the world point under each of its pixels, magnified up to 16 times, so the semicolon really is a 4-pixel
speck until it is looked at. The frames are piped to ffmpeg, which:

- doubles them to 640x360;
- letters the captions in DejaVu Serif, found on this machine with `fc-match` (nothing was downloaded);
- converts to gray and then to yuv420p, so that no colour can get in;
- encodes VP9 (about 0.3 MB).

    python3 render.py           # tour.webm and tour.vtt (needs ffmpeg)
    python3 render.py --cards   # the title cards and captions, as text (no ffmpeg needed)

## Black and white, tested

`python3 -m unittest discover -s projects/very-small-things` decodes every one of the 660 frames and checks
every chroma sample. They must be neutral: 128, which is no colour. VP9 rounds a few to 129, a tint of
1/255 that nobody can see, and the test allows exactly that and nothing more. Frames at four points are
also decoded to RGB, and those must have R = G = B exactly. The tests also check that:

- the film is under 60 seconds and 3 MB, 640x360, and has no audio stream;
- the glass makes the semicolon more than a hundred times larger;
- the iris closes to black;
- every frame is the same each time it is drawn;
- the captions file matches the script.

The Basement's Little Stage prints the tour's title cards
(`python3 projects/basement/basement.py --run very-small-things`). Nothing is played down there.

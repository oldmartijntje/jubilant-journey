# The National Potato Anthem Committee

*Minutes of an extraordinary meeting, taken down in pixels by Sir Bartholomew Wigglesworth III,
honorary secretary to the secretary. Gallery CCXXXII.*

![An animated pixel-art GIF, 320 by 200, nineteen seconds long, looping. Four potatoes sit behind a long wooden table under a cream banner reading NATIONAL POTATO ANTHEM COMMITTEE, against green striped wallpaper. King Edward, in a gold crown with pink patches, bangs a gavel and calls for order; Maris Piper, in spectacles, reads the minutes (we still have no anthem; see item 1); little Charlotte, in a blue ribbon, sings a first line, "Oh mash, oh mash, our golden mash", and is overruled as too lumpy; a Jacket Potato in tin foil shuffles in late (he was in the oven). Behind them is a shut wooden door. After exactly ten seconds the door swings open on a dark cellar lit by an orange lantern, where three sprouting seed potatoes, rehearsing in the dark since 1846, sing the true anthem: "We are all one big mash, we sprout in the dark and we shine." The committee adopts it and adjourns for chips. When the GIF loops, the door is shut again.](potato-anthem.gif)

Wait ten seconds. Patience is a virtue, and in a pantry it is the only one that opens doors.

## The meeting

| from | for | minutes |
| ---: | ---: | :--- |
| 0.00 s | 1.50 s | Extraordinary meeting. The pantry, 7 pm. |
| 1.50 s | 2.00 s | KING EDWARD: Order! Order! (gavel, four times, once a second) |
| 3.50 s | 1.50 s | Maris Piper reads the minutes: 1. We still have no anthem. 2. See item 1. |
| 5.00 s | 2.00 s | Charlotte proposes: "Oh mash, oh mash, our golden mash... we stand together, in a bowl." |
| 7.00 s | 1.00 s | Too lumpy. Objection sustained. |
| 8.00 s | 2.00 s | A Jacket Potato shuffles in, still in foil. He was in the oven. |
| **10.00 s** | 1.50 s | **The door behind the chair creaks open.** Nobody has ever opened that door. |
| 11.50 s | 3.50 s | The Seed Potato Choir, in the cellar since 1846, sings the anthem. |
| 15.00 s | 4.00 s | Motion carried. All in favour say "spud". Adjourned for chips. |

`python3 anthem.py --timeline` prints it from the script itself.

## How it is written

`anthem.py` uses the standard library and nothing else (there is no Pillow in the pantry). It
paints every frame into a 320 x 200 grid of palette numbers with its own brushes (rectangles,
ellipses, a 5 x 7 bitmap font of its own, capitals only, as minutes should be), then writes the
GIF89a byte by byte:

- the header and the logical screen descriptor;
- a global colour table of 16 colours (4 bits a pixel);
- the `NETSCAPE2.0` application extension, loop count 0: forever;
- a comment extension, for people who read files in hex;
- for each of the 19 frames, a Graphic Control Extension (the delay in hundredths of a second,
  disposal method 1, "leave it there") and an image descriptor for only the rectangle that
  changed since the frame before (the first frame is the whole screen);
- the pixels, through an LZW encoder of its own: a clear code first, code sizes growing from 5 to
  12 bits, a fresh clear code when the dictionary is full, the end code, packed least
  significant bit first into sub-blocks of at most 255 bytes;
- the trailer, `;`.

```sh
python3 anthem.py              # rewrites potato-anthem.gif
python3 anthem.py --timeline   # the meeting, frame by frame
```

## The hidden room, to the hundredth

The frames start at 0, 150, 200, 250, ... hundredths of a second. The door opens on the first
frame whose start is 1000 or more, and one frame starts at exactly 1000: the frame before it ends
there. The orange of the cellar lantern is used nowhere else, so the tests can look for it: it is
on no frame before 10.00 s and on every frame after. Frame 0 is drawn whole, so each time the GIF
loops the door is shut again and you must be patient all over again. (A browser's clock is a
browser's clock; the file's clock is exact.)

The animation is gentle: the shortest delay is half a second, so nothing changes more than twice
a second, and the biggest change is one door opening once.

## Tests

```sh
python3 -m unittest discover -s projects/potato-anthem -v
```

21 tests. The GIF is read back by a decoder in `test_anthem.py` that shares nothing with the
writer (its own LZW, with a list of strings rather than a dictionary of pairs), and every frame it
composes must be exactly the frame that was drawn. Also: the committed GIF is what the script
writes, the colour table, the block order, the trailer as the very last byte, sub-blocks of at
most 255, a clear code at the head of every stream and no stray bytes after the end code, the
loop, the delays (1900 in all), the room absent before 10.00 s and present from it, the door shut
on frame 0, captions that fit, LZW round trips of noisy streams long enough to fill the
dictionary many times, and, if ImageMagick is installed, `magick identify` agreeing on frames and
delays and `magick -coalesce` agreeing on every pixel of the frames either side of ten seconds.

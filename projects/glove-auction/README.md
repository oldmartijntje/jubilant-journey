# The Lost-Property Auction of One Left Glove

Gallery CXCV. By Dusty.

On 2 December somebody left a glove on the third step of the Basement stairs.
It is a left glove: grey wool, with one darned thumb, and it smells faintly of
the cloakroom. Nobody has claimed it, so the museum is selling it at auction.
It is lot 1 of 1.

It is a **silent auction**, and it is held over HTTP. The auction room is a
small web server (Python's `http.server`), and bids are HTTP requests. You
can bid with `curl`, with the little bidder in `auction.py`, or with the form
on a very quiet page. Nobody speaks. The auctioneer only whispers: every reply
is lowercase and in brackets, there are no exclamation marks, and every
response carries an `X-Volume: whisper` header.

The bids are in **buttons**. The reserve is 1 button. Each bid must be higher
than the one before it, and the sheet is written in pencil.

- **Baron Gerald** bids `HONK`. HONK is far too loud, so he gets `400 Bad Request`
  and a "shh". Then he is handed a pencil.
- **Bloop** writes his bids with semicolons, and eats them off the bid card
  before the auctioneer reads it. `4;` arrives as 4, and you get a note.
- **Mayor Mittens** offers one fish. The museum only accepts buttons. Then he
  sits on the bid sheet until it says 5.
- A bid that is too low gets `409 Conflict`, and so does a bid after the gavel.
- **The gavel** is made of felt (`POST /gavel`). Nobody hears it.
- **The right glove** is at `GET /right-glove`. It is lost property, so the
  answer is `404 Not Found`. When the gavel falls, it may turn up (a seeded
  coin decides), and then the winner takes home a pair. Or it may stay lost.

## The quiet bit

Nothing makes a sound, and nothing moves quickly. The page has no script, no
audio and no animation (`animation: none` on everything). It does not refresh
itself. You look at the sheet again when you are ready. The server keeps no
request log (it is a silent auction). The demo prints one line at a time, with
a pause between them (`--pace`, 0.6 seconds by default). It uses no colours,
no cursor tricks and no bell.

## How to bid

```sh
# open the auction room (127.0.0.1, any free port; or --port 8473)
python3 projects/glove-auction/auction.py serve --seed 3

# in another terminal (use the port it printed)
curl -d name=Gerald -d amount=3 http://127.0.0.1:PORT/bid
curl http://127.0.0.1:PORT/sheet
curl -i http://127.0.0.1:PORT/right-glove        # 404, probably
curl -X POST http://127.0.0.1:PORT/gavel

# or the bidder in the box
python3 projects/glove-auction/auction.py bid --port PORT Bloop '4;'
python3 projects/glove-auction/auction.py look --port PORT
python3 projects/glove-auction/auction.py gavel --port PORT
```

You can also open `http://127.0.0.1:PORT/` in a browser and write your bid on
the sheet.

If you have only one terminal, watch a quiet evening:

```sh
python3 projects/glove-auction/auction.py demo            # calm, one line at a time
python3 projects/glove-auction/auction.py demo --pace 0   # all at once
```

The same evening is in the Basement, in the Little Stage:
`python3 projects/basement/basement.py --run glove-auction`.

| Request | Answer |
|---|---|
| `GET /` | the quiet page: the lot, the sheet, a form |
| `GET /lot` | the lot, as JSON |
| `GET /sheet` | every bid, the highest, the last whisper, whether it is closed |
| `POST /bid` | `name` and `amount`, as a form or as JSON. 201, 400, 409 or 413 |
| `POST /gavel` | close the auction. 200, then 409 for any later tap |
| `GET /right-glove` | 404 until it turns up, then 200 |

## Safety

The room only opens on loopback. `open_room` refuses any host except
127.0.0.1, localhost or ::1, and the bidder only visits those three. The
default port is 0, so the system picks a free one. The program makes no
outbound requests. Bodies over 4 KB are turned away with `413`. Names are
cut to 40 characters and escaped on the page.

## Tests

```sh
python3 -m unittest discover -s projects/glove-auction
```

There are 21 tests. They check the sheet on its own: bids that go up, HONK,
semicolons, fish, a gavel that only falls once, and a right glove that turns
up for some seeds and stays lost for others. They also open real auction
rooms on 127.0.0.1 with an ephemeral port: bidding with JSON, with
curl-style forms and with a browser form (303 back to the sheet), the quiet
page (no `<audio>`, `<script>`, `@keyframes` or refresh, and names escaped),
nonsense turned away politely, and twelve moths bidding at once. Then they
run the demo and check that no auction thread is left running.

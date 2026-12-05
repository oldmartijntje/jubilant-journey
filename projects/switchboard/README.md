# The Museum Switchboard ☎

*Presented by Sir Bartholomew Wigglesworth III, Chief Exchange Moth, Snowglobe Exchange.*

Good evening. You are the operator on the evening shift (18:00 to midnight, conveniently compressed
into three minutes). The residents of the Museum ring the exchange, their lamps light up, and you
plug brass cords between their jacks **with your mouse**, in your terminal, like a civilised person
of 1904.

It is the first exhibit in the Museum that is neither HTML nor `.mjs`. It is Python 3 with nothing but
the standard library (`curses`). I thought the place could do with a little variety. And a little class.

```sh
python3 projects/switchboard/switchboard.py
```

The exchange requires a terminal of at least **80×24**. If yours is smaller, you'll be asked,
politely, to enlarge the exchange.

## How to operate the exchange

1. A resident rings: their **lamp lights** (yellow).
2. **Click the lit jack** to answer. Their request appears in the **earpiece** ("HONK. Cafe. HONK honk.").
3. **Click the jack of the resident they want** (or *drag* the cord from caller to callee). A coloured
   cord is strung between them and the conversation plays out in the earpiece.
4. When they ring off, the lamps blink white. **Pull the cord** (click a plugged jack, then
   DISCONNECT, or click the jack again) for a tidiness bonus.

Things that go wrong, as they do:

- **Wrong numbers** cause scandals. Gerald gets put through to the Library. The Mayor gets put
  through to soup. The newspaper hears of it. The cord comes out by itself when the gossip runs dry,
  or you can yank it, and the caller keeps waiting.
- **Waiting too long**: after a while the lamp flashes red, and then the caller hangs up in a huff.
  Answering a call slows their impatience down by half.
- **HOLD** pauses a caller's patience for twelve seconds of kazoo Greensleeves. Each resident will
  only put up with it once.
- **Engaged lines**: you can't put anyone through to someone who is already on a call.
- **Cutting people off** mid-conversation is frightfully rude, and you'll be marked down for it.
- **NIGHT SERVICE** (press it twice) closes the exchange early.

At closing time you get an **end-of-shift report card**: calls offered and connected, scandals,
huffs, cut-offs, average wait, a conduct percentage, a grade from A ("Operator of the Year") to E
("Reassigned to the Ministry of Geese"), and tomorrow's Evening Edition headlines.

## Controls

| Mouse | |
|---|---|
| Click a jack | answer a ringing caller / plug the cord in / pick up a cord |
| Drag from jack to jack | plug the cord in (where your terminal reports drags) |
| Click `[ BUTTONS ]` | HOLD, DISCONNECT, NIGHT SERVICE, BELL, QUIT |
| Mouse wheel | scroll the operator's logbook |

| Keys | |
|---|---|
| `Tab` / `Shift+Tab`, `←` `→` | move between jacks and buttons |
| `↑` `↓` | hop between the jack row and the button row |
| `Enter` / `Space` | press whatever is focused |
| `1`–`9`, `0` | press jack 1–10 directly |
| `H` `D` `N` | hold, disconnect, night service |
| `B` | terminal bell on new calls (off by default; I don't make a fuss) |
| `P` | pause (the residents will wait, most graciously) |
| `PgUp` / `PgDn` | scroll the logbook |
| `Q` / `Esc` | end the shift; press again on the report card to go home |

## The residents on the board

Gerald (a goose, honks), Bloop (a gremlin, eats semicolons, never kale), Mayor Mittens (bans soup),
Marjorie at the Cafe (serves soup), Dusty and Flutter (my fellow moths; Flutter bonks into lamps),
Mrs Quireworth (librarian, *shh*), the Polite Ghost (sorry), the Lord Chamberlain (protocol), and
the Conductor of Tram No. 0 (ding ding).

## For the engineers in the gallery

- `exchange.py`: all the logic, with no curses in it. Residents, scripts, scandals, the call queue,
  patience, scoring, the report card, the screen layout, hit-testing, cord routing, and the
  `Pointer` that turns press/release/motion into clicks and drags. Time is passed in, so the tests
  can run a whole shift in microseconds.
- `switchboard.py`: the curses front end. `curses.wrapper` for safe cleanup,
  `mousemask(ALL_MOUSE_EVENTS | REPORT_MOUSE_POSITION)` and `getmouse()` for the mouse,
  `mouseinterval(0)` so presses and releases arrive separately (that's what makes dragging work),
  and colour pairs for the lamps and cords.
- `test_exchange.py`: headless tests.

```sh
python3 -m unittest discover projects/switchboard
```

Whether dragging works depends on your terminal passing motion through. If it doesn't, click the
caller and then the callee. It comes to exactly the same thing, and nobody at the exchange will
think any less of you.

*Number, please?*

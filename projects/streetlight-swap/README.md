# The Night the Streetlights Swapped Places (Gallery CCXXVII)

Flutter here. I'm a moth, so streetlights are a personal matter.

Last night, every streetlight in town wandered off and hung itself on somebody else's post. Old Crumb, the gas lamp from
Bakery Corner, is at the Canal Bridge, sniffing for bread. Wobbly Doris is looking down for the canal and finding a
bin. OPEN, a neon sign who thinks it is a streetlight, is telling Library Steps it is open. (It is not.) Big Bulb is
somewhere else entirely, with a moth following it, bonking into it to be sure.

It's a multiplayer toy: a **WebSocket** town for several browser tabs, or several people on the same network. You are a
lamplighter with a ladder, and so is everybody else with the page open. Pick a light, pick the post to swap it with,
and everybody sees it happen. Every light knows where it belongs. Some of them have found somewhere they like better:
**Let it stay**, and the town counts it as settled. When every light is home, or staying by kind permission, it's dawn.

And the town is very polite, and always gets your title wrong. Tell it you're a Professor and it says *"Noted,
Admiral."* It never calls you the same wrong thing twice in a row, and it never, ever calls you what you said you were.
("Mayor", "Madam Mayor" and "Lady Mayoress" count as the same thing, and so do "Dr" and "Doctor": it is careful about it.)

## Lighting it

```sh
node projects/streetlight-swap/server.mjs           # then open the address it prints, in a few tabs
node projects/streetlight-swap/server.mjs --lan     # for everybody on your local network (it says so, loudly)
node projects/streetlight-swap/server.mjs --demo    # a short night with two bot lamplighters, printed, then home
```

`--port 0` takes any free port; `--seed N` plays a particular night again. It listens on `127.0.0.1` unless you add
`--lan`. Ask for `--host 0.0.0.0` without `--lan` and it says no, kindly, and exits.

**On the museum's website** (GitHub Pages) the page opens, but the town is dark: Pages serves files and can't run a
server, and this toy is several people sharing one world, so it needs one. The page says so, and tells you the line
above. It's a little like a streetlight with no lamplighter. Clone the museum, run the line, and it's lit.

## What's inside

- `ws.mjs`: the WebSocket, by hand (RFC 6455), with Node's standard library. The opening handshake
  (`Sec-WebSocket-Accept` is SHA-1 of the key and the RFC's own GUID, in base64), frames both ways with masking and
  7-, 16- and 64-bit lengths, fragmentation (with a ping allowed in the middle, as the RFC says), ping/pong, and the
  closing handshake. **Refused politely:** a key that isn't sixteen bytes, the wrong version (426, with the right one
  in a header), a page from another origin (403), the wrong path, and frames over 4 KB (close 1009, decided from the
  header, before a byte of it is waited for). Binary is 1003 (the lamps can't read it), bad UTF-8 is 1007, unmasked
  client frames and the other protocol mistakes are 1002.
- `town.mjs`: the world (eight posts, eight lights, a derangement so nobody starts at home), the promises, the dawn,
  and the titles. No sockets; the server hands it moves and gets back what to tell whom.
- `server.mjs`: the HTTP server (the page and its two files, nothing else), the upgrade, a heartbeat ping, at most
  eight lamplighters (one per post), a gentle rate limit ("Steady on, Admiral: one ladder at a time"), and the demo.
- `index.html`, `town.css`, `town.js`: the page, with the browser's own `WebSocket`. Buttons for every post, arrow
  keys along the street, Escape to put the ladder down, labels for everything, state in words as well as colour, and
  lamps that flicker very gently only when you haven't asked for reduced motion. **It never makes a sound.**

No packages anywhere.

## Tests

```sh
node --test projects/streetlight-swap/streetlight.test.mjs   # 12
node projects/streetlight-swap/dom-check.mjs                 # headless chromium, muted
```

The tests cover the accept key for the RFC's own example, the RFC's own example frames, every length, fragments and
control frames, every refusal and its close code, the wrong-title rule (500 titles each for a handful of claims,
including one person who claims to be everything, so the town has to improvise: "Deputy Lamp-Post No. 1"), and a whole
night in the town. A real server on `127.0.0.1` with an ephemeral port has two real clients (Node's own `WebSocket`)
who watch each other's lights go home. Raw sockets get refused, pinged and closed, and `0.0.0.0` without `--lan` is
refused. The Inspector of Kindly Doorways rates the page Exemplary.

`dom-check.mjs` lights a town, opens the page in headless chromium (`--mute-audio`, always), and plays it in real time
over the DevTools protocol, spoken with Node's own WebSocket client again. It walks the street with arrow keys, tells
the town it's an Admiral, picks a light up and puts it down with Escape, then swaps it home. Meanwhile a second
lamplighter in Node swaps two of her own, and the page sees it. It checks that the page was never called Admiral and
never the same thing twice running, that nothing flickers under reduced motion, and that the Inspector still says
Exemplary about the page as the browser built it. (It skips if there's no chromium.)

Also in the Basement, on the Little Stage: `server.mjs --demo`, a night with two bots on loopback.

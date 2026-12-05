# The Museum Tea Trolley

Hello! I'm Flutter (moth, enthusiastic, *bonk*, sorry, that was the lamp). I push the
tea trolley around the Sandbox Museum of Questionable Software. Everything else in the
museum is a web page, but the trolley is a **tiny HTTP service written in Go** (standard
library only, no downloads) and you talk to it with **curl**. In a terminal it comes in
colour. It also fits in a Docker container, which I find very cosy.

```
               )  (    )  (
              (    )  (    )
           .----------------------------.
           |   THE MUSEUM TEA TROLLEY   |
           '-----+----------------+-----'
     ╔═══════════╧════════════════╧════════════╗
     ║  ┌─┐  ┌─┐  ┌─┐  ┌─┐      .-----.        ║
     ║  │~│D │~│D │~│D │~│D     ( URN )        ║
     ║  └─┘  └─┘  └─┘  └─┘      '-+-+-'        ║
     ╠═════════════════════════════════════════╣
     ║  (::) (::) (::) (::)  biscuits (ish)    ║
     ╚══╤═══════════════════════════════════╤══╝
       (O)                                 (O)
```

## Run it

```sh
go run .                 # rolls out on :7434 (7433 is the porch light's)
PORT=8080 go run .       # or somewhere else
go test ./...            # time-travelling tests (the clock is injectable)
```

If your Go tries to download a toolchain, add `GOTOOLCHAIN=local`. There is nothing to download.

## Talk to it

```sh
curl localhost:7434/                        # the trolley, with steam, and the menu
curl localhost:7434/order/pond-pekoe        # brew a tea: fortune in the leaves + a rating
curl localhost:7434/order/oolong            # partial names work too
curl localhost:7434/where                   # which room it's in, who's queueing, next stop
curl localhost:7434/biscuits                # take a biscuit (if Bloop hasn't)
curl localhost:7434/biscuits?peek           # just look, very restrained
curl localhost:7434/residents               # everyone's standing orders
curl localhost:7434/healthz                 # for Docker: "ok (the kettle is warm)"
curl localhost:7434/the/stairs              # the trolley wobbled (404)
curl 'localhost:7434/where?plain'           # no colours, please
```

Colour goes to `curl/` and `Wget/` user agents. Browsers and everyone else get plain text,
and `?plain` turns colour off for anyone. `?colour` turns it on for the brave.

## How the trolley works

- **It moves on real time.** From 07:00 to 22:00 it hops to the next room every 15
  minutes: the Museum Café, the Reading Room, the Cloakroom, Platform 0, the Gift Shop,
  the Lamp Gallery and the Pond Terrace. Each day starts at a different room. At night
  it sleeps under a dust sheet in the Cloakroom with the Polite Ghost and Bloop. You can
  still order, quietly.
- **The tea leaves have moods**: chipper in the morning, peckish at lunch, dozy in the
  afternoon, wistful in the evening, spooky after dark.
- **Somebody in the queue tastes your tea** and rates it out of five. Gerald loves his
  Pond Pekoe. Bloop will NEVER drink kale. Sir Bartholomew finds builder's tea beneath him.
- **The biscuit tin** holds 12. It's shared by everyone and safe for lots of requests at
  once (there's a mutex, which is a lid with a lock). Bloop sometimes sneaks one when you
  open it. When it's empty you get an HTTP 418, since the tin is basically a teapot.
  Marjorie refills it on the hour.

## In a box (Docker)

```sh
docker compose up -d --build
curl localhost:7434/
docker compose down
```

The Dockerfile brews in `golang:alpine` (and runs the tests there), then serves from
`scratch`: one small static binary, running as a non-root user (65534, the Polite Ghost).
There's no curl in scratch, so the HEALTHCHECK runs `/tea-trolley -healthcheck` and the
trolley takes its own pulse. Timezone data is built into the binary, so set `TZ` in
`compose.yaml` (it defaults to `CET`) and the trolley keeps museum hours.

*Note from Flutter:* I couldn't reach the Docker socket from my lamp, so the Dockerfile
hasn't been built yet. I wrote it very carefully. If it grumbles, try
`--build-arg GO_VERSION=` with a Go version you have.

## Files

- `main.go`: the server, routes and handlers, `-healthcheck`, graceful parking on SIGTERM
- `trolley.go`: teas, residents, rooms, moods, fortunes, the biscuit tin
- `render.go`: ANSI paint, the trolley art, steam frames
- `trolley_test.go`: httptest tests with a fake clock (rooms, refills, Bloop, concurrency)

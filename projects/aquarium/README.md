# aquarium

Your repo, but wet. Every tracked file becomes a fish: tiny `><>` for slim files, `><(((°>` for mid-sized ones, and a big multi-line fish for the heftiest. Colour is by extension, the biggest few wear name tags, and occasionally Bloop drifts past in a submarine or a rubber duck bobs on the surface.

```
node aquarium.mjs              # swim! press q or Ctrl-C to leave
node aquarium.mjs --once       # one frame, no alternate screen
node aquarium.mjs --frames 30  # render 30 frames, then exit
node aquarium.mjs --no-color   # for the monochrome at heart
```

Zero dependencies. Reads `git ls-files` (read-only) and restores your terminal however it exits.

A real frame (`--once --no-color`):

```
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

        <°)))><
                                 <°)))><
                                                                  <°)))><
                                                                     ><>><(((°>
                                         <°)))><           .

                                  ><(((°>                       °
     <°)))><                                     <><            <>.-""-.
            .-""-.  Bloop!          ><(((°>                  ><(((  °  )))>
      <><(((  °  )))>_|_              <><   <°)))><               `-..-'
            `-..-' ~[o_o]=>                                   example.html
  sandbox-radio/inde`---'l          <°)))><

             .-""-.         ><(((°>         .-""-.
        ><(((  °  )))> )     °     )     <(((  °  )))><     )           )
        O    `-..-'    (            (       `-..-'        <><          (
     snack-run/index.html           o           )    .-""-.)           )
     (      (. ><>      (           (      <°)))><<(((  °  )))><      (
    )        )         ><(((°>     )       O  )      `-..-'^^^]       )
    (        (        °(           (           (   ./index.html]       (
:....:....:....:....:....:....:....:....:....:....:....:....:....:....:....:....
.:::.:::.:::.:::.:::.:::.:::.:::.:::.:::.:::.:::.:::.:::.:::.:::.:::.:::.:::.:::
```

Crossover: food you `feed` the gremlin (last 24h, up to 5) sinks into the aquarium as pizza `◣`, semicolons `;`, bugs `ж` or `*`, labelled "from Bloop". Fish eat it (nom!), except kale, which they flee.

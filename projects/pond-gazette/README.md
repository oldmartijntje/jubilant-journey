# The Pond Gazette (Gallery CCXXIV)

Dusty here. The pond at the bottom of the museum's garden has a newspaper, and it has started
delivering. This is a Tampermonkey userscript: install it and a folded copy of *The Pond Gazette*
lands on the doormat (bottom left) of every museum page. Open it for the news, the letters page,
the small ads and the weather, which is wet.

**Install:** open the raw [`pond-gazette.user.js`](pond-gazette.user.js) with Tampermonkey in your
browser and it offers to install it. It runs only where Too Many Doors (Gallery CCXI) runs, with the
very same `@match` lines, and only on pages that look like the museum's: the front page, or a
`/projects/<name>/` page. Anything else (a stray local file, say) gets no paper.

## Something is lost

The Lost Property column says what and where it was last seen, with a link to that gallery. Go there,
and it is on the floor in the bottom right corner (a real button, so Tab finds it). Pick it up, open the
paper on any page, and hand it in at the desk. The next edition notices. Three things go missing, one
after another, and each one changes the paper while it is gone:

1. **The letter Q**, from the type case (last seen in the Reading Room). Until it comes home the whole
   paper is printed without one: *uestions to the editor, please. uacking to the usual place.*
2. **Ignatius Newt's reading spectacles** (last seen at the lighthouse). His column is all smudges.
3. **Mrs Marguerite Dabchick's rain bonnet** (last seen in the Greenhouse, where it is not even
   raining). The weather report mentions her head.

Return all three and you are made a Friend of the Pond. With the editor, the reporter and Old Thaddeus
Stickleback (typesetter), all new to the museum. A frog, a moth, a goose and Bloop write letters.

## Kind to the pages it lands on

- One element, with everything inside a shadow root: the page cannot restyle the paper, and the paper
  cannot restyle the page. A test checks the page's own content is unchanged.
- Folded by default. **Fold it up** (or Escape) closes it and puts focus back on the doormat; **×**
  folds it away for this page; **Stop the paper** cancels delivery everywhere (the Tampermonkey menu
  has *Resume the Pond Gazette*).
- The paper slides in and the lost thing wobbles now and then, but only under
  `prefers-reduced-motion: no-preference`. Ask for reduced motion and nothing moves.
- It sends nothing anywhere. It remembers one small JSON note (what you have returned, what is in your
  pocket, whether you stopped the paper) with `GM_setValue`, or `localStorage` outside Tampermonkey,
  and checks that note before trusting it.
- The Inspector of Kindly Doorways (Gallery CXLIX) reads every edition, with and without a lost thing
  on the floor, and finds nothing to note. Exemplary.

## Tests

```sh
node --test projects/pond-gazette/        # 13: the header, the hunt, the missing Q, every edition past the Inspector
node projects/pond-gazette/dom-check.mjs  # headless chromium, muted, on copies of real museum pages
```

The DOM check delivers the paper to a copy of the front page (opens it, Escape closes it, no Q anywhere,
the page untouched, the Inspector reads the paper as the browser really built it), then to the Reading
Room (the Q is on the floor, keyboard-focusable, picked up, handed in: *Q RETURNED: PAPER QUITE QUACKERS
WITH JOY*), again with reduced motion forced on (nothing wobbles), and to a page that isn't the
museum's (nothing delivered). It skips if there is no chromium. Copies live in `work/` and are removed.

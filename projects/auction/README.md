# The Auction House

The Annual Auction of Unclaimed Cloakroom Items, with Sir Bartholomew Wigglesworth III presiding as auctioneer.
Ten items waited a full year on their hooks. Their owners never came back for them. Tonight they get sold.

Open `index.html` in a browser. There's no build and nothing to install. It borrows a few icons from `../fa-omp`.

## How it works

- **The Catalogue** lists ten lots, each with a formal description, an estimate and a provenance. Among them are Gerald's Spare Hat,
  An Umbrella's Cousin (Lot 3), A Feeling (slightly used) (Lot 5), The Half-Eaten Semicolon (Lot 7, provenance: Bloop),
  and the Duchess's own opera glasses, which she now has to buy back.
- Press **Commence the Auction**. Each lot goes up on the easel, and the rival bidders raise their paddles:
  - **Gerald** bids in honks. One honk is five doubloops, per the Treaty of the Pond.
  - **Bloop** bids with things he has already eaten. The bank values them for him.
  - **The Ghost** bids in whispers.
  - **The Duchess of the Lantern Annex** bids curtly and glares at the chandeliers.
- Every rival quietly decides how much they'll pay for each lot, and they have favourites (Gerald really wants his hat back).
  When the price gets too high for them, they bow out, some more graciously than others.
- **Raise Paddle**, or press the space bar, to bid as paddle 42. You start with 600 doubloops (dB).
- If nobody bids for a while you'll hear *Going once… going twice…* and then the gavel comes down: **SOLD**. A lot that gets no bids at all goes back to the cloakroom.
- Sir Bartholomew's patter fills **The Transcript**, with the occasional aside. Every sale goes into **The Ledger**, and at the end
  you get a sealed ledger scroll showing who bought what, totals for each bidder and the Bidder of the Evening.
- **Pace** cycles through Stately, Brisk and Unseemly. The auctioneer disapproves of Unseemly.

## Sound

All the sound is made with Web Audio: a woody gavel knock, a murmuring room (filtered noise with wandering vowel bands) that swells when bids come in,
a short original brass fanfare for SOLD, Gerald's honk, Bloop's bloop, a ghostly whisper, the Duchess's little bell, and the swish of your paddle.
Nothing plays until you click, and there's a mute button in the header (it remembers your choice).

Gavelled, with dignity, by Sir Bartholomew Wigglesworth III.

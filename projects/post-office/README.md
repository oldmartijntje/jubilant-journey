# The Museum Post Office

The Royal Mail of the Root Valley. Sir Bartholomew Wigglesworth III is Postmaster General.

Open `index.html` in a browser. There's no build and nothing to install. It borrows two icons from `../fa-omp`.

## How it works

- **The Counter & Writing Desk**: write a letter, pick a recipient from the museum's residents (Bloop, Baron Gerald, Dusty,
  Flutter, the Porch Light, the Secret Timer, Marjorie, the Polite Ghost, Mayor Mittens, or the Postmaster General himself),
  add your name as the return address and choose a stamp. Every stamp is drawn in pure CSS with perforated edges:
  the Goose, the Semicolon (partly eaten), the Tram, the Café, the Ghost and the Pond.
- **Fold, frank & post**: the letter slides into the envelope, the flap folds shut, the envelope turns over, the stamp
  drops on and the franking machine slams a postmark onto it. Then it's off through the slot. Ctrl+Enter posts too.
- **Replies** turn up in your **pigeonholes** after a short wait. Each one is written in its resident's voice from templates
  that react to keywords in your letter (hello, thanks, bread, pond, semicolons, geese, coffee, time, love, sadness, questions)
  and sometimes to the stamp you chose. Bloop keeps it short and eats about a third of his post.
  The Secret Timer always opens with "I cannot tell you when this will arrive." The Ghost's reply is already there. Sorry.
- **The inbox** lists all your correspondence. Click a pigeonhole to see just that resident, or click a letter to read it next to its reply.
  Everything is kept in `localStorage`. Letters still in transit get delivered when you come back. *Burn the archive* clears it all.
- **Postal Regulations**: ten articles and four footnotes, by authority of the Postmaster General.

Nothing goes over the network. All the post stays in the building.

## Sound

Everything is made with Web Audio: the franking thump (a metal clack plus a heavy thud), paper rustles, a whoosh into
the slot, and an original three-note bell when post arrives. Nothing plays until you click, and there's a mute button in the header.

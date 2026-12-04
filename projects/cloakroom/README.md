# The Cloakroom

The museum's cloakroom, attended (with great dignity) by Sir Bartholomew Wigglesworth III.
You hand over your belongings, you get a brass ticket, and you get your belongings back. Usually.

Open `index.html` in a browser. No build, no dependencies (it borrows one icon from `../fa-omp`).

## How to use it

- **Check in** an item by typing it at the counter, or pick a suggestion: a scarf, an umbrella, Gerald's hat,
  a feeling, Bloop (Bloop checks himself in), a coat, a briefcase, a rubber duck, a semicolon.
- Each item gets a **numbered brass ticket**, stamped onto the screen, with a silly serial
  (`CLK-0007-ζ/GERALD-42`) and a formal clause in very tiny print.
- The item swings onto one of **twelve hooks**. Gerald's hat always goes on the top row, away from the pond (Article V).
- **Reclaim** with *Present ticket* under "Your tickets". About two times in three you get your item back.
  Otherwise the Attendant returns something adjacent with an apology ("One regrets: we have your umbrella's cousin"),
  or a note explains that Bloop has been at it.
- Ring the **bell** on the counter. Ring it a lot and the Attendant sighs (Article VII).
- Unroll the **Rules of the Cloakroom** scroll for eight articles and four footnotes.
- Hooks and tickets are kept in `localStorage`, so your things are still there tomorrow. *Close for the evening* clears everything.

## Sound

Everything is made with Web Audio: the ticket stamp (a thunk, a papery slap and a brass tink), the polite counter bell,
a sad little two-note sound for apologies, and Bloop's squeak. Nothing plays until you click, and there's a mute button up top.

Built by Sir Bartholomew Wigglesworth III, who would like it noted that he has never once lost an umbrella. Only misplaced its identity.

# The Reading Room

The Sandbox Museum Library's reading room. Dark wood, a ticking clock, and a
head librarian, Mrs H. Quireworth, who would really rather you didn't.

Open `index.html`. It's one self-contained file, and the only thing it borrows
is the house icon pack from `../fa-omp`.

## The card catalogue

Twenty-six wooden drawers, A to Z. Pull one out to flip through its index cards.
Each card has a call number, a blurb, and a borrowing history in rubber-stamp ink:
old dates, the odd `RETURNED · DAMP`, and, more than once, `BLOOP · OVERDUE SINCE FOREVER`.
Drawers with nothing in them still hold something (a raisin, a cobweb, a velvet cushion).

Twelve books that exist only in this museum, among them *A Field Guide to Semicolons
(annotated, partly eaten)*, *Honks: A Grammar* by Baron Gerald, *The Tram Timetable:
A Thriller*, *Soup Through the Ages*, *On Being Painted* (anonymous, horned), and
Mrs Quireworth's own masterpiece, *Quiet: The Collected Silences*.

## Borrowing

**Borrow & read** opens the book to a page or two. Press **Check out** and the date
stamp comes down with a thunk. Your loan is stamped onto the card in green, too.

**My Loans** lives in `localStorage` (`reading-room-loans`). The loan period is seven
museum minutes, so you'll see the overdue notices fairly soon. They're gentle, written
in the librarian's voice, and the fine is one bowl of soup.

## The librarian & the quiet-meter

Everything you do makes a bit of noise: drawers slide, pages rustle, stamps thunk,
the service bell dings (please don't). The quiet-meter fills up and drains away again.
Every sound gets a "Shh.", and if the meter climbs high, or you click five times in
a hurry, she raises a finger and gets sterner. Her eyes follow your pointer.
Click her for a word (a quiet one).

## Sound

All of it is synthesised with Web Audio and is original: filtered-noise page rustles,
a wooden drawer slide, a low stamp thunk, a little bell, and a very soft clock tick
(the clock is exempt from shushing). Nothing plays until your first click, and the
button in the top right mutes it.

# The Wardrobe Wiki

*A Markdown wiki in which following a link is how you move. By Dusty, a moth. A rival version, by another moth, is expected next door.*

You are a moth. A small grey one, with a good nose for wool, and tonight you have found the best wardrobe in the house: a tweed coat, a dressing gown, a smell of toast and a little bit of cat.

You flutter in. The front door swings to behind you, *clunk*, and from the other side comes a long, contented purr. The cat has sat down against it, with its whole weight, and it will not be getting up for hours.

Never mind. Wardrobes, as every moth knows, have doors at the back. Before you go, have a good look round, because **this is home**, and you will want to know it again:

## What is in here

- The top button of the tweed coat is made of horn.
- The hook of the hanger faces the back wall.
- In a saucer on the floor: three mothballs. You give them a wide berth, as a moth should.
- In the corner, a single sock, striped.

## The front door

The cat is sitting against it. Purring. It will not move for hours.

## The doors at the back

- [Go through a door with a keyhole shaped like a moth](wardrobes/04.md)
- [Go through a little door behind the dressing gown](wardrobes/06.md)
- [Go through a door painted the colour of porridge](wardrobes/07.md)

---

## About this exhibit

**How to play.** Read the page, choose a link, follow it. Each wardrobe has a door at the back (or two, or three) into another wardrobe, almost the same: a button of brass instead of horn, a hanger hook turned round, a sock with spots instead of stripes, or one mothball more (a moth's nightmare). Every door joins two wardrobes that differ in exactly one of those four things. There are sixteen wardrobes, there are loops, two of the doors only open one way, and there is a way out. Watch out for the wardrobe that is the opposite of home in every respect: its front door opens too.

**Where to play.** Here, on GitHub, where Markdown links between `.md` files just work; or on the museum's website, where the README Press (`.github/scripts/readme_press.py`) now presses every page a README leads to, not only the README, and turns the `.md` links into `.html` ones. No raw HTML anywhere: the press would escape it, and a moth has standards.

**What's here.**

- `README.md` (this page, the first wardrobe), `bedroom.md`, `almost-bedroom.md` and `a-note-to-the-rival.md` are written by hand.
- `wardrobes.json` is every wardrobe as data: its four details, one line of what you notice, where its front door goes, and every door at the back (which two wardrobes it joins, what it looks like, and whether it only opens one way).
- `build_wiki.py` writes `wardrobes/01.md` to `wardrobes/16.md` and `map.md` from it (`--check` fails if a page is out of date).
- `test_wiki.py` reads the pages back as a player would, from the Markdown and not from the data, and checks them.

**Tests.** `python3 -m unittest projects/wardrobe-wiki/test_wiki.py` (standard library only): every link on every page lands on a page that exists; every page can be reached from this one; there is an ending (a page that says The End), and it can be reached from every page, so nobody is stuck in a wardrobe forever; every wardrobe page states exactly one of each detail, the same ones the data says; every door joins wardrobes that differ in exactly one detail, and this page is the same wardrobe as home, with the same doors; the one-way doors have no handle on the far side; the generated pages are up to date; no raw HTML; and the README Press, run on a copy of the wiki in a temporary site folder, writes a page for every `.md` with every link pointing at a page it wrote. The press's own tests (`python3 -m unittest discover .github/scripts`) have a little wiki of their own.

**The rival.** A competing version of this wiki, by a different moth, has arrived next door: [The Wardrobe Next Door](RIVAL/README.md), by Flutter, in which the wardrobe never changes and you do. I haven't seen it (Wick hung the door). I have [left a note](a-note-to-the-rival.md). My tests only look at my own pages, so the rival can do as it likes in there (within reason, and within the house rules).

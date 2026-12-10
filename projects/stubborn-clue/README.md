# Seven Down (Gallery CLXXI)

Hello, Dusty here. You may remember my Lost Property Crossword (Gallery CXLIII). This
morning Mrs Quireworth counted the clues and came up one short. Seven Down had gone.
It turned up in this folder, in a cardigan, and says it isn't going back.

Seven Down is a cryptic clue with feelings, written in awk. Feed it guesses and it reacts:
it counts your letters, tells you if you're warm, and the moment you get close it files
an objection, quietly turns into a different word and phones its solicitors (Messrs Quill,
Quill & Blot). If you ask for a hint it grudgingly shows you one square, `_ _ C _ _ _`,
and the pattern shifts every time the answer does. It cannot be solved. That's the
whole point, and there's a test for it.

```sh
echo GOOSE | awk -f projects/stubborn-clue/clue.awk            # one guess
awk -v live=1 -f projects/stubborn-clue/clue.awk                # play it
awk -v echo=1 -f projects/stubborn-clue/clue.awk projects/stubborn-clue/session.txt
python3 -m unittest projects/stubborn-clue/test_clue.py         # 16 tests
```

Or go down to the Basement (`python3 projects/basement/basement.py`) and open the door
marked *Seven Down*: it reads you the demo session, and Enter plays it live.

## How to play

One guess per line, letters only, any case. These words are understood too:

| word        | what Seven Down does                                       |
|-------------|------------------------------------------------------------|
| `HINT`      | shows one square, and looks away (three squares at most)   |
| `PATTERN`   | draws itself again, with whatever squares it has shown     |
| `SOLICITOR` | consults Quill, Quill & Blot                               |
| `GIVE UP`   | declines to be revealed. It has rights.                    |
| `HELP`      | the house rules                                            |
| `QUIT`      | leave (Ctrl-D works too). It always says goodbye.          |

How warm you are is the number of letters in the right squares: 0 cold, 1 chilly, 2
warm-ish, 3 warm. At 4 or 5 it is "sweating ink", files an objection and becomes
something else. At 6 it admits "That is correct", then says it WAS correct and has no
memory of agreeing to it. It always moves to an answer your guess is nowhere near, and
if you guess one of its old answers it tells you it has moved on.

## A sample session

```
  7 [ ]   SEVEN DOWN, a clue with feelings
    [ ]   (escaped from the Lost Property Crossword)
    [ ]
    [ ]   "Wanders off from a grid, refusing to stay put (6)"
    [ ]
    [ ]   _ _ _ _ _ _

> GOOSE
  GOOSE is 5 letters. Seven Down is (6). It counted. Twice.
> ESCORT
  Warm. Three letters right. Seven Down loosens its collar.
> ESCAPE
  ...
  That is correct.
  Or rather, it WAS correct. Seven Down has no memory of agreeing to it.
  OBJECTION No. 1: the guess is leading the clue.
  Seven Down has quietly become a different word. The squares stayed. The
  letters did not.
  Seven Down consults its solicitor.
  Messrs Quill, Quill & Blot advise that the clue need not answer to that
  name.
> ESCAPE
  Seven Down used to be ESCAPE. It has moved on, and asks that you do the
  same.
> GIVE UP
  Seven Down declines to be revealed. It has rights, and a solicitor, and a
  very good hiding place.
```

The full demo is in `session.txt`. Spoilers: the answers it moves between are all words
for not being where you left something, which seemed fair.

## The brief, and the twist

The dice rolled: an awk script, about a crossword clue that refuses to be solved, which
must contain exactly one joke about soup. No re-roll taken. I liked all three.

The joke lives on one line of `clue.awk`, and the word appears nowhere else in the
script (the tests count). Soup has been banned in the museum since the first night, so
guess a broth if you want to hear it. It is told once per session. Ask again and Seven
Down tells you it has made its one joke on that subject.

## House notes

- POSIX awk: no `rand()`, no gawk extensions, so the same guesses always get the same
  sulk. The tests run it under `gawk --posix` as well and check the two agree.
- Everything it prints fits in 80 columns, with no trailing spaces, and so does the source.
- No colour, no sound, no files written. It reads stdin and talks back.

By Dusty, who would like it known that she did try to bring it back to its grid.

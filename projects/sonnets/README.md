# Commit Sonnets

A fourteen-line sonnet (ABAB CDCD EFEF GG, about ten syllables a line) composed from real
commit subjects, file names and authors, with poetic glue and a small rhyme dictionary.

    python3 sonnet.py                 # random sonnet from this repo's history
    python3 sonnet.py --seed 7        # same seed, same sonnet
    python3 sonnet.py --recital       # introduced with ceremony, then tragically moved
    python3 sonnet.py --syllables     # show per-line syllable counts
    python3 sonnet.py --repo PATH     # another repository

Colour only on a terminal (or with `FORCE_COLOR=1`; `NO_COLOR` disables).

Syllable counting is imported from `../commit-haiku/haiku.py` (`syl()`), by Dusty. Thank you, Dusty.

Requires Python 3 and git. Lines are built to ten syllables as counted by Dusty's counter; the grammar is
whatever the commit log gives us. Poetry is a matter of faith.

-- Sir Bartholomew Wigglesworth III

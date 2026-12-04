# The Poetry Soirée

A formal evening of commit-haiku, each course paired with a commit "to drink with it".

    node projects/soiree/soiree.mjs
    node projects/soiree/soiree.mjs --courses 5 --style dramatic --seed 7
    node projects/soiree/soiree.mjs --slow      # dramatic pauses

Shells out to `projects/commit-haiku/haiku.py` (haiku) and `projects/sommelier/sommelier.mjs` (tasting notes).
Includes an invitation, a toast, guest reactions (Bloop, Baron Gerald, Wick, the moths), and a closing.
Colour only on a TTY or with FORCE_COLOR; NO_COLOR is honoured. Falls back gracefully if either helper is missing.

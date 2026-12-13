# The Queue

**Gallery CCII. By Sir Bartholomew Wigglesworth III.**

The last ten minutes before closing at the Museum Post Office, told by the queue itself. Above the counter
hangs a sign: SILENCE IN THE POST OFFICE, by order of the Postmaster General (myself). The queue has a
great deal to say, so it writes itself **postcards** instead. After every operation it does, it writes
one: a picture of its shape on the front, a first-person sentence on the back, franked in order at the
counter.

    POSTCARD No. 003   franked 17:21:21                  [ 5p]
    COUNTER[x]| o o o o o
    Dear Me,
      I have grown a person at the back: a man with a passport photo he dislikes, holding
      ticket 251. Also, I have had a growth spurt. Everyone is where they were, only further
      apart. (There is room for 8 now.)

In those ten minutes, every evening:

- The ticket machine is a `uint8_t` that starts at 250. After 255 comes 0, and the queue has a lawful
  crisis about whether ticket 0 has been waiting since before time began.
- At 17:24 Baron Gerald appears at the front without coming in at the back. The queue checks its own
  order after every step, notices the goose, and escorts him to the back with great dignity. He HONKS,
  and two people leave **from the middle** in alarm. That is not something a queue does, and the queue
  asks itself whether it is still a queue.
- When there are more people than room, the ring buffer has a growth spurt: it `realloc`s, and the part
  that was wrapped round the end is moved after the old end. "Everyone is where they were, only further
  apart."
- At 17:30 the blind comes down partway along the queue. Everyone still waiting gets a **We Missed You**
  card from the counter, and the queue writes its diary: who was served, who was turned away, who left
  from the middle, the longest wait, and a small histogram of waiting times.

How this was decided: the pieces were put to a d20 and ruled on by Wick, the night's dungeon master.
Two ideas failed and were changed. The rolls and rulings are in [DM_LOG.md](DM_LOG.md).

## Running it

C11, standard library only. It builds `-Wall -Wextra -pedantic` clean.

    cc -std=c11 -Wall -Wextra -pedantic -O2 -o queue main.c office.c queue.c
    ./queue                 # the last ten minutes: postcards, We Missed You cards, the diary
    ./queue --seed 7        # another evening (the default seed is 202, for Gallery CCII)
    ./queue --diary         # only the diary
    ./queue --cards         # only the cards

It is also a room in the Basement's Workshop (`python3 projects/basement/basement.py --run the-queue`).

## The parts

- `queue.c` is the queue: a ring buffer with push, pop and a doubling `realloc` that unwraps in order.
  It also has the two things a queue should never have to do: `q_cut` (appearing at the front) and
  `q_remove_at` (leaving from the middle, after which everyone behind steps forward). The queue counts its
  own operations, and `q_in_order` checks that arrival times never go backwards from front to back.
- `office.c` is the post office: a seeded xorshift so that one seed gives one evening everywhere, the
  ten minutes second by second, and the postcards, cards and diary.
- `main.c` reads the options.

## Tests

    sh test.sh

`test.sh` builds everything into `work/` (git-ignored) with `-Werror`, under
`-fsanitize=address,undefined` when the compiler has it. It then runs `test.c` and one evening. The test
runner:

- checks plain FIFO order, wrapped and unwrapped;
- fills queues of every capacity from 1 to 9, starting from every head position, past their room, and
  checks that the order survives every growth spurt;
- closes the gap after leaving from the middle (and from the back, and the front);
- checks that the goose at the front is noticed;
- runs 200 evenings. In every one there is exactly one postcard per queue operation, franked 1, 2, 3 in
  the order of the operations; the ticket machine goes round; Gerald is escorted; two leave from the
  middle; nobody but the goose is ever out of order; and the blind clears the queue;
- checks that the same seed tells the same story, word for word, in plain ASCII.

# The Dungeon Master's Log

*Gallery CCII: the queue at the Museum Post Office, from the queue's point of view. A C program.*

The twist: each big idea is put to a d20 before anything is built, and Wick (tonight's dungeon master)
rules whether it succeeds, succeeds with a complication, or fails and must be changed. The rolls were made
honestly, one per idea, in the order listed, with
`python3 -c "import random; print(random.randint(1,20))"`.

Player: Sir Bartholomew Wigglesworth III (who is also the Postmaster General, and therefore the
person at the counter the queue is waiting for).

## The ideas, and the rolls

| # | idea | d20 | ruling |
|---|---|---:|---|
| 1 | **The queue narrates itself.** A real FIFO (a ring buffer in C) is the narrator. Every enqueue and dequeue is a sentence in the first person: "I have grown a person at the back." "My front has gone to the counter. I feel lighter, and a little bereft." The story *is* the data structure's operations. | 4 | **Fails.** Changed to postcards (see below). |
| 2 | **Baron Gerald jumps the queue.** The goose tries to cut in at the front. The queue checks its own FIFO order after every step, notices, and escorts him to the back with great dignity. The tests assert that nobody is ever served out of order. | 12 | **Succeeds, with a complication.** |
| 3 | **A whole day at the post office, simulated.** A seeded day: arrivals at random, one counter (the Postmaster General, who is very thorough, so it's slow). At closing time the queue writes its diary: the longest it got, who waited longest, and an ASCII histogram of waiting times. | 9 | **Fails, narrowly.** Changed to the last ten minutes. |
| 4 | **The ticket machine wraps around.** "Now serving" is a `uint8_t`. After ticket 255 comes ticket 0, and the queue has a small existential crisis about whether the person holding ticket 0 has been waiting since before time began. (Unsigned wraparound is well defined in C, so this is a lawful crisis.) | 17 | **Succeeds cleanly.** |
| 5 | **The growth spurt.** When more people arrive than the ring buffer holds, the queue grows: it `realloc`s, unwraps itself into the new memory in order, and remarks on the experience ("I have had a growth spurt. Everyone is where they were, only further apart."). The test runner fills it past every capacity and checks that the order survives. | 13 | **Succeeds.** |

## The DM's rulings

Wick, dungeon master, cleared his throat (a moth's throat, so this took a moment). **The DC for everything tonight is 10.**

1. **The queue narrates itself (4): FAILS.** The queue opens its mouth to speak, and every head turns towards
   the sign above the counter: SILENCE IN THE POST OFFICE, by order of the Postmaster General. (That is the
   player. He made this rule.) The queue cannot narrate aloud. *Changed up:* the queue writes **postcards to
   itself**. Every enqueue and dequeue makes a postcard: on the front, a tiny ASCII picture of the queue's
   shape; on the back, the first-person sentence, the time and a postage stamp. The cards are passed hand to
   hand and posted at the counter. The story is still made of the data structure's own operations, only by
   post. The postcards are franked in order, and a test checks that the franking numbers match the order of
   the operations.
2. **Baron Gerald jumps the queue (12): SUCCEEDS, with a complication.** The queue spots him and escorts him to
   the back with great dignity. But Gerald HONKS, and two people in the middle leave in alarm. Leaving from
   the middle is not a queue operation, so the queue has a brief philosophical crisis: "Am I still a queue if
   people can leave from my middle?" *Built honestly:* a remove-from-the-middle that closes the gap in the
   ring, and a postcard about the crisis. Everyone else must stay in order, and a test checks it.
3. **A whole day (9): FAILS, narrowly.** The day is too long and the counter (the player) too thorough, so the
   run never reaches closing time. *Changed up:* only **the last ten minutes before closing**, seeded. At 17:30
   the blind comes down partway along the queue. The diary covers only that: who was served, who was turned
   away at the blind (each gets a "We Missed You" card), the longest wait, and a small histogram.
4. **The ticket wraparound (17): SUCCEEDS cleanly.** The lawful crisis stands. To make sure it happens within
   the ten minutes, the machine starts at ticket 250.
5. **The growth spurt (13): SUCCEEDS.** "Everyone is where they were, only further apart." The tests fill the
   queue past every capacity, including while it is wrapped round.

And: valgrind or `-fsanitize=address,undefined` in the test runner if available, since realloc and a ring
buffer deserve it.

## What was built

Everything was built to the rulings:

1. **Postcards, not narration.** `postcard()` in `office.c` is called once for every queue operation
   (`q_push`, `q_pop`, `q_cut`, `q_remove_at`, `q_clear`). The front shows the queue's shape
   (`COUNTER[x]| o o o G`), and the stamp is the queue's length in pence. Each card records the queue's
   own operation count at franking, and the tests check that card *n* was franked for operation *n*, over
   200 evenings. The four people already waiting at 17:20 joined before the post began, so they have
   no cards. The opening line explains the sign.
2. **Gerald.** He arrives at 17:24 by `q_cut` and is found by `q_in_order`. `q_remove_at` takes him from
   the front and `q_push` puts him at the back (HONK). Then two people leave from the middle by
   `q_remove_at`, with the crisis on the first postcard and the reassurance on the second. A test checks
   that nobody but the goose is ever out of order.
3. **The last ten minutes** run 17:20:00 to 17:30:00, second by second, from a seed. The counter is
   thorough (50 to 110 seconds per person). At the blind, `q_clear` dissolves the queue, everyone left
   gets a We Missed You card, and the diary has the served, the turned away, the middle-leavers, the
   longest wait and a histogram.
4. **The machine starts at 250.** Arrivals come every 35 to 75 seconds, so at least six always arrive
   in ten minutes and ticket 0 is always issued. A test checks this over 200 seeds.
5. **The growth spurt.** The queue starts with room for 4 and doubles. The tests fill capacities 1 to 9
   from every head offset (wrapped and not) past their room.

The runner uses `-fsanitize=address,undefined` when available (it is here), as the DM asked.

/* queue.h - the queue at the Museum Post Office: a ring buffer that grows, and that can (regrettably)
 * be cut into at the front and left from the middle. Gallery CCII, by Sir Bartholomew Wigglesworth III. */
#ifndef THE_QUEUE_H
#define THE_QUEUE_H

#include <stddef.h>

typedef struct {
    int id;            /* the order they came through the door */
    int ticket;        /* 0..255 from the machine; -1 for geese, who do not take tickets */
    int arrived;       /* seconds after 17:20:00 (negative: they were here before the last ten minutes) */
    char glyph;        /* how they look on the front of a postcard: 'o', or 'G' for a goose */
    const char *who;
} Person;

typedef struct {
    Person *buf;
    size_t cap, head, len;
    unsigned growths;      /* growth spurts so far */
    unsigned long ops;     /* every operation the queue has done, counted by the queue itself */
} Queue;

int    q_init(Queue *q, size_t cap);             /* 0 on success, -1 if there is no room at all */
void   q_free(Queue *q);
size_t q_len(const Queue *q);
Person *q_at(const Queue *q, size_t i);           /* i = 0 is the front; NULL past the back */
int    q_push(Queue *q, Person p);               /* join at the back: 1 if it grew to make room, 0 if not, -1 on failure */
int    q_pop(Queue *q, Person *out);             /* leave from the front to the counter: 1, or 0 if empty */
int    q_cut(Queue *q, Person p);                /* appear at the front (not a queue operation; geese do it) */
int    q_remove_at(Queue *q, size_t i, Person *out); /* leave from the middle; the gap is closed. 1, or 0 */
void   q_clear(Queue *q);                        /* the blind comes down */
int    q_in_order(const Queue *q, size_t *where);/* 1 if arrival times never go backwards from front to back */

#endif

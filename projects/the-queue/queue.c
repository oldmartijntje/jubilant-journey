/* queue.c - see queue.h. C11, standard library only. */
#include "queue.h"

#include <stdlib.h>
#include <string.h>

int q_init(Queue *q, size_t cap)
{
    memset(q, 0, sizeof *q);
    if (cap == 0)
        cap = 1;
    q->buf = malloc(cap * sizeof *q->buf);
    if (!q->buf)
        return -1;
    q->cap = cap;
    return 0;
}

void q_free(Queue *q)
{
    free(q->buf);
    memset(q, 0, sizeof *q);
}

size_t q_len(const Queue *q) { return q->len; }

Person *q_at(const Queue *q, size_t i)
{
    return i < q->len ? &q->buf[(q->head + i) % q->cap] : NULL;
}

/* The growth spurt. Double the room; if the queue was wrapped round the end of the old room, the part at
 * the start of memory is moved to just after the old end, so that everyone is where they were, only
 * further apart. */
static int grow(Queue *q)
{
    size_t old = q->cap, cap = old * 2;
    Person *buf = realloc(q->buf, cap * sizeof *buf);
    if (!buf)
        return -1;
    if (q->head + q->len > old) {
        size_t wrapped = q->head + q->len - old;   /* people sitting at buf[0 .. wrapped) */
        memcpy(buf + old, buf, wrapped * sizeof *buf);
    }
    q->buf = buf;
    q->cap = cap;
    q->growths++;
    return 1;
}

int q_push(Queue *q, Person p)
{
    int grew = 0;
    if (q->len == q->cap && (grew = grow(q)) < 0)
        return -1;
    q->buf[(q->head + q->len) % q->cap] = p;
    q->len++;
    q->ops++;
    return grew;
}

int q_pop(Queue *q, Person *out)
{
    if (q->len == 0)
        return 0;
    if (out)
        *out = q->buf[q->head];
    q->head = (q->head + 1) % q->cap;
    q->len--;
    q->ops++;
    return 1;
}

int q_cut(Queue *q, Person p)
{
    int grew = 0;
    if (q->len == q->cap && (grew = grow(q)) < 0)
        return -1;
    q->head = (q->head + q->cap - 1) % q->cap;
    q->buf[q->head] = p;
    q->len++;
    q->ops++;
    return grew;
}

int q_remove_at(Queue *q, size_t i, Person *out)
{
    if (i >= q->len)
        return 0;
    if (out)
        *out = *q_at(q, i);
    for (size_t j = i; j + 1 < q->len; j++)          /* everyone behind steps forward one place */
        *q_at(q, j) = *q_at(q, j + 1);
    q->len--;
    q->ops++;
    return 1;
}

void q_clear(Queue *q)
{
    q->len = 0;
    q->head = 0;
    q->ops++;
}

int q_in_order(const Queue *q, size_t *where)
{
    for (size_t i = 1; i < q->len; i++) {
        if (q_at(q, i)->arrived < q_at(q, i - 1)->arrived) {
            if (where)
                *where = i;
            return 0;
        }
    }
    return 1;
}

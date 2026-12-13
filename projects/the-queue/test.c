/* test.c - the test runner for the queue. Built by test.sh, with the sanitizers when the compiler has them. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "office.h"
#include "queue.h"

static int failures, checks;
#define CHECK(cond) do { checks++; if (!(cond)) { failures++; \
    fprintf(stderr, "  FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); } } while (0)

static Person person(int id) { Person p = { id, id & 255, id, 'o', "someone" }; return p; }

/* Everybody in the queue, front to back, must be in arrival order with no one missing. */
static int ids_are(const Queue *q, const int *want, size_t n)
{
    if (q_len(q) != n)
        return 0;
    for (size_t i = 0; i < n; i++)
        if (q_at(q, i)->id != want[i])
            return 0;
    return 1;
}

static void test_fifo(void)
{
    Queue q;
    Person p;
    CHECK(q_init(&q, 4) == 0);
    CHECK(q_pop(&q, &p) == 0);                         /* nobody to send to the counter */
    for (int i = 1; i <= 3; i++)
        CHECK(q_push(&q, person(i)) == 0);
    CHECK(q_pop(&q, &p) == 1 && p.id == 1);
    CHECK(q_pop(&q, &p) == 1 && p.id == 2);
    CHECK(q_push(&q, person(4)) == 0 && q_push(&q, person(5)) == 0 && q_push(&q, person(6)) == 0);
    CHECK(q.head + q.len > q.cap);                     /* it is wrapped round the end of its room */
    int want[] = { 3, 4, 5, 6 };
    CHECK(ids_are(&q, want, 4));
    CHECK(q_in_order(&q, NULL));
    CHECK(q_at(&q, 4) == NULL);
    q_free(&q);
}

/* Ruling 5: fill past every capacity, wrapped and unwrapped, and the order must survive. */
static void test_growth_spurts(void)
{
    for (size_t cap = 1; cap <= 9; cap++) {
        for (size_t offset = 0; offset < cap; offset++) {
            Queue q;
            Person p;
            CHECK(q_init(&q, cap) == 0);
            int next_in = 1, next_out = 1;
            for (size_t i = 0; i < offset; i++) {          /* walk the head round so the ring is wrapped */
                q_push(&q, person(next_in++));
                q_pop(&q, &p);
                next_out++;
            }
            unsigned spurts = 0;
            for (int i = 0; i < 40; i++) {
                int r = q_push(&q, person(next_in++));
                CHECK(r >= 0);
                spurts += (unsigned)r;
                if (i % 3 == 2) {                          /* now and then someone is served */
                    CHECK(q_pop(&q, &p) == 1 && p.id == next_out++);
                }
            }
            CHECK(spurts == q.growths && q.growths > 0);
            CHECK(q_in_order(&q, NULL));
            while (q_pop(&q, &p))
                CHECK(p.id == next_out++);
            CHECK(next_out == next_in);
            q_free(&q);
        }
    }
}

/* Ruling 2: leaving from the middle closes the gap and keeps everyone else in order. */
static void test_leaving_from_the_middle(void)
{
    Queue q;
    Person p;
    CHECK(q_init(&q, 4) == 0);
    q_push(&q, person(1)); q_push(&q, person(2)); q_pop(&q, &p); q_pop(&q, &p);   /* wrap it */
    for (int i = 3; i <= 9; i++)
        q_push(&q, person(i));
    CHECK(q_remove_at(&q, 3, &p) == 1 && p.id == 6);
    CHECK(q_remove_at(&q, 2, &p) == 1 && p.id == 5);
    CHECK(q_remove_at(&q, 99, &p) == 0);
    int want[] = { 3, 4, 7, 8, 9 };
    CHECK(ids_are(&q, want, 5));
    CHECK(q_in_order(&q, NULL));
    CHECK(q_remove_at(&q, 4, &p) == 1 && p.id == 9);   /* the back, too */
    CHECK(q_remove_at(&q, 0, &p) == 1 && p.id == 3);   /* and the front */
    int left[] = { 4, 7, 8 };
    CHECK(ids_are(&q, left, 3));
    q_free(&q);
}

/* Ruling 2: the goose at the front is out of order, and the queue can tell. */
static void test_the_goose_is_noticed(void)
{
    Queue q;
    size_t where = 99;
    CHECK(q_init(&q, 2) == 0);
    q_push(&q, person(1)); q_push(&q, person(2));
    Person g = { 50, -1, 50, 'G', "a goose" };
    CHECK(q_cut(&q, g) == 1);                            /* he even made it grow */
    CHECK(q_at(&q, 0)->glyph == 'G');
    CHECK(!q_in_order(&q, &where) && where == 1);
    q_free(&q);
}

/* Ruling 1, 3 and 4, over many evenings. */
static void test_the_last_ten_minutes(void)
{
    FILE *sink = tmpfile();
    CHECK(sink != NULL);
    if (!sink)
        return;
    for (unsigned seed = 1; seed <= 200; seed++) {
        Office o;
        CHECK(office_day(&o, seed, sink, SHOW_ALL) == 0);
        int franked_in_order = o.ncards <= MAX_CARDS;
        for (int i = 0; i < o.ncards && i < MAX_CARDS; i++)
            if (o.cards[i].frank != i + 1 || o.cards[i].op != (unsigned long)(i + 1) || o.cards[i].t > TEN_MINUTES
                || (i && o.cards[i].t < o.cards[i - 1].t))
                franked_in_order = 0;
        CHECK(franked_in_order);                       /* one postcard per operation, franked in order */
        CHECK((unsigned long)o.ncards == o.q.ops - o.ops_at_start);
        CHECK(o.wrapped);                              /* the machine always goes round in ten minutes */
        CHECK(o.always_in_order);                      /* only the goose ever broke the order */
        CHECK(o.escorted);
        CHECK(o.nleft == 2);
        CHECK(q_len(&o.q) == 0);                       /* the blind came down */
        CHECK(o.nserved > 0 && o.nserved < MAX_PEOPLE && o.naway < MAX_PEOPLE);
        office_close(&o);
    }
    fclose(sink);
}

/* A postcard's words, unfolded: the inside of every "| ... |" line, joined by single spaces. */
static char *unfold(const char *text)
{
    char *out = calloc(strlen(text) + 1, 1), *o = out;
    if (!out)
        return NULL;
    for (const char *line = text; *line; ) {
        const char *end = strchr(line, '\n');
        size_t n = end ? (size_t)(end - line) : strlen(line);
        const char *s = line, *e = line + n;
        if (n >= 4 && s[0] == '|' && e[-1] == '|') { s += 2; e -= 2; }
        while (s < e && *s == ' ') s++;
        while (e > s && e[-1] == ' ') e--;
        if (e > s) {
            if (o > out) *o++ = ' ';
            memcpy(o, s, (size_t)(e - s));
            o += e - s;
        }
        line += n + (end != NULL);
    }
    *o = '\0';
    return out;
}

/* The same seed tells the same story; and the story has what the rulings asked for. */
static void test_the_story(void)
{
    char *a = NULL, *b = NULL;
    size_t na = 0, nb = 0;
    for (int run = 0; run < 2; run++) {
        FILE *f = tmpfile();
        Office o;
        CHECK(f && office_day(&o, 202, f, SHOW_ALL) == 0);
        office_close(&o);
        long n = ftell(f);
        rewind(f);
        char *buf = calloc((size_t)n + 1, 1);
        CHECK(buf && fread(buf, 1, (size_t)n, f) == (size_t)n);
        fclose(f);
        if (run == 0) { a = buf; na = (size_t)n; } else { b = buf; nb = (size_t)n; }
    }
    CHECK(na == nb && memcmp(a, b, na) == 0);
    char *words = unfold(a);
    CHECK(words != NULL);
    if (!words)
        return;
    CHECK(strstr(a, "SILENCE IN THE POST OFFICE") != NULL);
    CHECK(strstr(a, "POSTCARD No. 001") != NULL);
    CHECK(strstr(words, "Ticket NOUGHT") != NULL);
    CHECK(strstr(words, "Am I still a queue if people can leave from my middle?") != NULL);
    CHECK(strstr(words, "only further apart") != NULL);
    CHECK(strstr(a, "WE MISSED YOU") != NULL);
    CHECK(strstr(a, "THE QUEUE'S DIARY") != NULL);
    /* the franking numbers on the page run 1, 2, 3 ... with none skipped */
    int expect = 1;
    for (const char *p = a; (p = strstr(p, "POSTCARD No. ")) != NULL; p++)
        CHECK(atoi(p + 13) == expect++);
    for (const char *p = a; *p; p++)
        CHECK((unsigned char)*p < 128);                /* plain ASCII, like a proper postcard */
    free(words);
    free(a);
    free(b);
}

int main(void)
{
    test_fifo();
    test_growth_spurts();
    test_leaving_from_the_middle();
    test_the_goose_is_noticed();
    test_the_last_ten_minutes();
    test_the_story();
    printf("%d checks, %d failed. %s\n", checks, failures,
           failures ? "The queue is out of order." : "The queue is in order.");
    return failures ? 1 : 0;
}

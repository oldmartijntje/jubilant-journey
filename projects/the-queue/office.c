/* office.c - the last ten minutes before closing, from the queue's point of view.
 *
 * SILENCE IN THE POST OFFICE (by order of the Postmaster General), so the queue cannot say anything
 * aloud. Instead, after every operation it does, it writes itself a postcard: a picture of its shape on
 * the front, a sentence on the back, franked in order at the counter. C11, standard library only. */
#include "office.h"

#include <stdlib.h>
#include <string.h>

#define CARD_W 58   /* the inside of a postcard, in characters */

static const char *const DECK[] = {
    "Mrs Hobb, with a parcel shaped like a trombone",
    "a man posting a single sock",
    "Dusty, returning a library book by post",
    "a child with forty postcards, all to Grandma",
    "a woman with a hatbox that ticks",
    "Flutter, who came for the lamp in the window",
    "a gentleman sending himself a birthday card",
    "a nervous person with a parcel marked FRAGILE (EGGS)",
    "Mayor Mittens' private secretary",
    "a man who only wants one stamp",
    "a lady paying the gas bill in pennies",
    "the Polite Ghost, who keeps letting people go first",
    "a farmer posting a scarecrow's hat",
    "a bride-to-be with three hundred invitations",
    "someone who has forgotten why they came",
    "Bloop's lawyer, with an envelope full of crumbs",
    "a pigeon fancier, returning a pigeon",
    "a student posting a thesis, very slowly",
    "a lighthouse keeper with a parcel of fog",
    "Marjorie, who just likes queues",
    "a man with a passport photo he dislikes",
    "a knitting circle, which counts as one",
    "a courier from the Royal Mint, in a hurry",
    "a tortoise, posting a postcard sent last spring",
};
#define DECK_N (sizeof DECK / sizeof DECK[0])

static const Person GERALD = { 0, -1, GERALD_AT, 'G', "Baron Gerald (a goose)" };

/* ---------------------------------------------------------------- the dice of the post office */

static uint32_t roll(Office *o)
{
    uint32_t x = o->rng;          /* xorshift32: the same seed gives the same ten minutes everywhere */
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    return o->rng = x;
}

static int between(Office *o, int lo, int hi)
{
    return lo + (int)(roll(o) % (uint32_t)(hi - lo + 1));
}

/* ---------------------------------------------------------------- writing postcards */

static void clock_of(int t, char *buf, size_t n)
{
    int s = OPENS_AT + t;
    snprintf(buf, n, "%02d:%02d:%02d", s / 3600, s / 60 % 60, s % 60);
}

static void ticket_of(const Person *p, char *buf, size_t n)
{
    if (p->ticket < 0)
        snprintf(buf, n, "no ticket");
    else
        snprintf(buf, n, "ticket %d", p->ticket);
}

static void edge(FILE *f) { fprintf(f, "+"); for (int i = 0; i < CARD_W + 2; i++) fputc('-', f); fprintf(f, "+\n"); }
static void row(FILE *f, const char *s) { fprintf(f, "| %-*.*s |\n", CARD_W, CARD_W, s); }

/* Words, wrapped to the width of a postcard. */
static void wrapped(FILE *f, const char *text, const char *indent)
{
    char line[CARD_W + 1];
    size_t ind = strlen(indent), len = 0;
    const char *p = text;
    strcpy(line, "");
    while (*p) {
        while (*p == ' ')
            p++;
        size_t w = strcspn(p, " ");
        if (w == 0)
            break;
        if (len && len + 1 + w > CARD_W) {
            row(f, line);
            len = 0;
        }
        if (len == 0) {
            memcpy(line, indent, ind);
            len = ind;
        } else {
            line[len++] = ' ';
        }
        if (w > CARD_W - len)
            w = CARD_W - len;
        memcpy(line + len, p, w);
        len += w;
        line[len] = '\0';
        p += w;
    }
    if (len)
        row(f, line);
}

/* The front of a postcard: the queue's shape, front at the counter. */
static void shape(const Office *o, int serving, char *buf, size_t n)
{
    size_t len = q_len(&o->q), shown = len < 22 ? len : 22, at;
    at = (size_t)snprintf(buf, n, "COUNTER[%c]|", serving ? 'x' : ' ');
    for (size_t i = 0; i < shown && at + 3 < n; i++)
        at += (size_t)snprintf(buf + at, n - at, " %c", q_at(&o->q, i)->glyph);
    if (len > shown && at < n)
        snprintf(buf + at, n - at, " +%zu", len - shown);
}

/* One postcard, for one operation. The franking number is the card's place in the post. */
static void postcard(Office *o, int t, int serving, const char *words)
{
    if (o->ncards < MAX_CARDS) {
        Card *c = &o->cards[o->ncards];
        c->frank = o->ncards + 1;
        c->op = o->q.ops - o->ops_at_start;
        c->t = t;
    }
    o->ncards++;
    if (!(o->flags & SHOW_CARDS))
        return;
    FILE *f = o->out;
    char top[CARD_W + 1], when[16], front[96], sign[CARD_W + 1];
    clock_of(t, when, sizeof when);
    snprintf(top, sizeof top, "POSTCARD No. %03d   franked %s", o->ncards, when);
    snprintf(sign, sizeof sign, "Yours, in order, The Queue (%zu long)", q_len(&o->q));
    shape(o, serving, front, sizeof front);
    edge(f);
    fprintf(f, "| %-*s[%2zup] |\n", CARD_W - 5, top, q_len(&o->q) % 100);
    row(f, front);
    row(f, "- - - - - - - - - - - - - - - - - - - - - - - - - - - - -");
    wrapped(f, "Dear Me,", "");
    wrapped(f, words, "  ");
    wrapped(f, sign, "    ");
    edge(f);
    fputc('\n', f);
}

static void we_missed_you(Office *o, const Person *p)
{
    char t[24], words[256];
    ticket_of(p, t, sizeof t);
    snprintf(words, sizeof words, "Dear %s (%s): you called at the Museum Post Office while the blind was "
             "coming down. Please call again tomorrow from nine. %s", p->who, t,
             p->ticket < 0 ? "(Geese are welcome. They are not.)" : "Your place in the queue was much admired.");
    FILE *f = o->out;
    edge(f);
    row(f, "WE MISSED YOU                       [card from the counter]");
    wrapped(f, words, "");
    wrapped(f, "-- the Postmaster General", "                              ");
    edge(f);
    fputc('\n', f);
}

/* ---------------------------------------------------------------- the ten minutes */

static void check_order(Office *o)
{
    if (!q_in_order(&o->q, NULL))
        o->always_in_order = 0;
}

static int arrive(Office *o, int t, Person p, int serving)
{
    char tk[24], words[512];
    int grew = q_push(&o->q, p);
    if (grew < 0)
        return -1;
    ticket_of(&p, tk, sizeof tk);
    int n = snprintf(words, sizeof words, "I have grown a person at the back: %s, holding %s.", p.who, tk);
    if (p.ticket == 0) {
        o->wrapped = 1;
        n += snprintf(words + n, sizeof words - (size_t)n, " Ticket 0. Ticket NOUGHT. The one before was "
                      "255. Has this person been waiting since before time began? The machine says the "
                      "numbers go round. Nobody told me the numbers go round.");
    }
    if (grew)
        snprintf(words + n, sizeof words - (size_t)n, " Also, I have had a growth spurt. Everyone is where "
                 "they were, only further apart. (There is room for %zu now.)", o->q.cap);
    postcard(o, t, serving, words);
    check_order(o);
    return 0;
}

static void to_counter(Office *o, int t)
{
    Person p;
    char tk[24], words[400];
    q_pop(&o->q, &p);
    ticket_of(&p, tk, sizeof tk);
    if (p.glyph == 'G')
        snprintf(words, sizeof words, "My front has gone to the counter, and it is Baron Gerald. He would like "
                 "to post a complaint about me. The Postmaster General is reading it very thoroughly.");
    else
        snprintf(words, sizeof words, "My front has gone to the counter: %s (%s). I feel lighter, and a "
                 "little bereft.", p.who, tk);
    if (o->nserved < MAX_PEOPLE) {
        o->served[o->nserved] = p;
        o->waits[o->nserved] = t - p.arrived;
    }
    o->nserved++;
    postcard(o, t, 1, words);
    check_order(o);
}

static int goose(Office *o, int t, int serving)
{
    Person p;
    size_t where = 0;
    char words[400];
    if (q_cut(&o->q, GERALD) < 0)
        return -1;
    postcard(o, t, serving, "Something has appeared at my front without coming in at my back. It is a "
             "goose. It has no ticket. It is looking at the counter as though it owns the counter.");
    if (!q_in_order(&o->q, &where)) {
        q_remove_at(&o->q, where - 1, &p);
        o->escorted = 1;
        postcard(o, t, serving, "I have checked my order, as I do after every step, and found a goose where "
                 "a goose should not be. He has been escorted from my front with great dignity.");
        check_order(o);
        if (q_push(&o->q, p) < 0)
            return -1;
        postcard(o, t, serving, "Baron Gerald now stands at my back, where everybody starts. He has "
                 "expressed his views on this. HONK.");
        check_order(o);
    }
    /* The complication: two people in the middle leave in alarm. Not a queue operation. */
    for (int k = 0; k < 2 && q_len(&o->q) >= 3; k++) {
        q_remove_at(&o->q, (q_len(&o->q) - 1) / 2, &p);
        o->left[o->nleft++] = p;
        if (k == 0)
            snprintf(words, sizeof words, "%s has left from my middle, in alarm at the honk. Leaving from the "
                     "middle is not a thing a queue does. Am I still a queue if people can leave from my "
                     "middle?", p.who);
        else
            snprintf(words, sizeof words, "And now %s, also from the middle. I have closed the gap. Everyone "
                     "else is still in order: I have checked twice. I think I am still a queue. I think.", p.who);
        postcard(o, t, serving, words);
        check_order(o);
    }
    return 0;
}

static void diary(Office *o, int wrap_t)
{
    FILE *f = o->out;
    char when[16], tk[24];
    fprintf(f, "THE QUEUE'S DIARY, 17:30 (written on the back of the last postcard)\n\n");
    fprintf(f, "Served before the blind came down (%d):\n", o->nserved);
    int longest = -1;
    for (int i = 0; i < o->nserved && i < MAX_PEOPLE; i++) {
        ticket_of(&o->served[i], tk, sizeof tk);
        fprintf(f, "  %-10s %s, after %dm %02ds\n", tk, o->served[i].who, o->waits[i] / 60, o->waits[i] % 60);
        if (longest < 0 || o->waits[i] > o->waits[longest])
            longest = i;
    }
    fprintf(f, "\nTurned away at the blind (%d), each with a We Missed You card:\n", o->naway);
    for (int i = 0; i < o->naway && i < MAX_PEOPLE; i++) {
        ticket_of(&o->away[i], tk, sizeof tk);
        fprintf(f, "  %-10s %s\n", tk, o->away[i].who);
    }
    if (o->naway == 0)
        fprintf(f, "  nobody. Everyone was seen to. This has never happened before.\n");
    fprintf(f, "\nLeft from my middle when the goose honked (%d):\n", o->nleft);
    for (int i = 0; i < o->nleft; i++)
        fprintf(f, "  %s\n", o->left[i].who);
    fprintf(f, "\n");
    if (longest >= 0)
        fprintf(f, "Longest wait: %s, %dm %02ds, and not one word of complaint.\n",
                o->served[longest].who, o->waits[longest] / 60, o->waits[longest] % 60);
    if (o->wrapped) {
        clock_of(wrap_t, when, sizeof when);
        fprintf(f, "The ticket machine went round from 255 to 0 at %s. I am coming to terms with it.\n", when);
    }
    fprintf(f, "Growth spurts: %u (room for %zu by closing). Postcards written: %d, franked in order.\n",
            o->growths, o->q.cap, o->ncards);
    fprintf(f, "\nWaiting times, for those served (one # each):\n");
    int top = 0;
    for (int i = 0; i < o->nserved && i < MAX_PEOPLE; i++)
        if (o->waits[i] / 60 > top)
            top = o->waits[i] / 60;
    for (int m = 0; m <= top; m++) {
        fprintf(f, "  %2d-%2d min |", m, m + 1);
        for (int i = 0; i < o->nserved && i < MAX_PEOPLE; i++)
            if (o->waits[i] / 60 == m)
                fputc('#', f);
        fputc('\n', f);
    }
    fprintf(f, "\nTomorrow I shall be a different queue. I hope she is as orderly as I was.\n");
}

int office_day(Office *o, unsigned seed, FILE *out, int flags)
{
    memset(o, 0, sizeof *o);
    o->out = out;
    o->flags = flags;
    o->rng = seed ? seed : 0x5EA1u;
    o->machine = FIRST_TICKET;
    o->always_in_order = 1;
    if (q_init(&o->q, 4) < 0)
        return -1;

    const char *deck[DECK_N];
    for (size_t i = 0; i < DECK_N; i++)
        deck[i] = DECK[i];
    for (size_t i = DECK_N - 1; i > 0; i--) {          /* shuffle the town */
        size_t j = roll(o) % (i + 1);
        const char *tmp = deck[i];
        deck[i] = deck[j];
        deck[j] = tmp;
    }
    size_t next_face = 0;
    int id = 0;

    /* Already here at 17:20: four people who took tickets 246 to 249 some while ago. */
    for (int i = 0; i < 4; i++) {
        Person p = { ++id, FIRST_TICKET - 4 + i, -540 + 140 * i, 'o', deck[next_face++ % DECK_N] };
        if (q_push(&o->q, p) < 0)
            return -1;
    }
    o->ops_at_start = o->q.ops;
    if (flags & SHOW_CARDS)
        fprintf(out, "17:20. The Museum Post Office. A sign above the counter: SILENCE IN THE POST OFFICE.\n"
                "The queue, which has things to say, writes itself postcards instead.\n\n");

    int serving = 0, done_at = 0, wrap_t = -1;
    int next = between(o, 20, 50);
    for (int t = 0; t < TEN_MINUTES; t++) {
        if (serving && t >= done_at)
            serving = 0;
        if (t == next) {
            Person p = { ++id, o->machine++, t, 'o', deck[next_face++ % DECK_N] };
            if (p.ticket == 0 && wrap_t < 0)
                wrap_t = t;
            if (arrive(o, t, p, serving) < 0)
                return -1;
            next += between(o, 35, 75);
        }
        if (t == GERALD_AT && goose(o, t, serving) < 0)
            return -1;
        if (!serving && q_len(&o->q) > 0) {
            to_counter(o, t);
            serving = 1;
            done_at = t + between(o, 50, 110);     /* the Postmaster General is very thorough */
        }
    }

    /* 17:30. The blind comes down, partway along the queue. */
    for (size_t i = 0; i < q_len(&o->q) && o->naway < MAX_PEOPLE; i++)
        o->away[o->naway++] = *q_at(&o->q, i);
    q_clear(&o->q);
    postcard(o, TEN_MINUTES, serving, "17:30. The blind has come down. I am being dissolved, politely, one "
             "We Missed You card at a time. The person at the counter is being seen to, because the "
             "Postmaster General never leaves a stamp half-licked.");
    o->growths = o->q.growths;
    if (flags & SHOW_CARDS)
        for (int i = 0; i < o->naway; i++)
            we_missed_you(o, &o->away[i]);
    if (flags & SHOW_DIARY)
        diary(o, wrap_t);
    return 0;
}

void office_close(Office *o)
{
    q_free(&o->q);
}

/* office.h - the last ten minutes before closing at the Museum Post Office, told in postcards. */
#ifndef THE_OFFICE_H
#define THE_OFFICE_H

#include <stdint.h>
#include <stdio.h>
#include "queue.h"

#define OPENS_AT      (17 * 3600 + 20 * 60)   /* 17:20:00, ten minutes before closing */
#define TEN_MINUTES   600
#define GERALD_AT     240                     /* 17:24:00 */
#define FIRST_TICKET  250                     /* by order of the Dungeon Master: so the machine wraps */
#define MAX_CARDS     256
#define MAX_PEOPLE    64

enum { SHOW_CARDS = 1, SHOW_DIARY = 2, SHOW_ALL = 3 };

typedef struct { int frank; unsigned long op; int t; } Card;

typedef struct {
    Queue q;
    FILE *out;
    int flags;
    uint32_t rng;
    uint8_t machine;               /* "Now serving": the next ticket. 255 + 1 is 0. Lawfully. */
    unsigned long ops_at_start;    /* the people already here at 17:20 joined before the cards began */
    Card cards[MAX_CARDS];
    int ncards;
    Person served[MAX_PEOPLE];
    int waits[MAX_PEOPLE];
    int nserved;
    Person away[MAX_PEOPLE];
    int naway;
    Person left[4];
    int nleft;                     /* who left from the middle when the goose honked */
    int wrapped;                   /* 1 once ticket 0 was issued */
    int escorted;                  /* 1 once Baron Gerald was walked to the back */
    int always_in_order;           /* 1 if the queue was in order after every step but the goose's */
    unsigned growths;
} Office;

/* The last ten minutes, from 17:20:00 to the blind at 17:30:00. Returns 0, or -1 if memory ran out. */
int  office_day(Office *o, unsigned seed, FILE *out, int flags);
void office_close(Office *o);

#endif

/* main.c - the queue at the Museum Post Office, from the queue's point of view.
 *
 *   ./queue                 the last ten minutes before closing: postcards, We Missed You cards, the diary
 *   ./queue --seed 7        another evening
 *   ./queue --diary         only the diary
 *   ./queue --cards         only the postcards
 *
 * Gallery CCII. By Sir Bartholomew Wigglesworth III, Postmaster General. C11, standard library only. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "office.h"

#define DEFAULT_SEED 202u   /* Gallery CCII */

int main(int argc, char **argv)
{
    unsigned seed = DEFAULT_SEED;
    int flags = SHOW_ALL;
    for (int i = 1; i < argc; i++) {
        if (!strcmp(argv[i], "--seed") && i + 1 < argc) {
            char *end;
            unsigned long s = strtoul(argv[++i], &end, 10);
            if (*end || end == argv[i]) {
                fprintf(stderr, "queue: a seed is a whole number, not \"%s\".\n", argv[i]);
                return 2;
            }
            seed = (unsigned)s;
        } else if (!strcmp(argv[i], "--diary")) {
            flags = SHOW_DIARY;
        } else if (!strcmp(argv[i], "--cards")) {
            flags = SHOW_CARDS;
        } else {
            fprintf(stderr, "usage: %s [--seed N] [--diary | --cards]\n"
                    "SILENCE IN THE POST OFFICE. (Unknown option: %s)\n", argv[0], argv[i]);
            return 2;
        }
    }
    Office o;
    int rc = office_day(&o, seed, stdout, flags);
    office_close(&o);
    if (rc < 0) {
        fprintf(stderr, "queue: the post office ran out of room.\n");
        return 1;
    }
    return 0;
}

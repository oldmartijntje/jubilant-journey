/* census.h - Bloop's Semicolon Census: shared types.
 *
 * Bloop the gremlin eats semicolons (never kale). This program counts them
 * so Bloop can plan its meals. Written by Flutter, a moth, between bonks.
 */
#ifndef CENSUS_H
#define CENSUS_H

#include <stddef.h>

#define EXT_MAX 16          /* ".javascript" fits; longer ones become "(long)" */
#define HOT_TEXT_MAX 512    /* bytes of the hungriest line we keep */
#define BINARY_SNIFF 4096   /* a NUL in the first 4 KB means "binary" */
#define BLOOP_DAILY_RATE 144 /* one gross of semicolons a day. Bloop is a creature of habit. */

typedef struct {
    char *path;            /* relative to the scan root */
    char ext[EXT_MAX];     /* ".js", ".py", "(none)", ... (lowercase) */
    long semis;            /* every ';' in the file */
    long quoted;           /* ...of which inside "..." / '...' / `...` (best effort) */
    long lines;
} FileStat;

typedef struct {
    char *path;            /* NULL until a line with at least one ';' is found */
    long lineno;
    long semis;
    char text[HOT_TEXT_MAX]; /* leading whitespace stripped, may be cut short */
    int cut;               /* 1 if text was longer than we kept */
} HotLine;

typedef struct {
    FileStat *files;
    size_t nfiles, cap;
    long binary_skipped;   /* NUL in the first 4 KB */
    long unreadable;       /* could not open/read/stat, or absurdly large */
    long dirs_skipped;     /* .git, node_modules, target */
    HotLine hot;
} Census;

typedef struct {
    const char *path;      /* NULL: find the repo root from the cwd */
    int top;               /* how many dense files to list */
    int min_lines;         /* density ranking ignores files shorter than this */
    int json;
    int colour;
    int feed;
    int tty;
} Options;

/* scan.c */
int  census_scan(Census *c, const char *root);
void census_free(Census *c);
void ext_of(const char *name, char out[EXT_MAX]);
long count_buffer(const char *buf, size_t len, const char *ext,
                  long *quoted, long *lines,
                  long *best_semis, long *best_lineno, size_t *best_off, size_t *best_len);
int  find_repo_root(char *out, size_t outsz);

/* report.c */
void report_text(const Census *c, const Options *o, const char *root);
void report_json(const Census *c, const Options *o, const char *root);
void bloop_feed(const Census *c, const Options *o);

#endif

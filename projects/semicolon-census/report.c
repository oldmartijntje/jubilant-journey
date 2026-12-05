/* report.c - turn a pile of counts into a census report, a JSON document,
 * or (with --feed) dinner.
 */
#include "census.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

/* ---------------------------------------------------------------- helpers */

typedef struct {
    char ext[EXT_MAX];
    long files, semis, quoted, lines;
} ExtStat;

static const char *col(const Options *o, const char *code) { return o->colour ? code : ""; }
#define RESET  col(o, "\033[0m")
#define BOLD   col(o, "\033[1m")
#define DIM    col(o, "\033[2m")
#define YELLOW col(o, "\033[33m")
#define GREEN  col(o, "\033[32m")
#define MAGENTA col(o, "\033[35m")
#define CYAN   col(o, "\033[36m")

/* 1234567 -> "1,234,567" (rotating buffers so a printf can use several) */
static const char *num(long n) {
    static char bufs[8][32];
    static int k;
    char *out = bufs[k++ & 7];
    char tmp[32];
    int len = snprintf(tmp, sizeof tmp, "%ld", n < 0 ? -n : n);
    char *p = out;
    if (n < 0) *p++ = '-';
    for (int i = 0; i < len; i++) {
        *p++ = tmp[i];
        if ((len - i - 1) % 3 == 0 && i != len - 1) *p++ = ',';
    }
    *p = '\0';
    return out;
}

static double density(const FileStat *f) { return f->lines ? f->semis * 100.0 / f->lines : 0.0; }

static int by_density(const void *a, const void *b) {
    const FileStat *x = *(const FileStat *const *)a, *y = *(const FileStat *const *)b;
    double dx = density(x), dy = density(y);
    if (dx != dy) return dx < dy ? 1 : -1;
    if (x->semis != y->semis) return x->semis < y->semis ? 1 : -1;
    return strcmp(x->path, y->path);
}

static int by_ext_semis(const void *a, const void *b) {
    const ExtStat *x = a, *y = b;
    if (x->semis != y->semis) return x->semis < y->semis ? 1 : -1;
    if (x->files != y->files) return x->files < y->files ? 1 : -1;
    return strcmp(x->ext, y->ext);
}

typedef struct {
    long semis, quoted, lines;
    ExtStat *exts;
    size_t nexts;
    const FileStat **ranked; /* files with >= min_lines, densest first */
    size_t nranked;
    const FileStat *leanest;
} Summary;

static Summary summarise(const Census *c, const Options *o) {
    Summary s = {0};
    s.exts = calloc(c->nfiles + 1, sizeof *s.exts);
    s.ranked = calloc(c->nfiles + 1, sizeof *s.ranked);
    if (!s.exts || !s.ranked) { fputs("bloop: out of memory\n", stderr); exit(2); }
    for (size_t i = 0; i < c->nfiles; i++) {
        const FileStat *f = &c->files[i];
        s.semis += f->semis;
        s.quoted += f->quoted;
        s.lines += f->lines;
        size_t j = 0;
        while (j < s.nexts && strcmp(s.exts[j].ext, f->ext) != 0) j++;
        if (j == s.nexts) memcpy(s.exts[s.nexts++].ext, f->ext, EXT_MAX);
        s.exts[j].files++;
        s.exts[j].semis += f->semis;
        s.exts[j].quoted += f->quoted;
        s.exts[j].lines += f->lines;
        if (f->lines >= o->min_lines) s.ranked[s.nranked++] = f;
    }
    qsort(s.exts, s.nexts, sizeof *s.exts, by_ext_semis);
    qsort(s.ranked, s.nranked, sizeof *s.ranked, by_density);
    /* leanest: lowest density; among equals, the longest file is the most virtuous */
    for (size_t i = 0; i < s.nranked; i++) {
        const FileStat *f = s.ranked[i];
        if (!s.leanest) { s.leanest = f; continue; }
        double df = density(f), dl = density(s.leanest);
        if (df < dl || (df == dl && (f->lines > s.leanest->lines ||
                        (f->lines == s.leanest->lines && strcmp(f->path, s.leanest->path) < 0))))
            s.leanest = f;
    }
    return s;
}

static void summary_free(Summary *s) {
    free(s->exts);
    free(s->ranked);
}

/* Bloop's grumbles about the semicolon-shy, worst offender first. */
static const struct { const char *ext, *lang, *moan; } GRUMBLES[] = {
    { ".py",   "Python",   "Whitespace is not a food group." },
    { ".lua",  "Lua",      "Lua ends its statements with nothing at all, like a sentence that just" },
    { ".md",   "Markdown", "Prose! Full of commas, the semicolon's sad thin cousin." },
    { ".go",   "Go",       "gofmt eats them before I get there. Thief." },
    { ".rb",   "Ruby",     "So elegant. So expressive. So unbearably low in snacks." },
    { ".yml",  "YAML",     "Indentation all the way down and not a crumb at the bottom." },
    { ".yaml", "YAML",     "Indentation all the way down and not a crumb at the bottom." },
    { ".txt",  "Plain text", "Plain is right. Plain and empty, like my bowl." },
    { ".sh",   "Shell",    "It KNOWS how to use them and simply chooses newlines. Cruel." },
};

static int grumble(const Summary *s, char *out, size_t outsz) {
    const ExtStat *worst = NULL;
    size_t wi = 0;
    for (size_t i = 0; i < s->nexts; i++) {
        const ExtStat *e = &s->exts[i];
        if (e->lines < 20) continue; /* not enough evidence to be cross about */
        for (size_t g = 0; g < sizeof GRUMBLES / sizeof GRUMBLES[0]; g++) {
            if (strcmp(GRUMBLES[g].ext, e->ext) != 0) continue;
            double d = e->semis * 100.0 / e->lines;
            double wd = worst ? worst->semis * 100.0 / worst->lines : 1e9;
            if (!worst || d < wd || (d == wd && e->lines > worst->lines)) { worst = e; wi = g; }
        }
    }
    if (!worst) return 0;
    snprintf(out, outsz, "%s: %s lines, %s semicolons. %s", GRUMBLES[wi].lang,
             num(worst->lines), num(worst->semis), GRUMBLES[wi].moan);
    return 1;
}

/* Copy at most `cols` display columns of UTF-8 text (one column per code
 * point, which is good enough for a gremlin), never splitting a sequence. */
static size_t fit(const char *s, int cols, char *out, size_t outsz, int *was_cut) {
    size_t i = 0;
    int used = 0;
    *was_cut = 0;
    while (s[i]) {
        size_t n = 1;
        unsigned char b = (unsigned char)s[i];
        if (b >= 0xF0) n = 4; else if (b >= 0xE0) n = 3; else if (b >= 0xC0) n = 2;
        for (size_t k = 1; k < n; k++) if (!s[i + k]) { n = k; break; }
        if (used + 1 > cols || i + n >= outsz) { *was_cut = 1; break; }
        memcpy(out + i, s + i, n);
        i += n;
        used++;
    }
    out[i] = '\0';
    return i;
}

static int term_cols(void) {
    const char *c = getenv("COLUMNS");
    int n = c ? atoi(c) : 0;
    return n >= 40 && n <= 400 ? n : 80;
}

/* ------------------------------------------------------------ text report */

static void bar(const Options *o, long v, long max, int width) {
    int n = max ? (int)((double)v / max * width + 0.5) : 0;
    if (v > 0 && n == 0) n = 1;
    fputs(YELLOW, stdout);
    for (int i = 0; i < n; i++) putchar(';');
    fputs(RESET, stdout);
}

void report_text(const Census *c, const Options *o, const char *root) {
    Summary s = summarise(c, o);
    int cols = term_cols();

    printf("\n%s%s   ;;;  BLOOP'S SEMICOLON CENSUS  ;;;%s\n", BOLD, YELLOW, RESET);
    printf("%s   \"I count them so I can eat them.\"  - Bloop, gremlin, semicolon gourmand%s\n\n",
           DIM, RESET);
    printf("   Surveyed  %s%s%s\n", CYAN, root, RESET);
    printf("             %s files, %s lines  %s(skipped %s binary, %s unreadable, %s off-limits dirs)%s\n",
           num((long)c->nfiles), num(s.lines), DIM, num(c->binary_skipped), num(c->unreadable),
           num(c->dirs_skipped), RESET);
    printf("   Found     %s%s semicolons%s  (%s in code, %s hiding in quotes)\n\n", BOLD,
           num(s.semis), RESET, num(s.semis - s.quoted), num(s.quoted));

    /* by extension */
    printf("%s   BY EXTENSION%s\n", BOLD, RESET);
    long maxe = s.nexts ? s.exts[0].semis : 0;
    int barw = cols - 44;
    if (barw < 10) barw = 10;
    if (barw > 40) barw = 40;
    size_t zero = 0;
    for (size_t i = 0; i < s.nexts; i++) {
        const ExtStat *e = &s.exts[i];
        if (e->semis == 0) { zero++; continue; }
        printf("   %-8s %5s %s %9s  ", e->ext, num(e->files), e->files == 1 ? "file " : "files",
               num(e->semis));
        bar(o, e->semis, maxe, barw);
        putchar('\n');
    }
    if (zero) {
        printf("   %s...and %zu with none at all:", DIM, zero);
        int w = 31;
        for (size_t i = 0; i < s.nexts; i++) {
            if (s.exts[i].semis) continue;
            int len = (int)strlen(s.exts[i].ext) + 1;
            if (w + len > cols - 2) { printf("\n      "); w = 6; }
            printf(" %s", s.exts[i].ext);
            w += len;
        }
        printf("%s\n", RESET);
    }

    /* densest */
    size_t top = (size_t)o->top < s.nranked ? (size_t)o->top : s.nranked;
    printf("\n%s   TOP %zu MOST SEMICOLON-DENSE FILES%s %s(per 100 lines; files of %d+ lines)%s\n",
           BOLD, top, RESET, DIM, o->min_lines, RESET);
    if (top == 0) printf("   %snone qualify. Bloop sulks.%s\n", DIM, RESET);
    for (size_t i = 0; i < top; i++) {
        const FileStat *f = s.ranked[i];
        char p[512];
        int cut;
        fit(f->path, cols - 38 > 20 ? cols - 38 : 20, p, sizeof p, &cut);
        printf("   %2zu. %s%7.1f%s  %s%s%s  %s(%s in %s lines)%s\n", i + 1, YELLOW, density(f), RESET,
               p, cut ? "..." : "", "", DIM, num(f->semis), num(f->lines), RESET);
    }

    /* leanest */
    printf("\n%s   THE LEANEST FILE%s\n", BOLD, RESET);
    if (s.leanest) {
        const FileStat *f = s.leanest;
        printf("   %s%s%s: %s semicolon%s in %s lines (%.1f per 100).\n", GREEN, f->path, RESET,
               num(f->semis), f->semis == 1 ? "" : "s", num(f->lines), density(f));
        printf("   %s%s%s\n", DIM,
               f->semis ? "Bloop nibbles it politely and asks if there's anything else."
                        : "Bloop sniffs it, finds nothing, and leaves hungry. Virtuous. Inedible.",
               RESET);
    } else {
        printf("   %snothing long enough to judge.%s\n", DIM, RESET);
    }

    /* hungriest line */
    printf("\n%s   THE HUNGRIEST LINE%s\n", BOLD, RESET);
    if (c->hot.path) {
        printf("   %s%s:%ld%s  %s(%s semicolons on one line)%s\n", MAGENTA, c->hot.path,
               c->hot.lineno, RESET, DIM, num(c->hot.semis), RESET);
        char t[HOT_TEXT_MAX];
        int cut;
        fit(c->hot.text, cols - 9, t, sizeof t, &cut);
        printf("   %s>%s ", DIM, RESET);
        for (const char *p = t; *p; p++) {
            if (*p == ';') printf("%s%s;%s", BOLD, YELLOW, RESET);
            else putchar(*p);
        }
        printf("%s\n", cut || c->hot.cut ? "..." : "");
    } else {
        printf("   %snot a single semicolon anywhere. Is this a Python museum?%s\n", DIM, RESET);
    }

    /* verdict */
    printf("\n%s   BLOOP'S VERDICT%s\n", BOLD, RESET);
    if (s.semis == 0) {
        printf("   Nothing. Not one. Bloop is considering kale. (Bloop is not considering kale.)\n");
    } else {
        long days = s.semis / BLOOP_DAILY_RATE;
        long rest = s.semis % BLOOP_DAILY_RATE;
        printf("   At %d semicolons a day (one gross; Bloop is a creature of habit), that is\n",
               BLOOP_DAILY_RATE);
        printf("   %s%s days of snacks%s", BOLD, num(days), RESET);
        if (days >= 60) printf(" (about %.1f months)", days / 30.44);
        printf(", with %s left over for a midnight crunch.\n", num(rest));
        if (s.quoted * 4 > s.semis)
            printf("   %sA lot of them are inside quotes. Bloop calls those \"pre-wrapped\".%s\n", DIM, RESET);
    }
    char moan[256];
    if (grumble(&s, moan, sizeof moan)) printf("   %s\"%s\"%s\n", MAGENTA, moan, RESET);
    else printf("   %s\"Every language here feeds me. This museum is a buffet. Suspicious.\"%s\n",
                MAGENTA, RESET);
    if (o->feed && !o->tty)
        printf("   %s(--feed: Bloop only eats in front of an audience. Not a TTY, so no show.)%s\n",
               DIM, RESET);
    putchar('\n');
    summary_free(&s);
}

/* ------------------------------------------------------------------- JSON */

/* Hand-rolled escaping: quotes, backslashes, control characters as \uXXXX,
 * and any invalid UTF-8 byte becomes U+FFFD so the output always parses. */
static void json_str(const char *s) {
    putchar('"');
    const unsigned char *p = (const unsigned char *)s;
    while (*p) {
        unsigned char b = *p;
        if (b == '"') { fputs("\\\"", stdout); p++; }
        else if (b == '\\') { fputs("\\\\", stdout); p++; }
        else if (b == '\n') { fputs("\\n", stdout); p++; }
        else if (b == '\r') { fputs("\\r", stdout); p++; }
        else if (b == '\t') { fputs("\\t", stdout); p++; }
        else if (b == '\b') { fputs("\\b", stdout); p++; }
        else if (b == '\f') { fputs("\\f", stdout); p++; }
        else if (b < 0x20 || b == 0x7f) { printf("\\u%04x", b); p++; }
        else if (b < 0x80) { putchar(b); p++; }
        else {
            int n = b >= 0xC2 && b <= 0xDF ? 2 : b >= 0xE0 && b <= 0xEF ? 3
                  : b >= 0xF0 && b <= 0xF4 ? 4 : 0;
            int ok = n > 0;
            for (int k = 1; ok && k < n; k++) ok = (p[k] & 0xC0) == 0x80;
            if (ok && n == 3) { /* no overlongs, no surrogates */
                if (b == 0xE0 && p[1] < 0xA0) ok = 0;
                if (b == 0xED && p[1] >= 0xA0) ok = 0;
            }
            if (ok && n == 4) {
                if (b == 0xF0 && p[1] < 0x90) ok = 0;
                if (b == 0xF4 && p[1] >= 0x90) ok = 0;
            }
            if (ok) { fwrite(p, 1, (size_t)n, stdout); p += n; }
            else { fputs("\\ufffd", stdout); p++; }
        }
    }
    putchar('"');
}

static void json_file(const FileStat *f) {
    printf("{\"path\": ");
    json_str(f->path);
    printf(", \"ext\": ");
    json_str(f->ext);
    printf(", \"semicolons\": %ld, \"in_quotes\": %ld, \"lines\": %ld, \"per_100_lines\": %.2f}",
           f->semis, f->quoted, f->lines, density(f));
}

void report_json(const Census *c, const Options *o, const char *root) {
    Summary s = summarise(c, o);
    printf("{\n  \"census\": \"bloop-semicolon-census\",\n  \"root\": ");
    json_str(root);
    printf(",\n  \"files_scanned\": %zu,\n  \"lines\": %ld,\n", c->nfiles, s.lines);
    printf("  \"skipped\": {\"binary\": %ld, \"unreadable\": %ld, \"dirs\": %ld},\n",
           c->binary_skipped, c->unreadable, c->dirs_skipped);
    printf("  \"semicolons\": {\"total\": %ld, \"in_code\": %ld, \"in_quotes\": %ld},\n", s.semis,
           s.semis - s.quoted, s.quoted);
    printf("  \"by_extension\": [");
    for (size_t i = 0; i < s.nexts; i++) {
        const ExtStat *e = &s.exts[i];
        printf("%s\n    {\"ext\": ", i ? "," : "");
        json_str(e->ext);
        printf(", \"files\": %ld, \"semicolons\": %ld, \"in_quotes\": %ld, \"lines\": %ld}",
               e->files, e->semis, e->quoted, e->lines);
    }
    printf("%s],\n  \"min_lines\": %d,\n  \"densest\": [", s.nexts ? "\n  " : "", o->min_lines);
    size_t top = (size_t)o->top < s.nranked ? (size_t)o->top : s.nranked;
    for (size_t i = 0; i < top; i++) {
        printf("%s\n    ", i ? "," : "");
        json_file(s.ranked[i]);
    }
    printf("%s],\n  \"leanest\": ", top ? "\n  " : "");
    if (s.leanest) json_file(s.leanest); else printf("null");
    printf(",\n  \"hungriest_line\": ");
    if (c->hot.path) {
        printf("{\"path\": ");
        json_str(c->hot.path);
        printf(", \"line\": %ld, \"semicolons\": %ld, \"text\": ", c->hot.lineno, c->hot.semis);
        json_str(c->hot.text);
        printf(", \"truncated\": %s}", c->hot.cut ? "true" : "false");
    } else {
        printf("null");
    }
    char moan[256];
    printf(",\n  \"verdict\": {\"rate_per_day\": %d, \"days_of_snacks\": %ld, \"leftover\": %ld, \"grumble\": ",
           BLOOP_DAILY_RATE, s.semis / BLOOP_DAILY_RATE, s.semis % BLOOP_DAILY_RATE);
    if (grumble(&s, moan, sizeof moan)) json_str(moan); else printf("null");
    printf("}\n}\n");
    summary_free(&s);
}

/* ------------------------------------------------------------------- feed */

static void nap(long ms) {
    struct timespec ts = { ms / 1000, (ms % 1000) * 1000000L };
    while (nanosleep(&ts, &ts) != 0) {}
}

/* Bloop walks along the hungriest line, Pac-Man style, and eats every ';'. */
void bloop_feed(const Census *c, const Options *o) {
    if (!c->hot.path) {
        printf("   Bloop sits at an empty table. There is nothing to feed it. It glares.\n\n");
        return;
    }
    char t[HOT_TEXT_MAX];
    int cut;
    size_t len = fit(c->hot.text, term_cols() - 6, t, sizeof t, &cut);
    long total = 0;
    for (size_t i = 0; i < len; i++) total += t[i] == ';';

    printf("%s   FEEDING TIME%s %s(%s:%ld)%s\n\n", BOLD, RESET, DIM, c->hot.path, c->hot.lineno, RESET);
    fputs("\033[?25l", stdout); /* hide the cursor; Bloop is shy */
    long eaten = 0;
    int mouth = 0;
    for (size_t i = 0; i <= len; ) {
        size_t n = 1;
        if (i < len) {
            unsigned char b = (unsigned char)t[i];
            n = b >= 0xF0 ? 4 : b >= 0xE0 ? 3 : b >= 0xC0 ? 2 : 1;
            if (i + n > len) n = len - i;
        }
        int is_semi = i < len && t[i] == ';';
        printf("\r\033[K   ");
        for (size_t k = 0; k < i; k++) putchar(t[k] == ';' ? ' ' : t[k]);
        printf("%s%s%s", BOLD, YELLOW, mouth ? "C" : "c");
        printf("%s", RESET);
        if (i < len) fwrite(t + i + n, 1, len - i - n, stdout);
        printf("   %s%ld/%ld%s", DIM, eaten, total, RESET);
        fflush(stdout);
        if (is_semi) {
            eaten++;
            t[i] = ' ';
            mouth = !mouth;
            nap(110);
        } else {
            nap(18);
        }
        if (i == len) break;
        i += n;
    }
    printf("\r\033[K   %s", DIM);
    fwrite(t, 1, len, stdout);
    printf("%s  %s%sc%s\n", RESET, BOLD, YELLOW, RESET);
    fputs("\033[?25h", stdout);
    printf("\n   Bloop ate %ld semicolon%s. %s*burp*%s", eaten, eaten == 1 ? "" : "s", BOLD, RESET);
    if (cut || c->hot.cut) printf(" (the rest of the line is being saved for later)");
    printf("\n\n");
    fflush(stdout);
}

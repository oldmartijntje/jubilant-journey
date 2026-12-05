/* scan.c - walk the museum, sniff every file, count every semicolon.
 *
 * Skips .git, node_modules and target (Bloop is not allowed in the plant room),
 * symlinks (no going round in circles) and binary files (a NUL byte in the
 * first 4 KB: crunchy, not tasty).
 */
#include "census.h"

#include <ctype.h>
#include <dirent.h>
#include <errno.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

#define MAX_FILE_BYTES (64L * 1024 * 1024) /* a 64 MB text file is not a snack, it is a siege */

static const char *SKIP_DIRS[] = { ".git", "node_modules", "target", NULL };

static void *xrealloc(void *p, size_t n) {
    void *q = realloc(p, n);
    if (!q) {
        fputs("bloop: out of memory (Bloop ate it)\n", stderr);
        exit(2);
    }
    return q;
}

static char *xstrdup(const char *s) {
    size_t n = strlen(s) + 1;
    return memcpy(xrealloc(NULL, n), s, n);
}

static char *join(const char *a, const char *b) {
    size_t la = strlen(a), lb = strlen(b);
    int slash = la > 0 && a[la - 1] != '/';
    char *s = xrealloc(NULL, la + slash + lb + 1);
    memcpy(s, a, la);
    if (slash) s[la] = '/';
    memcpy(s + la + slash, b, lb + 1);
    return s;
}

void ext_of(const char *name, char out[EXT_MAX]) {
    const char *base = strrchr(name, '/');
    base = base ? base + 1 : name;
    const char *dot = strrchr(base, '.');
    if (!dot || dot == base || dot[1] == '\0') { /* "Makefile", ".gitignore", "weird." */
        strcpy(out, "(none)");
        return;
    }
    size_t n = strlen(dot);
    if (n >= EXT_MAX) {
        strcpy(out, "(long)");
        return;
    }
    for (size_t i = 0; i <= n; i++) out[i] = (char)tolower((unsigned char)dot[i]);
}

/* Which quote characters open a string, per extension. Prose (.md, .html,
 * .txt...) gets none: apostrophes in "Bloop's" are not strings. Rust gets
 * only '"' because 'a lifetimes would confuse us. */
static const char *quotes_for(const char *ext) {
    static const struct { const char *ext, *q; } T[] = {
        { ".js", "\"'`" }, { ".mjs", "\"'`" }, { ".cjs", "\"'`" }, { ".ts", "\"'`" },
        { ".go", "\"'`" }, { ".c", "\"'" },  { ".h", "\"'" },     { ".py", "\"'" },
        { ".lua", "\"'" }, { ".rs", "\"" },  { ".java", "\"'" },  { ".css", "\"'" },
        { ".sh", "\"'" },  { ".json", "\"" }, { ".cpp", "\"'" },  { ".rb", "\"'" },
    };
    for (size_t i = 0; i < sizeof T / sizeof T[0]; i++)
        if (strcmp(T[i].ext, ext) == 0) return T[i].q;
    return "";
}

/* Count semicolons in one buffer. Cheap string tracking: a quote opens a
 * string, the same quote closes it, backslash escapes the next byte, and
 * '"' / '\'' strings end at a newline no matter what (so a stray apostrophe
 * in a comment only fools us until the end of that line). Backtick strings
 * may span lines. Returns the total; fills *quoted, *lines and the line
 * with the most semicolons (first one wins ties). */
long count_buffer(const char *buf, size_t len, const char *ext,
                  long *quoted, long *lines,
                  long *best_semis, long *best_lineno, size_t *best_off, size_t *best_len) {
    const char *q = quotes_for(ext);
    long total = 0, inq = 0, nlines = 0, line_semis = 0;
    size_t line_start = 0;
    char open = 0; /* current quote char, 0 = code */
    *best_semis = 0;
    *best_lineno = 0;
    *best_off = *best_len = 0;

    for (size_t i = 0; i <= len; i++) {
        if (i == len || buf[i] == '\n') {
            if (i == len && i == line_start) break; /* no trailing partial line */
            nlines++;
            if (line_semis > *best_semis) {
                *best_semis = line_semis;
                *best_lineno = nlines;
                *best_off = line_start;
                *best_len = i - line_start;
            }
            line_semis = 0;
            line_start = i + 1;
            if (open && open != '`') open = 0;
            continue;
        }
        char ch = buf[i];
        if (ch == ';') {
            total++;
            line_semis++;
            if (open) inq++;
        } else if (open) {
            if (ch == '\\' && i + 1 < len && buf[i + 1] != '\n') i++;
            else if (ch == open) open = 0;
        } else if (ch && strchr(q, ch)) {
            open = ch;
        }
    }
    *quoted = inq;
    *lines = nlines;
    return total;
}

static int read_file(const char *path, char **out, size_t *outlen) {
    FILE *f = fopen(path, "rb");
    if (!f) return -1;
    size_t cap = 8192, len = 0;
    char *buf = xrealloc(NULL, cap);
    for (;;) {
        if (len == cap) {
            if (cap >= (size_t)MAX_FILE_BYTES) { free(buf); fclose(f); return -1; }
            cap *= 2;
            buf = xrealloc(buf, cap);
        }
        size_t n = fread(buf + len, 1, cap - len, f);
        len += n;
        if (n == 0) break;
    }
    int err = ferror(f);
    fclose(f);
    if (err) { free(buf); return -1; }
    *out = buf;
    *outlen = len;
    return 0;
}

static void keep_hot(Census *c, const char *rel, const char *buf, long semis, long lineno,
                     size_t off, size_t len) {
    HotLine *h = &c->hot;
    if (semis <= 0) return;
    if (h->path) { /* deterministic ties: more semis, then smaller path (lineno is per-file) */
        if (semis < h->semis) return;
        if (semis == h->semis && strcmp(rel, h->path) >= 0) return;
    }
    free(h->path);
    h->path = xstrdup(rel);
    h->semis = semis;
    h->lineno = lineno;
    while (len > 0 && (buf[off] == ' ' || buf[off] == '\t')) off++, len--;
    while (len > 0 && (buf[off + len - 1] == '\r' || buf[off + len - 1] == ' ')) len--;
    h->cut = len >= HOT_TEXT_MAX;
    if (h->cut) len = HOT_TEXT_MAX - 1;
    memcpy(h->text, buf + off, len);
    h->text[len] = '\0';
    for (char *p = h->text; *p; p++)
        if ((unsigned char)*p < 0x20 || *p == 0x7f) *p = ' '; /* tabs and gremlins */
}

static void scan_file(Census *c, const char *full, const char *rel) {
    char *buf;
    size_t len;
    if (read_file(full, &buf, &len) != 0) { c->unreadable++; return; }
    size_t sniff = len < BINARY_SNIFF ? len : BINARY_SNIFF;
    if (memchr(buf, '\0', sniff)) { c->binary_skipped++; free(buf); return; }

    if (c->nfiles == c->cap) {
        c->cap = c->cap ? c->cap * 2 : 256;
        c->files = xrealloc(c->files, c->cap * sizeof *c->files);
    }
    FileStat *fs = &c->files[c->nfiles++];
    fs->path = xstrdup(rel);
    ext_of(rel, fs->ext);
    long bs, bl;
    size_t bo, blen;
    fs->semis = count_buffer(buf, len, fs->ext, &fs->quoted, &fs->lines, &bs, &bl, &bo, &blen);
    keep_hot(c, rel, buf, bs, bl, bo, blen);
    free(buf);
}

static void walk(Census *c, const char *full, const char *rel) {
    DIR *d = opendir(full);
    if (!d) { c->unreadable++; return; }
    struct dirent *e;
    while ((e = readdir(d)) != NULL) {
        const char *n = e->d_name;
        if (strcmp(n, ".") == 0 || strcmp(n, "..") == 0) continue;
        char *f = join(full, n);
        char *r = *rel ? join(rel, n) : xstrdup(n);
        struct stat st;
        if (lstat(f, &st) != 0) {
            c->unreadable++;
        } else if (S_ISDIR(st.st_mode)) {
            int skip = 0;
            for (const char **s = SKIP_DIRS; *s; s++) skip |= strcmp(n, *s) == 0;
            if (skip) c->dirs_skipped++;
            else walk(c, f, r);
        } else if (S_ISREG(st.st_mode)) {
            if (st.st_size > MAX_FILE_BYTES) c->unreadable++;
            else scan_file(c, f, r);
        } /* symlinks, sockets, fifos, ghosts: politely ignored */
        free(f);
        free(r);
    }
    closedir(d);
}

int census_scan(Census *c, const char *root) {
    struct stat st;
    if (stat(root, &st) != 0 || !S_ISDIR(st.st_mode)) {
        fprintf(stderr, "bloop: '%s' is not a directory I can rummage in\n", root);
        return -1;
    }
    walk(c, root, "");
    return 0;
}

void census_free(Census *c) {
    for (size_t i = 0; i < c->nfiles; i++) free(c->files[i].path);
    free(c->files);
    free(c->hot.path);
    memset(c, 0, sizeof *c);
}

/* Walk up from the cwd until a directory holding .git turns up. If there is
 * none, the cwd will do. */
int find_repo_root(char *out, size_t outsz) {
    char dir[PATH_MAX];
    if (!getcwd(dir, sizeof dir)) return -1;
    char start[PATH_MAX];
    memcpy(start, dir, sizeof dir);
    for (;;) {
        char probe[PATH_MAX + 8];
        struct stat st;
        snprintf(probe, sizeof probe, "%s/.git", strcmp(dir, "/") ? dir : "");
        if (stat(probe, &st) == 0) break;
        char *slash = strrchr(dir, '/');
        if (!slash || strcmp(dir, "/") == 0) { memcpy(dir, start, sizeof dir); break; }
        if (slash == dir) slash[1] = '\0';
        else *slash = '\0';
    }
    if (strlen(dir) >= outsz) { errno = ENAMETOOLONG; return -1; }
    strcpy(out, dir);
    return 0;
}

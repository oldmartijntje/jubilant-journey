/* census.c - Bloop's Semicolon Census: the front desk.
 *
 *   ./census [--path DIR] [--top N] [--min-lines N] [--json] [--no-colour] [--feed]
 *
 * Counts every ';' in a directory tree (default: the git repo you are
 * standing in) and reports to Bloop, who eats them.
 */
#include "census.h"

#include <limits.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

static void usage(FILE *to) {
    fputs("usage: census [--path DIR] [--top N] [--min-lines N] [--json] [--no-colour] [--feed]\n"
          "\n"
          "  --path DIR      where to count (default: the repo root above the cwd)\n"
          "  --top N         how many semicolon-dense files to list (default 10)\n"
          "  --min-lines N   ignore shorter files when ranking density (default 10)\n"
          "  --json          machine-readable census instead of the report\n"
          "  --no-colour     plain text (automatic when stdout is not a terminal)\n"
          "  --feed          after the report, watch Bloop eat the hungriest line\n"
          "  --help          this\n",
          to);
}

static int parse_int(const char *flag, const char *s, int lo, int hi) {
    char *end;
    long v = s ? strtol(s, &end, 10) : 0;
    if (!s || *end || end == s || v < lo || v > hi) {
        fprintf(stderr, "bloop: %s wants a number from %d to %d\n", flag, lo, hi);
        exit(2);
    }
    return (int)v;
}

static void on_interrupt(int sig) {
    (void)sig;
    static const char msg[] = "\033[?25h\n   Bloop runs off with the rest. Rude.\n";
    if (write(STDOUT_FILENO, msg, sizeof msg - 1) < 0) { /* nothing more to do */ }
    _exit(130);
}

int main(int argc, char **argv) {
    Options o = { .path = NULL, .top = 10, .min_lines = 10 };
    int no_colour = 0;
    for (int i = 1; i < argc; i++) {
        const char *a = argv[i];
        if (strcmp(a, "--path") == 0) {
            if (++i >= argc) { fputs("bloop: --path needs a directory\n", stderr); return 2; }
            o.path = argv[i];
        } else if (strcmp(a, "--top") == 0) {
            o.top = parse_int(a, i + 1 < argc ? argv[++i] : NULL, 0, 100000);
        } else if (strcmp(a, "--min-lines") == 0) {
            o.min_lines = parse_int(a, i + 1 < argc ? argv[++i] : NULL, 1, 1000000);
        } else if (strcmp(a, "--json") == 0) {
            o.json = 1;
        } else if (strcmp(a, "--no-colour") == 0 || strcmp(a, "--no-color") == 0) {
            no_colour = 1; /* --no-color accepted for visiting Americans */
        } else if (strcmp(a, "--feed") == 0) {
            o.feed = 1;
        } else if (strcmp(a, "--help") == 0 || strcmp(a, "-h") == 0) {
            usage(stdout);
            return 0;
        } else {
            fprintf(stderr, "bloop: I don't know '%s'. I only know semicolons.\n", a);
            usage(stderr);
            return 2;
        }
    }
    o.tty = isatty(STDOUT_FILENO);
    o.colour = o.tty && !no_colour && !getenv("NO_COLOR") && !o.json;

    char root[PATH_MAX];
    if (o.path) {
        snprintf(root, sizeof root, "%s", o.path);
    } else if (find_repo_root(root, sizeof root) != 0) {
        perror("bloop: getcwd");
        return 1;
    }

    Census c = {0};
    if (census_scan(&c, root) != 0) return 1;

    if (o.json) {
        report_json(&c, &o, root);
    } else {
        report_text(&c, &o, root);
        if (o.feed && o.tty) {
            struct sigaction sa;
            memset(&sa, 0, sizeof sa);
            sa.sa_handler = on_interrupt;
            sigaction(SIGINT, &sa, NULL);
            sigaction(SIGTERM, &sa, NULL);
            bloop_feed(&c, &o);
        }
    }
    census_free(&c);
    return fflush(stdout) == 0 ? 0 : 1;
}

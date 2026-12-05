/* modwriter.c: Bloop's Tracker Module.
 *
 * Synthesises five 8-bit samples from nothing (Gerald's honk, a lamp ting, a
 * bonk drum, a semicolon crunch and a moth-wing pad), composes an original
 * four-pattern tune, and writes it as a genuine 4-channel "M.K." ProTracker
 * module that real trackers (and libopenmpt) can open.
 *
 *   ./modwriter                 write bloop.mod
 *   ./modwriter -o out.mod      write somewhere else
 *   ./modwriter --dump [file]   print a module like a tracker screen
 *
 * C99, libc + libm only. Output is byte-identical across runs.
 */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "modfile.h"

#define NPAT 4
#define PI 3.14159265358979323846

/* ------------------------------------------------------------------ */
/* samples                                                             */
/* ------------------------------------------------------------------ */

typedef struct {
    const char *name;
    int8_t *data;
    int len;        /* bytes, even */
    int volume;     /* 0..64 */
    int loop_start; /* bytes, even */
    int loop_len;   /* bytes, even; 0 = no loop */
} Sample;

static Sample smp[31];

/* All tonal samples use 32 bytes per cycle, so at C-2 (period 428, Paula
 * plays 3546895/428 = 8287 bytes/s) they sound at ~259 Hz: a slightly flat
 * middle C, which is the most honest pitch a goose can manage. */
#define CYCLE 32.0

static int8_t q8(double x) {
    double v = floor(x * 127.0 + 0.5);
    if (v > 127) v = 127;
    if (v < -128) v = -128;
    return (int8_t)v;
}

static uint32_t rng_state = 0x5EC0110Bu; /* "SEMICOLON B", nearly */
static double noise(void) {
    rng_state = rng_state * 1664525u + 1013904223u;
    return ((rng_state >> 8) & 0xFFFF) / 32767.5 - 1.0;
}

static int8_t *alloc_sample(int len) {
    int8_t *d = calloc((size_t)len, 1);
    if (!d) {
        fprintf(stderr, "modwriter: out of memory (Gerald ate it)\n");
        exit(1);
    }
    return d;
}

static double honk_wave(double ph) { /* buzzy pulse + a bit of saw */
    double f = ph - floor(ph);
    double pulse = f < 0.35 ? 1.0 : -1.0;
    double saw = 2.0 * f - 1.0;
    return 0.72 * pulse + 0.28 * saw;
}

/* 01: GERALD. A buzzy pulse that scoops up into pitch, then sustains. */
static void make_honk(Sample *s) {
    const int attack = 1536, loop = 64; /* loop = two clean cycles */
    int8_t *d = alloc_sample(4096);
    double ph = 0.0;
    int n = 2; /* bytes 0,1 stay zero (Amiga one-shot convention) */
    for (; n < attack; n++) {
        double t = (double)n / attack;
        double ratio = 0.70 + 0.30 * (1.0 - (1.0 - t) * (1.0 - t)); /* the scoop */
        double env = n < 80 ? n / 80.0 : 1.0;
        double wob = 1.0 + 0.04 * sin(2 * PI * n / 190.0) * (1.0 - t); /* indignation */
        ph += ratio * wob / CYCLE;
        d[n] = q8(0.85 * env * honk_wave(ph));
    }
    /* finish the current cycle so the loop starts at phase zero */
    double cycle_no = floor(ph);
    while (floor(ph + 1.0 / CYCLE) == cycle_no) {
        ph += 1.0 / CYCLE;
        d[n++] = q8(0.85 * honk_wave(ph));
    }
    if (n & 1) d[n++] = q8(0.85 * honk_wave(0.0));
    s->loop_start = n;
    for (int i = 0; i < loop; i++) d[n++] = q8(0.85 * honk_wave(i / CYCLE));
    s->loop_len = loop;
    s->len = n;
    s->data = d;
    s->volume = 48;
    s->name = "gerald honk (scoop)";
}

/* 02: LAMP TING. Inharmonic bell partials, exponential decay, no loop. */
static void make_ting(Sample *s) {
    const int len = 6000;
    static const double ratio[4] = {1.0, 2.76, 5.40, 8.93};
    static const double amp[4] = {1.0, 0.55, 0.28, 0.12};
    static const double tau[4] = {2400, 900, 380, 160};
    int8_t *d = alloc_sample(len);
    for (int n = 2; n < len; n++) {
        double v = 0;
        for (int k = 0; k < 4; k++)
            v += amp[k] * sin(2 * PI * ratio[k] * n / CYCLE) * exp(-n / tau[k]);
        double fade = n > len - 200 ? (len - n) / 200.0 : 1.0;
        d[n] = q8(0.52 * v * fade);
    }
    s->len = len;
    s->data = d;
    s->volume = 40;
    s->name = "lamp ting";
}

/* 03: BONK. A falling sine thud plus a short knock: a moth meets a lamp. */
static void make_bonk(Sample *s) {
    const int len = 3200;
    const double rate = 8287.0; /* designed to be played at C-2 */
    int8_t *d = alloc_sample(len);
    double ph = 0;
    for (int n = 2; n < len; n++) {
        double f = 45.0 + 150.0 * exp(-n / 260.0);
        ph += f / rate;
        double body = sin(2 * PI * ph) * exp(-n / 850.0);
        double knock = sin(2 * PI * 330.0 * n / rate) * exp(-n / 110.0);
        double click = n < 40 ? noise() * (1.0 - n / 40.0) : 0.0;
        double fade = n > len - 300 ? (len - n) / 300.0 : 1.0;
        d[n] = q8((0.9 * body + 0.45 * knock + 0.3 * click) * fade);
    }
    s->len = len;
    s->data = d;
    s->volume = 64;
    s->name = "bonk drum";
}

/* 04: SEMICOLON CRUNCH. Shaped noise in two bursts: the dot, then the comma. */
static void make_crunch(Sample *s) {
    const int len = 2400;
    int8_t *d = alloc_sample(len);
    double lp = 0, prev = 0;
    for (int n = 2; n < len; n++) {
        double w = noise();
        lp += 0.35 * (w - lp);       /* low-pass a little */
        double hp = lp - prev;       /* then high-pass: crisp */
        prev = lp;
        double crumbs = (n % 97 < 6) ? 1.6 : 1.0; /* little crackles */
        double dot = exp(-n / 260.0);
        double comma = n > 700 ? 1.15 * exp(-(n - 700) / 520.0) : 0.0;
        double fade = n > len - 200 ? (len - n) / 200.0 : 1.0;
        d[n] = q8(2.1 * hp * crumbs * (dot + comma) * fade);
    }
    s->len = len;
    s->data = d;
    s->volume = 52;
    s->name = "semicolon crunch ;";
}

/* 05: MOTH-WING PAD. Two detuned sines and an octave, gentle flutter,
 * fade-in attack then a seamless 2048-byte loop (64 vs 65 cycles). */
static double pad_wave(int n) {
    double a = sin(2 * PI * 64.0 * n / 2048.0);
    double b = sin(2 * PI * 65.0 * n / 2048.0);
    double o = sin(2 * PI * 128.0 * n / 2048.0);
    double flutter = 1.0 + 0.12 * sin(2 * PI * 2.0 * n / 2048.0);
    return (0.42 * a + 0.42 * b + 0.14 * o) * flutter;
}
static void make_pad(Sample *s) {
    const int attack = 1024, loop = 2048;
    int8_t *d = alloc_sample(attack + loop);
    for (int n = 2; n < attack + loop; n++) {
        double env = n < attack ? sin(PI / 2 * n / attack) : 1.0;
        d[n] = q8(0.85 * env * pad_wave(n));
    }
    s->len = attack + loop;
    s->loop_start = attack;
    s->loop_len = loop;
    s->data = d;
    s->volume = 34;
    s->name = "moth-wing pad";
}

/* ------------------------------------------------------------------ */
/* the tune                                                            */
/* ------------------------------------------------------------------ */

typedef struct {
    uint8_t sample;
    uint16_t period;
    uint8_t effect, param;
} Cell;

static Cell pat[NPAT][MOD_ROWS][MOD_CHANS];

enum { GERALD = 1, TING = 2, BONK = 3, CRUNCH = 4, PAD = 5 };
enum { CH_HONK = 0, CH_DRUM = 1, CH_TING = 2, CH_PAD = 3 };

static int note_index(const char *s) {
    static const char *names = "C-C#D-D#E-F-F#G-G#A-A#B-";
    for (int i = 0; i < 12; i++)
        if (s[0] == names[i * 2] && s[1] == names[i * 2 + 1]) {
            int oct = s[2] - '1';
            if (oct < 0 || oct > 2) break;
            return oct * 12 + i;
        }
    fprintf(stderr, "modwriter: bad note '%s' (ProTracker knows C-1..B-3)\n", s);
    exit(1);
}

/* note may be NULL (effect only) */
static void put(int p, int r, int c, const char *note, int sample, int fx, int prm) {
    Cell *x = &pat[p][r][c];
    if (note) {
        x->period = MOD_PERIODS[note_index(note)];
        x->sample = (uint8_t)sample;
    }
    x->effect = (uint8_t)fx;
    x->param = (uint8_t)prm;
}
static void fx(int p, int r, int c, int e, int prm) { put(p, r, c, NULL, 0, e, prm); }

/* A line of space-separated tokens, one per row: "C-3" or "." */
static void line(int p, int row0, int c, int sample, const char *toks) {
    int r = row0;
    const char *t = toks;
    while (*t) {
        while (*t == ' ') t++;
        if (!*t) break;
        if (*t != '.') put(p, r, c, t, sample, 0, 0);
        while (*t && *t != ' ') t++;
        r++;
    }
}

/* Gerald's bassline for one 16-row chord. Every honk is followed by a
 * volume slide down (A06), so he goes "HONK-onk" instead of "HOOOOONK". */
static void gerald_bar(int p, int row0, const char *root, const char *up, const char *fifth) {
    static const int rows[] = {0, 3, 6, 8, 11, 14};
    const char *notes[] = {root, root, up, root, fifth, up};
    for (int i = 0; i < 6; i++) {
        put(p, row0 + rows[i], CH_HONK, notes[i], GERALD, 0, 0);
        fx(p, row0 + rows[i] + 1, CH_HONK, 0xA, 0x06);
    }
}

/* bonk on the beat, crunch on the backbeat with an arpeggio */
static void drum_bar(int p, int row0, int arp, int busy) {
    for (int b = 0; b < 16; b += 8) {
        put(p, row0 + b, CH_DRUM, "C-2", BONK, 0, 0);
        put(p, row0 + b + 4, CH_DRUM, "C-2", CRUNCH, 0x0, arp);
    }
    if (busy) {
        put(p, row0 + 10, CH_DRUM, "G-1", BONK, 0, 0);
        put(p, row0 + 14, CH_DRUM, "D-2", CRUNCH, 0x0, 0x0C);
    }
}

static void compose(void) {
    /* Pattern 0: the lamp comes on. Pad fades in, bonks, Gerald clears his throat. */
    put(0, 0, CH_DRUM, "C-2", BONK, 0xF, 0x06); /* speed 6 ticks/row */
    fx(0, 0, CH_TING, 0xF, 0x8C);               /* tempo 140 BPM */
    put(0, 0, CH_PAD, "C-2", PAD, 0xC, 0x00);   /* start silent... */
    for (int r = 1; r <= 7; r++) fx(0, r, CH_PAD, 0xA, 0x10); /* ...and swell */
    put(0, 16, CH_PAD, "A-1", PAD, 0, 0);
    put(0, 32, CH_PAD, "F-1", PAD, 0, 0);
    put(0, 48, CH_PAD, "G-1", PAD, 0, 0);
    for (int r = 16; r < 64; r += 8) put(0, r, CH_DRUM, "C-2", BONK, 0, 0);
    put(0, 28, CH_DRUM, "C-2", CRUNCH, 0x0, 0x37);
    put(0, 44, CH_DRUM, "C-2", CRUNCH, 0x0, 0x37);
    put(0, 60, CH_DRUM, "C-2", CRUNCH, 0x0, 0x47);
    put(0, 62, CH_DRUM, "D-2", CRUNCH, 0x0, 0x47);
    put(0, 32, CH_HONK, "F-1", GERALD, 0, 0); /* ahem */
    fx(0, 33, CH_HONK, 0xA, 0x04);
    put(0, 48, CH_HONK, "G-1", GERALD, 0, 0); /* AHEM */
    fx(0, 49, CH_HONK, 0xA, 0x03);
    line(0, 56, CH_TING, TING, "G-2 . B-2 . D-3 . F-3 .");

    /* Pattern 1: the groove. C | Am | F | G */
    const char *roots1[4][3] = {{"C-1", "C-2", "G-1"}, {"A-1", "A-2", "E-1"},
                                {"F-1", "F-2", "C-2"}, {"G-1", "G-2", "D-2"}};
    const char *pads1[4] = {"C-2", "A-1", "F-1", "G-1"};
    for (int b = 0; b < 4; b++) {
        gerald_bar(1, b * 16, roots1[b][0], roots1[b][1], roots1[b][2]);
        drum_bar(1, b * 16, b == 1 ? 0x37 : 0x47, 0);
        put(1, b * 16, CH_PAD, pads1[b], PAD, 0, 0);
    }
    line(1, 0, CH_TING, TING, "E-3 . . G-3 . . C-3 . D-3 . E-3 . . . . .");
    line(1, 16, CH_TING, TING, "A-2 . C-3 . E-3 . . D-3 . C-3 . . A-2 . . .");
    line(1, 32, CH_TING, TING, "F-2 . A-2 . C-3 . F-3 . E-3 . . C-3 . . A-2 .");
    line(1, 48, CH_TING, TING, "G-2 . B-2 . D-3 . G-3 . F-3 . E-3 . D-3 . B-2 .");

    /* Pattern 2: the snack. F | G | Em | Am, busier crunching */
    const char *roots2[4][3] = {{"F-1", "F-2", "C-2"}, {"G-1", "G-2", "D-2"},
                                {"E-1", "E-2", "B-1"}, {"A-1", "A-2", "E-1"}};
    const char *pads2[4] = {"F-1", "G-1", "E-1", "A-1"};
    for (int b = 0; b < 4; b++) {
        gerald_bar(2, b * 16, roots2[b][0], roots2[b][1], roots2[b][2]);
        drum_bar(2, b * 16, b >= 2 ? 0x37 : 0x47, 1);
        put(2, b * 16, CH_PAD, pads2[b], PAD, 0, 0);
    }
    line(2, 0, CH_TING, TING, "A-3 . . . G-3 . F-3 . . . C-3 . . . F-3 .");
    line(2, 16, CH_TING, TING, "G-3 . . . D-3 . B-2 . . . D-3 . G-3 . . .");
    line(2, 32, CH_TING, TING, "E-3 . G-3 . B-3 . . . G-3 . E-3 . . . B-2 .");
    line(2, 48, CH_TING, TING, "A-2 . . . C-3 . E-3 . A-3 . . . G-3 . E-3 .");
    /* the crunch roll: a full packet of semicolons */
    for (int r = 60; r < 64; r++) put(2, r, CH_DRUM, r & 1 ? "E-2" : "D-2", CRUNCH, 0x0, 0x37);

    /* Pattern 3: goodbye. Gerald honks thrice, the lamp fades, pattern break. */
    put(3, 0, CH_DRUM, "C-2", BONK, 0, 0);
    put(3, 0, CH_PAD, "C-2", PAD, 0, 0);
    put(3, 0, CH_HONK, "C-1", GERALD, 0, 0);
    fx(3, 1, CH_HONK, 0xA, 0x06);
    put(3, 8, CH_HONK, "G-1", GERALD, 0, 0);
    fx(3, 9, CH_HONK, 0xA, 0x06);
    put(3, 16, CH_HONK, "C-2", GERALD, 0, 0);
    for (int r = 17; r <= 24; r++) fx(3, r, CH_HONK, 0xA, 0x01); /* a long last honk */
    put(3, 8, CH_DRUM, "C-2", BONK, 0, 0);
    put(3, 16, CH_DRUM, "C-2", BONK, 0, 0);
    put(3, 28, CH_DRUM, "C-2", CRUNCH, 0x0, 0x47); /* the final semicolon */
    line(3, 0, CH_TING, TING, "C-3 . . . G-2 . . . E-2 . . . C-2 . . . C-3");
    for (int r = 32; r <= 46; r++) fx(3, r, CH_PAD, 0xA, 0x01); /* lamp dims */
    fx(3, 47, CH_DRUM, 0xD, 0x00); /* pattern break: off the end of the song */
}

/* ------------------------------------------------------------------ */
/* writing                                                             */
/* ------------------------------------------------------------------ */

static const char TITLE[] = "BLOOPS SEMICOLON SNK"; /* 20 bytes exactly, no NUL needed */
static const uint8_t ORDER[] = {0, 1, 2, 1, 3};

static void be16(uint8_t *p, int v) {
    p[0] = (uint8_t)(v >> 8);
    p[1] = (uint8_t)v;
}

static int write_mod(const char *path) {
    make_honk(&smp[0]);
    make_ting(&smp[1]);
    make_bonk(&smp[2]);
    make_crunch(&smp[3]);
    make_pad(&smp[4]);
    compose();

    size_t sample_bytes = 0;
    for (int i = 0; i < 31; i++) sample_bytes += (size_t)smp[i].len;
    size_t total = MOD_HEADER_SIZE + (size_t)NPAT * MOD_PATTERN_SIZE + sample_bytes;
    uint8_t *buf = calloc(total, 1);
    if (!buf) return -1;

    memcpy(buf, TITLE, 20);
    for (int i = 0; i < 31; i++) {
        uint8_t *h = buf + 20 + i * 30;
        const Sample *s = &smp[i];
        if (s->name) strncpy((char *)h, s->name, 22);
        be16(h + 22, s->len / 2);
        h[24] = 0;                 /* finetune 0 */
        h[25] = (uint8_t)s->volume;
        if (s->loop_len > 0) {
            be16(h + 26, s->loop_start / 2);
            be16(h + 28, s->loop_len / 2);
        } else {
            be16(h + 26, 0);
            be16(h + 28, 1);       /* one word = no loop */
        }
    }
    buf[950] = (uint8_t)sizeof ORDER;
    buf[951] = 127; /* restart byte, as ProTracker writes it */
    memcpy(buf + 952, ORDER, sizeof ORDER);
    memcpy(buf + 1080, "M.K.", 4);

    uint8_t *p = buf + MOD_HEADER_SIZE;
    for (int pt = 0; pt < NPAT; pt++)
        for (int r = 0; r < MOD_ROWS; r++)
            for (int c = 0; c < MOD_CHANS; c++) {
                const Cell *x = &pat[pt][r][c];
                p[0] = (uint8_t)((x->sample & 0xF0) | ((x->period >> 8) & 0x0F));
                p[1] = (uint8_t)(x->period & 0xFF);
                p[2] = (uint8_t)(((x->sample & 0x0F) << 4) | (x->effect & 0x0F));
                p[3] = x->param;
                p += 4;
            }
    for (int i = 0; i < 31; i++) {
        if (smp[i].len) memcpy(p, smp[i].data, (size_t)smp[i].len);
        p += smp[i].len;
        free(smp[i].data);
    }

    FILE *f = fopen(path, "wb");
    if (!f || fwrite(buf, 1, total, f) != total) {
        fprintf(stderr, "modwriter: cannot write %s\n", path);
        if (f) fclose(f);
        free(buf);
        return -1;
    }
    fclose(f);
    free(buf);
    printf("wrote %s: %zu bytes (%d patterns, %zu bytes of samples). HONK.\n", path, total,
           NPAT, sample_bytes);
    return 0;
}

/* ------------------------------------------------------------------ */
/* --dump: a tracker screen                                            */
/* ------------------------------------------------------------------ */

static int dump(const char *path) {
    Mod m;
    char err[256];
    if (mod_load(path, &m, err, sizeof err) != 0) {
        fprintf(stderr, "modwriter: %s\n", err);
        return 1;
    }
    printf("+------------------------------------------------------------+\n");
    printf("| %-20s  %-4s  %3d orders  %2d patterns  %6zu bytes |\n", m.title, m.tag,
           m.song_len, m.npat, m.size);
    printf("+------------------------------------------------------------+\n");
    printf(" ## name                    len  vol fine  loop\n");
    for (int i = 0; i < 31; i++) {
        const ModSample *s = &m.s[i];
        if (!s->len) continue;
        printf(" %02X %-22s %5d  %3d %4d  ", i + 1, s->name, s->len, s->volume, s->finetune);
        if (s->loop_len > 2)
            printf("%d+%d\n", s->loop_start, s->loop_len);
        else
            printf("-\n");
    }
    printf("\n order:");
    for (int i = 0; i < m.song_len; i++) printf(" %02d", m.order[i]);
    printf("\n");
    for (int pt = 0; pt < m.npat; pt++) {
        printf("\n pattern %02d    gerald         drums          ting           pad\n", pt);
        for (int r = 0; r < MOD_ROWS; r++) {
            printf(" %02d |", r);
            for (int c = 0; c < MOD_CHANS; c++) {
                ModCell x;
                char nn[4], ss[3], ee[4];
                mod_cell(&m, pt, r, c, &x);
                mod_note_name(x.period, nn);
                if (x.sample)
                    snprintf(ss, sizeof ss, "%02X", x.sample);
                else
                    strcpy(ss, "..");
                if (x.effect || x.param)
                    snprintf(ee, sizeof ee, "%X%02X", x.effect, x.param);
                else
                    strcpy(ee, "...");
                printf(" %s %s %s |", nn, ss, ee);
            }
            printf("\n");
        }
    }
    mod_free(&m);
    return 0;
}

int main(int argc, char **argv) {
    const char *out = "bloop.mod";
    for (int i = 1; i < argc; i++) {
        if (!strcmp(argv[i], "--dump")) return dump(i + 1 < argc ? argv[i + 1] : "bloop.mod");
        if (!strcmp(argv[i], "-o") && i + 1 < argc) {
            out = argv[++i];
        } else {
            fprintf(stderr, "usage: %s [-o out.mod] | --dump [file.mod]\n", argv[0]);
            return 2;
        }
    }
    return write_mod(out) ? 1 : 0;
}

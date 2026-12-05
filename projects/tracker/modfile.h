/* modfile.h: a tiny, strict reader for 4-channel "M.K." ProTracker modules.
 * Header-only; shared by modwriter (--dump), render and test.
 * Layout: 20-byte title, 31 x 30-byte sample headers, song length, restart,
 * 128-byte order table, "M.K.", N x 1024-byte patterns, sample data. */
#ifndef MODFILE_H
#define MODFILE_H

#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MOD_ROWS 64
#define MOD_CHANS 4
#define MOD_HEADER_SIZE 1084 /* 20 + 31*30 + 1 + 1 + 128 + 4 */
#define MOD_PATTERN_SIZE (MOD_ROWS * MOD_CHANS * 4)

/* The real Amiga period table, finetune 0, ProTracker octaves 1..3. */
static const uint16_t MOD_PERIODS[36] = {
    856, 808, 762, 720, 678, 640, 604, 570, 538, 508, 480, 453, /* C-1..B-1 */
    428, 404, 381, 360, 339, 320, 302, 285, 269, 254, 240, 226, /* C-2..B-2 */
    214, 202, 190, 180, 170, 160, 151, 143, 135, 127, 120, 113  /* C-3..B-3 */
};
static const char *const MOD_NOTE_NAMES[12] = {"C-", "C#", "D-", "D#", "E-", "F-",
                                               "F#", "G-", "G#", "A-", "A#", "B-"};

typedef struct {
    char name[23];
    int len;        /* bytes */
    int finetune;   /* -8..7 */
    int volume;     /* 0..64 */
    int loop_start; /* bytes */
    int loop_len;   /* bytes; 2 means "no loop" */
    const int8_t *data;
} ModSample;

typedef struct {
    uint8_t sample;
    uint16_t period;
    uint8_t effect, param;
} ModCell;

typedef struct {
    char title[21];
    ModSample s[31];
    int song_len, restart;
    uint8_t order[128];
    char tag[5];
    int npat;
    uint8_t *raw;
    size_t size;
    size_t expected_size;
} Mod;

static inline int mod_be16(const uint8_t *p) { return (p[0] << 8) | p[1]; }

/* index 0..35 into MOD_PERIODS, or -1 */
static inline int mod_period_index(int period) {
    for (int i = 0; i < 36; i++)
        if (MOD_PERIODS[i] == period) return i;
    return -1;
}

static inline void mod_note_name(int period, char out[4]) {
    int i = mod_period_index(period);
    if (period == 0) {
        strcpy(out, "---");
    } else if (i < 0) {
        strcpy(out, "???");
    } else {
        snprintf(out, 4, "%s%d", MOD_NOTE_NAMES[i % 12], i / 12 + 1);
    }
}

static inline void mod_cell(const Mod *m, int pat, int row, int ch, ModCell *c) {
    const uint8_t *p = m->raw + MOD_HEADER_SIZE + (size_t)pat * MOD_PATTERN_SIZE +
                       (size_t)(row * MOD_CHANS + ch) * 4;
    c->sample = (uint8_t)((p[0] & 0xF0) | (p[2] >> 4));
    c->period = (uint16_t)(((p[0] & 0x0F) << 8) | p[1]);
    c->effect = p[2] & 0x0F;
    c->param = p[3];
}

static inline void mod_free(Mod *m) {
    free(m->raw);
    m->raw = NULL;
}

/* Returns 0 on success; on failure writes a reason into err. */
static inline int mod_load(const char *path, Mod *m, char *err, size_t errlen) {
    memset(m, 0, sizeof *m);
    FILE *f = fopen(path, "rb");
    if (!f) {
        snprintf(err, errlen, "cannot open %s", path);
        return -1;
    }
    fseek(f, 0, SEEK_END);
    long sz = ftell(f);
    fseek(f, 0, SEEK_SET);
    if (sz < MOD_HEADER_SIZE) {
        fclose(f);
        snprintf(err, errlen, "%s is %ld bytes, too small for a MOD header", path, sz);
        return -1;
    }
    m->raw = malloc((size_t)sz);
    m->size = (size_t)sz;
    if (!m->raw || fread(m->raw, 1, m->size, f) != m->size) {
        fclose(f);
        snprintf(err, errlen, "cannot read %s", path);
        mod_free(m);
        return -1;
    }
    fclose(f);
    const uint8_t *r = m->raw;
    memcpy(m->title, r, 20);
    m->title[20] = 0;
    size_t sample_bytes = 0;
    for (int i = 0; i < 31; i++) {
        const uint8_t *h = r + 20 + i * 30;
        ModSample *s = &m->s[i];
        memcpy(s->name, h, 22);
        s->name[22] = 0;
        s->len = mod_be16(h + 22) * 2;
        s->finetune = (h[24] & 0x0F) >= 8 ? (h[24] & 0x0F) - 16 : (h[24] & 0x0F);
        s->volume = h[25];
        s->loop_start = mod_be16(h + 26) * 2;
        s->loop_len = mod_be16(h + 28) * 2;
        sample_bytes += (size_t)s->len;
    }
    m->song_len = r[950];
    m->restart = r[951];
    memcpy(m->order, r + 952, 128);
    memcpy(m->tag, r + 1080, 4);
    m->tag[4] = 0;
    if (memcmp(m->tag, "M.K.", 4) != 0) {
        snprintf(err, errlen, "tag is \"%s\", expected \"M.K.\"", m->tag);
        mod_free(m);
        return -1;
    }
    int maxp = 0;
    for (int i = 0; i < 128; i++)
        if (m->order[i] > maxp) maxp = m->order[i];
    m->npat = maxp + 1;
    m->expected_size = MOD_HEADER_SIZE + (size_t)m->npat * MOD_PATTERN_SIZE + sample_bytes;
    if (m->size < m->expected_size) {
        snprintf(err, errlen, "file is %zu bytes, header promises %zu", m->size,
                 m->expected_size);
        mod_free(m);
        return -1;
    }
    const uint8_t *d = r + MOD_HEADER_SIZE + (size_t)m->npat * MOD_PATTERN_SIZE;
    for (int i = 0; i < 31; i++) {
        m->s[i].data = (const int8_t *)d;
        d += m->s[i].len;
    }
    return 0;
}

#endif

/* test.c: re-reads a .mod and checks it is a well-formed M.K. module.
 * usage: ./test bloop.mod [second.mod]   (second file: must be byte-identical) */
#include "modfile.h"

static int checks = 0, fails = 0;
#define CHECK(cond, ...)                                  \
    do {                                                  \
        checks++;                                         \
        if (!(cond)) {                                    \
            fails++;                                      \
            printf("FAIL: " __VA_ARGS__);                 \
            printf("\n");                                 \
        }                                                 \
    } while (0)

int main(int argc, char **argv) {
    const char *path = argc > 1 ? argv[1] : "bloop.mod";
    Mod m;
    char err[256];
    if (mod_load(path, &m, err, sizeof err) != 0) {
        printf("FAIL: %s\n", err);
        return 1;
    }
    CHECK(!strcmp(m.tag, "M.K."), "tag is %s", m.tag);
    CHECK(!strncmp(m.title, "BLOOPS SEMICOLON", 16), "title is '%s'", m.title);
    CHECK(m.song_len >= 1 && m.song_len <= 128, "song length %d", m.song_len);
    CHECK(m.npat >= 3 && m.npat <= 5, "%d patterns (want 3..5)", m.npat);
    CHECK(m.size == m.expected_size,
          "size %zu != 1084 + %d*1024 + samples = %zu", m.size, m.npat, m.expected_size);
    for (int i = m.song_len; i < 128; i++)
        CHECK(m.order[i] == 0, "unused order slot %d is %d", i, m.order[i]);

    int used = 0;
    for (int i = 0; i < 31; i++) {
        const ModSample *s = &m.s[i];
        CHECK(s->len % 2 == 0, "sample %d length %d is odd", i + 1, s->len);
        CHECK(s->len <= 131070, "sample %d too long", i + 1);
        CHECK(s->volume <= 64, "sample %d volume %d", i + 1, s->volume);
        CHECK(s->finetune == 0, "sample %d finetune %d", i + 1, s->finetune);
        CHECK(s->loop_len >= 2, "sample %d loop length %d (min one word)", i + 1, s->loop_len);
        if (s->len) {
            used++;
            CHECK(s->loop_start + s->loop_len <= s->len || s->loop_len == 2,
                  "sample %d loop %d+%d past end %d", i + 1, s->loop_start, s->loop_len, s->len);
        }
    }
    CHECK(used == 5, "%d samples have data (want 5)", used);

    int notes = 0, effects[16] = {0}, saw_break = 0;
    for (int p = 0; p < m.npat; p++)
        for (int r = 0; r < MOD_ROWS; r++)
            for (int c = 0; c < MOD_CHANS; c++) {
                ModCell x;
                mod_cell(&m, p, r, c, &x);
                if (x.period) {
                    notes++;
                    CHECK(mod_period_index(x.period) >= 0, "pat %d row %d ch %d: period %d not in Amiga table",
                          p, r, c, x.period);
                    CHECK(x.sample >= 1 && x.sample <= 31 && m.s[x.sample - 1].len > 0,
                          "pat %d row %d ch %d: note uses empty sample %d", p, r, c, x.sample);
                }
                if (x.effect || x.param) effects[x.effect]++;
                if (x.effect == 0xD) saw_break = 1;
                if (x.effect == 0xC) CHECK(x.param <= 64, "set volume %d", x.param);
            }
    CHECK(notes > 100, "only %d notes", notes);
    CHECK(effects[0x0] > 0, "no arpeggio");
    CHECK(effects[0xA] > 0, "no volume slide");
    CHECK(effects[0xF] >= 2, "no speed+tempo");
    CHECK(saw_break, "no pattern break");

    if (argc > 2) {
        Mod m2;
        if (mod_load(argv[2], &m2, err, sizeof err) != 0) {
            CHECK(0, "second file: %s", err);
        } else {
            CHECK(m.size == m2.size && !memcmp(m.raw, m2.raw, m.size),
                  "%s and %s differ: output is not deterministic", path, argv[2]);
            mod_free(&m2);
        }
    }
    mod_free(&m);
    printf("%s: %d checks, %d failed. %s\n", path, checks, fails,
           fails ? "Gerald is disappointed." : "HONK OF APPROVAL.");
    return fails ? 1 : 0;
}

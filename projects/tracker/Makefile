CC ?= gcc
CFLAGS ?= -std=c99 -O2 -Wall -Wextra -pedantic
TMP := .test-tmp

all: bloop.mod

modwriter: modwriter.c modfile.h
	$(CC) $(CFLAGS) -o $@ modwriter.c -lm

test-bin: test.c modfile.h
	$(CC) $(CFLAGS) -o $@ test.c

bloop.mod: modwriter
	./modwriter -o bloop.mod

dump: bloop.mod
	./modwriter --dump bloop.mod

test: modwriter test-bin bloop.mod
	mkdir -p $(TMP)
	./modwriter -o $(TMP)/a.mod >/dev/null
	./modwriter -o $(TMP)/b.mod >/dev/null
	./test-bin $(TMP)/a.mod $(TMP)/b.mod
	cmp $(TMP)/a.mod bloop.mod && echo "committed bloop.mod matches a fresh build"
	./modwriter --dump bloop.mod | grep -q 'C-2 04 037' && echo "dump shows the crunch arpeggio"
	@if command -v ffmpeg >/dev/null; then \
	  ffmpeg -v error -i bloop.mod -f null - && echo "ffmpeg (libopenmpt/libmodplug) decodes bloop.mod cleanly"; \
	else echo "ffmpeg not found, skipping the independent check"; fi
	rm -rf $(TMP)

# Renders silently to a file. Never plays anything out loud.
recording: bloop.mod
	mkdir -p recordings
	ffmpeg -v error -y -i bloop.mod -ac 2 -c:a libvorbis -q:a 4 recordings/bloop.ogg

clean:
	rm -rf modwriter test-bin $(TMP)

.PHONY: all dump test recording clean

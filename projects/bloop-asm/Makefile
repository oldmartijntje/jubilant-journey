# Bloop in Assembly. `make` builds work/bloop, `make test` runs test.sh,
# `make clean` sweeps up the crumbs. work/ is git-ignored (projects/*/work/).
AS ?= as
LD ?= ld
OUT := work

all: $(OUT)/bloop

$(OUT)/bloop.o: bloop.s
	@mkdir -p $(OUT)
	$(AS) --64 -mx86-used-note=no -o $@ $<

# -s strips symbols, -z noseparate-code keeps headers+code in one page,
# --build-id=none and -mx86-used-note=no drop notes. every byte counts.
# (code stays read+exec, the bss stays read+write: no RWX shortcuts.)
$(OUT)/bloop: $(OUT)/bloop.o
	$(LD) -s -z noseparate-code --build-id=none -o $@ $<

test: $(OUT)/bloop
	./test.sh $(OUT)/bloop

clean:
	rm -rf $(OUT)

.PHONY: all test clean

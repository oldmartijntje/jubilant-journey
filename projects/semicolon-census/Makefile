# Bloop's Semicolon Census. `make`, `make test`, `make clean`, `make asan`.
CC      ?= gcc
CFLAGS  ?= -Wall -Wextra -Werror -O2 -std=c11 -D_POSIX_C_SOURCE=200809L
SRCS     = census.c scan.c report.c
HDRS     = census.h

census: $(SRCS) $(HDRS)
	$(CC) $(CFLAGS) -o $@ $(SRCS) $(LDFLAGS)

# same thing, with AddressSanitizer + UBSan watching Bloop's table manners
census-asan: $(SRCS) $(HDRS)
	$(CC) -Wall -Wextra -Werror -O1 -g -std=c11 -D_POSIX_C_SOURCE=200809L \
	  -fsanitize=address,undefined -fno-omit-frame-pointer -o $@ $(SRCS)

test: census
	sh ./test.sh ./census

asan: census-asan
	sh ./test.sh ./census-asan

clean:
	rm -f census census-asan

.PHONY: test asan clean

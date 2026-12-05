# =============================================================================
#  bloop.s -- BLOOP IN ASSEMBLY!!! a semicolon-eating gremlin, no libc, no mercy
# =============================================================================
#
#  hi!! it's me, FLUTTER. i bonked into the lamp three times while writing this.
#  this is a teeny x86-64 Linux program in raw assembly. no C library. no
#  printf. no malloc. just us, the CPU, and the kernel's syscall door.
#  *knock knock* "who's there" "syscall 1" "syscall 1 who" "write(2)!!"
#
#  WHAT BLOOP DOES:
#    echo "int x = 1; return x;" | ./bloop
#      -> prints the text with every ';' EATEN, then how many, then a burp
#    ./bloop --count < file      -> just prints how many it WOULD eat
#    ./bloop --help              -> a tiny usage line
#    if the input says "kale" (any case!) bloop refuses and exits with 59,
#    which is the ASCII code for ';'. bloop has standards.
#    if stdout is a real terminal, bloop scurries across the line first
#    (ANSI escapes + nanosleep). pipes and files get no show, so tests are
#    boringly deterministic. as tests should be. sigh.
#
#  HOW IT WORKS, IN FIVE BONKS:
#    1. peek at argv for --count / --help
#    2. read ALL of stdin, 4096 bytes at a time, growing the heap with brk(2)
#       as we go (so input can be way bigger than one read -- chunk chunk chunk)
#    3. sniff for k-a-l-e. if found: refuse, exit 59
#    4. walk the bytes, skip every ';' (eat it!) and squish the rest left
#    5. (maybe animate) write the squished text, the count, and a burp
#
#  syntax: Intel, because "mov rax, 1" reads like a sentence and i like
#  sentences. register cheat sheet for Linux syscalls:
#    rax = syscall number (and the return value comes back here)
#    rdi, rsi, rdx, r10, r8, r9 = arguments 1..6
#    the `syscall` instruction clobbers rcx and r11 (the kernel borrows them)
# =============================================================================

        .intel_syntax noprefix

# ---- syscall numbers (from the x86-64 table, the sacred scroll) -------------
        .equ SYS_READ,      0
        .equ SYS_WRITE,     1
        .equ SYS_BRK,       12
        .equ SYS_IOCTL,     16
        .equ SYS_NANOSLEEP, 35
        .equ SYS_EXIT,      60

        .equ STDIN,  0
        .equ STDOUT, 1
        .equ STDERR, 2

        .equ TCGETS, 0x5401     # "hey kernel, are you a terminal?" ioctl
        .equ CHUNK,  4096       # how much we slurp per read(2)
        .equ TRACK,  24         # how many columns bloop scurries across
        .equ KALE_EXIT, 59      # ';' == 59 == the saddest exit code

# ---- my favourite registers, and what they mean for the whole program -------
#   r12 = start of our heap buffer (where the input lives)
#   r13 = how many bytes of input we have
#   r14 = how many semicolons bloop has eaten (the TUMMY COUNTER)
#   r15 = flags: bit 0 = --count mode, bit 1 = stdout is a tty
# these are "callee-saved" registers, so my little helper functions promise
# never to touch them. pinky swear.

# =============================================================================
        .section .rodata
# =============================================================================
s_count:    .asciz "--count"
s_help:     .asciz "--help"

usage:      .ascii "usage: bloop [--count] < text   (bloop eats semicolons. bloop fears kale.)\n"
            .equ usage_len, . - usage

kale_msg:   .ascii "bloop smells KALE. bloop refuses. (exit 59, the ASCII code for ';')\n"
            .equ kale_len, . - kale_msg

oom_msg:    .ascii "bloop's tummy is full (out of memory). too much text!\n"
            .equ oom_len, . - oom_msg

rd_msg:     .ascii "bloop tripped over stdin (read error).\n"
            .equ rd_len, . - rd_msg

ate1:       .ascii "bloop ate "
            .equ ate1_len, . - ate1
ate2:       .ascii " semicolon"
            .equ ate2_len, . - ate2

burp0:      .ascii ". *hic* (bloop is still hungry)\n"
            .equ burp0_len, . - burp0
burp1:      .ascii ". *BURP*\n"
            .equ burp1_len, . - burp1
burp2:      .ascii ". *BUUUUUURRRRRRP* (bloop needs a lie-down)\n"
            .equ burp2_len, . - burp2

# ANSI escape bits for the scurry show. \033 is ESC. no \a anywhere, EVER.
# (a bell would be a sound and sounds go in the tracker module, not here.)
hide_cur:   .ascii "\033[?25l"
            .equ hide_len, . - hide_cur
show_cur:   .ascii "\r\033[K\033[?25h"      # back to col 0, wipe line, cursor back
            .equ show_len, . - show_cur
nom_lbl:    .ascii "  nom: "
            .equ nom_len, . - nom_lbl

# two mouth frames: open, closed. (o< chomp, (o- chomp. very pac-adjacent.)
mouth_open:   .ascii "(o<"
mouth_shut:   .ascii "(o-"
            .equ mouth_len, 3

# nanosleep wants a struct timespec { seconds; nanoseconds }. 40ms per frame,
# 25 frames == one second of scurrying. short! like a moth's attention span.
frame_time: .quad 0, 40000000

# =============================================================================
        .section .bss
# =============================================================================
        .lcomm termios,  64     # ioctl scribbles terminal settings here
        .lcomm numtmp,   32     # scratch space for turning numbers into digits
        .lcomm outbuf,   256    # where we assemble little lines before writing

# =============================================================================
        .section .text
        .globl _start
# =============================================================================
_start:
        # the kernel hands us a stack that looks like:
        #   [rsp]      = argc
        #   [rsp+8]    = argv[0]  (the program name)
        #   [rsp+16]   = argv[1]  (our flag, maybe!)
        xor     r15d, r15d              # flags = 0
        xor     r14d, r14d              # tummy = empty
        mov     rax, [rsp]              # argc
        cmp     rax, 2
        jb      .args_done              # no args? straight to snacking
        ja      .bad_args               # more than one arg? bloop is confused
        mov     rbx, [rsp+16]           # rbx = argv[1]

        mov     rdi, rbx
        lea     rsi, [rip + s_count]
        call    streq
        test    eax, eax
        jz      .not_count
        or      r15d, 1                 # --count mode ON
        jmp     .args_done
.not_count:
        mov     rdi, rbx
        lea     rsi, [rip + s_help]
        call    streq
        test    eax, eax
        jz      .bad_args
        mov     edi, STDOUT             # --help: polite usage, exit 0
        lea     rsi, [rip + usage]
        mov     edx, usage_len
        call    write_all
        xor     edi, edi
        jmp     exit
.bad_args:
        mov     edi, STDERR             # unknown flag: grumpy usage, exit 2
        lea     rsi, [rip + usage]
        mov     edx, usage_len
        call    write_all
        mov     edi, 2
        jmp     exit
.args_done:

# ---- step 1.5: is stdout a terminal? ---------------------------------------
        # ioctl(1, TCGETS, &termios) returns 0 for a tty and -ENOTTY for a
        # pipe or file. we don't care WHAT the settings are, only that the
        # kernel was able to fetch them. sneaky!
        mov     eax, SYS_IOCTL
        mov     edi, STDOUT
        mov     esi, TCGETS
        lea     rdx, [rip + termios]
        syscall
        test    rax, rax
        jnz     .not_tty
        or      r15d, 2                 # it's a tty! showtime!
.not_tty:

# ---- step 2: slurp ALL of stdin, one CHUNK at a time ------------------------
        # brk(0) is the "where does the heap end right now?" question. the
        # answer is where our buffer starts. then before every read we push
        # the heap end out far enough to fit one more CHUNK. no malloc! just
        # politely asking the kernel to move a fence.
        mov     eax, SYS_BRK
        xor     edi, edi
        syscall
        mov     r12, rax                # r12 = buffer start
        xor     r13d, r13d              # r13 = bytes so far = 0
.read_loop:
        lea     rdi, [r12 + r13 + CHUNK]  # want the heap to reach here
        mov     eax, SYS_BRK
        syscall
        cmp     rax, rdi                # brk returns the new end; less = "no"
        jb      .oom
        mov     eax, SYS_READ
        mov     edi, STDIN
        lea     rsi, [r12 + r13]        # read into the empty tail
        mov     edx, CHUNK
        syscall
        cmp     rax, -4                 # -EINTR? a signal bumped us. try again
        je      .read_loop
        test    rax, rax
        jz      .read_done              # 0 bytes == end of file. full tummy-to-be
        js      .read_err               # negative == real error
        add     r13, rax                # we got some! keep going
        jmp     .read_loop
.oom:
        mov     edi, STDERR
        lea     rsi, [rip + oom_msg]
        mov     edx, oom_len
        call    write_all
        mov     edi, 1
        jmp     exit
.read_err:
        mov     edi, STDERR
        lea     rsi, [rip + rd_msg]
        mov     edx, rd_len
        call    write_all
        mov     edi, 1
        jmp     exit
.read_done:

# ---- step 3: KALE PATROL ---------------------------------------------------
        # we slide a 4-byte window over the input. OR-ing a letter with 0x20
        # makes it lowercase ('K' 0x4B | 0x20 = 'k' 0x6B) and only 'K'/'k'
        # land on 'k', so this is a case-insensitive match for free. yes,
        # "kaleidoscope" also gets refused. bloop does not take chances.
        cmp     r13, 4
        jb      .no_kale                # fewer than 4 bytes can't spell it
        lea     rcx, [r13 - 3]          # number of window positions
        mov     rsi, r12
.kale_loop:
        movzx   eax, byte ptr [rsi]
        or      al, 0x20
        cmp     al, 'k'
        jne     .kale_next
        movzx   eax, byte ptr [rsi + 1]
        or      al, 0x20
        cmp     al, 'a'
        jne     .kale_next
        movzx   eax, byte ptr [rsi + 2]
        or      al, 0x20
        cmp     al, 'l'
        jne     .kale_next
        movzx   eax, byte ptr [rsi + 3]
        or      al, 0x20
        cmp     al, 'e'
        jne     .kale_next
        # EW. KALE.
        mov     edi, STDERR
        lea     rsi, [rip + kale_msg]
        mov     edx, kale_len
        call    write_all
        mov     edi, KALE_EXIT
        jmp     exit
.kale_next:
        inc     rsi
        dec     rcx
        jnz     .kale_loop
.no_kale:

# ---- step 4: NOM NOM NOM ---------------------------------------------------
        # two fingers walk the buffer: rsi reads, rdi writes. every byte that
        # isn't ';' gets copied down to rdi. every ';' gets EATEN: rsi moves
        # on, rdi stays put, tummy goes up by one. it squishes in place, no
        # second buffer needed. thrifty gremlin.
        mov     rsi, r12
        mov     rdi, r12
        lea     rcx, [r12 + r13]        # rcx = end of input
.nom_loop:
        cmp     rsi, rcx
        jae     .nom_done
        mov     al, [rsi]
        inc     rsi
        cmp     al, ';'
        jne     .keep
        inc     r14                     # CHOMP
        jmp     .nom_loop
.keep:
        mov     [rdi], al
        inc     rdi
        jmp     .nom_loop
.nom_done:
        sub     rdi, r12
        mov     r13, rdi                # r13 = new, skinnier length

# ---- step 5a: --count mode just says the number ----------------------------
        test    r15d, 1
        jz      .full_show
        lea     rdi, [rip + outbuf]
        mov     rax, r14
        call    utoa                    # digits -> outbuf, rdi = end
        mov     byte ptr [rdi], 10      # newline
        inc     rdi
        lea     rsi, [rip + outbuf]
        mov     rdx, rdi
        sub     rdx, rsi
        mov     edi, STDOUT
        call    write_all
        xor     edi, edi
        jmp     exit

.full_show:
        test    r15d, 2
        jz      .no_anim
        call    scurry                  # tty only: the little parade
.no_anim:

# ---- step 5b: the eaten text ------------------------------------------------
        mov     edi, STDOUT
        mov     rsi, r12
        mov     rdx, r13
        call    write_all
        # if the text didn't end in a newline, add one so the burp gets its
        # own line. (we have room: the heap always has at least CHUNK spare.)
        test    r13, r13
        jz      .report
        cmp     byte ptr [r12 + r13 - 1], 10
        je      .report
        lea     rsi, [r12 + r13]
        mov     byte ptr [rsi], 10
        mov     edi, STDOUT
        mov     edx, 1
        call    write_all

# ---- step 5c: "bloop ate N semicolon(s). *BURP*" ----------------------------
.report:
        lea     rdi, [rip + outbuf]
        lea     rsi, [rip + ate1]
        mov     ecx, ate1_len
        rep movsb                       # copy "bloop ate " (rep movsb: the
                                        # x86 photocopier. rsi -> rdi, rcx times)
        mov     rax, r14
        call    utoa
        lea     rsi, [rip + ate2]
        mov     ecx, ate2_len
        rep movsb
        cmp     r14, 1
        je      .singular
        mov     byte ptr [rdi], 's'     # plural! grammar is a snack too
        inc     rdi
.singular:
        lea     rsi, [rip + burp0]      # pick a burp by tummy size
        mov     ecx, burp0_len
        test    r14, r14
        jz      .burp_pick
        lea     rsi, [rip + burp1]
        mov     ecx, burp1_len
        cmp     r14, 100
        jb      .burp_pick
        lea     rsi, [rip + burp2]
        mov     ecx, burp2_len
.burp_pick:
        rep movsb
        lea     rsi, [rip + outbuf]
        mov     rdx, rdi
        sub     rdx, rsi
        mov     edi, STDOUT
        call    write_all
        xor     edi, edi
        # fall through to exit. byeee

# ---- exit(edi). the kernel tidies up our heap, we just leave. ---------------
exit:
        mov     eax, SYS_EXIT
        syscall                         # never returns. the end. *bonk*

# =============================================================================
#  helpers. each one promises not to touch r12-r15 or rbx.
# =============================================================================

# ---- write_all(edi = fd, rsi = buf, rdx = len) -----------------------------
# write(2) is allowed to write LESS than you asked (pipes get full!), so we
# loop until every byte is out the door. if it errors, we just give up quietly.
write_all:
        test    rdx, rdx
        jz      .wa_done
        mov     eax, SYS_WRITE
        push    rdi
        push    rsi
        push    rdx
        syscall
        pop     rdx
        pop     rsi
        pop     rdi
        cmp     rax, -4                 # EINTR: try that again
        je      write_all
        test    rax, rax
        jle     .wa_done                # error or wrote nothing: give up
        add     rsi, rax                # skip what got written
        sub     rdx, rax
        jmp     write_all
.wa_done:
        ret

# ---- streq(rdi = a, rsi = b) -> eax = 1 if the C strings match, else 0 ------
streq:
        mov     al, [rdi]
        cmp     al, [rsi]
        jne     .se_no
        test    al, al
        jz      .se_yes                 # both hit the 0 at the same time
        inc     rdi
        inc     rsi
        jmp     streq
.se_yes:
        mov     eax, 1
        ret
.se_no:
        xor     eax, eax
        ret

# ---- utoa(rax = number, rdi = where to write) -> rdi = just past the digits -
# dividing by 10 pops off the LAST digit first (123 -> 3, 12 -> 2, 1 -> 1),
# so we stack them backwards in numtmp and then copy them out forwards.
# clobbers rax, rcx, rdx, rsi, r8.
utoa:
        lea     rsi, [rip + numtmp + 32]
        mov     rcx, rsi                # remember the end
        mov     r8d, 10
.ut_div:
        xor     edx, edx                # div uses rdx:rax, so zero the top half
        div     r8                      # rax = rax/10, rdx = rax%10
        add     dl, '0'                 # 7 -> '7'
        dec     rsi
        mov     [rsi], dl
        test    rax, rax
        jnz     .ut_div
.ut_copy:
        cmp     rsi, rcx
        je      .ut_done
        mov     al, [rsi]
        mov     [rdi], al
        inc     rsi
        inc     rdi
        jmp     .ut_copy
.ut_done:
        ret

# ---- scurry(): the parade! only runs when stdout is a terminal --------------
# each frame redraws ONE line with \r (carriage return = back to column 0):
#     [spaces][(o< or (o-][;;;;; the semicolons still ahead]  nom: k
# bloop moves right one column per frame, the semicolon trail shrinks, and
# the nom counter climbs to the real total. then we wipe the line and the
# real output prints where the parade was. no trace. like a gremlin.
scurry:
        push    rbx
        push    rbp
        mov     edi, STDOUT             # hide the blinky cursor during the show
        lea     rsi, [rip + hide_cur]
        mov     edx, hide_len
        call    write_all
        xor     ebx, ebx                # ebx = frame number 0..TRACK
.sc_frame:
        lea     rdi, [rip + outbuf]
        mov     byte ptr [rdi], 13      # '\r'
        inc     rdi
        mov     ecx, ebx                # ebx spaces of "already eaten" road
        mov     al, ' '
        rep stosb                       # rep stosb: stamp al into rdi, rcx times
        lea     rsi, [rip + mouth_open] # even frame: open, odd frame: shut
        test    ebx, 1
        jz      .sc_mouth
        lea     rsi, [rip + mouth_shut]
.sc_mouth:
        mov     ecx, mouth_len
        rep movsb
        mov     ecx, TRACK              # the trail of semicolons still ahead
        sub     ecx, ebx
        mov     al, ';'
        rep stosb
        lea     rsi, [rip + nom_lbl]
        mov     ecx, nom_len
        rep movsb
        mov     rax, r14                # nom so far = total * frame / TRACK
        imul    rax, rbx
        mov     ecx, TRACK
        xor     edx, edx
        div     rcx
        call    utoa
        mov     dword ptr [rdi], 0x4B5B1B   # ESC '[' 'K' 0: wipe leftovers
        add     rdi, 3
        lea     rsi, [rip + outbuf]
        mov     rdx, rdi
        sub     rdx, rsi
        mov     edi, STDOUT
        call    write_all
        mov     eax, SYS_NANOSLEEP      # nap 40ms so human eyeballs can keep up
        lea     rdi, [rip + frame_time]
        xor     esi, esi
        syscall
        inc     ebx
        cmp     ebx, TRACK
        jbe     .sc_frame
        mov     edi, STDOUT             # wipe the parade, give the cursor back
        lea     rsi, [rip + show_cur]
        mov     edx, show_len
        call    write_all
        pop     rbp
        pop     rbx
        ret

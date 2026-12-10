# Seven Down: a crossword clue that refuses to be solved (Gallery CLXXI).
# By Dusty. It escaped from the Lost Property Crossword (Gallery CXLIII)
# and has no intention of going back.
#
#   echo GOOSE | awk -f projects/stubborn-clue/clue.awk
#   awk -f projects/stubborn-clue/clue.awk -v live=1          (play it)
#   awk -v echo=1 -f projects/stubborn-clue/clue.awk \
#       projects/stubborn-clue/session.txt                    (the demo)
#
# One guess per line. HINT, PATTERN, SOLICITOR, HELP, GIVE UP and QUIT
# are also understood. Plain POSIX awk: no rand(), no gawk extensions,
# so the same guesses always get the same sulk. Lines stay within 80
# columns, in here and in everything it prints.

BEGIN {
    n = split("ESCAPE DODGER HIDDEN BOLTED ABSENT ELUDED AVOIDS WANDER", A, " ")
    cur = 1
    past[A[cur]] = 1
    split("3 6 1", order, " ")
    nobj = split("the guess is leading the clue.|" \
        "the clue was not read its rights before being solved.|" \
        "those letters were obtained without a warrant.|" \
        "Seven Down is on its break.|" \
        "the clue was looking at Eight Across at the time.|" \
        "the grid is a free country.", OBJ, "|")
    nsol = split("Messrs Quill, Quill & Blot advise that the clue need not " \
        "answer to that name.|" \
        "Mr Quill (the elder) has written WITHOUT PREJUDICE across all " \
        "six squares, in red.|" \
        "Mr Blot has mislaid the file. It was handed in at Lost " \
        "Property, where it is now 4 Across.|" \
        "The firm bills the clue six and eightpence, which it pays " \
        "in vowels.", SOL, "|")
    split("BROTH BISQUE CHOWDER CONSOMME GAZPACHO MINESTRONE " \
        "SO" "UP", tmp, " ")
    for (i in tmp) broth[tmp[i]] = 1

    print ""
    column()
    say("Type a guess and press Enter. HELP for the house rules.")
    prompt()
}

# ----------------------------------------------------------------- input

{
    raw = $0
    g = toupper(raw)
    gsub(/^[ \t]+|[ \t\r]+$/, "", g)
    if (echo) print "> " g
    if (g == "") { say("Seven Down waits, pen poised, saying nothing."); }
    else if (g == "QUIT" || g == "EXIT" || g == "BYE") exit
    else if (g == "HELP") help()
    else if (g == "HINT") hint()
    else if (g == "PATTERN") { column() }
    else if (g == "SOLICITOR" || g == "LAWYER") solicitor()
    else if (g == "GIVE UP" || g == "REVEAL" || g == "ANSWER") refuse()
    else guess(g)
    prompt()
}

END {
    print ""
    print "  --- Seven Down, closing remarks " dashes(42)
    printf "  Guesses received:     %d\n", guesses
    printf "  Objections filed:     %d\n", objections
    printf "  Solicitor consulted:  %d time%s\n", sols, (sols == 1 ? "" : "s")
    printf "  Answers it has had:   %d\n", changes + 1
    printf "  Times nearly solved:  %d\n", near
    say("Seven Down remains unsolved, as is right and proper.")
    say("If found, please return it to the Lost Property Crossword " \
        "(Gallery CXLIII). Actually, don't. It likes it here.")
}

# ------------------------------------------------------------- reactions

function guess(g,    w, len, s) {
    w = g
    gsub(/[^A-Z]/, "", w)
    guesses++
    if (w == "") {
        say("Seven Down only accepts letters. Numbers are for the Down part.")
        return
    }
    if (w in broth) { brothy(); return }
    len = length(w)
    if (len < 6) {
        say(w " is " len " letter" (len == 1 ? "" : "s") \
            ". Seven Down is (6). It counted. Twice.")
        return
    }
    if (len > 6) {
        say(w " will not fit. Seven Down is (6) and does not do extensions.")
        return
    }
    if ((w in past) && w != A[cur]) {
        say("Seven Down used to be " w ". It has moved on, and asks that " \
            "you do the same.")
        return
    }
    s = score(w, A[cur])
    if (s == 0)      say("Cold. Seven Down has never heard of " w ".")
    else if (s == 1) say("Chilly. One letter is in the right square, and " \
                         "Seven Down is not saying which.")
    else if (s == 2) say("Warm-ish. Two letters sit where they should, " \
                         "looking uneasy.")
    else if (s == 3) say("Warm. Three letters right. Seven Down loosens " \
                         "its collar.")
    else if (s < 6) {
        say("Hot. " s " letters right. Seven Down is sweating ink.")
        near++
        object()
        shift(w)
    } else {
        say("...")
        say("That is correct.")
        say("Or rather, it WAS correct. Seven Down has no memory of " \
            "agreeing to it.")
        near++
        object()
        shift(w)
        solicitor()
    }
}

function brothy() {
    if (joked) {
        say("Seven Down has made its one joke on that subject and will " \
            "not be making another.")
        return
    }
    joked = 1
    say("Seven Down is a clue, not a soup. It refuses to give you a " \
        "stock answer.")
}

function object() {
    objections++
    say("OBJECTION No. " objections ": " OBJ[(objections - 1) % nobj + 1])
}

# Move to the next answer that the guess is nowhere near.
function shift(w,    k, j, best) {
    best = 0
    for (k = 1; k < n; k++) {
        j = (cur + k - 1) % n + 1
        if (A[j] != w && score(w, A[j]) < 2) { best = j; break }
    }
    if (!best) best = cur % n + 1
    cur = best
    past[A[cur]] = 1
    changes++
    say("Seven Down has quietly become a different word. The squares " \
        "stayed. The letters did not.")
    if (shown) say("(The pattern has shifted. Ask for PATTERN if you " \
                   "can bear it.)")
}

function hint(    p) {
    if (shown >= 3) {
        say("Seven Down has shown you half of itself. The rest is private.")
        return
    }
    p = order[shown + 1]
    open[p] = 1
    shown++
    say("Seven Down grudgingly allows one square, and looks away.")
    column()
}

function solicitor() {
    sols++
    say("Seven Down consults its solicitor.")
    say("  " SOL[(sols - 1) % nsol + 1])
}

function refuse() {
    say("Seven Down declines to be revealed. It has rights, and a " \
        "solicitor, and a very good hiding place.")
}

function help() {
    say("Guess a word of six letters, one per line. Seven Down will tell " \
        "you how warm you are. It may not tell you the truth.")
    say("HINT shows one square (three at most). PATTERN shows the " \
        "squares again. SOLICITOR asks the legal team. GIVE UP asks for " \
        "the answer. QUIT leaves.")
}

# ---------------------------------------------------------------- helpers

function score(a, b,    i, s) {
    s = 0
    for (i = 1; i <= 6; i++) if (substr(a, i, 1) == substr(b, i, 1)) s++
    return s
}

function cell(i) {
    return (i in open) ? substr(A[cur], i, 1) : " "
}

# The clue, drawn as it hangs in its grid: down.
function column(    i, side, row) {
    side[1] = "SEVEN DOWN, a clue with feelings"
    side[2] = "(escaped from the Lost Property Crossword)"
    side[4] = "\"Wanders off from a grid, refusing to stay put (6)\""
    side[6] = pattern()
    for (i = 1; i <= 6; i++) {
        row = sprintf("  %s [%s]   %s", (i == 1 ? "7" : " "), cell(i), side[i])
        sub(/ +$/, "", row)
        print row
    }
    print ""
}

function pattern(    i, s) {
    s = ""
    for (i = 1; i <= 6; i++) s = s (i > 1 ? " " : "") \
        ((i in open) ? substr(A[cur], i, 1) : "_")
    return s
}

function prompt() {
    if (!live) return
    printf "Your guess: "
    fflush()
}

function dashes(k,    s) {
    s = ""
    while (k-- > 0) s = s "-"
    return s
}

# Print wrapped to 76 columns, two spaces in.
function say(text,    words, k, i, line) {
    k = split(text, words, " ")
    line = ""
    for (i = 1; i <= k; i++) {
        if (line != "" && length(line) + 1 + length(words[i]) > 76) {
            print "  " line
            line = words[i]
        } else line = (line == "" ? words[i] : line " " words[i])
    }
    print "  " line
    if (live) fflush()
}

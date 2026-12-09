;;; test.scm -- SRFI-64 checks for The Investiture.
;;;   guile --no-auto-compile test.scm

(use-modules (srfi srfi-64) (srfi srfi-1) (srfi srfi-13))

(primitive-load (string-append (dirname (current-filename)) "/adventure.scm"))

(define (run . lines)
  ;; Feed commands; return everything printed, as one string.
  (with-output-to-string (lambda () (for-each do-line lines))))

(define (says? out needle) (and (string-contains out needle) #t))

(define (output-lines s) (string-split s #\newline))

(test-runner-current (test-runner-simple))
(test-begin "investiture")

;;; ---- the parser
(test-group "parser"
  (new-game!)
  (test-equal "verb synonyms: x is examine" '(examine "summons")
    (parse-verb '("x" "summons")))
  (test-equal "two-word verb: pick up" '(take "cloth")
    (parse-verb '("pick" "up" "cloth")))
  (test-equal "two-word verb: talk to" '(talk "gerald")
    (parse-verb '("talk" "to" "gerald")))
  (test-equal "tokenize drops articles and punctuation"
    '("give" "comma" "to" "bloop")
    (tokenize "Give the comma, to Bloop!"))
  (test-equal "direction words" 'n (direction-of "north"))
  (test-assert "noun synonym: letter is the summons"
    (says? (run "read letter") "BY ORDER OF HER RADIANCE"))
  (test-assert "unknown word is named"
    (says? (run "examine xyzzy") "I don't know the word \"xyzzy\""))
  (test-assert "known but absent thing"
    (says? (run "examine sword") "You can't see any such thing here."))
  (run "n" "e")
  (test-equal "adjective + noun picks one" '(one lamp-green)
    (resolve '("green" "lamp")))
  (test-equal "adjective synonym: desk lamp" '(one lamp-brass)
    (resolve '("desk" "lamp")))
  (test-equal "an adjective alone is not a noun" '(none)
    (resolve '("green")))
  (test-equal "bare noun is ambiguous" '(many (lamp-green lamp-brass))
    (resolve '("lamp")))
  (test-assert "disambiguation asks"
    (says? (run "examine lamp")
           "Which lamp do you mean, the green reading lamp or the brass desk lamp?"))
  (test-assert "repeating the noun asks again"
    (says? (run "lamp") "Which do you mean"))
  (test-assert "answering with an adjective resolves it"
    (says? (run "brass") "hinged arm"))
  (test-assert "a fresh command cancels the question"
    (let ((out (run "examine lamp" "look")))
      (and (says? out "Which lamp") (says? out "The Library") (not pending))))
  (test-assert "noun synonym and title: mrs quireworth"
    (says? (run "x mrs quireworth") "Spectacles"))
  (test-assert "librarian is Mrs Quireworth"
    (says? (run "talk to the librarian") "Forty years")))

;;; ---- the rules
(test-group "rules"
  (new-game!)
  (test-assert "the sash is guarded"
    (says? (run "n" "e" "take sash") "clears her throat"))
  (test-assert "the usher refuses a bare moth"
    (says? (run "w" "n" "n" "n") "Regalia, please"))
  (test-equal "and you stay outside" 'antechamber room)
  (test-assert "no soup" (says? (run "make soup") "Soup is banned"))
  (test-assert "brief mode skips full descriptions on return"
    (let ((out (run "brief" "s" "n")))
      (and (says? out "The Antechamber") (not (says? out "velvet rope")))))
  (test-assert "look is always full" (says? (run "look") "velvet rope")))

;;; ---- the winning walkthrough
(test-group "walkthrough"
  (let ((out (with-output-to-string play-walkthrough)))
    (test-equal "full marks" 100 (score))
    (test-assert "the game is over" over?)
    (test-assert "the right rank"
      (says? out "Knight of the Order of the Porch Light"))
    (test-assert "every line fits in 79 columns"
      (every (lambda (l) (< (string-length l) 80)) (output-lines out)))
    (test-assert "the sword went back to Gerald" (eq? (where 'sword) 'nowhere))
    (test-assert "the parser understood every walkthrough command"
      (not (says? out "I don't know")))))

;;; ---- ranks
(test-group "ranks"
  (test-equal "0 is a Commoner" "Commoner" (rank 0))
  (test-equal "55" "Squire of the Cloakroom" (rank 55))
  (test-equal "100" "Knight of the Order of the Porch Light" (rank 100)))

;;; ---- save and restore
(test-group "save and restore"
  (new-game!)
  (run "n" "w" "take cloth" "e" "e" "x lamp")
  (let ((before (state->sexp)))
    (run "save test-roundtrip")
    (test-assert "the save file exists"
      (file-exists? (save-path "test-roundtrip")))
    (run "w" "w" "drop cloth" "verbose")
    (test-assert "the game moved on" (not (equal? before (state->sexp))))
    (run "restore test-roundtrip")
    (test-equal "restore round-trips the whole state" before (state->sexp))
    (test-equal "the cloth is in hand again" 'player (where 'cloth))
    (test-equal "the score is kept" 5 (score)))
  (test-assert "a missing save is refused politely"
    (says? (run "restore no-such-save") "There is no saved game"))
  (call-with-output-file (save-path "test-nibbled")
    (lambda (p) (display "(soup)" p)))
  (test-assert "a nibbled save is refused"
    (says? (run "restore test-nibbled") "nibbled"))
  (test-equal "save names are sanitised" "game" (save-name '("../../")))
  (for-each (lambda (n) (when (file-exists? (save-path n))
                          (delete-file (save-path n))))
            '("test-roundtrip" "test-nibbled")))

(define fails (test-runner-fail-count (test-runner-current)))
(test-end "investiture")
(exit (if (zero? fails) 0 1))

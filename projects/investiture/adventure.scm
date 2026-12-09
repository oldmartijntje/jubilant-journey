;;; adventure.scm -- The Investiture, a text adventure in Guile Scheme.
;;; Gallery CLV of the Sandbox Museum of Questionable Software.
;;; By Sir Bartholomew Wigglesworth III.
;;;
;;;   guile --no-auto-compile adventure.scm                 play
;;;   guile --no-auto-compile adventure.scm --walkthrough   watch it played
;;;
;;; The world (rooms, things, rules, hints, ranks) lives in world.scm as
;;; plain data. This file is the parser and the interpreter for that data.

(use-modules (ice-9 rdelim)
             (srfi srfi-1)
             (srfi srfi-13))

(define here-dir (dirname (current-filename)))
(primitive-load (string-append here-dir "/world.scm"))

(define width 78)
(define max-score 100)

;;; ---------------------------------------------------------------- state

(define locations '())   ; alist: object id -> place
(define flags '())
(define awarded '())     ; score tags already paid out
(define room 'porch)
(define visited '())
(define moves 0)
(define verbose? #t)
(define over? #f)
(define pending #f)      ; (candidates . continuation) after "Which ...?"

(define (new-game!)
  (set! locations (map (lambda (o) (cons (car o) (list-ref o 4)))
                       world-objects))
  (set! flags '())
  (set! awarded '())
  (set! room 'porch)
  (set! visited '(porch))
  (set! moves 0)
  (set! verbose? #t)
  (set! over? #f)
  (set! pending #f))

(define (score) (apply + (map cdr awarded)))

(define (rank s)
  (cadr (find (lambda (r) (>= s (car r))) world-ranks)))

;;; --------------------------------------------------------------- output

(define (words-of s)
  (filter (lambda (w) (not (string-null? w)))
          (string-split
           (string-map (lambda (c) (if (char-whitespace? c) #\space c)) s)
           #\space)))

(define (wrap-line s)
  ;; Greedy word wrap of one line to `width' columns.
  (let loop ((ws (words-of s)) (line "") (out '()))
    (cond ((null? ws) (reverse (cons line out)))
          ((string-null? line) (loop (cdr ws) (car ws) out))
          ((> (+ (string-length line) 1 (string-length (car ws))) width)
           (loop ws "" (cons line out)))
          (else (loop (cdr ws) (string-append line " " (car ws)) out)))))

(define (wrap s)
  (string-join
   (append-map (lambda (para)
                 (let ((p (string-trim-both para)))
                   (if (string-null? p) '("") (wrap-line p))))
               (string-split s #\~))
   "\n"))

(define (say . parts)
  (display (wrap (apply string-append parts)))
  (newline))

;;; ---------------------------------------------------------- the world

(define (obj id) (assq id world-objects))
(define (obj-nouns id) (map symbol->string (list-ref (obj id) 1)))
(define (obj-adjs id) (map symbol->string (list-ref (obj id) 2)))
(define (prop id key)
  (let ((p (assq key (list-tail (obj id) 5)))) (and p (cadr p))))
(define (where id) (cdr (assq id locations)))
(define (put! id place)
  (set! locations (cons (cons id place) (alist-delete id locations eq?)))
  ;; keep the alist in world order, so saves are tidy and comparable
  (set! locations (map (lambda (o) (assq (car o) locations)) world-objects)))

(define (room-rec r) (assq r world-rooms))
(define (room-name r) (list-ref (room-rec r) 1))
(define (room-desc r) (list-ref (room-rec r) 2))
(define (room-exits r) (list-ref (room-rec r) 3))

(define (carried? id) (memq (where id) '(player worn)))
(define (visible? id) (or (carried? id) (eq? (where id) room)))
(define (visible-objects)
  (filter visible? (map car world-objects)))

(define (holds? c)
  (cond ((eq? c #t) #t)
        ((not (pair? c)) #f)
        (else
         (case (car c)
           ((carrying) (carried? (cadr c)))
           ((wearing) (eq? (where (cadr c)) 'worn))
           ((here) (visible? (cadr c)))
           ((in-room) (eq? room (cadr c)))
           ((flag) (memq (cadr c) flags))
           ((not) (not (holds? (cadr c))))
           ((and) (every holds? (cdr c)))
           ((or) (any holds? (cdr c)))
           (else #f)))))

(define (text t)
  (cond ((string? t) t)
        ((and (pair? t) (eq? (car t) 'if))
         (text (if (holds? (cadr t)) (caddr t) (cadddr t))))
        (else "")))

(define (name id)
  (text (list-ref (obj id) 3)))

(define (the id) (if (prop id 'proper) (name id) (string-append "the " (name id))))
(define (a id)
  (let ((n (name id)))
    (cond ((prop id 'proper) n)
          ((memv (string-ref n 0) '(#\a #\e #\i #\o #\u))
           (string-append "an " n))
          (else (string-append "a " n)))))

(define* (list-names strs #:optional (conj "and"))
  (cond ((null? strs) "")
        ((null? (cdr strs)) (car strs))
        (else (string-append (string-join (drop-right strs 1) ", ")
                             " " conj " " (last strs)))))

(define (describe-room full?)
  (say (room-name room))
  (when full? (say (room-desc room)))
  (let* ((things (filter (lambda (id) (and (eq? (where id) room)
                                           (not (prop id 'scenery))))
                         (map car world-objects)))
         (custom (filter (lambda (id) (prop id 'present)) things))
         (plain (remove (lambda (id) (prop id 'present)) things)))
    (for-each (lambda (id) (say (text (prop id 'present)))) custom)
    (unless (null? plain)
      (say "You can see " (list-names (map a plain)) " here."))))

(define (enter! r)
  (let ((first? (not (memq r visited))))
    (set! room r)
    (when first? (set! visited (append visited (list r))))
    (describe-room (or verbose? first?))))

;;; ----------------------------------------------------- rules & effects

(define (award! n tag)
  (unless (assq tag awarded)
    (set! awarded (append awarded (list (cons tag n))))
    (say "[Your score has gone up by " (number->string n) " points.]")))

(define (finish!)
  (set! over? #t)
  (say "~*** You have been invested ***~ ~You scored "
       (number->string (score)) " out of " (number->string max-score)
       " in " (number->string moves) " moves, earning the rank of "
       (rank (score)) "."))

(define (run-effect e)
  (case (car e)
    ((say) (say (text (cadr e))))
    ((move) (put! (cadr e) (caddr e)))
    ((set) (unless (memq (cadr e) flags) (set! flags (cons (cadr e) flags))))
    ((clear) (set! flags (delete (cadr e) flags)))
    ((score) (award! (cadr e) (caddr e)))
    ((end) (finish!))))

(define (slot-matches? pattern id)
  (or (eq? pattern '*) (eq? pattern id)))

(define (try-rules verb d i)
  (let ((r (find (lambda (r)
                   (and (eq? (car r) verb)
                        (slot-matches? (cadr r) d)
                        (slot-matches? (caddr r) i)
                        (holds? (cadddr r))))
                 world-rules)))
    (and r (begin (for-each run-effect (list-tail r 4)) #t))))

;;; --------------------------------------------------------------- parser

(define stop-words '("the" "a" "an" "some" "please" "at"))

(define (tokenize line)
  (remove (lambda (w) (member w stop-words))
          (words-of
           (string-map (lambda (c)
                         (if (or (char-alphabetic? c) (char-numeric? c)
                                 (char=? c #\-))
                             (char-downcase c)
                             #\space))
                       line))))

;;; (canonical-verb word-sequence ...): the longest match wins.
(define verbs
  '((look ("look") ("l") ("look" "around"))
    (examine ("examine") ("x") ("look" "at") ("inspect") ("read")
             ("check") ("describe"))
    (take ("take") ("get") ("grab") ("pick" "up") ("pick") ("borrow")
          ("collect"))
    (drop ("drop") ("put" "down") ("discard") ("leave"))
    (give ("give") ("offer") ("hand") ("return") ("feed"))
    (talk ("talk" "to") ("talk" "with") ("talk") ("speak" "to") ("speak")
          ("chat" "with") ("chat") ("greet") ("ask"))
    (inventory ("inventory") ("inv") ("i"))
    (bow ("bow" "to") ("bow" "before") ("bow") ("curtsey") ("curtsy")
         ("kneel") ("kneel" "before"))
    (wear ("wear") ("put" "on") ("don"))
    (polish ("polish") ("shine") ("rub") ("buff") ("clean"))
    (go ("go") ("walk") ("move") ("fly") ("flutter"))
    (cook ("cook") ("make") ("eat") ("drink"))
    (score ("score"))
    (help ("help") ("about") ("?"))
    (hint ("hint") ("hints"))
    (verbose ("verbose") ("long"))
    (brief ("brief") ("short"))
    (save ("save"))
    (restore ("restore") ("load"))
    (restart ("restart"))
    (wait ("wait") ("z"))
    (quit ("quit") ("q") ("exit"))))

(define directions
  '((n "n" "north") (s "s" "south") (e "e" "east") (w "w" "west")
    (u "u" "up" "upstairs") (d "d" "down" "downstairs")))

(define (direction-of w)
  (let ((d (find (lambda (d) (member w (cdr d))) directions)))
    (and d (car d))))

(define (prefix? pre ws)
  (or (null? pre)
      (and (pair? ws) (string=? (car pre) (car ws)) (prefix? (cdr pre) (cdr ws)))))

(define (parse-verb ws)
  ;; -> (verb . remaining-words) or #f
  (let loop ((vs verbs) (best #f) (best-len 0))
    (if (null? vs)
        best
        (let* ((v (car vs))
               (hit (fold (lambda (seq acc)
                            (if (and (prefix? seq ws) (> (length seq) acc))
                                (length seq) acc))
                          0 (cdr v))))
          (if (> hit best-len)
              (loop (cdr vs) (cons (car v) (list-tail ws hit)) hit)
              (loop (cdr vs) best best-len))))))

(define (vocabulary)
  (append-map (lambda (o) (append (obj-nouns (car o)) (obj-adjs (car o))))
              world-objects))

(define (matches? id ws)
  ;; Every word must be one of the object's nouns or adjectives, and at
  ;; least one must be a noun: "green lamp" and "lamp" yes, "green" no.
  (and (pair? ws)
       (every (lambda (w) (or (member w (obj-nouns id)) (member w (obj-adjs id))))
              ws)
       (any (lambda (w) (member w (obj-nouns id))) ws)))

(define (resolve ws)
  ;; -> (one id) | (many ids) | (none)
  (let ((hits (filter (lambda (id) (matches? id ws)) (visible-objects))))
    (cond ((null? hits) '(none))
          ((null? (cdr hits)) (list 'one (car hits)))
          (else (list 'many hits)))))

(define (with-object ws k)
  (let ((r (resolve ws)))
    (case (car r)
      ((one) (k (cadr r)))
      ((many)
       (set! pending (cons (cadr r) k))
       (say "Which " (last ws) " do you mean, "
            (list-names (map the (cadr r)) "or") "?"))
      (else
       (let ((unknown (find (lambda (w) (not (member w (vocabulary)))) ws)))
         (if unknown
             (say "I don't know the word \"" unknown "\".")
             (say "You can't see any such thing here.")))))))

(define (answer-pending ws)
  ;; A reply to "Which lamp do you mean?" may name just an adjective.
  (let* ((cands (car pending))
         (k (cdr pending))
         (fits (filter (lambda (id)
                         (every (lambda (w) (or (member w (obj-nouns id))
                                                (member w (obj-adjs id))))
                                ws))
                       cands)))
    (cond ((= (length fits) 1)
           (set! pending #f) (k (car fits)) #t)
          ((and (> (length fits) 1) (not (parse-verb ws))
                (not (direction-of (car ws))))
           (say "Which do you mean, " (list-names (map the fits) "or") "?")
           #t)
          (else #f))))

(define (split-at-word ws seps)
  ;; ("comma" "to" "bloop") -> (("comma") . ("bloop"))
  (let loop ((ws ws) (acc '()))
    (cond ((null? ws) (cons (reverse acc) '()))
          ((member (car ws) seps) (cons (reverse acc) (cdr ws)))
          (else (loop (cdr ws) (cons (car ws) acc))))))

;;; ---------------------------------------------------------------- verbs

(define (go! dir)
  (let ((ex (assq dir (room-exits room))))
    (cond ((not ex) (say "You can't go that way."))
          ((and (pair? (cddr ex)) (not (holds? (caddr ex))))
           (say (text (cadddr ex))))
          (else (enter! (cadr ex))))))

(define (inventory!)
  (let ((held (filter (lambda (id) (eq? (where id) 'player)) (map car world-objects)))
        (worn (filter (lambda (id) (eq? (where id) 'worn)) (map car world-objects))))
    (if (and (null? held) (null? worn))
        (say "You are carrying nothing but your dignity.")
        (begin
          (unless (null? held)
            (say "You are carrying " (list-names (map a held)) "."))
          (unless (null? worn)
            (say "You are wearing " (list-names (map a worn)) "."))))))

(define (act verb d i)
  (or (try-rules verb d i) (default-act verb d i)))

(define (default-act verb d i)
  (case verb
    ((examine) (say (text (prop d 'desc))))
    ((take)
     (cond ((carried? d) (say "You already have " (the d) "."))
           ((prop d 'person)
            (say (string-titlecase-first (the d)) " would not care to be carried."))
           ((prop d 'fixed) (say (text (prop d 'fixed))))
           (else (put! d 'player) (say "Taken."))))
    ((drop)
     (if (carried? d)
         (begin (put! d room) (say "Dropped."))
         (say "You aren't carrying " (the d) ".")))
    ((wear)
     (cond ((not (prop d 'wearable)) (say "That isn't something one wears."))
           ((eq? (where d) 'worn) (say "You are already wearing it."))
           ((not (carried? d)) (say "You would need to be holding it first."))
           (else (put! d 'worn) (say "You put on " (the d) "."))))
    ((give)
     (if (prop i 'person)
         (say (string-titlecase-first (the i)) " politely declines "
              (the d) ".")
         (say "You can only give things to people.")))
    ((talk)
     (if (prop d 'person)
         (say (string-titlecase-first (the d)) " has nothing to add.")
         (say "You address " (the d) " at some length. It says nothing.")))
    ((bow)
     (if (and d (prop d 'person))
         (say (string-titlecase-first (the d)) " returns your bow.")
         (say "You bow to nobody in particular. It is still very elegant.")))
    ((polish) (say "You polish " (the d) ". It gleams no more than before."))
    (else (say "Nothing happens."))))

(define (string-titlecase-first s)
  (if (string-null? s) s
      (string-append (string (char-upcase (string-ref s 0))) (substring s 1))))

(define (needs-object verb rest k)
  (if (null? rest)
      (say (string-titlecase-first (symbol->string verb)) " what?")
      (with-object rest k)))

(define (do-command ws)
  (let ((dir (and (= (length ws) 1) (direction-of (car ws))))
        (pv (parse-verb ws)))
    (cond
     (dir (tick!) (go! dir))
     ((not pv) (say "I don't know how to \"" (car ws) "\". Type HELP for the verbs I know."))
     (else
      (let ((verb (car pv)) (rest (cdr pv)))
        (case verb
          ((look) (tick!)
           (if (null? rest) (describe-room #t)
               (with-object rest (lambda (d) (act 'examine d #f)))))
          ((examine take drop wear talk)
           (tick!) (needs-object verb rest (lambda (d) (act verb d #f))))
          ((polish)
           (tick!)
           (needs-object verb (car (split-at-word rest '("with" "using")))
                         (lambda (d) (act 'polish d #f))))
          ((give)
           (tick!)
           (let ((parts (split-at-word rest '("to"))))
             (cond ((null? rest) (say "Give what?"))
                   ((null? (cdr parts))
                    (say "Give " (string-join (car parts) " ") " to whom?"))
                   (else
                    (with-object
                     (car parts)
                     (lambda (d)
                       (if (not (carried? d))
                           (say "You aren't holding " (the d) ".")
                           (with-object (cdr parts)
                                        (lambda (i) (act 'give d i))))))))))
          ((bow)
           (tick!)
           (if (null? rest)
               (act 'bow #f #f)
               (with-object rest (lambda (d) (act 'bow d #f)))))
          ((go)
           (tick!)
           (let ((d (and (pair? rest) (direction-of (car rest)))))
             (if d (go! d) (say "Which way? North, south, east, west, up or down."))))
          ((inventory) (inventory!))
          ((cook) (tick!)
           (say "Soup is banned in this museum, and so, by extension, is
                 anything that might lead to soup."))
          ((wait) (tick!) (say "Time passes, ceremoniously."))
          ((score)
           (say "Your score is " (number->string (score)) " out of "
                (number->string max-score) ", in " (number->string moves)
                " moves. That makes you a " (rank (score)) "."))
          ((help) (help!))
          ((hint) (say (text (cadr (find (lambda (h) (holds? (car h)))
                                         world-hints)))))
          ((verbose) (set! verbose? #t)
           (say "Verbose: every room is described in full each time."))
          ((brief) (set! verbose? #f)
           (say "Brief: rooms are described in full only on your first
                 visit. LOOK always gives the full description."))
          ((save) (save-game! (save-name rest)))
          ((restore) (restore-game! (save-name rest)))
          ((restart) (new-game!) (say "The summons arrives once more.")
           (describe-room #t))
          ((quit) (set! over? 'quit) (say "You fold the summons and fly home."))
          (else (say "Nothing happens."))))))))

(define (tick!) (set! moves (+ moves 1)))

(define (do-line line)
  (let ((ws (tokenize line)))
    (cond ((null? ws) (say "I beg your pardon?"))
          ((and pending (answer-pending ws)) #t)
          (else (set! pending #f) (do-command ws)))))

(define (help!)
  (say "THE INVESTITURE. You are a moth summoned to be knighted. Reach the
        Throne Room with the regalia: a sword, a sash, and a polished
        semicolon.~ ~Moving: NORTH, SOUTH, EAST, WEST, UP, DOWN (or N, S, E,
        W, U, D, or GO NORTH).~Things: LOOK, EXAMINE (X), TAKE, DROP, WEAR,
        GIVE thing TO someone, TALK TO someone, BOW (or BOW TO someone),
        POLISH, INVENTORY (I).~Game: HINT, SCORE, VERBOSE, BRIEF, SAVE name,
        RESTORE name, RESTART, QUIT.~ ~If I ask \"Which lamp do you
        mean?\", answer with a word that tells them apart, such as GREEN.
        Nothing here depends on colour or sound."))

;;; ------------------------------------------------------- save & restore

(define saves-dir (string-append here-dir "/saves"))

(define (save-name ws)
  (let ((n (string-filter (lambda (c) (or (char-alphabetic? c) (char-numeric? c)
                                          (char=? c #\-)))
                          (if (null? ws) "game" (car ws)))))
    (if (string-null? n) "game" n)))

(define (save-path n) (string-append saves-dir "/" n ".sav"))

(define (state->sexp)
  `(investiture-save 1
    (room ,room)
    (locations ,@locations)
    (flags ,@flags)
    (awarded ,@awarded)
    (visited ,@visited)
    (moves ,moves)
    (verbose ,verbose?)
    (over ,over?)))

(define (sexp->state! s)
  (define (field k) (cdr (assq k (cddr s))))
  (set! room (car (field 'room)))
  (set! locations (field 'locations))
  (set! flags (field 'flags))
  (set! awarded (field 'awarded))
  (set! visited (field 'visited))
  (set! moves (car (field 'moves)))
  (set! verbose? (car (field 'verbose)))
  (set! over? (car (field 'over)))
  (set! pending #f))

(define (save-game! n)
  (unless (file-exists? saves-dir) (mkdir saves-dir))
  (call-with-output-file (save-path n)
    (lambda (port) (write (state->sexp) port) (newline port)))
  (say "Saved as \"" n "\"."))

(define (valid-save? s)
  (and (pair? s) (eq? (car s) 'investiture-save)
       (pair? (cdr s)) (eqv? (cadr s) 1)
       (every (lambda (k) (assq k (cddr s)))
              '(room locations flags awarded visited moves verbose over))
       (assq (car (cdr (assq 'room (cddr s)))) world-rooms)
       #t))

(define (restore-game! n)
  (if (not (file-exists? (save-path n)))
      (say "There is no saved game called \"" n "\".")
      (let ((s (catch #t
                 (lambda () (call-with-input-file (save-path n) read))
                 (lambda _ #f))))
        (if (not (valid-save? s))
            (say "That saved game seems to have been nibbled. It cannot be
                  restored.")
            (begin (sexp->state! s)
                   (say "Restored \"" n "\".")
                   (describe-room #t))))))

;;; ------------------------------------------------------------- playing

(define banner
  "THE INVESTITURE~A Text Adventure of Great Ceremony~By Sir Bartholomew
   Wigglesworth III. Gallery CLV of the Sandbox Museum of Questionable
   Software.~Type HELP for instructions, HINT if you are stuck.~ ~A royal
   summons came this evening, pinned to the porch door. You, a moth of no
   particular rank, are to be knighted tonight.~ ")

(define walkthrough
  '("examine summons" "hint" "brief" "n" "w" "take cloth" "e" "d" "e" "take comma" "w" "w"
    "take damp book" "e" "u" "e" "examine lamp" "green" "take sash"
    "give book to librarian" "take crimson sash" "wear sash" "w" "n" "w"
    "talk to gerald" "bow to the baron" "e" "e" "give comma to bloop"
    "take semicolon" "score" "polish semicolon with cloth" "inventory" "w" "n"
    "talk to usher" "n" "bow" "give sword to gerald"))

(define (play-walkthrough)
  (new-game!)
  (say banner)
  (describe-room #t)
  (for-each (lambda (cmd)
              (unless over?
                (newline)
                (display (string-append "> " cmd)) (newline)
                (do-line cmd)))
            walkthrough))

(define (play-interactive)
  (new-game!)
  (say banner)
  (describe-room #t)
  (let loop ()
    (unless over?
      (newline)
      (display "> ") (force-output)
      (let ((line (read-line)))
        (if (eof-object? line)
            (begin (newline) (say "You fold the summons and fly home."))
            (begin (do-line line) (loop)))))))

(define (main args)
  (cond ((member "--walkthrough" args) (play-walkthrough))
        ((member "--help" args)
         (say "Usage: guile --no-auto-compile adventure.scm [--walkthrough]"))
        (else (play-interactive))))

(when (string=? (basename (car (command-line))) "adventure.scm")
  (main (cdr (command-line))))

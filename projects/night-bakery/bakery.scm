;;; The Night Bakery -- open all night, every night.
;;; An exhibit of The Sandbox Museum of Questionable Software.
;;;
;;; The dough rises in real wall-clock time. The shop remembers what is
;;; proving in a little file next to this one (.bakery-state, ignored by git).
;;;
;;;   guile projects/night-bakery/bakery.scm            the shop window
;;;   guile projects/night-bakery/bakery.scm menu
;;;   guile projects/night-bakery/bakery.scm knead sourdough
;;;   guile projects/night-bakery/bakery.scm peek
;;;   guile projects/night-bakery/bakery.scm bake [loaf]
;;;   ... --now 2026-12-05T03:00:00   pretend it is some other moment

(use-modules (ice-9 format)
             (ice-9 rdelim)
             (srfi srfi-1)
             (srfi srfi-13))

;;; ------------------------------------------------------------------
;;; The recipe book
;;; ------------------------------------------------------------------
;;; Each recipe: (id name rise-minutes keywords blurb)
;;; A loaf is READY once it has risen 100%. Past 150% it overproofs and slumps.

(define overproof-at 1.5)

(define recipes
  '((sourdough "Gerald's Pond Sourdough" 45
               ("sourdough" "gerald" "pond" "goose")
               "A tangy round loaf with a goose-foot score. Gerald, now a baron, insists it be served first.")
    (rye "Mittens' No-Soup Rye" 30
         ("rye" "mittens" "mayor" "no-soup" "nosoup")
         "Dense, dark and dignified. By mayoral decree it must never be dunked in soup.")
    (pretzel "The Semicolon Pretzel" 20
             ("pretzel" "semicolon" ";" "bloop")
             "Twisted into a perfect ; shape. Keep an eye on it. Someone small and green is hungry.")
    (brioche "Moth-Light Brioche" 60
             ("brioche" "moth" "moths" "dusty" "flutter")
             "Soft as a moth's wing, glazed golden like a porch lamp. The moths' favourite.")
    (crown "Sir Bartholomew's Crown Cob" 40
           ("crown" "cob" "bartholomew" "wigglesworth" "sir")
           "A cob with a crown of crust, plaited with great ceremony and slightly too much flour.")
    (quire "Mrs Quireworth's Seeded Bloomer" 50
           ("bloomer" "seeded" "quireworth" "mrs")
           "Sensible, well-seeded and on time. Mrs Quireworth would expect nothing less.")))

(define (recipe-id r) (list-ref r 0))
(define (recipe-name r) (list-ref r 1))
(define (recipe-rise r) (list-ref r 2))
(define (recipe-keywords r) (list-ref r 3))
(define (recipe-blurb r) (list-ref r 4))
(define (recipe-by-id id) (assq id recipes))

;;; Things the bakery will not make, and why.
(define refusals
  '((("kale")
     . "The baker puts down her rolling pin. \"No kale loaf. Not tonight, not ever.\nIf Bloop ate a single crumb of kale there would be... consequences.\nThe kale has been escorted out into the snow.\"")
    (("soup" "bread-bowl" "breadbowl")
     . "A small notice by the till reads: SOUP IS BANNED. -- Mayor Mittens.\nThe baker cannot, in good conscience, bake a soup bowl.")))

;;; Find what a customer means. Returns a recipe, (refuse . reason), or #f.
(define (find-recipe words)
  (let* ((text (string-downcase (string-join words " ")))
         ;; "No-Soup Rye" is soup-free by name, so it is allowed through.
         (soupless (fold (lambda (k t)
                           (let loop ((t t))
                             (let ((i (string-contains t k)))
                               (if i (loop (string-replace t "" i (+ i (string-length k)))) t))))
                         text '("no-soup" "no soup" "nosoup")))
         (refusal (find (lambda (entry)
                          (any (lambda (k) (string-contains soupless k)) (car entry)))
                        refusals)))
    (cond
     (refusal (cons 'refuse (cdr refusal)))
     ((string-null? (string-trim-both text)) #f)
     (else
      (or (recipe-by-id (string->symbol text))
          (find (lambda (r)
                  (any (lambda (k) (string-contains text k)) (recipe-keywords r)))
                recipes))))))

;;; ------------------------------------------------------------------
;;; Rising maths
;;; ------------------------------------------------------------------

;; How far a loaf has risen: 0.0 when kneaded, 1.0 when ready.
(define (rise-progress started now rise-minutes)
  (max 0.0 (/ (exact->inexact (- now started)) (* 60.0 rise-minutes))))

(define (proof-state p)
  (cond ((< p 0.5) 'sleepy)
        ((< p 0.9) 'rising)
        ((< p 1.0) 'nearly)
        ((<= p overproof-at) 'ready)
        (else 'overproofed)))

(define (proof-words state)
  (case state
    ((sleepy) "sleepy dough, barely stirring")
    ((rising) "rising nicely")
    ((nearly) "nearly there!")
    ((ready) "READY TO BAKE")
    ((overproofed) "overproofed... it has slumped")))

;; Whole minutes (rounded up) until ready; 0 if already ready.
(define (minutes-until-ready started now rise-minutes)
  (let ((secs (- (+ started (* 60 rise-minutes)) now)))
    (if (<= secs 0) 0 (inexact->exact (ceiling (/ secs 60))))))

;; Whole minutes (rounded down) left before it slumps; 0 if gone.
(define (minutes-until-slump started now rise-minutes)
  (let ((secs (- (+ started (* 60 rise-minutes overproof-at)) now)))
    (if (<= secs 0) 0 (inexact->exact (floor (/ secs 60))))))

;;; ------------------------------------------------------------------
;;; Pictures
;;; ------------------------------------------------------------------

(define (center s width)
  (if (string-null? s)
      s
      (let ((pad (max 0 (quotient (- width (string-length s)) 2))))
        (string-append (make-string pad #\space) s))))

;; A doughy blob that grows with p, and slumps past overproof.
(define (dough-blob p)
  (if (> p overproof-at)
      (list ""
            ""
            (center "_.-~~~~~~~~~~~~~~~-._" 26)
            (center "(_    x       x    _)" 26)
            (center "'~~~~~~~~~~~~~~~~~~~'" 26))
      (let* ((q (min p 1.0))
             (w (+ 4 (inexact->exact (round (* q 12)))))
             (h (+ 1 (inexact->exact (floor (* q 2.99)))))
             (face (cond ((< p 0.5) "- -") ((< p 1.0) "o o") (else "^ ^")))
             (top (string-append "." (make-string w #\-) "."))
             (row (string-append "(" (make-string w #\space) ")"))
             (face-row (string-append "(" (center face w)
                                      (make-string (- w (string-length (center face w))) #\space)
                                      ")"))
             (bottom (string-append "'" (make-string w #\-) "'"))
             (body (append (make-list (- h 1) row) (list face-row)))
             (rows (append (list top) body (list bottom))))
        ;; always 5 lines tall, blob sitting at the bottom of the bowl
        (map (lambda (s) (center s 26))
             (append (make-list (- 5 (length rows)) "") rows)))))

;; [##########|#####     ] 0..150%, the | marks "ready".
(define (proof-bar p)
  (let* ((cells 30)
         (ready-cell 20)
         (filled (inexact->exact (min cells (floor (* (/ p overproof-at) cells))))))
    (string-append
     "["
     (list->string
      (map (lambda (i)
             (cond ((= i ready-cell) #\|)
                   ((< i filled) #\#)
                   (else #\space)))
           (iota cells)))
     "] "
     (format #f "~3d%" (inexact->exact (round (* 100 p)))))))

(define loaf-art
  '((sourdough " .-~~~-. " "(  >v<  )" " '-----' ")
    (rye       " .=====. " "|:::::::|" " '-----' ")
    (pretzel   "  .-.    " "  '-'    " "  .-.,   ")
    (brioche   "  (@)(@) " " (@)(@)( " "  '----' ")
    (crown     " .^.^.^. " "(  ***  )" " '-----' ")
    (quire     " .:::::. " "(:::::::)" " '-----' ")))

;; A gently falling bit of snow; deterministic for a given second.
(define (snow-line now width)
  (list->string
   (map (lambda (i)
          (let* ((m (quotient now 60))
                 (n (modulo (+ (* i i 7919) (* i 104729) (* m 2246822519)) 9973)))
            (case (modulo n 14)
              ((0) #\*) ((3) #\.) ((7) #\') (else #\space))))
        (iota width))))

;;; ------------------------------------------------------------------
;;; State
;;; ------------------------------------------------------------------
;;; ((proving (id . start-epoch) ...) (shelf (id . count) ...) (slumped . n) (stolen . n))

(define empty-state '((proving) (shelf) (slumped . 0) (stolen . 0)))

(define (state-get st key) (let ((e (assq key st))) (if e (cdr e) (assq-ref empty-state key))))
(define (state-set st key val) (cons (cons key val) (alist-delete key st eq?)))

(define (here)
  (let ((f (current-filename)))
    (if f (dirname f) ".")))

(define (state-path)
  (or (getenv "NIGHT_BAKERY_STATE")
      (string-append (here) "/.bakery-state")))

(define (load-state path)
  (if (file-exists? path)
      (catch #t
        (lambda () (let ((x (call-with-input-file path read)))
                     (if (list? x) x empty-state)))
        (lambda _ empty-state))
      empty-state))

(define (save-state! path st)
  (call-with-output-file path
    (lambda (port)
      (display ";; The Night Bakery's proving basket. Safe to delete; the dough will forgive you.\n" port)
      (write st port)
      (newline port))))

;;; ------------------------------------------------------------------
;;; Little cosy details
;;; ------------------------------------------------------------------

(define (clock now) (strftime "%H:%M" (localtime now)))

(define (oven-hum now)
  (list-ref '("The oven hums: hmmmmmmm." "The oven hums a low, warm B-flat."
              "The oven ticks and hums to itself." "Hmmmm, goes the oven, contentedly.")
            (modulo (quotient now 60) 4)))

(define (hour-greeting now)
  (let ((h (tm:hour (localtime now))))
    (cond ((< h 5) "The small hours. Only moths and bakers are awake.")
          ((< h 8) "Nearly dawn. The first loaves are cooling.")
          ((< h 18) "Daytime! The bakery is open anyway. It always is.")
          ((< h 22) "Evening. The lamps are on and the flour is out.")
          (else "Late night. The best time for bread."))))

;; Bloop steals a Semicolon Pretzel now and then (whenever the minute is
;; a multiple of 3). Deterministic so it can be tested.
(define (bloop-steals? now)
  (zero? (modulo (quotient now 60) 3)))

;;; ------------------------------------------------------------------
;;; Screens: each returns a list of lines
;;; ------------------------------------------------------------------

(define (shop-window st now)
  (let ((shelf (state-get st 'shelf))
        (proving (state-get st 'proving)))
    (append
     (list
      (snow-line now 44)
      "        ___________________________"
      "       /   T H E   N I G H T       \\"
      "      /       B A K E R Y           \\"
      "     /_______________________________\\"
      "      |  [ding]  open all night   |"
      "      |___________________________|"
      (snow-line (+ now 4242) 44))
     (if (null? shelf)
         (list "  In the window: an empty shelf and a hopeful doily.")
         (append
          (list "  In the window, cooling on the rack:")
          (append-map
           (lambda (entry)
             (let ((art (assq-ref loaf-art (car entry)))
                   (r (recipe-by-id (car entry))))
               (if (and art r)
                   (list (string-append "    " (list-ref art 0))
                         (string-append "    " (list-ref art 1) "  " (recipe-name r)
                                        " x" (number->string (cdr entry)))
                         (string-append "    " (list-ref art 2)))
                   '())))
           (reverse shelf))))
     (list
      ""
      (string-append "  It is " (clock now) ". " (hour-greeting now))
      (string-append "  " (oven-hum now))
      (if (null? proving)
          "  Nothing is proving. Try: knead sourdough   (or: menu)"
          (format #f "  ~a loaf~a proving under a tea towel. Try: peek"
                  (length proving) (if (= 1 (length proving)) "" "ves")))
      (let ((s (state-get st 'slumped)) (b (state-get st 'stolen)))
        (if (and (zero? s) (zero? b))
            ""
            (format #f "  Ledger: ~a slumped loa~a fed to the moths, ~a pretzel~a stolen by Bloop."
                    s (if (= s 1) "f" "ves") b (if (= b 1) "" "s"))))))))

(define (menu-lines)
  (append
   (list "  ~ THE NIGHT BAKERY : MENU ~" "")
   (append-map
    (lambda (r)
      (list (format #f "  ~10a ~a  (rises in ~a min)"
                    (recipe-id r) (recipe-name r) (recipe-rise r))
            (string-append "             " (recipe-blurb r))))
    recipes)
   (list ""
         "  Not on the menu: kale anything. Soup bowls (banned by Mayor Mittens)."
         "  Bake when READY (100%). Past 150% the dough overproofs and slumps.")))

(define (peek-lines st now)
  (let ((proving (state-get st 'proving)))
    (if (null? proving)
        (list "  You lift the tea towel. Nothing there but a dusting of flour."
              "  Try: knead sourdough")
        (append-map
         (lambda (entry)
           (let* ((r (recipe-by-id (car entry)))
                  (start (cdr entry))
                  (p (rise-progress start now (recipe-rise r)))
                  (state (proof-state p)))
             (append
              (list "" (string-append "  " (recipe-name r)))
              (dough-blob p)
              (list (string-append "  " (proof-bar p) "  " (proof-words state))
                    (case state
                      ((sleepy rising nearly)
                       (format #f "  Ready in about ~a min."
                               (minutes-until-ready start now (recipe-rise r))))
                      ((ready)
                       (format #f "  Bake it now! About ~a min before it slumps."
                               (minutes-until-slump start now (recipe-rise r))))
                      (else "  Bake it anyway and the moths will have crumbs."))))))
         (reverse proving)))))

;;; ------------------------------------------------------------------
;;; Actions: each returns (values new-state lines)
;;; ------------------------------------------------------------------

(define (knead st words now)
  (let ((r (find-recipe words)))
    (cond
     ((not r)
      (values st (list (if (null? words)
                           "  Knead what? Try: knead sourdough   (see: menu)"
                           (format #f "  The baker squints at the recipe book. No \"~a\" in here. (see: menu)"
                                   (string-join words " "))))))
     ((eq? (car r) 'refuse)
      (values st (map (lambda (l) (string-append "  " l))
                      (string-split (cdr r) #\newline))))
     ((assq (recipe-id r) (state-get st 'proving))
      (values st (list (format #f "  ~a is already proving. Patience, dear. (peek)"
                               (recipe-name r)))))
     (else
      (values (state-set st 'proving
                         (cons (cons (recipe-id r) now) (state-get st 'proving)))
              (list (format #f "  You knead ~a: push, fold, turn, push, fold, turn."
                            (recipe-name r))
                    (format #f "  It goes under a tea towel by the warm oven. Ready in ~a min."
                            (recipe-rise r))))))))

(define (bump alist key n)
  (let ((e (assq key alist)))
    (cons (cons key (+ n (if e (cdr e) 0))) (alist-delete key alist eq?))))

;; Bake one proving entry. Returns (values new-state lines).
(define (bake-one st entry now)
  (let* ((r (recipe-by-id (car entry)))
         (p (rise-progress (cdr entry) now (recipe-rise r)))
         (state (proof-state p))
         (without (alist-delete (car entry) (state-get st 'proving) eq?)))
    (case state
      ((sleepy rising nearly)
       (values st (list (format #f "  ~a isn't ready (~a%). It needs about ~a more min."
                                (recipe-name r) (inexact->exact (round (* 100 p)))
                                (minutes-until-ready (cdr entry) now (recipe-rise r)))
                        "  Opening the oven early would only upset it.")))
      ((ready)
       (let* ((stolen? (and (eq? (recipe-id r) 'pretzel) (bloop-steals? now)))
              (st2 (state-set st 'proving without))
              (st3 (if stolen?
                       (state-set st2 'stolen (+ 1 (state-get st2 'stolen)))
                       (state-set st2 'shelf (bump (state-get st2 'shelf) (recipe-id r) 1)))))
         (values st3
                 (append
                  (list (format #f "  Into the oven goes ~a. Hmmmmmmmm..." (recipe-name r))
                        (format #f "  *ding*  Out it comes, golden and crackling. (~a% risen)"
                                (inexact->exact (round (* 100 p)))))
                  (if stolen?
                      (list "  ...a small green hand reaches over the counter. Snatch! Crunch."
                            "  Bloop has stolen the Semicolon Pretzel. He looks very pleased."
                            "  (He eats semicolons. You can hardly blame him.)")
                      (list "  It goes in the window to cool."))))))
      (else
       (values (state-set (state-set st 'proving without)
                          'slumped (+ 1 (state-get st 'slumped)))
               (list (format #f "  Oh dear. ~a overproofed (~a%) and slumped into a puddle."
                             (recipe-name r) (inexact->exact (round (* 100 p))))
                     "  You bake it anyway. Dusty, Flutter and Sir Bartholomew enjoy the crumbs."))))))

(define (bake st words now)
  (let ((proving (state-get st 'proving)))
    (cond
     ((null? proving)
      (values st (list "  The oven is warm but there's nothing to bake. Try: knead rye")))
     ((null? words)
      ;; bake everything proving, oldest first
      (let loop ((entries (reverse proving)) (st st) (lines '()))
        (if (null? entries)
            (values st lines)
            (call-with-values (lambda () (bake-one st (car entries) now))
              (lambda (st2 more) (loop (cdr entries) st2 (append lines more)))))))
     (else
      (let ((r (find-recipe words)))
        (cond
         ((and (pair? r) (eq? (car r) 'refuse))
          (values st (list "  There is no such loaf in this bakery, and there never will be.")))
         ((and r (assq (recipe-id r) proving))
          (bake-one st (assq (recipe-id r) proving) now))
         (else
          (values st (list "  That isn't proving right now. (peek to see what is)")))))))))

(define (ring-lines now)
  (list "  You push the door. The little brass bell above it goes: ding-a-ling."
        "  (Silently, of course. It's a polite bell. It knows people are sleeping.)"
        "  A few snowflakes follow you in and melt on the warm tiles.  *  .  '"))

(define (help-lines)
  (list "  The Night Bakery, open all night."
        ""
        "  guile bakery.scm               the shop window"
        "  guile bakery.scm menu          what we bake (and won't)"
        "  guile bakery.scm knead <loaf>  start a loaf proving"
        "  guile bakery.scm peek          lift the tea towel"
        "  guile bakery.scm bake [loaf]   bake one loaf, or everything proving"
        "  guile bakery.scm ring          ring the bell over the door"
        "  guile bakery.scm sweep         sweep up: clear the shelf and ledger"
        ""
        "  Add --now 2026-12-05T03:00:00 (or --now <epoch-seconds>) to pretend it is"
        "  another moment. A trailing Z means UTC; otherwise local time."))

;;; ------------------------------------------------------------------
;;; Command line
;;; ------------------------------------------------------------------

;; "2026-12-05T03:00:00", "...Z", "2026-12-05 03:00", or epoch seconds.
(define (parse-time s)
  (cond
   ((string->number s) => (lambda (n) (inexact->exact (floor n))))
   (else
    (let* ((utc? (string-suffix? "Z" s))
           (s1 (string-map (lambda (c) (if (char=? c #\space) #\T c))
                           (if utc? (string-drop-right s 1) s)))
           (fmt (if (= (length (string-split s1 #\:)) 3)
                    "%Y-%m-%dT%H:%M:%S" "%Y-%m-%dT%H:%M")))
      (catch #t
        (lambda ()
          (let ((tm (car (strptime fmt s1))))
            (car (if utc? (mktime tm "UTC") (mktime tm)))))
        (lambda _ #f))))))

;; Pull --now out of args. Returns (values now-or-#f remaining-args).
(define (split-now args)
  (let loop ((args args) (now #f) (rest '()))
    (cond
     ((null? args) (values now (reverse rest)))
     ((and (string=? (car args) "--now") (pair? (cdr args)))
      (loop (cddr args) (parse-time (cadr args)) rest))
     ((string-prefix? "--now=" (car args))
      (loop (cdr args) (parse-time (string-drop (car args) 6)) rest))
     (else (loop (cdr args) now (cons (car args) rest))))))

;; Run a command against a state. Returns (values new-state lines changed?).
(define (run-command st cmd words now)
  (define (act f)
    (call-with-values (lambda () (f st words now))
      (lambda (st2 lines) (values st2 lines #t))))
  (cond
   ((not cmd) (values st (shop-window st now) #f))
   ((member cmd '("window" "look")) (values st (shop-window st now) #f))
   ((member cmd '("menu" "recipes")) (values st (menu-lines) #f))
   ((member cmd '("knead" "start")) (act knead))
   ((member cmd '("peek" "check")) (values st (peek-lines st now) #f))
   ((string=? cmd "bake") (act bake))
   ((member cmd '("ring" "bell" "door")) (values st (ring-lines now) #f))
   ((string=? cmd "sweep")
    (values (state-set (state-set (state-set st 'shelf '()) 'slumped 0) 'stolen 0)
            (list "  Swish, swish. The shelf is clear and the ledger wiped. The dough proving stays put.")
            #t))
   ((member cmd '("help" "--help" "-h")) (values st (help-lines) #f))
   (else (values st (list (format #f "  The baker doesn't know how to \"~a\". Try: help" cmd)) #f))))

(define (main args)
  (call-with-values (lambda () (split-now args))
    (lambda (now-arg rest)
      (if (and (or (member "--now" args)
                   (any (lambda (a) (string-prefix? "--now=" a)) args))
               (not now-arg))
          (begin (display "  The baker can't read that clock. Try --now 2026-12-05T03:00:00\n")
                 (exit 1))
          (let* ((now (or now-arg (current-time)))
                 (path (state-path))
                 (st (load-state path)))
            (call-with-values
                (lambda () (run-command st (if (null? rest) #f (car rest))
                                        (if (null? rest) '() (cdr rest)) now))
              (lambda (st2 lines changed?)
                (when changed? (save-state! path st2))
                (for-each (lambda (l) (display l) (newline)) lines))))))))

(when (string-suffix? "bakery.scm" (car (command-line)))
  (main (cdr (command-line))))

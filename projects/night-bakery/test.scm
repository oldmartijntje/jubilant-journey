;;; Tests for The Night Bakery.   guile projects/night-bakery/test.scm

(setenv "TZ" "UTC")
(tzset)

(include "bakery.scm")

(use-modules (srfi srfi-1) (srfi srfi-13))

(define passed 0)
(define failed 0)

(define (check name ok?)
  (if ok?
      (set! passed (+ passed 1))
      (begin (set! failed (+ failed 1))
             (format #t "  FAIL: ~a\n" name))))

(define (approx= a b) (< (abs (- a b)) 1e-9))
(define (lines-contain? lines s) (any (lambda (l) (string-contains l s)) lines))
(define (run st cmd words now)
  (call-with-values (lambda () (run-command st cmd words now)) list))

(define t0 (parse-time "2026-12-05T03:00:00Z"))
(define (mins m) (+ t0 (* 60 m)))

;;; --- time parsing --------------------------------------------------
(check "parse ISO with Z" (= t0 1796439600))
(check "parse ISO without seconds" (= (parse-time "2026-12-05T03:00Z") t0))
(check "parse with space" (= (parse-time "2026-12-05 03:00:00Z") t0))
(check "parse epoch seconds" (= (parse-time "1796439600") t0))
(check "parse nonsense gives #f" (not (parse-time "teatime")))
(call-with-values (lambda () (split-now '("peek" "--now" "1796439600")))
  (lambda (now rest)
    (check "split-now finds --now" (= now t0))
    (check "split-now leaves the rest" (equal? rest '("peek")))))
(call-with-values (lambda () (split-now '("--now=1796439600" "knead" "rye")))
  (lambda (now rest)
    (check "split-now handles --now=" (and (= now t0) (equal? rest '("knead" "rye"))))))

;;; --- rising maths ----------------------------------------------------
(check "fresh dough is 0%" (approx= (rise-progress t0 t0 30) 0.0))
(check "half time is 50%" (approx= (rise-progress t0 (mins 15) 30) 0.5))
(check "full time is 100%" (approx= (rise-progress t0 (mins 30) 30) 1.0))
(check "clock skew never goes negative" (approx= (rise-progress t0 (mins -5) 30) 0.0))
(check "sleepy below 50%" (eq? (proof-state 0.3) 'sleepy))
(check "rising at 50%" (eq? (proof-state 0.5) 'rising))
(check "nearly at 95%" (eq? (proof-state 0.95) 'nearly))
(check "ready at exactly 100%" (eq? (proof-state 1.0) 'ready))
(check "still ready at exactly 150%" (eq? (proof-state 1.5) 'ready))
(check "overproofed past 150%" (eq? (proof-state 1.51) 'overproofed))
(check "minutes until ready rounds up" (= (minutes-until-ready t0 (+ t0 1) 30) 30))
(check "minutes until ready is 0 when ready" (= (minutes-until-ready t0 (mins 31) 30) 0))
(check "minutes until slump" (= (minutes-until-slump t0 (mins 30) 30) 15))
(check "minutes until slump is 0 when slumped" (= (minutes-until-slump t0 (mins 60) 30) 0))

;;; --- recipes and refusals ----------------------------------------------
(check "finds sourdough by id" (eq? (recipe-id (find-recipe '("sourdough"))) 'sourdough))
(check "finds sourdough by Gerald" (eq? (recipe-id (find-recipe '("Gerald's" "Pond"))) 'sourdough))
(check "finds pretzel by semicolon" (eq? (recipe-id (find-recipe '(";"))) 'pretzel))
(check "No-Soup Rye is not refused" (eq? (recipe-id (find-recipe '("No-Soup" "Rye"))) 'rye))
(check "kale is refused" (eq? (car (find-recipe '("kale"))) 'refuse))
(check "sneaky kale is refused" (eq? (car (find-recipe '("sourdough" "with" "KALE"))) 'refuse))
(check "soup bowl is refused" (eq? (car (find-recipe '("soup" "bowl"))) 'refuse))
(check "unknown loaf is #f" (not (find-recipe '("croissant"))))
(check "every recipe has loaf art" (every (lambda (r) (assq (recipe-id r) loaf-art)) recipes))

;;; --- kneading, peeking, baking -----------------------------------------
(define r1 (run empty-state "knead" '("rye") t0))
(define st1 (car r1))
(check "knead puts rye in the basket" (equal? (state-get st1 'proving) `((rye . ,t0))))
(check "knead marks state changed" (caddr r1))
(check "knead mentions the rise time" (lines-contain? (cadr r1) "Ready in 30 min"))

(define rk (run st1 "knead" '("kale") t0))
(check "kale knead leaves state alone" (equal? (car rk) st1))
(check "kale knead mentions Bloop" (lines-contain? (cadr rk) "Bloop"))
(check "kneading twice is refused politely"
       (lines-contain? (cadr (run st1 "knead" '("rye") (mins 1))) "already proving"))

(define rb-early (run st1 "bake" '("rye") (mins 10)))
(check "baking early keeps the dough" (equal? (car rb-early) st1))
(check "baking early says how long" (lines-contain? (cadr rb-early) "about 20 more min"))

(define rb-ok (run st1 "bake" '("rye") (mins 35)))
(check "baking on time empties the basket" (null? (state-get (car rb-ok) 'proving)))
(check "baking on time fills the shelf" (equal? (state-get (car rb-ok) 'shelf) '((rye . 1))))
(check "baking dings" (lines-contain? (cadr rb-ok) "*ding*"))

(define rb-late (run st1 "bake" '() (mins 50)))
(check "overproofed loaf leaves the basket" (null? (state-get (car rb-late) 'proving)))
(check "overproofed loaf is not on the shelf" (null? (state-get (car rb-late) 'shelf)))
(check "overproofed loaf is counted" (= 1 (state-get (car rb-late) 'slumped)))
(check "overproofing says slumped" (lines-contain? (cadr rb-late) "slumped"))

;; Bloop steals pretzels when the minute is a multiple of 3.
(define stp (car (run empty-state "knead" '("pretzel") t0)))
(check "Bloop steals at minute 21" (bloop-steals? (mins 21)))
(check "Bloop naps at minute 22" (not (bloop-steals? (mins 22))))
(define rs (run stp "bake" '("pretzel") (mins 21)))
(check "stolen pretzel counted" (= 1 (state-get (car rs) 'stolen)))
(check "stolen pretzel not on shelf" (null? (state-get (car rs) 'shelf)))
(check "theft is narrated" (lines-contain? (cadr rs) "Bloop has stolen"))
(define rns (run stp "bake" '("pretzel") (mins 22)))
(check "unstolen pretzel reaches the shelf" (equal? (state-get (car rns) 'shelf) '((pretzel . 1))))

;; Several loaves at once.
(define st2 (car (run st1 "knead" '("sourdough") (mins 5))))
(define rall (run st2 "bake" '() (mins 32)))
(check "bake-all bakes the ready rye" (equal? (state-get (car rall) 'shelf) '((rye . 1))))
(check "bake-all leaves the unready sourdough"
       (equal? (state-get (car rall) 'proving) `((sourdough . ,(mins 5)))))

;;; --- output formatting -------------------------------------------------
(check "proof bar is 37 chars" (= (string-length (proof-bar 0.5)) 37))
(check "proof bar shows percent" (string-contains (proof-bar 0.5) " 50%"))
(check "proof bar marks ready at cell 20" (char=? (string-ref (proof-bar 0.0) 21) #\|))
(check "proof bar full at 150%" (string-contains (proof-bar 1.5) "##########|#########]"))
(check "blob is always 5 lines" (every (lambda (p) (= 5 (length (dough-blob p)))) '(0 0.3 0.7 1.0 1.4 2.0)))
(check "blob grows" (< (apply max (map string-length (dough-blob 0.1)))
                       (apply max (map string-length (dough-blob 1.0)))))
(check "blob sleeps, then smiles" (and (lines-contain? (dough-blob 0.1) "- -")
                                       (lines-contain? (dough-blob 1.2) "^ ^")))
(check "overproofed blob slumps" (lines-contain? (dough-blob 1.6) "~~~~"))
(check "snow is deterministic" (string=? (snow-line t0 40) (snow-line t0 40)))
(check "snow is 40 wide" (= 40 (string-length (snow-line t0 40))))
(check "window shows the clock" (lines-contain? (shop-window empty-state t0) "It is 03:00"))
(check "window shows small hours" (lines-contain? (shop-window empty-state t0) "small hours"))
(check "window shows the rye" (lines-contain? (shop-window (car rb-ok) t0) "Mittens' No-Soup Rye x1"))
(check "window shows the ledger" (lines-contain? (shop-window (car rb-late) t0) "1 slumped loaf"))
(check "peek shows READY" (lines-contain? (peek-lines st1 (mins 31)) "READY TO BAKE"))
(check "peek warns before slump" (lines-contain? (peek-lines st1 (mins 30)) "15 min before it slumps"))
(check "menu lists all recipes" (every (lambda (r) (lines-contain? (menu-lines) (recipe-name r))) recipes))
(check "menu refuses kale" (lines-contain? (menu-lines) "kale"))
(check "no bell character anywhere (the bell is polite)"
       (not (any (lambda (l) (string-index l #\alarm))
                 (append (ring-lines t0) (shop-window (car rb-ok) t0) (cadr rb-ok)))))
(check "peek and menu do not save" (not (caddr (run st1 "peek" '() t0))))
(check "unknown command is gentle" (lines-contain? (cadr (run st1 "juggle" '() t0)) "Try: help"))

;;; --- state file round trip ---------------------------------------------
(define tmp (string-append (or (getenv "TMPDIR") "/tmp")
                           "/night-bakery-test-" (number->string (getpid))))
(save-state! tmp (car rb-ok))
(check "state survives a round trip" (equal? (load-state tmp) (car rb-ok)))
(delete-file tmp)
(check "missing state file means an empty bakery" (equal? (load-state tmp) empty-state))

(newline)
(format #t "  ~a passed, ~a failed. ~a\n" passed failed
        (if (zero? failed) "The bread is good." "Something is burning."))
(exit (if (zero? failed) 0 1))

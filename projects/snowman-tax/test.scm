;;; Tests for Form SA-SNOW.   guile --no-auto-compile projects/snowman-tax/test.scm
;;; Exits 0 if every check passes, 1 otherwise.

(include "tax.scm")

(use-modules (srfi srfi-1) (srfi srfi-13) (ice-9 popen) (ice-9 rdelim))

(define passed 0)
(define failed 0)

(define (check name ok?)
  (if ok?
      (set! passed (+ passed 1))
      (begin (set! failed (+ failed 1))
             (format #t "  FAIL: ~a\n" name))))

(define (has? lines s) (any (lambda (l) (string-contains l s)) lines))
(define (count-in text word)
  (let loop ((from 0) (n 0))
    (let ((i (string-contains text word from)))
      (if i (loop (+ i (string-length word)) (+ n 1)) n))))

(define here (dirname (current-filename)))
(define (slurp path)
  (call-with-input-file path (lambda (port) (read-delimited "" port))))

;;; The one previous filer we warn about. Spelt out of parts, so this file never says it.
(define the-goose (string-append "Ger" "ald"))

;;; --- melting and snowing ---------------------------------------------
(check "snow sticks at 0 C" (= (snow-gain '(1 0 5 0)) 10))
(check "snow does not stick above 0 C" (= (snow-gain '(1 1 5 0)) 0))
(check "no melt at or below freezing" (and (zero? (melt-due '(1 0 0 0))) (zero? (melt-due '(1 -9 0 0)))))
(check "1.5 kg per degree-day" (= (melt-due '(1 4 0 0)) 6))

(define rows (season-ledger fortnight))
(define figs (compute rows #t))

(check "a fortnight is 14 rows" (= (length rows) 14))
(check "closing mass 57.5 kg" (= (row-mass (last rows)) 115/2))
(check "mass = opening + gains - melt"
       (= (row-mass (last rows)) (+ opening-mass (sum row-gain rows) (- (sum row-melt rows)))))
(check "the mass never goes below zero" (every (lambda (r) (>= (row-mass r) 0)) rows))
(check "he did not cease" (not (fig 'ceased figs)))

;;; --- the figures -----------------------------------------------------
(check "24 photographs, £12.00" (and (= (fig 'photos figs) 24) (= (fig 'fees figs) 1200)))
(check "20 kg of snowfall, £8.00" (and (= (fig 'gain-kg figs) 20) (= (fig 'accretion figs) 800)))
(check "37.5 kg melted, £15.00" (and (= (fig 'melt-kg figs) 75/2) (= (fig 'thermal figs) 1500)))
(check "depreciation is by temperature"
       (= (fig 'thermal figs) (* snow-price melt-per-degree-day
                                 (sum (lambda (r) (max 0 (row-temp r))) rows))))
(check "profit £4.70" (= (fig 'profit figs) 470))
(check "tax £0.94" (= (fig 'tax figs) 94))
(check "the scarf is not deducted" (= (fig 'deductions figs) (+ (fig 'thermal figs) carrot-cost)))
(check "the rabbit came" (fig 'rabbit figs))

;;; --- the warm spell ---------------------------------------------------
(define warm (season-ledger warm-spell))
(define wfigs (compute warm #f))
(check "the warm spell stops on the day he melts" (= (length warm) 6))
(check "he ceased on day 6" (= (fig 'ceased wfigs) 6))
(check "all 75 kg depreciated, £30.00" (= (fig 'thermal wfigs) 3000))
(check "a loss means no tax" (and (< (fig 'profit wfigs) 0) (zero? (fig 'tax wfigs))))

;;; --- the form ---------------------------------------------------------
(define form (render rows #f))
(define final (render warm #t))
(define (all-text lines) (string-join lines "\n"))

(check "the form fits in 72 columns"
       (every (lambda (l) (<= (string-length l) 72)) (append form final)))
(check "money is printed in pounds and pence" (has? form "£0.94"))
(check "a carrot is a capital asset" (has? form "1. Is a carrot a capital asset? Yes."))
(check "a scarf is not a business expense" (has? form "2. Is a scarf a business expense? No."))
(check "the scarf is DISALLOWED" (has? form "DISALLOWED"))
(check "the rabbit is on the fortnight's form" (has? form "eaten by a rabbit"))
(check "no rabbit in the warm spell" (not (has? final "eaten by a rabbit")))
(check "the final return" (and (has? final "CESSATION OF TRADE") (has? final "became a puddle")
                               (has? final "Terminal loss")))
(check "no cessation in an ordinary fortnight" (not (has? form "CESSATION")))
(check "signed with a twig" (has? form "Augustus Drift (with a twig)"))

;;; --- the warning: one mention, and it is a warning ----------------------
(check "the form mentions him exactly once" (= (count-in (all-text form) the-goose) 1))
(check "the final return mentions him exactly once" (= (count-in (all-text final) the-goose) 1))
(check "the program mentions him exactly once" (= (count-in (slurp (string-append here "/tax.scm")) the-goose) 1))
(check "the README does not mention him at all"
       (zero? (count-in (slurp (string-append here "/README.md")) the-goose)))
(check "and it is a warning"
       (string-contains (string-join (map string-trim form) " ")
                        (string-append "do not, under any circumstances, file the way Baron " the-goose " did.")))

;;; --- the command --------------------------------------------------------
(define (run . args)
  (let* ((port (apply open-pipe* OPEN_READ "guile" "--no-auto-compile"
                      (string-append here "/tax.scm") args))
         (out (read-delimited "" port))
         (status (close-pipe port)))
    (cons (status:exit-val status) (if (eof-object? out) "" out))))

(let ((r (run)))
  (check "the command exits 0" (zero? (car r)))
  (check "the command prints the form" (string-contains (cdr r) "FORM SA-SNOW")))
(let ((r (run "--thaw")))
  (check "--thaw prints the final return" (string-contains (cdr r) "CESSATION OF TRADE")))
(let ((r (run "--sunbathe")))
  (check "an unknown option exits 2" (= (car r) 2)))

(format #t "~a passed, ~a failed\n" passed failed)
(exit (if (zero? failed) 0 1))

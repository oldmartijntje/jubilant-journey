;;; Form SA-SNOW: the self assessment of Mr Augustus Drift, snowman.
;;; An exhibit of The Sandbox Museum of Questionable Software. Gallery CCIV. By Dusty.
;;;
;;; A snowman's assets literally melt, so his depreciation is by temperature:
;;; every degree above freezing, every day, takes 1.5 kg of him, at the market
;;; price of good packing snow. Fresh snow puts it back (and is taxable).
;;; Is a carrot a capital asset? Is a scarf a business expense? See the notes.
;;;
;;;   guile --no-auto-compile projects/snowman-tax/tax.scm          a fortnight of winter
;;;   guile --no-auto-compile projects/snowman-tax/tax.scm --thaw   a warm spell: the final return
;;;
;;; GNU Guile 3, standard library only. Money is kept in exact pence.

(use-modules (ice-9 format)
             (srfi srfi-1)
             (srfi srfi-13))

;;; ------------------------------------------------------------------
;;; The rules of the trade (all money in pence)
;;; ------------------------------------------------------------------

(define opening-mass 75)          ; kg: base 40, middle 25, head 10
(define melt-per-degree-day 3/2)  ; kg lost per degree C above zero, per day
(define kg-per-cm-of-snow 2)      ; kg gained per cm of fresh snow (when it is cold enough to stick)
(define snow-price 40)            ; pence per kg of good packing snow
(define photo-fee 50)             ; pence per photograph with a visitor
(define tax-rate 1/5)             ; 20%, on profits, in pence, rounded down (snowmen are owed the doubt)

;;; Each day of the season: (day temperature-C fresh-snow-cm photographs)
(define fortnight
  '((1 -4 3 2) (2 -6 0 1) (3 -2 0 3) (4 1 0 4) (5 3 0 2) (6 0 5 0) (7 -3 0 2)
    (8 2 0 3) (9 5 0 1) (10 4 0 2) (11 1 0 1) (12 -1 2 2) (13 3 0 1) (14 6 0 0)))

;;; A warm spell in the same fortnight: he does not see day 7.
(define warm-spell
  '((1 4 0 3) (2 7 0 2) (3 9 0 1) (4 11 0 0) (5 12 0 0) (6 13 0 0) (7 10 0 0)))

;;; The day a rabbit came for the carrot, in the ordinary fortnight.
(define rabbit-day 11)

;;; Capital assets and the one expense: (name what cost-pence ruling)
(define carrot-cost 30)
(define coal-cost 125)
(define hat-cost 400)
(define scarf-cost 600)

;;; ------------------------------------------------------------------
;;; The season, day by day
;;; ------------------------------------------------------------------

(define (day-num d) (first d))
(define (day-temp d) (second d))
(define (day-snow d) (third d))
(define (day-photos d) (fourth d))

;;; Snow sticks only at or below freezing; it melts only above.
(define (snow-gain d) (if (<= (day-temp d) 0) (* kg-per-cm-of-snow (day-snow d)) 0))
(define (melt-due d) (* melt-per-degree-day (max 0 (day-temp d))))

;;; Walk the season. Returns a list of rows (day temp gain melt mass-after photos),
;;; stopping on the day the mass reaches zero (a snowman with no mass takes no photographs after).
(define (season-ledger days)
  (let loop ((days days) (mass opening-mass) (rows '()))
    (if (or (null? days) (<= mass 0))
        (reverse rows)
        (let* ((d (car days))
               (gain (snow-gain d))
               (before (+ mass gain))
               (melt (min before (melt-due d)))
               (after (- before melt)))
          (loop (cdr days) after
                (cons (list (day-num d) (day-temp d) gain melt after (day-photos d)) rows))))))

(define (row-day r) (first r))
(define (row-temp r) (second r))
(define (row-gain r) (third r))
(define (row-melt r) (fourth r))
(define (row-mass r) (fifth r))
(define (row-photos r) (sixth r))

(define (sum f rows) (fold + 0 (map f rows)))

(define (ceased-on rows)
  "The day he became a puddle, or #f."
  (let ((last-row (and (pair? rows) (last rows))))
    (and last-row (zero? (row-mass last-row)) (row-day last-row))))

(define (carrot-eaten? rows)
  (any (lambda (r) (= (row-day r) rabbit-day)) rows))

;;; ------------------------------------------------------------------
;;; The computation
;;; ------------------------------------------------------------------

(define (pence x) (inexact->exact (round x)))

(define (compute rows rabbit?)
  "An association list of every figure on the form, in pence."
  (let* ((photos (sum row-photos rows))
         (fees (* photos photo-fee))
         (gain-kg (sum row-gain rows))
         (accretion (pence (* gain-kg snow-price)))
         (melt-kg (sum row-melt rows))
         (thermal (pence (* melt-kg snow-price)))
         (carrot-allowance carrot-cost)            ; plant: 100% in the year
         (income (+ fees accretion))
         (deductions (+ thermal carrot-allowance))  ; the scarf is not one of them
         (profit (- income deductions))
         (tax (if (> profit 0) (floor (* profit tax-rate)) 0)))
    `((photos . ,photos) (fees . ,fees) (gain-kg . ,gain-kg) (accretion . ,accretion)
      (melt-kg . ,melt-kg) (thermal . ,thermal) (carrot-allowance . ,carrot-allowance)
      (income . ,income) (deductions . ,deductions) (profit . ,profit) (tax . ,tax)
      (scarf-disallowed . ,scarf-cost) (ceased . ,(ceased-on rows))
      (rabbit . ,(and rabbit? (carrot-eaten? rows) (not (ceased-on rows)))))))

(define (fig key figs) (cdr (assq key figs)))

;;; ------------------------------------------------------------------
;;; The form
;;; ------------------------------------------------------------------

(define width 72)

(define (money p)
  (let ((sign (if (< p 0) "-" "")) (p (abs p)))
    (format #f "~a£~d.~2,'0d" sign (quotient p 100) (remainder p 100))))

(define (kg x)
  (if (integer? x) (format #f "~d kg" x) (format #f "~,1f kg" (exact->inexact x))))

(define (line label amount)
  "A label on the left, an amount on the right, dots between."
  (let* ((a (if (string? amount) amount (money amount)))
         (gap (- width (string-length label) (string-length a) 4)))
    (string-append "  " label " " (make-string (max 1 gap) #\.) " " a)))

(define (rule ch) (make-string width ch))

(define (wrap text indent)
  "Words into lines no wider than the form."
  (let loop ((words (string-tokenize text)) (cur indent) (out '()))
    (cond ((null? words) (reverse (if (string-null? (string-trim cur)) out (cons cur out))))
          ((> (+ (string-length cur) 1 (string-length (car words))) width)
           (loop words indent (cons cur out)))
          (else (loop (cdr words)
                      (if (string-null? (string-trim cur))
                          (string-append cur (car words))
                          (string-append cur " " (car words)))
                      out)))))

(define (heading s) (list "" s (rule #\-)))

(define carrot-ruling
  "Yes. A carrot worn as a nose is plant and machinery: it is kept for more than one day, and it is how the snowman meets the public. It gets a 100% allowance in the year it is pushed in. If a rabbit eats it, that is a disposal at nil proceeds, and no balancing charge arises (the rabbit is not a connected person).")

(define scarf-ruling
  "No. An expense must be wholly and exclusively for the trade. A scarf keeps a snowman warm, which is the opposite of what the trade requires; it is worn for looks, and looks are a private purpose. Disallowed, with sympathy, because Mom knitted it.")

(define hat-ruling
  "A capital asset, but no allowance: top hats do not wear out, they come back into fashion.")

(define coal-ruling
  "Capital assets, no allowance. Coal does not melt, and nor does its value.")

(define (render rows warm?)
  (let* ((figs (compute rows (not warm?)))
         (ceased (fig 'ceased figs))
         (rabbit (fig 'rabbit figs)))
    (append
     (list (rule #\=)
           "  FORM SA-SNOW    Self Assessment for Persons of Snow"
           (rule #\=)
           "  Taxpayer:  Mr Augustus Drift, snowman (trading as a snowman)"
           "  Address:   The front lawn, The Sandbox Museum (third from the porch)"
           (format #f "  Period:    ~a days of winter~a" (length rows)
                   (if ceased (format #f ", ending on day ~a (see Part 6)" ceased) ""))
           "  Currency:  pounds sterling, kept in pence; snow at 40p a kg")
     (heading "  PART 1   INCOME")
     (list (line (format #f "Appearance fees: ~a photographs at 50p" (fig 'photos figs)) (fig 'fees figs))
           (line (format #f "Snowfall accretions: ~a at 40p" (kg (fig 'gain-kg figs))) (fig 'accretion figs))
           (line "Total income" (fig 'income figs)))
     (heading "  PART 2   THERMAL DEPRECIATION (by temperature)")
     (wrap "Every degree above freezing, every day, takes 1.5 kg. Snow sticks only at or below 0 C."
           "  ")
     (list ""
           "   day   temp   fresh snow   melted     mass after   photos")
     (map (lambda (r)
            (format #f "   ~3@a  ~3@a C  ~10@a  ~8@a   ~11@a   ~4@a"
                    (row-day r) (row-temp r) (kg (row-gain r)) (kg (row-melt r))
                    (kg (row-mass r)) (row-photos r)))
          rows)
     (list ""
           (format #f "  Opening mass ~a; closing mass ~a." (kg opening-mass)
                   (kg (if (pair? rows) (row-mass (last rows)) opening-mass)))
           (line (format #f "Thermal depreciation: ~a melted at 40p" (kg (fig 'melt-kg figs)))
                 (fig 'thermal figs)))
     (heading "  PART 3   CAPITAL ASSETS")
     (list (line "Carrot (nose), cost 30p: 100% allowance" (fig 'carrot-allowance figs))
           (line "Coal (2 eyes, 3 buttons), cost £1.25: no allowance" 0)
           (line "Top hat, cost £4.00: no allowance" 0))
     (if rabbit
         (wrap (format #f "Disposal: on day ~a the carrot was eaten by a rabbit. Proceeds nil; no balancing charge." rabbit-day) "  ")
         '())
     (heading "  PART 4   EXPENSES")
     (list (line "Scarf, knitted by Mom, £6.00: DISALLOWED (see note 2)" 0))
     (heading "  PART 5   COMPUTATION")
     (list (line "Total income" (fig 'income figs))
           (line "Less thermal depreciation" (- (fig 'thermal figs)))
           (line "Less capital allowances (carrot)" (- (fig 'carrot-allowance figs)))
           (line (cond ((>= (fig 'profit figs) 0) "Taxable profit")
                       (ceased "Terminal loss (he will not be needing it)")
                       (else "Loss (carried forward to next winter, if any)"))
                 (fig 'profit figs))
           (line "Tax due at 20%" (fig 'tax figs)))
     (if ceased
         (append
          (heading "  PART 6   CESSATION OF TRADE")
          (wrap (format #f "On day ~a Mr Drift became a puddle. This is his final return. His hat, his coal, his scarf and his carrot were found on the lawn and pass to his estate (the lawn), which will hold them until next winter." ceased) "  "))
         '())
     (heading "  NOTES: THE RULINGS")
     (wrap (string-append "1. Is a carrot a capital asset? " carrot-ruling) "  ")
     (wrap (string-append "2. Is a scarf a business expense? " scarf-ruling) "  ")
     (wrap (string-append "3. The top hat. " hat-ruling) "  ")
     (wrap (string-append "4. The coal. " coal-ruling) "  ")
     (heading "  DECLARATION")
     (wrap "I declare that the information on this return is correct and complete to the best of my knowledge, which is mostly about snow." "  ")
     (list "  Signed: Augustus Drift (with a twig)"
           "  Witnessed: Mayor Mittens (paw print, slightly damp)"
           ""
           (rule #\=))
     (wrap "A word of warning to all persons of snow: do not, under any circumstances, file the way Baron Gerald did." "  ")
     (list (rule #\=)))))

;;; ------------------------------------------------------------------

(define (main args)
  (cond ((or (member "--help" args) (member "-h" args))
         (display "Form SA-SNOW: a snowman's self assessment.\n  tax.scm           a fortnight of winter\n  tax.scm --thaw    a warm spell, and the final return\n"))
        ((any (lambda (a) (not (member a '("--thaw")))) args)
         (format (current-error-port) "tax.scm: unknown option(s) ~a (try --help)\n" args)
         (exit 2))
        (else
         (let ((warm? (member "--thaw" args)))
           (for-each (lambda (l) (display l) (newline))
                     (render (season-ledger (if warm? warm-spell fortnight)) (and warm? #t)))))))

(when (string-suffix? "tax.scm" (car (command-line)))
  (main (cdr (command-line))))

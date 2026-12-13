;;;; office.lisp -- The Office of Double Bookings (Gallery CXCIII), by Dusty.
;;;;
;;;; Christmas and Easter have both booked the Great Hall for "the 25th".
;;;; The Clerk of Feasts works out Easter by hand (the computus), finds the
;;;; year it happens, hears a reindeer and a rabbit, and rules.
;;;;
;;;;   sbcl --script office.lisp              ; the hearing
;;;;   sbcl --script office.lisp --year 2038  ; one year of the ledger
;;;;   sbcl --script office.lisp --help
;;;;
;;;; Standard Common Lisp only. No Quicklisp; sb-ext for argv and exit.

(defpackage :double-booked
  (:use :common-lisp)
  (:export #:easter #:weekday #:weekday-name #:long-date #:next-clash-year
           #:easter-bounds #:portmanteau #:all-items #:clashes #:uncontested
           #:bloop-eats #:newly-official #:hearing-lines #:year-lines
           #:*minutes* #:*gallery* #:main))

(in-package :double-booked)

(defparameter *gallery* 193)
(defparameter *this-year* 2026)   ; fixed, so the hearing is the same every day

;;; ------------------------------------------------------------------
;;; The calendar
;;; ------------------------------------------------------------------

(defparameter *month-names*
  #("January" "February" "March" "April" "May" "June" "July"
    "August" "September" "October" "November" "December"))

(defparameter *weekday-names*
  #("Sunday" "Monday" "Tuesday" "Wednesday" "Thursday" "Friday" "Saturday"))

(defun month-name (month)
  (aref *month-names* (1- month)))

(defun easter (year)
  "Easter Sunday in the Gregorian calendar (the anonymous computus).
Returns (values month day)."
  (let* ((a (mod year 19))
         (b (floor year 100))
         (c (mod year 100))
         (d (floor b 4))
         (e (mod b 4))
         (f (floor (+ b 8) 25))
         (g (floor (+ (- b f) 1) 3))
         (h (mod (+ (* 19 a) b (- d) (- g) 15) 30))
         (i (floor c 4))
         (k (mod c 4))
         (l (mod (+ 32 (* 2 e) (* 2 i) (- h) (- k)) 7))
         (m (floor (+ a (* 11 h) (* 22 l)) 451))
         (n (+ h l (* -7 m) 114)))
    (values (floor n 31) (1+ (mod n 31)))))

(defun weekday (year month day)
  "0 is Sunday, 6 is Saturday (Sakamoto's method)."
  (let ((y (if (< month 3) (1- year) year)))
    (mod (+ y (floor y 4) (- (floor y 100)) (floor y 400)
            (aref #(0 3 2 5 0 3 5 1 4 6 2 4) (1- month))
            day)
         7)))

(defun weekday-name (year month day)
  (aref *weekday-names* (weekday year month day)))

(defun short-date (year month day)
  (format nil "~A ~D ~A" (weekday-name year month day) day (month-name month)))

(defun long-date (year month day)
  (format nil "~A ~D" (short-date year month day) year))

(defun next-clash-year (from)
  "The first year from FROM on in which Easter falls on a 25th."
  (loop for y from from
        when (= 25 (nth-value 1 (easter y)))
          return y))

(defun easter-bounds (from to)
  "The earliest and latest Easter from FROM to TO, as (month day) lists."
  (let ((lo nil) (hi nil))
    (loop for y from from to to
          do (multiple-value-bind (m d) (easter y)
               (let ((key (+ (* 100 m) d)))
                 (when (or (null lo) (< key (+ (* 100 (first lo)) (second lo))))
                   (setf lo (list m d)))
                 (when (or (null hi) (> key (+ (* 100 (first hi)) (second hi))))
                   (setf hi (list m d))))))
    (values lo hi)))

(defun day-month (md)
  (format nil "~D ~A" (second md) (month-name (first md))))

;;; ------------------------------------------------------------------
;;; The name of the day
;;; ------------------------------------------------------------------

(defun portmanteau (a b)
  "A, cut at the last pair of letters it shares with B, then B from there."
  (let ((la (string-downcase a))
        (lb (string-downcase b)))
    (loop for i from (- (length a) 2) downto 0
          for j = (search (subseq la i (+ i 2)) lb)
          when j
            return (concatenate 'string (subseq a 0 i) (subseq b j))
          finally (return (concatenate 'string a b)))))

;;; ------------------------------------------------------------------
;;; The parties and what they need
;;; ------------------------------------------------------------------

(defparameter *christmas-needs*
  '(the-tree the-oven the-big-chair the-chimney stockings carols))

(defparameter *easter-needs*
  '(baskets the-oven the-lawn the-tree bonnets the-big-chair))

(defun item-name (item)
  (substitute #\Space #\- (string-downcase (symbol-name item))))

(defun all-items ()
  "Everything anyone wants, Christmas's list first, in order."
  (append *christmas-needs*
          (remove-if (lambda (x) (member x *christmas-needs*)) *easter-needs*)))

(defun clashes ()
  "What both feasts want, in Christmas's order."
  (remove-if-not (lambda (x) (member x *easter-needs*)) *christmas-needs*))

(defun uncontested ()
  (remove-if (lambda (x) (member x (clashes))) (all-items)))

(defparameter *rulings*
  '((the-tree
     "  The tree: baubles on the lower branches, eggs on the upper ones."
     "    Mayor Mittens may keep anything that falls off.")
    (the-oven
     "  The oven: the turkey from six until noon, hot cross buns after."
     "    Gordon asked if the buns could go inside the turkey. Denied.")
    (the-big-chair
     "  The big chair: Father Christmas sits in it, and the Easter"
     "    Bunny sits on his knee. Gordon objected. Overruled.")))

(defun ruling (item)
  (or (rest (assoc item *rulings*))
      (list (format nil "  ~@(~A~): shared, nicely, by order of the Clerk."
                    (item-name item)))))

;;; ------------------------------------------------------------------
;;; The minutes, and Bloop
;;; ------------------------------------------------------------------

(defparameter *minutes*
  '("The hearing opened at nine."
    "; Note to self: the rabbit is right about the oven."
    "Both parties were heard. Both parties were warm."
    "; Note to self: order more semicolons."
    "The Clerk ruled as below."))

(defun comment-line-p (line)
  "In Lisp, a line that starts with a semicolon is a comment."
  (let ((s (string-left-trim " " line)))
    (and (plusp (length s)) (char= (char s 0) #\;))))

(defun bloop-eats (minutes)
  "Bloop eats every semicolon. Returns (values eaten-minutes count)."
  (values (mapcar (lambda (l) (remove #\; l)) minutes)
          (loop for l in minutes sum (count #\; l))))

(defun newly-official (minutes eaten)
  "The lines that were comments before Bloop, and are not any more."
  (loop for before in minutes
        for after in eaten
        when (and (comment-line-p before) (not (comment-line-p after)))
          collect (string-trim " " after)))

;;; ------------------------------------------------------------------
;;; The hearing
;;; ------------------------------------------------------------------

(defparameter *order-of-the-day*
  '(("06:00" "The turkey goes in. Eggs are hidden in the stockings.")
    ("09:00" "The egg hunt, on the lawn. Gordon is not to help.")
    ("12:00" "The oven changes hands. Hot cross buns.")
    ("13:00" "Lunch. Every cracker has a small egg in it.")
    ("15:00" "The King's Speech, then the Bunny's Speech (shorter).")
    ("16:00" "Carols, sung in bonnets.")
    ("18:00" "Father Christmas leaves by the chimney. The Bunny hops after.")))

(defun tidy (lines)
  (mapcar (lambda (l) (string-right-trim " " l)) lines))

(defun hearing-lines (&optional (from *this-year*))
  "The whole hearing, as a list of lines."
  (let* ((year (next-clash-year from))
         (next (next-clash-year (1+ year)))
         (name (portmanteau "Christmas" "Easter"))
         (out '()))
    (multiple-value-bind (em ed) (easter year)
      (labels ((say (&rest lines) (dolist (l lines) (push l out)))
               (sayf (fmt &rest args) (push (apply #'format nil fmt args) out)))
        (say "THE OFFICE OF DOUBLE BOOKINGS")
        (sayf "Gallery ~@R. The Clerk of Feasts presiding. Mind the tinsel."
              *gallery*)
        (say "" "THE MATTER")
        (sayf "  The Great Hall's ledger for ~D has two bookings for the 25th:"
              year)
        (say "    1. CHRISTMAS, for \"the 25th\" (month left blank: a hoof)")
        (sayf "    2. EASTER, for \"the 25th\" (~A)" (long-date year em ed))
        (say "  The Hall cannot be in two places at once. A hearing is called.")

        (say "" "THE COMPUTUS"
             "  The Clerk works out Easter by hand, with an abacus and a sigh:")
        (loop for y from from to year
              do (multiple-value-bind (m d) (easter y)
                   (sayf "    ~D  ~17A~A" y (short-date y m d)
                         (if (= y year) "<- the 25th. Here is our trouble." ""))))
        (multiple-value-bind (lo hi) (easter-bounds 1583 4099)
          (say "  She checks every year from 1583 to 4099. Easter is never")
          (sayf "  before ~A or after ~A. It is never 25 December."
                (day-month lo) (day-month hi)))
        (sayf "  Christmas ~D is a ~A. Easter, as ever, is a ~A."
              year (weekday-name year 12 25) (weekday-name year em ed))
        (say "  RULING ON THE CALENDAR: the clash is one of handwriting only."
             "  But the ledger is the ledger, and both deposits are paid. Both")
        (sayf "  feasts shall be held in the Great Hall on ~A, at once."
              (long-date year em ed))

        (say "" "THE PARTIES"
             "  For Christmas: Gordon, a reindeer (junior; the others were busy)"
             "  For Easter:    Mrs Clementine Hopworth, a rabbit, with a basket"
             "  Also present:  Mayor Mittens, a cat, asleep in the basket")

        (say "" "THE REQUIREMENTS")
        (sayf "  ~18A~11A~11A" "ITEM" "CHRISTMAS" "EASTER")
        (dolist (item (all-items))
          (let ((c (member item *christmas-needs*))
                (e (member item *easter-needs*)))
            (sayf "  ~18A~11A~11A~A" (item-name item)
                  (if c "wanted" "-") (if e "wanted" "-")
                  (if (and c e) "CLASH" ""))))

        (say "" "THE CLASHES, AND THE RULINGS")
        (dolist (item (clashes))
          (apply #'say (ruling item)))
        (sayf "  Uncontested: ~{~A~^, ~}." (mapcar #'item-name (uncontested)))

        (say "" "THE NAME OF THE DAY")
        (sayf "  Gordon proposes ~A. Mrs Hopworth proposes ~A."
              name (portmanteau "Easter" "Christmas"))
        (say "  (Each is joined at the last pair of letters the words share.)")
        (sayf "  Christmas was booked first, so it goes first: ~A."
              (string-upcase name))

        (say "" "AN INTERRUPTION"
             "  Baron Gerald, a goose, arrives to object: at Christmas, geese")
        (sayf "  are on the menu. The Clerk points out that it is ~A."
              (month-name em))
        (say "  Gerald honks, takes a hot cross bun and leaves by the window.")

        (say "" "THE TRIAL LUNCH"
             "  A guest: \"Clerk, there is a chocolate egg in my soup!\""
             "  The Clerk: \"Congratulations, sir. You have won the egg hunt.\"")

        (say "" "THE MINUTES")
        (multiple-value-bind (eaten count) (bloop-eats *minutes*)
          (sayf "  Bloop, a gremlin, has been at the minutes: ~D semicolon~:P eaten."
                count)
          (say "  In Lisp a semicolon starts a comment. Without them, the"
               "  Clerk's private notes are now part of the official record:")
          (dolist (l (newly-official *minutes* eaten))
            (sayf "    ~A" l)))

        (say "" "THE ORDER OF THE DAY")
        (sayf "  ~A, ~A, in the Great Hall:"
              (string-upcase name) (long-date year em ed))
        (dolist (slot *order-of-the-day*)
          (sayf "    ~A  ~A" (first slot) (second slot)))

        (say "" "The Clerk stamps both bookings: GRANTED, TOGETHER.")
        (multiple-value-bind (nm nd) (easter next)
          (sayf "Next double booking: ~A." (long-date next nm nd)))
        (say "The Clerk would like a holiday of her own. Any day but the 25th.")))
    (tidy (nreverse out))))

(defun year-lines (year)
  "One year of the ledger: is Easter on a 25th?"
  (if (< year 1583)
      (list (format nil "~D: the Clerk keeps Gregorian ledgers only (1583 on)."
                    year))
      (multiple-value-bind (m d) (easter year)
        (list (format nil "THE LEDGER FOR ~D" year)
              (format nil "  Easter:    ~A" (long-date year m d))
              (format nil "  Christmas: ~A" (long-date year 12 25))
              (if (= d 25)
                  "  Both on the 25th. Expect a reindeer and a rabbit at the desk."
                  "  Different days. The Hall is booked once. The Clerk relaxes.")))))

;;; ------------------------------------------------------------------
;;; The door
;;; ------------------------------------------------------------------

(defun argv ()
  #+sbcl (rest sb-ext:*posix-argv*)
  #-sbcl '())

(defun finish (code)
  #+sbcl (sb-ext:exit :code code)
  #-sbcl (declare (ignore code)))

(defun print-lines (lines)
  (dolist (l lines) (write-line l))
  (finish-output))

(defun parse-year (s)
  (and s
       (handler-case (parse-integer s)
         (error () nil))))

(defun main ()
  (let ((args (argv)))
    (cond ((member "--help" args :test #'string=)
           (print-lines
            '("sbcl --script office.lisp              the hearing"
              "sbcl --script office.lisp --year 2038  one year of the ledger"))
           (finish 0))
          ((member "--year" args :test #'string=)
           (let ((y (parse-year (second (member "--year" args :test #'string=)))))
             (if (and y (plusp y))
                 (progn (print-lines (year-lines y)) (finish 0))
                 (progn (print-lines '("The Clerk needs a year, like --year 2038."))
                        (finish 2)))))
          (t
           (print-lines (hearing-lines))
           (finish 0)))))

;; Tests set this before loading, so loading does not hold the hearing.
(defvar cl-user::*double-booked-no-main* nil)
(unless cl-user::*double-booked-no-main* (main))

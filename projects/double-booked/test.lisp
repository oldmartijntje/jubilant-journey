;;;; test.lisp -- tests for the Office of Double Bookings. No test library:
;;;; one hand-rolled CHECK macro, a tally, and a non-zero exit on failure.
;;;;
;;;;   cd projects/double-booked && sbcl --script test.lisp

(defvar *double-booked-no-main* t)
(defvar *here* (or *load-truename* *default-pathname-defaults*))
(load (merge-pathnames "office.lisp" *here*))

(in-package :double-booked)

(defvar *passed* 0)
(defvar *failed* 0)

(defmacro check (name form)
  `(handler-case
       (if ,form
           (incf *passed*)
           (progn (incf *failed*)
                  (format t "FAIL: ~A~%" ,name)))
     (error (e)
       (incf *failed*)
       (format t "FAIL: ~A (it raised: ~A)~%" ,name e))))

(defun has (text needle)
  (and (search needle text) t))

(defun occurrences (needle text)
  "How many times NEEDLE is in TEXT, ignoring case."
  (let ((n (string-downcase needle))
        (h (string-downcase text)))
    (loop with start = 0
          for hit = (search n h :start2 start)
          while hit
          count t
          do (setf start (1+ hit)))))

(defun easter-list (year)
  (multiple-value-list (easter year)))

(defun file-text (name)
  (with-open-file (in (merge-pathnames name cl-user::*here*))
    (format nil "~{~A~%~}"
            (loop for l = (read-line in nil nil) while l collect l))))

;;; The computus

(check "Easter 2024 was 31 March" (equal '(3 31) (easter-list 2024)))
(check "Easter 2025 was 20 April" (equal '(4 20) (easter-list 2025)))
(check "Easter 2026 is 5 April" (equal '(4 5) (easter-list 2026)))
(check "Easter 2035 is 25 March" (equal '(3 25) (easter-list 2035)))
(check "Easter 2038 is 25 April" (equal '(4 25) (easter-list 2038)))
(check "1818 had the earliest Easter there is" (equal '(3 22) (easter-list 1818)))
(check "Easter 1583 to 4099 stays between 22 March and 25 April"
       (multiple-value-bind (lo hi) (easter-bounds 1583 4099)
         (and (equal lo '(3 22)) (equal hi '(4 25)))))
(check "Easter is never on Christmas Day"
       (loop for y from 1583 to 4099
             never (equal '(12 25) (easter-list y))))

;;; The weekdays

(check "1 January 2000 was a Saturday"
       (string= "Saturday" (weekday-name 2000 1 1)))
(check "25 December 2035 is a Tuesday"
       (string= "Tuesday" (weekday-name 2035 12 25)))
(check "Easter is always a Sunday"
       (loop for y from 1583 to 4099
             always (multiple-value-bind (m d) (easter y)
                      (zerop (weekday y m d)))))
(check "a long date reads properly"
       (string= "Sunday 25 March 2035" (long-date 2035 3 25)))

;;; The double bookings

(check "the next Easter on a 25th, from 2026, is 2035"
       (= 2035 (next-clash-year 2026)))
(check "and after that, 2038" (= 2038 (next-clash-year 2036)))

;;; The parties

(check "they clash over the tree, the oven and the big chair"
       (equal '(the-tree the-oven the-big-chair) (clashes)))
(check "nothing is both a clash and uncontested"
       (null (intersection (clashes) (uncontested))))
(check "every item is wanted by somebody"
       (= (length (all-items)) (+ (length (clashes)) (length (uncontested)))))

;;; The name of the day

(check "Christmas then Easter is Christmaster"
       (string= "Christmaster" (portmanteau "Christmas" "Easter")))
(check "Easter then Christmas is Eastmas"
       (string= "Eastmas" (portmanteau "Easter" "Christmas")))
(check "two words with nothing in common are just stuck together"
       (string= "abcxyz" (portmanteau "abc" "xyz")))

;;; Bloop and the minutes

(multiple-value-bind (eaten count) (bloop-eats *minutes*)
  (check "Bloop eats two semicolons" (= 2 count))
  (check "no semicolon is left" (notany (lambda (l) (find #\; l)) eaten))
  (check "the Clerk's two private notes become official"
         (equal '("Note to self: the rabbit is right about the oven."
                  "Note to self: order more semicolons.")
                (newly-official *minutes* eaten))))

;;; The ledger for one year

(check "2038 is a double booking" (has (format nil "~{~A~%~}" (year-lines 2038))
                                       "Both on the 25th"))
(check "2026 is not" (has (format nil "~{~A~%~}" (year-lines 2026))
                          "booked once"))
(check "the Clerk keeps no Julian ledgers"
       (has (first (year-lines 1500)) "Gregorian"))

;;; The hearing, as a whole

(let* ((lines (hearing-lines))
       (text (format nil "~{~A~%~}" lines)))
  (check "the gallery is CXCIII" (has text "Gallery CXCIII."))
  (check "the hearing is for Sunday 25 March 2035"
         (has text "Sunday 25 March 2035"))
  (check "the trouble is marked in the computus"
         (has text "2035  Sunday 25 March  <- the 25th"))
  (check "the day is named" (has text "CHRISTMASTER, Sunday 25 March 2035"))
  (check "the Clerk knows it is March for Gerald" (has text "that it is March."))
  (check "the next double booking is announced"
         (has text "Next double booking: Sunday 25 April 2038."))
  (check "the private notes are read out" (has text "order more semicolons"))
  (check "exactly one joke about soup, in the hearing"
         (= 1 (occurrences "soup" text)))
  (check "exactly one soup in the whole program, too"
         (= 1 (occurrences "soup" (file-text "office.lisp"))))
  (check "no line is wider than 78 columns"
         (every (lambda (l) (<= (length l) 78)) lines))
  (check "no line ends in a space"
         (notany (lambda (l) (and (plusp (length l))
                                  (char= #\Space (char l (1- (length l))))))
                 lines))
  (check "the hearing rings no bells" (not (find (code-char 7) text)))
  (check "the hearing is the same every time"
         (equal lines (hearing-lines))))

(format t "~D passed, ~D failed~%" *passed* *failed*)
(finish (if (zerop *failed*) 0 1))

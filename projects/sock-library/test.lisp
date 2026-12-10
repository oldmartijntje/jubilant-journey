;;;; test.lisp -- tests for the Odd Sock Lending Library. No test library:
;;;; one hand-rolled CHECK macro, a tally, and a non-zero exit on failure.
;;;;
;;;;   cd projects/sock-library && sbcl --script test.lisp

(defvar *sock-library-no-main* t)
(load (merge-pathnames "library.lisp" (or *load-truename* *default-pathname-defaults*)))

(in-package :sock-library)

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

(defun says (lib &rest lines)
  "Feed LINES to the desk, one by one. All the answers, as one string."
  (format nil "~{~A~%~}" (loop for l in lines append (run-line lib l))))

(defun has (text needle)
  (and (search needle text) t))

(defun lines-of (text)
  (with-input-from-string (in text)
    (loop for l = (read-line in nil nil) while l collect l)))

(defun tour-transcript ()
  (with-output-to-string (out)
    (with-input-from-string (in (format nil "~{~A~%~}" *tour*))
      (run-stream (make-seeded-library) in out))))

;;; The Dewey Sock-imal System

(check "stripes are filed at 600" (= 600 (first (dewey-entry "stripes"))))
(check "argyle and fair isle share 700"
       (and (= 700 (first (dewey-entry 'argyle)))
            (= 700 (first (dewey-entry 'fair-isle)))))
(check "an unknown pattern is 100, Is It Even a Sock?"
       (string= "Is It Even a Sock?" (second (dewey-entry 'spaghetti))))
(check "sock No. 1 is 600.1 RED"
       (string= "600.1 RED" (call-number (find-sock (make-seeded-library) 1))))
(check "fluff is zero-padded to 000.1 GRE"
       (string= "000.1 GRE" (call-number (find-sock (make-seeded-library) 8))))
(check "a second plain sock gets shelf mark 2"
       (let ((lib (make-seeded-library)))
         (string= "500.2 PIN" (call-number (add-sock lib 'pink 'plain 'left "Test")))))

;;; The door

(let ((door (format nil "~{~A~%~}" (opening-lines))))
  (check "the door warns of geese" (has door "NO GEESE BEYOND THIS POINT"))
  (check "Gerald is on the door, once, as a warning"
         (= 1 (loop with start = 0
                    for hit = (search "Gerald" door :start2 start)
                    while hit count t do (setf start (1+ hit))))))

;;; Searching

(check "searching for argyle finds No. 2"
       (has (says (make-seeded-library) "(search 'argyle)") "No. 2  700.1 GRE"))
(check "a failed search fears an elopement via Sockr"
       (has (says (make-seeded-library) "(search 'polka-dots)") "Sockr"))
(check "Baron Gerald is not in the catalogue, and the desk says why"
       (has (says (make-seeded-library) "(search 'gerald)") "sign on the door"))
(check "searching by donor works"
       (has (says (make-seeded-library) "(search \"bloop\")") "No. 4"))

;;; Borrowing and returning

(let* ((lib (make-seeded-library))
       (out (says lib "(borrow 2)")))
  (check "borrowing gives a due date three days on" (has out "Due back on day 4"))
  (check "a borrowed sock is out" (eq :borrowed (sock-status (find-sock lib 2))))
  (check "you cannot borrow it twice" (has (says lib "(borrow 2)") "already out"))
  (check "returning on time puts it home"
       (and (has (says lib "(return 2)") "back on time")
            (eq :shelved (sock-status (find-sock lib 2))))))

(let* ((lib (make-seeded-library))
       (out (says lib "(borrow 2)" "(wash)" "(wash)" "(return 2)")))
  (check "washing sends an overdue postcard" (has out "No. 2 is overdue"))
  (check "a late return goes in the wrong drawer" (has out "wrong drawer: 800 Novelty"))
  (check "the late sock is misfiled in 800"
         (let ((s (find-sock lib 2)))
           (and (eq :misfiled (sock-status s)) (= 800 (sock-drawer s)))))
  (check "it is found again, eventually, when borrowed"
         (and (has (says lib "(borrow 2)") "eventually, in drawer 800")
              (null (sock-drawer (find-sock lib 2))))))

(check "the wrong drawer is never the right one"
       (loop for cls in '(0 100 200 300 400 500 600 700 800 900)
             always (loop for late from 1 to 30
                          always (/= cls (wrong-drawer cls late)))))
(check "returning a sock that was never out is thanked anyway"
       (has (says (make-seeded-library) "(return 3)") "never out"))
(check "there is no card No. 99"
       (has (says (make-seeded-library) "(card 99)") "no card No. 99"))

;;; Donations and reunions

(let* ((lib (make-seeded-library))
       (out (says lib "(donate 'red 'stripes 'right \"Rosalind\")")))
  (check "a matching donation stops the presses" (has out "STOP THE PRESSES!"))
  (check "both halves are reunited"
         (and (eq :reunited (sock-status (find-sock lib 1)))
              (eq :reunited (sock-status (find-sock lib 9)))))
  (check "a reunited sock is not lent out" (has (says lib "(borrow 1)") "retired"))
  (let ((g (says lib "(newsletter)")))
    (check "the Gazette prints the reunion" (has g "RED STRIPES PAIR REUNITED"))
    (check "the Gazette counts the pair" (has g "7 single socks and 1 reunited pairs")))
  (check "the next Gazette is a quiet week" (has (says lib "(gazette)") "A quiet week")))

(let ((lib (make-seeded-library)))
  (check "the same foot is no reunion"
         (not (has (says lib "(donate 'red 'stripes 'left \"Twin\")") "REUNION")))
  (check "an odd new sock gets a card"
         (has (says lib "(donate 'teal 'tube 'right)") "not entirely sure it is a sock")))

;;; The slips are read, never evaluated

(check "#. is refused, nothing is evaluated"
       (has (says (make-seeded-library) "#.(error \"boom\")") "handwriting"))
(check "unbalanced brackets are refused politely"
       (has (says (make-seeded-library) "(borrow 2") "handwriting"))
(check "a CRLF line still works"
       (has (says (make-seeded-library) (format nil "(card 2)~C" #\Return)) "Argyle and Fair Isle"))
(check "a bare word works" (has (says (make-seeded-library) "catalogue") "THE CATALOGUE"))
(check "two requests on one line both happen"
       (let ((lib (make-seeded-library)))
         (says lib "(wash) (wash)")
         (= 5 (library-day lib))))
(check "a dotted slip is frowned at, not fatal"
       (let ((o (says (make-seeded-library) "(card . 2)")))
         (or (has o "files it under 000") (has o "Which one?"))))
(check "a comment line says nothing" (string= "" (says (make-seeded-library) "; hello")))
(check "unknown requests are declined"
       (has (says (make-seeded-library) "(juggle 3)") "We do not lend juggles here"))
(check "after (quit) the desk is closed"
       (let ((lib (make-seeded-library)))
         (and (string= "" (progn (says lib "(quit)") (says lib "(catalogue)")))
              (not (library-open-p lib)))))

;;; The tour, as a whole

(let* ((text (tour-transcript))
       (lines (lines-of text)))
  (check "the tour has a reunion" (has text "STOP THE PRESSES!"))
  (check "the tour has a Sockr elopement" (has text "Sockr"))
  (check "the tour ends with goodbye" (has text "Come back with one sock."))
  (check "no line in the tour is wider than 78 columns"
         (every (lambda (l) (<= (length l) 78)) lines))
  (check "the tour rings no bells" (not (find (code-char 7) text))))

(format t "~D passed, ~D failed~%" *passed* *failed*)
(finish (if (zerop *failed*) 0 1))

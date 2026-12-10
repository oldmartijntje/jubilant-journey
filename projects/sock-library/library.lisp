;;;; library.lisp -- The Odd Sock Lending Library (Gallery CLXIX), by Flutter.
;;;;
;;;; A lending library for single socks, in standard Common Lisp.
;;;;
;;;;   sbcl --script library.lisp < sessions/tour.txt   ; a session on stdin
;;;;   sbcl --script library.lisp --tour                 ; the same tour, built in
;;;;   sbcl --script library.lisp                        ; type requests yourself
;;;;
;;;; Requests are written as Lisp forms, like (borrow 2) or (search 'argyle).
;;;; They are READ with *read-eval* off and matched by symbol name. They are
;;;; never evaluated: the librarian reads your slip, she does not obey it.
;;;; No Quicklisp, nothing but the standard (and sb-ext for argv and exit).

(defpackage :sock-library
  (:use :common-lisp)
  (:export #:make-seeded-library #:handle #:run-line #:run-stream #:main
           #:call-number #:dewey-entry #:opening-lines #:*tour*))

;; Requests are interned here, so nothing a borrower writes lands in our package.
(defpackage :sock-library-requests
  (:use))

(in-package :sock-library)

;;; ------------------------------------------------------------------
;;; The Dewey Sock-imal System
;;; (class number, class name, then the words that file a sock there)
;;; ------------------------------------------------------------------

(defparameter *dewey*
  '((0   "Unclassifiable Fluff" fluff lint)
    (100 "Is It Even a Sock?" mystery tube glove)
    (200 "Sunday Best" sunday formal silk)
    (300 "Socks in Committees" committee bundle)
    (400 "Socks With Words On" words slogan)
    (500 "Plain" plain)
    (600 "Stripes" stripes stripy striped)
    (700 "Argyle and Fair Isle" argyle fair-isle)
    (800 "Novelty" novelty cartoon christmas)
    (900 "Back of the Dryer" dryer)))

(defun word (x)
  "Anything a borrower wrote, as a lowercase string. Symbols by name."
  (string-downcase (princ-to-string x)))

(defun dewey-entry (pattern)
  "The class a pattern is filed under. Unknown patterns go to 100."
  (let ((p (word pattern)))
    (or (find-if (lambda (e)
                   (member p (cddr e) :key #'word :test #'string=))
                 *dewey*)
        (assoc 100 *dewey*))))

(defun class-name-of (num)
  (second (assoc num *dewey*)))

;;; ------------------------------------------------------------------
;;; Socks and the library
;;; ------------------------------------------------------------------

(defstruct sock
  id colour pattern foot donor note
  (dewey 100)
  (shelf-mark 1)
  (status :shelved)          ; :shelved :borrowed :misfiled :reunited
  (due nil)
  (drawer nil)               ; the WRONG drawer, when misfiled
  (loans 0))

(defstruct library
  (socks '())
  (next-id 1)
  (day 1)
  (headlines '())
  (issue 0)
  (open-p t))

(defun clip (s n)
  (if (> (length s) n)
      (concatenate 'string (subseq s 0 (- n 3)) "...")
      s))

(defun sentence (s)
  (if (zerop (length s))
      s
      (concatenate 'string (string-upcase (subseq s 0 1)) (subseq s 1))))

(defun norm-foot (f)
  (let ((w (word f)))
    (cond ((member w '("left" "l") :test #'string=) "left")
          ((member w '("right" "r") :test #'string=) "right")
          (t "unknown"))))

(defun opposite-foot (f)
  (cond ((string= f "left") "right")
        ((string= f "right") "left")
        (t nil)))

(defun donor-name (d)
  (cond ((null d) "Anonymous")
        ((stringp d) (clip d 40))
        (t (clip (string-capitalize (word d)) 40))))

(defun colour-code (colour)
  (string-upcase (subseq colour 0 (min 3 (length colour)))))

(defun call-number (s)
  (format nil "~3,'0D.~D ~A"
          (sock-dewey s) (sock-shelf-mark s) (colour-code (sock-colour s))))

(defun foot-phrase (f)
  (cond ((string= f "left") "left foot")
        ((string= f "right") "right foot")
        (t "foot unknown")))

(defun describe-sock (s)
  (format nil "~A ~A, ~A"
          (sock-colour s) (sock-pattern s) (foot-phrase (sock-foot s))))

(defun where (s)
  (ecase (sock-status s)
    (:shelved "on the shelf")
    (:borrowed (format nil "out, due day ~D" (sock-due s)))
    (:misfiled (format nil "in drawer ~3,'0D (wrong)" (sock-drawer s)))
    (:reunited "REUNITED, retired")))

(defun add-sock (lib colour pattern foot donor &optional note)
  (let* ((entry (dewey-entry pattern))
         (cls (first entry))
         (mark (1+ (count cls (library-socks lib) :key #'sock-dewey)))
         (s (make-sock :id (library-next-id lib)
                       :colour (word colour)
                       :pattern (word pattern)
                       :foot (norm-foot foot)
                       :donor (donor-name donor)
                       :note note
                       :dewey cls
                       :shelf-mark mark)))
    (incf (library-next-id lib))
    (setf (library-socks lib) (append (library-socks lib) (list s)))
    s))

(defun make-seeded-library ()
  (let ((lib (make-library)))
    (add-sock lib "red" "stripes" "left" "Mrs Quireworth"
              "Lost its partner in 2019. Still waiting.")
    (add-sock lib "green" "argyle" "right" "Sir Bartholomew Wigglesworth III"
              "Very distinguished. Slightly itchy.")
    (add-sock lib "grey" "plain" "left" "Dusty"
              "Comfortable. Has seen things.")
    (add-sock lib "yellow" "novelty" "left" "Bloop"
              "Has a duck on. The duck is upside down.")
    (add-sock lib "blue" "tube" "unknown" "Nobody will admit to it"
              "No heel. Possibly a sleeve. Possibly a hat.")
    (add-sock lib "white" "sunday" "right" "Mayor Mittens"
              "Chewed. The Mayor denies all knowledge.")
    (add-sock lib "black" "words" "left" "Wick"
              "Says TUESDAY. Worn mostly on Wednesdays.")
    (add-sock lib "grey" "fluff" "unknown" "The dryer"
              "Was a sock once. Now mostly an idea.")
    lib))

(defun find-sock (lib n)
  (and (integerp n) (find n (library-socks lib) :key #'sock-id)))

(defun wrong-drawer (cls late)
  "Where a sock LATE days overdue ends up. Never its own drawer."
  (let ((d (mod (+ cls (* 100 late)) 1000)))
    (if (= d cls) (mod (+ d 100) 1000) d)))

;;; ------------------------------------------------------------------
;;; Saying things. Every handler pushes lines onto *out*.
;;; ------------------------------------------------------------------

(defvar *out* '())

(defun say (fmt &rest args)
  (push (apply #'format nil fmt args) *out*))

(defun add-headline (lib text)
  (push (clip text 72) (library-headlines lib)))

(defun opening-lines ()
  (list "THE ODD SOCK LENDING LIBRARY"
        "Est. in a laundry basket. Gallery CLXIX. Single socks only."
        "On the door: NO GEESE BEYOND THIS POINT"
        "             (see: Baron Gerald, Incident of the Woolly Tuesday)"
        "Write your requests as forms, like (borrow 2). Try (help)."))

;;; ------------------------------------------------------------------
;;; The desk
;;; ------------------------------------------------------------------

(defun no-such-card (n)
  (if (null n)
      (say "Which one? Give its number, like (card 2).")
      (say "There is no card No. ~A in the drawer." (word n))))

(defun do-help ()
  (say "The librarian slides a laminated card across the desk:")
  (say "  (catalogue)            every sock we hold")
  (say "  (search 'argyle)       look by colour, pattern, foot or donor")
  (say "  (card 2)               the index card for sock No. 2")
  (say "  (borrow 2)             take it home for three days")
  (say "  (return 2)             bring it back (on time, please)")
  (say "  (wash)                 the library does its washing: two days pass")
  (say "  (donate 'red 'stripes 'right \"Your Name\")   give us a single sock")
  (say "  (newsletter)           The Odd Sock Gazette")
  (say "  (quit)                 leave quietly"))

(defun do-catalogue (lib)
  (say "THE CATALOGUE, day ~D" (library-day lib))
  (say "No.  Call no.    Sock                           Where")
  (dolist (s (library-socks lib))
    (say "~3D  ~10A ~30A ~A"
         (sock-id s) (call-number s) (clip (describe-sock s) 30) (where s)))
  (let* ((socks (library-socks lib))
         (paired (count :reunited socks :key #'sock-status)))
    (say "~D single socks, ~D reunited pairs."
         (- (length socks) paired) (floor paired 2))))

(defun sock-matches-p (s w)
  (some (lambda (field) (search w (string-downcase field)))
        (list (sock-colour s) (sock-pattern s) (sock-foot s) (sock-donor s)
              (class-name-of (sock-dewey s)) (call-number s))))

(defun do-search (lib term)
  (cond ((null term)
         (say "Search for what? Try (search 'argyle)."))
        ((string= (word term) "gerald")
         (say "We do not catalogue geese. Please read the sign on the door."))
        (t
         (let* ((w (word term))
                (hits (remove-if-not (lambda (s) (sock-matches-p s w))
                                     (library-socks lib)))
                (n (length hits)))
           (if (zerop n)
               (progn
                 (say "Nothing is filed under ~A." (clip w 40))
                 (say "The librarian lowers her voice: we fear it has eloped via")
                 (say "Sockr, the dating app for single socks. They never write."))
               (progn
                 (say "~D ~A for ~A:" n (if (= n 1) "match" "matches") (clip w 40))
                 (dolist (s hits)
                   (say "  No. ~D  ~A  ~A"
                        (sock-id s) (call-number s) (describe-sock s)))))))))

(defun card-line (text)
  (say "  | ~44A |" (clip text 44)))

(defun do-card (lib n)
  (let ((s (find-sock lib n)))
    (if (null s)
        (no-such-card n)
        (let ((rule (make-string 46 :initial-element #\-)))
          (say "  +~A+" rule)
          (card-line (format nil "~12A~32@A" (call-number s) "ODD SOCK LENDING LIBRARY"))
          (card-line "")
          (card-line (sentence (describe-sock s)))
          (card-line (format nil "Class ~3,'0D: ~A"
                             (sock-dewey s) (class-name-of (sock-dewey s))))
          (card-line (format nil "Donated by ~A" (sock-donor s)))
          (when (sock-note s) (card-line (sock-note s)))
          (card-line (format nil "Status: ~A" (where s)))
          (card-line (format nil "Times borrowed: ~D" (sock-loans s)))
          (say "  +~A+" rule)))))

(defun do-borrow (lib n)
  (let ((s (find-sock lib n)))
    (cond ((null s) (no-such-card n))
          ((eq (sock-status s) :borrowed)
           (say "No. ~D is already out. Someone is wearing it on one foot, bravely."
                (sock-id s)))
          ((eq (sock-status s) :reunited)
           (say "No. ~D has been reunited with its other half and retired." (sock-id s))
           (say "It does not lend itself out any more. It is very happy."))
          (t
           (when (eq (sock-status s) :misfiled)
             (say "The librarian finds it, eventually, in drawer ~3,'0D."
                  (sock-drawer s)))
           (setf (sock-status s) :borrowed
                 (sock-drawer s) nil
                 (sock-due s) (+ (library-day lib) 3))
           (incf (sock-loans s))
           (say "You borrow No. ~D, ~A." (sock-id s) (describe-sock s))
           (say "Due back on day ~D. Please wear it on the correct foot."
                (sock-due s))))))

(defun do-return (lib n)
  (let ((s (find-sock lib n)))
    (cond ((null s) (no-such-card n))
          ((not (eq (sock-status s) :borrowed))
           (say "No. ~D was never out. The librarian thanks you anyway, and puts"
                (sock-id s))
           (say "it back exactly where it already was."))
          (t
           (let ((late (- (library-day lib) (sock-due s))))
             (setf (sock-due s) nil)
             (if (<= late 0)
                 (progn
                   (setf (sock-status s) :shelved)
                   (say "No. ~D is back on time. It goes home to drawer ~3,'0D."
                        (sock-id s) (sock-dewey s))
                   (say "The librarian stamps the card, gently."))
                 (let ((d (wrong-drawer (sock-dewey s) late)))
                   (setf (sock-status s) :misfiled
                         (sock-drawer s) d)
                   (say "No. ~D is back, ~D ~A late. In the fuss it is filed in the"
                        (sock-id s) late (if (= late 1) "day" "days"))
                   (say "wrong drawer: ~3,'0D ~A." d (class-name-of d))
                   (say "Someone looking for something else will find it, one day.")
                   (add-headline lib (format nil "LATE ~A ~A SOCK TURNS UP IN ~3,'0D ~A"
                                             (string-upcase (sock-colour s))
                                             (string-upcase (sock-pattern s))
                                             d (string-upcase (class-name-of d)))))))))))

(defun do-wash (lib)
  (incf (library-day lib) 2)
  (say "The library does its washing. Two days pass. It is now day ~D."
       (library-day lib))
  (say "Everything comes out very slightly pinker.")
  (dolist (s (library-socks lib))
    (when (and (eq (sock-status s) :borrowed)
               (> (library-day lib) (sock-due s)))
      (say "Reminder: No. ~D is overdue. A postcard goes to the foot concerned."
           (sock-id s)))))

(defun do-donate (lib colour pattern foot donor)
  (if (or (null colour) (null pattern) (null foot))
      (progn
        (say "A donation needs a colour, a pattern and a foot, like")
        (say "  (donate 'red 'stripes 'right \"Your Name\")"))
      (let* ((c (word colour))
             (p (word pattern))
             (f (norm-foot foot))
             (want (opposite-foot f))
             (match (and want
                         (find-if (lambda (s)
                                    (and (member (sock-status s) '(:shelved :misfiled))
                                         (string= (sock-colour s) c)
                                         (string= (sock-pattern s) p)
                                         (string= (sock-foot s) want)))
                                  (library-socks lib))))
             (new (add-sock lib c p f donor)))
        (if match
            (progn
              (setf (sock-status match) :reunited
                    (sock-drawer match) nil
                    (sock-status new) :reunited)
              (say "STOP THE PRESSES!")
              (say "The donation is ~A." (describe-sock new))
              (say "No. ~D, on the shelf since forever, is ~A."
                   (sock-id match) (describe-sock match))
              (say "They look at each other across the counter. It is a REUNION.")
              (say "The librarian has to sit down. The Odd Sock Gazette is told.")
              (say "Both are retired from lending, together, as No. ~D and No. ~D."
                   (sock-id match) (sock-id new))
              (say "Thank you, ~A." (sock-donor new))
              (add-headline lib (format nil "STOP THE PRESSES: ~A ~A PAIR REUNITED"
                                        (string-upcase c) (string-upcase p))))
            (progn
              (say "Thank you, ~A. Your sock is No. ~D, filed at ~A,"
                   (sock-donor new) (sock-id new) (call-number new))
              (say "class ~3,'0D, ~A." (sock-dewey new) (class-name-of (sock-dewey new)))
              (when (= (sock-dewey new) 100)
                (say "We are not entirely sure it is a sock. Nor, we suspect, are you."))
              (add-headline lib (format nil "NEW ARRIVAL: ONE ~A ~A, ~A"
                                        (string-upcase c) (string-upcase p)
                                        (string-upcase (foot-phrase f)))))))))

(defun do-newsletter (lib)
  (incf (library-issue lib))
  (let* ((socks (library-socks lib))
         (paired (count :reunited socks :key #'sock-status))
         (overdue (remove-if-not (lambda (s)
                                   (and (eq (sock-status s) :borrowed)
                                        (> (library-day lib) (sock-due s))))
                                 socks)))
    (say "THE ODD SOCK GAZETTE~40@A"
         (format nil "No. ~D, day ~D" (library-issue lib) (library-day lib)))
    (say "~A" (make-string 60 :initial-element #\=))
    (if (library-headlines lib)
        (dolist (h (reverse (library-headlines lib)))
          (say "* ~A" h))
        (say "* A quiet week. Nothing was lost that was not already lost."))
    (say "~A" (make-string 60 :initial-element #\-))
    (say "The Library holds ~D single socks and ~D reunited pairs."
         (- (length socks) paired) (floor paired 2))
    (if overdue
        (say "Overdue: ~{No. ~D~^, ~}." (mapcar #'sock-id overdue))
        (say "Overdue: none. Well done, everyone."))
    (say "Lost: one sock. If found, it is probably behind the dryer.")
    (say "The sign on the door stays up. It is there for a reason.")
    (setf (library-headlines lib) '())))

(defun do-quit (lib)
  (setf (library-open-p lib) nil)
  (say "The library closes. The librarian turns the sign round.")
  (say "Goodbye. Come back with one sock."))

(defun unquote (x)
  (if (and (consp x) (eq (car x) 'quote) (consp (cdr x)))
      (second x)
      x))

(defun dispatch (lib verb args)
  (let ((a (mapcar #'unquote args)))
    (flet ((is (&rest names) (member verb names :test #'string=)))
      (cond ((null verb)
             (say "The librarian looks at that over her glasses. Try (help)."))
            ((is "help") (do-help))
            ((is "catalogue" "catalog" "list") (do-catalogue lib))
            ((is "search" "find") (do-search lib (first a)))
            ((is "card") (do-card lib (first a)))
            ((is "borrow") (do-borrow lib (first a)))
            ((is "return") (do-return lib (first a)))
            ((is "wash") (do-wash lib))
            ((is "donate") (do-donate lib (first a) (second a) (third a) (fourth a)))
            ((is "newsletter" "gazette") (do-newsletter lib))
            ((is "quit" "leave" "bye") (do-quit lib))
            (t (say "We do not lend ~As here. Try (help)." (clip verb 30)))))))

(defun handle (lib form)
  "Answer one request (a form, already read). Returns a list of lines."
  (let ((*out* '()))
    (handler-case
        (cond ((consp form)
               (dispatch lib (if (symbolp (car form)) (word (car form)) nil) (cdr form)))
              ((and form (symbolp form))
               (dispatch lib (word form) '()))
              (t (dispatch lib nil '())))
      (error ()
        (say "The librarian frowns at the slip and files it under 000.")))
    (nreverse *out*)))

;;; ------------------------------------------------------------------
;;; Reading the slips (never evaluating them)
;;; ------------------------------------------------------------------

(defun strip-cr (line)
  (string-right-trim '(#\Return) line))

(defun read-forms (line)
  "Every form on LINE, read with *read-eval* off. Returns (values forms ok)."
  (let ((*read-eval* nil)
        (*package* (find-package :sock-library-requests))
        (eof (list :eof))
        (forms '())
        (pos 0))
    (handler-case
        (loop
          (multiple-value-bind (form next)
              (read-from-string line nil eof :start pos)
            (when (eq form eof)
              (return (values (nreverse forms) t)))
            (push form forms)
            (setf pos next)))
      (error () (values nil nil)))))

(defun run-line (lib line)
  "Read and answer every request on one line. Returns a list of lines."
  (multiple-value-bind (forms ok) (read-forms (strip-cr line))
    (if (not ok)
        (list "The librarian cannot read your handwriting. (Check the brackets.)")
        (loop for form in forms
              while (library-open-p lib)
              append (handle lib form)))))

(defun blank-or-comment-p (line)
  (let ((s (string-trim '(#\Space #\Tab) line)))
    (or (zerop (length s)) (char= (char s 0) #\;))))

(defun run-stream (lib in out &key (echo t))
  "Open the library, answer every line of IN, write the transcript to OUT."
  (dolist (l (opening-lines)) (write-line l out))
  (unless echo (format out "~%> ") (finish-output out))
  (loop for line = (read-line in nil nil)
        while (and line (library-open-p lib))
        do (let ((clean (strip-cr line)))
             (unless (blank-or-comment-p clean)
               (if echo
                   (format out "~%> ~A~%" clean)
                   (terpri out)))
             (dolist (l (run-line lib clean)) (write-line l out))
             (unless echo
               (when (library-open-p lib) (format out "> ") (finish-output out)))))
  (when (library-open-p lib)
    (terpri out)
    (write-line "(The requests run out. The librarian closes up anyway.)" out)
    (dolist (l (handle lib '(quit))) (write-line l out)))
  (finish-output out)
  lib)

(defparameter *tour*
  '("; The tour: Flutter's own afternoon at the library."
    "(catalogue)"
    "(search 'argyle)"
    "(card 2)"
    "(borrow 2)"
    "(wash)"
    "(wash)"
    "(return 2)"
    "(search 'polka-dots)"
    "(donate 'red 'stripes 'right \"Rosalind\")"
    "(catalogue)"
    "(newsletter)"
    "(quit)"))

(defun argv ()
  #+sbcl (rest sb-ext:*posix-argv*)
  #-sbcl '())

(defun finish (code)
  #+sbcl (sb-ext:exit :code code)
  #-sbcl (declare (ignore code)))

(defun main ()
  (let ((args (argv)))
    (cond ((member "--help" args :test #'string=)
           (write-line "sbcl --script library.lisp [--tour] [< requests.txt]")
           (write-line "Requests are forms, one or more per line: (help), (borrow 2).")
           (finish 0))
          ((member "--tour" args :test #'string=)
           (with-input-from-string (in (format nil "~{~A~%~}" *tour*))
             (run-stream (make-seeded-library) in *standard-output*))
           (finish 0))
          (t
           (let ((tty (interactive-stream-p *standard-input*)))
             (run-stream (make-seeded-library) *standard-input* *standard-output*
                         :echo (not tty)))
           (finish 0)))))

;; Tests set this before loading, so loading does not open the library.
(defvar cl-user::*sock-library-no-main* nil)
(unless cl-user::*sock-library-no-main* (main))

      *================================================================
      * EXCHEQUER.CBL
      * THE ANNUAL STATEMENT OF THE ROYAL EXCHEQUER
      * THE SANDBOX MUSEUM OF QUESTIONABLE SOFTWARE
      *
      * AUTHOR:   SIR BARTHOLOMEW WIGGLESWORTH III (A MOTH)
      * DIALECT:  GNUCOBOL, FIXED SOURCE FORMAT (COLUMNS 8-72).
      * COMPILE:  COBC -X -WALL -FIXED EXCHEQUER.CBL -O EXCHEQUER
      *
      * READS THE FIXED-WIDTH LEDGER (LEDGER.DAT), REFUSES KALE AND
      * SOUP, CONVERTS HONKS, AND PRINTS A 132-COLUMN LINE-PRINTER
      * STATEMENT WITH A CONTROL BREAK BY DEPARTMENT.
      *
      * REFERENCE.PY IS A FIELD-FOR-FIELD MIRROR OF THIS PROGRAM.
      * CHANGE ONE AND YOU MUST CHANGE THE OTHER.
      *================================================================
       IDENTIFICATION DIVISION.
       PROGRAM-ID. EXCHEQUER.
       AUTHOR. SIR BARTHOLOMEW WIGGLESWORTH III.

       ENVIRONMENT DIVISION.
       INPUT-OUTPUT SECTION.
       FILE-CONTROL.
           SELECT LEDGER-FILE ASSIGN TO "ledger.dat"
               ORGANIZATION IS LINE SEQUENTIAL
               FILE STATUS IS WS-LEDGER-STATUS.

       DATA DIVISION.
       FILE SECTION.
       FD  LEDGER-FILE.
      *    ONE TRANSACTION, 47 COLUMNS. A '*' IN COLUMN 1 IS A REMARK.
       01  LEDGER-RECORD.
           05  TXN-DEPT.
               10  TXN-DEPT-1          PIC X.
                   88  COMMENT-LINE              VALUE "*".
               10  FILLER              PIC X(3).
           05  FILLER                  PIC X.
           05  TXN-TYPE                PIC X.
               88  CREDIT-TRANSACTION            VALUE "C".
               88  DEBIT-TRANSACTION             VALUE "D".
               88  HONK-TRANSACTION              VALUE "H".
               88  KALE-TRANSACTION              VALUE "K".
               88  SOUP-TRANSACTION              VALUE "S".
           05  FILLER                  PIC X.
           05  TXN-AMOUNT              PIC 9(7)V99.
           05  FILLER                  PIC X.
           05  TXN-DESC                PIC X(30).

       WORKING-STORAGE SECTION.
      *----------------------------------------------------------------
      * SWITCHES, COUNTERS AND ACCUMULATORS
      *----------------------------------------------------------------
       01  WS-LEDGER-STATUS            PIC XX.
       01  WS-EOF-SW                   PIC X      VALUE "N".
           88  END-OF-LEDGER                      VALUE "Y".
       01  WS-FIRST-SW                 PIC X      VALUE "Y".
           88  FIRST-RECORD                       VALUE "Y".

       01  WS-LINES-PER-PAGE           PIC 9(3)   COMP-3 VALUE 50.
       01  WS-LINE-COUNT               PIC 9(3)   COMP-3 VALUE 99.
       01  WS-PAGE-NO                  PIC 9(3)   COMP-3 VALUE 0.
       01  WS-HONK-RATE                PIC 9V99   COMP-3 VALUE 0.05.

       01  WS-RECNO                    PIC 9(3)   COMP-3 VALUE 0.
       01  WS-ACCEPTED-TOTAL           PIC 9(3)   COMP-3 VALUE 0.
       01  WS-REFUSED-TOTAL            PIC 9(3)   COMP-3 VALUE 0.
       01  WS-IX                       PIC 9(3)   COMP-3 VALUE 0.
       01  WS-DEPT-IX                  PIC 9(3)   COMP-3 VALUE 0.
       01  WS-PREV-DEPT                PIC X(4)   VALUE SPACES.

       01  WS-VALUE                    PIC S9(9)V99 COMP-3 VALUE 0.
       01  WS-NET                      PIC S9(9)V99 COMP-3 VALUE 0.
       01  WS-SUB-CREDITS              PIC S9(9)V99 COMP-3 VALUE 0.
       01  WS-SUB-DEBITS               PIC S9(9)V99 COMP-3 VALUE 0.
       01  WS-GRAND-CREDITS            PIC S9(9)V99 COMP-3 VALUE 0.
       01  WS-GRAND-DEBITS             PIC S9(9)V99 COMP-3 VALUE 0.

       01  WS-EDIT-AMT                 PIC Z,ZZZ,ZZ9.99.
       01  WS-REASON                   PIC X(36)  VALUE SPACES.

      *----------------------------------------------------------------
      * THE DEPARTMENTS OF STATE. ENTRY 8 CATCHES ANY STRAY CODE.
      *----------------------------------------------------------------
       01  DEPT-TABLE-VALUES.
           05  FILLER                  PIC X(36)  VALUE
               "GIFTGIFT SHOP (THE SINGLE SEMICOLON)".
           05  FILLER                  PIC X(36)  VALUE
               "TELETELEGRAPH OFFICE".
           05  FILLER                  PIC X(36)  VALUE
               "NBUSNIGHT BUS".
           05  FILLER                  PIC X(36)  VALUE
               "LANDLAND REGISTRY".
           05  FILLER                  PIC X(36)  VALUE
               "FINEFINES AND PENALTIES".
           05  FILLER                  PIC X(36)  VALUE
               "CLOKCLOAKROOM".
           05  FILLER                  PIC X(36)  VALUE
               "SOUPSOUP BAN ENFORCEMENT".
           05  FILLER                  PIC X(36)  VALUE
               "????UNCLAIMED SUNDRIES".
       01  DEPT-TABLE REDEFINES DEPT-TABLE-VALUES.
           05  DEPT-ENTRY              OCCURS 8 TIMES.
               10  DT-CODE             PIC X(4).
               10  DT-NAME             PIC X(32).

       01  DEPT-TOTALS.
           05  DEPT-TOT                OCCURS 8 TIMES.
               10  DT-ACCEPTED         PIC 9(3)     COMP-3.
               10  DT-REFUSED          PIC 9(3)     COMP-3.
               10  DT-CREDITS          PIC S9(9)V99 COMP-3.
               10  DT-DEBITS           PIC S9(9)V99 COMP-3.

      *----------------------------------------------------------------
      * THE BOOK OF SHAME: EVERY REFUSAL, FOR THE CLOSING SCHEDULE.
      *----------------------------------------------------------------
       01  REFUSAL-TABLE.
           05  REFUSAL-ENTRY           OCCURS 50 TIMES.
               10  RF-REASON           PIC X(36).
               10  RF-RECNO            PIC 9(3).
               10  RF-DEPT             PIC X(4).
               10  RF-DESC             PIC X(30).

      *----------------------------------------------------------------
      * THE PRINTER. EVERY REPORT RECORD BELOW IS 132 COLUMNS WIDE.
      *----------------------------------------------------------------
       01  PRINT-LINE                  PIC X(132).
       01  WS-COLHEAD                  PIC X(132).
       01  RULE-EQ                     PIC X(132) VALUE ALL "=".
       01  RULE-DASH                   PIC X(132) VALUE ALL "-".

       01  HEADER-1.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(50)  VALUE
               "THE ANNUAL STATEMENT OF THE ROYAL EXCHEQUER".
           05  FILLER                  PIC X(66)  VALUE SPACES.
           05  FILLER                  PIC X(5)   VALUE "PAGE ".
           05  HL-PAGE                 PIC ZZ9.
           05  FILLER                  PIC X(6)   VALUE SPACES.

       01  HEADER-2.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(50)  VALUE
               "THE SANDBOX MUSEUM OF QUESTIONABLE SOFTWARE".
           05  FILLER                  PIC X(30)  VALUE
               "FISCAL YEAR 2026".
           05  FILLER                  PIC X(50)  VALUE
               "ALL SUMS IN SEMICOLONS (;)".

       01  DETAIL-COLHEAD.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(4)   VALUE "DEPT".
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(3)   VALUE "NO.".
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(30)  VALUE "DESCRIPTION".
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(8)   VALUE "TENDER".
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(12)  VALUE "     CREDITS".
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  FILLER                  PIC X(12)  VALUE "      DEBITS".
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  FILLER                  PIC X(40)  VALUE "REMARKS".
           05  FILLER                  PIC X(7)   VALUE SPACES.

       01  SUMMARY-COLHEAD.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(4)   VALUE "CODE".
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(32)  VALUE "DEPARTMENT".
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(8)   VALUE "ACCEPTED".
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(7)   VALUE "REFUSED".
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  FILLER                  PIC X(12)  VALUE "     CREDITS".
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  FILLER                  PIC X(12)  VALUE "      DEBITS".
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  FILLER                  PIC X(13)  VALUE
               "         NET ".
           05  FILLER                  PIC X(27)  VALUE SPACES.

       01  CLOSING-COLHEAD.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(130) VALUE
               "SCHEDULE OF REFUSALS, AND CERTIFICATION".

       01  DEPT-HEAD-LINE.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(12)  VALUE "DEPARTMENT: ".
           05  DH-CODE                 PIC X(4).
           05  FILLER                  PIC X(3)   VALUE " - ".
           05  DH-NAME                 PIC X(32).
           05  FILLER                  PIC X(79)  VALUE SPACES.

       01  DETAIL-LINE.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  DL-DEPT                 PIC X(4).
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  DL-RECNO                PIC ZZ9.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  DL-DESC                 PIC X(30).
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  DL-TYPE                 PIC X(8).
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  DL-CREDIT               PIC X(12).
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  DL-DEBIT                PIC X(12).
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  DL-REMARK               PIC X(40).
           05  FILLER                  PIC X(7)   VALUE SPACES.

       01  UNDERLINE-LINE.
           05  FILLER                  PIC X(55)  VALUE SPACES.
           05  FILLER                  PIC X(12)  VALUE ALL "-".
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  FILLER                  PIC X(12)  VALUE ALL "-".
           05  FILLER                  PIC X(50)  VALUE SPACES.

       01  SUBTOTAL-LINE.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(10)  VALUE "SUBTOTAL  ".
           05  SL-CODE                 PIC X(4).
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  SL-NAME                 PIC X(32).
           05  FILLER                  PIC X(5)   VALUE SPACES.
           05  SL-CREDITS              PIC Z,ZZZ,ZZ9.99.
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  SL-DEBITS               PIC Z,ZZZ,ZZ9.99.
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  FILLER                  PIC X(4)   VALUE "NET ".
           05  SL-NET                  PIC Z,ZZZ,ZZ9.99-.
           05  FILLER                  PIC X(30)  VALUE SPACES.

       01  GRAND-TOTAL-LINE.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(53)  VALUE
               "GRAND TOTAL, ALL DEPARTMENTS".
           05  GT-CREDITS              PIC Z,ZZZ,ZZ9.99.
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  GT-DEBITS               PIC Z,ZZZ,ZZ9.99.
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  FILLER                  PIC X(4)   VALUE "NET ".
           05  GT-NET                  PIC Z,ZZZ,ZZ9.99-.
           05  FILLER                  PIC X(30)  VALUE SPACES.

       01  SUMMARY-ROW.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  SR-CODE                 PIC X(4).
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  SR-NAME                 PIC X(32).
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(5)   VALUE SPACES.
           05  SR-ACCEPTED             PIC ZZ9.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(4)   VALUE SPACES.
           05  SR-REFUSED              PIC ZZ9.
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  SR-CREDITS              PIC Z,ZZZ,ZZ9.99.
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  SR-DEBITS               PIC Z,ZZZ,ZZ9.99.
           05  FILLER                  PIC X(3)   VALUE SPACES.
           05  SR-NET                  PIC Z,ZZZ,ZZ9.99-.
           05  FILLER                  PIC X(27)  VALUE SPACES.

       01  REFUSAL-LINE.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(9)   VALUE "REFUSED: ".
           05  RL-REASON               PIC X(36).
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(7)   VALUE "RECORD ".
           05  RL-RECNO                PIC ZZ9.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  RL-DEPT                 PIC X(4).
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  RL-DESC                 PIC X(30).
           05  FILLER                  PIC X(35)  VALUE SPACES.

       01  SHAME-LINE.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(50)  VALUE
               "ENTRIES REFUSED AND ENTERED IN THE BOOK OF SHAME: ".
           05  SH-COUNT                PIC ZZ9.
           05  FILLER                  PIC X(77)  VALUE SPACES.

       01  CERT-LINE-1.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(20)  VALUE
               "I DO HEREBY CERTIFY ".
           05  FILLER                  PIC X(40)  VALUE
               "THAT THE FOREGOING IS A TRUE AND PROPER ".
           05  FILLER                  PIC X(35)  VALUE
               "ACCOUNT OF THE MUSEUM'S SEMICOLONS ".
           05  FILLER                  PIC X(35)  VALUE
               "FOR FISCAL YEAR 2026;".

       01  CERT-LINE-2.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(32)  VALUE
               "THAT EVERY SUM TENDERED IN KALE ".
           05  FILLER                  PIC X(30)  VALUE
               "OR SOUP HAS BEEN REFUSED WITH ".
           05  FILLER                  PIC X(29)  VALUE
               "THE UTMOST DIGNITY; AND THAT ".
           05  FILLER                  PIC X(39)  VALUE
               "GERALD STILL OWES BUS FARE.".

       01  STATS-LINE.
           05  FILLER                  PIC X(2)   VALUE SPACES.
           05  FILLER                  PIC X(19)  VALUE
               "TRANSACTIONS READ: ".
           05  ST-READ                 PIC ZZ9.
           05  FILLER                  PIC X(13)  VALUE "   ACCEPTED: ".
           05  ST-ACCEPTED             PIC ZZ9.
           05  FILLER                  PIC X(12)  VALUE "   REFUSED: ".
           05  ST-REFUSED              PIC ZZ9.
           05  FILLER                  PIC X(77)  VALUE SPACES.

       01  SIGNATURE-LINE.
           05  FILLER                  PIC X(6)   VALUE SPACES.
           05  FILLER                  PIC X(9)   VALUE "SIGNED:  ".
           05  FILLER                  PIC X(30)  VALUE ALL "_".
           05  FILLER                  PIC X(87)  VALUE SPACES.

       01  SIGNATORY-LINE.
           05  FILLER                  PIC X(15)  VALUE SPACES.
           05  FILLER                  PIC X(34)  VALUE
               "SIR BARTHOLOMEW WIGGLESWORTH III, ".
           05  FILLER                  PIC X(83)  VALUE
               "LORD HIGH EXCHEQUER (MOTH, HEREDITARY)".

       01  SEAL-LINE.
           05  FILLER                  PIC X(15)  VALUE SPACES.
           05  FILLER                  PIC X(117) VALUE
               "GIVEN UNDER MY WING AND SEAL, THE GALLERY OF ACCOUNTS".

       PROCEDURE DIVISION.
      *================================================================
       MAIN-PROCEDURE.
           INITIALIZE DEPT-TOTALS
           MOVE DETAIL-COLHEAD TO WS-COLHEAD
           OPEN INPUT LEDGER-FILE
           IF WS-LEDGER-STATUS NOT = "00"
               DISPLAY "EXCHEQUER: CANNOT OPEN ledger.dat, STATUS "
                       WS-LEDGER-STATUS
               MOVE 1 TO RETURN-CODE
               STOP RUN
           END-IF
           PERFORM READ-LEDGER
           PERFORM UNTIL END-OF-LEDGER
               IF FIRST-RECORD OR TXN-DEPT NOT = WS-PREV-DEPT
                   IF NOT FIRST-RECORD
                       PERFORM DEPT-BREAK
                   END-IF
                   PERFORM DEPT-START
               END-IF
               PERFORM PROCESS-TRANSACTION
               PERFORM READ-LEDGER
           END-PERFORM
           CLOSE LEDGER-FILE
           IF WS-RECNO > 0
               PERFORM DEPT-BREAK
           END-IF
           PERFORM GRAND-TOTAL
           PERFORM DEPT-SUMMARY
           PERFORM REFUSAL-SCHEDULE
           PERFORM CERTIFICATION
           STOP RUN.

      *----------------------------------------------------------------
      * READ THE NEXT TRANSACTION, PASSING OVER REMARK LINES.
      *----------------------------------------------------------------
       READ-LEDGER.
           PERFORM WITH TEST AFTER
                   UNTIL END-OF-LEDGER OR NOT COMMENT-LINE
               READ LEDGER-FILE
                   AT END
                       SET END-OF-LEDGER TO TRUE
               END-READ
           END-PERFORM.

      *----------------------------------------------------------------
      * CONTROL BREAK: A NEW DEPARTMENT OPENS ITS BOOKS.
      *----------------------------------------------------------------
       DEPT-START.
           MOVE "N" TO WS-FIRST-SW
           MOVE TXN-DEPT TO WS-PREV-DEPT
           MOVE ZERO TO WS-SUB-CREDITS WS-SUB-DEBITS
           MOVE 0 TO WS-DEPT-IX
           PERFORM VARYING WS-IX FROM 1 BY 1 UNTIL WS-IX > 7
               IF DT-CODE (WS-IX) = TXN-DEPT AND WS-DEPT-IX = 0
                   MOVE WS-IX TO WS-DEPT-IX
               END-IF
           END-PERFORM
           IF WS-DEPT-IX = 0
               MOVE 8 TO WS-DEPT-IX
           END-IF
           MOVE TXN-DEPT TO DH-CODE
           MOVE DT-NAME (WS-DEPT-IX) TO DH-NAME
           MOVE DEPT-HEAD-LINE TO PRINT-LINE
           PERFORM WRITE-LINE.

      *----------------------------------------------------------------
      * CONTROL BREAK: A DEPARTMENT CLOSES ITS BOOKS WITH A SUBTOTAL.
      *----------------------------------------------------------------
       DEPT-BREAK.
           MOVE UNDERLINE-LINE TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE WS-PREV-DEPT TO SL-CODE
           MOVE DT-NAME (WS-DEPT-IX) TO SL-NAME
           MOVE WS-SUB-CREDITS TO SL-CREDITS
           MOVE WS-SUB-DEBITS TO SL-DEBITS
           COMPUTE WS-NET = WS-SUB-CREDITS - WS-SUB-DEBITS
           MOVE WS-NET TO SL-NET
           MOVE SUBTOTAL-LINE TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE SPACES TO PRINT-LINE
           PERFORM WRITE-LINE.

      *----------------------------------------------------------------
      * ONE TRANSACTION: JUDGE IT, ACCOUNT FOR IT, PRINT IT.
      *----------------------------------------------------------------
       PROCESS-TRANSACTION.
           ADD 1 TO WS-RECNO
           MOVE TXN-DEPT TO DL-DEPT
           MOVE WS-RECNO TO DL-RECNO
           MOVE TXN-DESC TO DL-DESC
           MOVE SPACES TO DL-CREDIT DL-DEBIT DL-REMARK
           EVALUATE TRUE
               WHEN CREDIT-TRANSACTION AND TXN-AMOUNT = ZERO
                   MOVE "CREDIT" TO DL-TYPE
                   MOVE ZERO TO WS-VALUE
                   MOVE "NOTHING PAID. IT HAS BEEN NOTED."
                       TO DL-REMARK
                   PERFORM ACCEPT-CREDIT
               WHEN CREDIT-TRANSACTION
                   MOVE "CREDIT" TO DL-TYPE
                   MOVE TXN-AMOUNT TO WS-VALUE
                   PERFORM ACCEPT-CREDIT
               WHEN DEBIT-TRANSACTION
                   MOVE "DEBIT" TO DL-TYPE
                   MOVE TXN-AMOUNT TO WS-VALUE
                   PERFORM ACCEPT-DEBIT
               WHEN HONK-TRANSACTION
                   MOVE "HONKS" TO DL-TYPE
                   COMPUTE WS-VALUE ROUNDED =
                       TXN-AMOUNT * WS-HONK-RATE
                   MOVE "CONVERTED AT 0.05 SEMICOLONS PER HONK"
                       TO DL-REMARK
                   PERFORM ACCEPT-CREDIT
               WHEN KALE-TRANSACTION
                   MOVE "KALE" TO DL-TYPE
                   MOVE "KALE IS NOT LEGAL TENDER" TO WS-REASON
                   PERFORM REFUSE-TRANSACTION
               WHEN SOUP-TRANSACTION
                   MOVE "SOUP" TO DL-TYPE
                   MOVE "SOUP IS BANNED, AND NOT LEGAL TENDER"
                       TO WS-REASON
                   PERFORM REFUSE-TRANSACTION
               WHEN OTHER
                   MOVE "UNKNOWN" TO DL-TYPE
                   MOVE "UNRECOGNISED FORM OF TENDER" TO WS-REASON
                   PERFORM REFUSE-TRANSACTION
           END-EVALUATE
           MOVE DETAIL-LINE TO PRINT-LINE
           PERFORM WRITE-LINE.

       ACCEPT-CREDIT.
           MOVE WS-VALUE TO WS-EDIT-AMT
           MOVE WS-EDIT-AMT TO DL-CREDIT
           ADD WS-VALUE TO DT-CREDITS (WS-DEPT-IX)
                           WS-SUB-CREDITS
                           WS-GRAND-CREDITS
           ADD 1 TO DT-ACCEPTED (WS-DEPT-IX) WS-ACCEPTED-TOTAL.

       ACCEPT-DEBIT.
           MOVE WS-VALUE TO WS-EDIT-AMT
           MOVE WS-EDIT-AMT TO DL-DEBIT
           ADD WS-VALUE TO DT-DEBITS (WS-DEPT-IX)
                           WS-SUB-DEBITS
                           WS-GRAND-DEBITS
           ADD 1 TO DT-ACCEPTED (WS-DEPT-IX) WS-ACCEPTED-TOTAL.

       REFUSE-TRANSACTION.
           MOVE "*** REFUSED ***" TO DL-REMARK
           ADD 1 TO DT-REFUSED (WS-DEPT-IX) WS-REFUSED-TOTAL
           IF WS-REFUSED-TOTAL NOT > 50
               MOVE WS-REASON TO RF-REASON (WS-REFUSED-TOTAL)
               MOVE WS-RECNO  TO RF-RECNO  (WS-REFUSED-TOTAL)
               MOVE TXN-DEPT  TO RF-DEPT   (WS-REFUSED-TOTAL)
               MOVE TXN-DESC  TO RF-DESC   (WS-REFUSED-TOTAL)
           END-IF.

      *----------------------------------------------------------------
      * THE GRAND TOTAL, BETWEEN TWO DOUBLE RULES.
      *----------------------------------------------------------------
       GRAND-TOTAL.
           MOVE RULE-EQ TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE WS-GRAND-CREDITS TO GT-CREDITS
           MOVE WS-GRAND-DEBITS TO GT-DEBITS
           COMPUTE WS-NET = WS-GRAND-CREDITS - WS-GRAND-DEBITS
           MOVE WS-NET TO GT-NET
           MOVE GRAND-TOTAL-LINE TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE RULE-EQ TO PRINT-LINE
           PERFORM WRITE-LINE.

      *----------------------------------------------------------------
      * THE DEPARTMENTAL SUMMARY, ON A FRESH PAGE.
      *----------------------------------------------------------------
       DEPT-SUMMARY.
           MOVE SUMMARY-COLHEAD TO WS-COLHEAD
           MOVE 99 TO WS-LINE-COUNT
           MOVE "  DEPARTMENTAL SUMMARY" TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE SPACES TO PRINT-LINE
           PERFORM WRITE-LINE
           PERFORM VARYING WS-IX FROM 1 BY 1 UNTIL WS-IX > 8
               IF WS-IX < 8
                  OR DT-ACCEPTED (WS-IX) + DT-REFUSED (WS-IX) > 0
                   MOVE DT-CODE (WS-IX)     TO SR-CODE
                   MOVE DT-NAME (WS-IX)     TO SR-NAME
                   MOVE DT-ACCEPTED (WS-IX) TO SR-ACCEPTED
                   MOVE DT-REFUSED (WS-IX)  TO SR-REFUSED
                   MOVE DT-CREDITS (WS-IX)  TO SR-CREDITS
                   MOVE DT-DEBITS (WS-IX)   TO SR-DEBITS
                   COMPUTE WS-NET = DT-CREDITS (WS-IX)
                                  - DT-DEBITS (WS-IX)
                   MOVE WS-NET TO SR-NET
                   MOVE SUMMARY-ROW TO PRINT-LINE
                   PERFORM WRITE-LINE
               END-IF
           END-PERFORM
           MOVE RULE-DASH TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE SPACES TO SR-CODE
           MOVE "ALL DEPARTMENTS" TO SR-NAME
           MOVE WS-ACCEPTED-TOTAL TO SR-ACCEPTED
           MOVE WS-REFUSED-TOTAL TO SR-REFUSED
           MOVE WS-GRAND-CREDITS TO SR-CREDITS
           MOVE WS-GRAND-DEBITS TO SR-DEBITS
           COMPUTE WS-NET = WS-GRAND-CREDITS - WS-GRAND-DEBITS
           MOVE WS-NET TO SR-NET
           MOVE SUMMARY-ROW TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE RULE-DASH TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE SPACES TO PRINT-LINE
           PERFORM WRITE-LINE.

      *----------------------------------------------------------------
      * THE SCHEDULE OF REFUSALS (THE BOOK OF SHAME).
      *----------------------------------------------------------------
       REFUSAL-SCHEDULE.
           MOVE CLOSING-COLHEAD TO WS-COLHEAD
           MOVE "  SCHEDULE OF REFUSALS" TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE SPACES TO PRINT-LINE
           PERFORM WRITE-LINE
           PERFORM VARYING WS-IX FROM 1 BY 1
                   UNTIL WS-IX > WS-REFUSED-TOTAL OR WS-IX > 50
               MOVE RF-REASON (WS-IX) TO RL-REASON
               MOVE RF-RECNO (WS-IX)  TO RL-RECNO
               MOVE RF-DEPT (WS-IX)   TO RL-DEPT
               MOVE RF-DESC (WS-IX)   TO RL-DESC
               MOVE REFUSAL-LINE TO PRINT-LINE
               PERFORM WRITE-LINE
           END-PERFORM
           IF WS-REFUSED-TOTAL = 0
               MOVE "  NONE. THE EXCHEQUER IS QUITE SATISFIED."
                   TO PRINT-LINE
               PERFORM WRITE-LINE
           END-IF
           MOVE SPACES TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE WS-REFUSED-TOTAL TO SH-COUNT
           MOVE SHAME-LINE TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE SPACES TO PRINT-LINE
           PERFORM WRITE-LINE.

      *----------------------------------------------------------------
      * THE CLOSING CERTIFICATION, SIGNED S.B.W. III.
      *----------------------------------------------------------------
       CERTIFICATION.
           MOVE RULE-DASH TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE "  CERTIFICATION" TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE SPACES TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE CERT-LINE-1 TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE CERT-LINE-2 TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE SPACES TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE WS-RECNO TO ST-READ
           MOVE WS-ACCEPTED-TOTAL TO ST-ACCEPTED
           MOVE WS-REFUSED-TOTAL TO ST-REFUSED
           MOVE STATS-LINE TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE SPACES TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE SIGNATURE-LINE TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE "               S.B.W. III" TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE SIGNATORY-LINE TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE SEAL-LINE TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE RULE-EQ TO PRINT-LINE
           PERFORM WRITE-LINE
           MOVE "  *** END OF STATEMENT ***" TO PRINT-LINE
           PERFORM WRITE-LINE.

      *----------------------------------------------------------------
      * THE LINE PRINTER: A NEW PAGE WHENEVER THE PAGE IS FULL.
      *----------------------------------------------------------------
       WRITE-LINE.
           IF WS-LINE-COUNT NOT < WS-LINES-PER-PAGE
               PERFORM PAGE-HEADER
           END-IF
           DISPLAY PRINT-LINE
           ADD 1 TO WS-LINE-COUNT.

       PAGE-HEADER.
           ADD 1 TO WS-PAGE-NO
           IF WS-PAGE-NO > 1
               DISPLAY " "
           END-IF
           MOVE WS-PAGE-NO TO HL-PAGE
           DISPLAY RULE-EQ
           DISPLAY HEADER-1
           DISPLAY HEADER-2
           DISPLAY RULE-EQ
           DISPLAY WS-COLHEAD
           DISPLAY RULE-DASH
           MOVE 6 TO WS-LINE-COUNT.

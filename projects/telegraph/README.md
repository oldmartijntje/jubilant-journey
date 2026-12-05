# The Wigglesworth Telegraph Office

*Java, International Morse, a fee schedule. Proprietor and sole operator: Sir Bartholomew Wigglesworth III.*

The Office takes your message, puts it into proper telegraphese, charges you by the word in semicolons, stamps the form, and taps it out in International Morse. If you ask, it also cuts a recording of the transmission. Over the counter the operator signs himself **S.B.W. III**. Correspondents will address him in full.

```
+======================================================================+
| THE WIGGLESWORTH TELEGRAPH OFFICE                 .-~~~~~~~~~~~-.    |
| Est. by Appointment to the Museum                / WIGGLESWORTH  \   |
| of Questionable Software                        |   05 DEC 2026   |  |
|                                                 |      23:40      |  |
| TELEGRAM No. 0001                                \     PAID      /   |
| Operator: S.B.W. III                              '-._________.-'    |
+----------------------------------------------------------------------+
| TO:    BARON GERALD                                                  |
|   ARRIVE PORCH 2340 STOP BRING TEA STOP                              |
| ...                                                                  |
|   TOTAL, IN SEMICOLONS                                        32 ;   |
+======================================================================+
```

## At the counter

```sh
bash projects/telegraph/run.sh send --to "Baron Gerald" "Arrive porch 2340. Bring tea."
bash projects/telegraph/run.sh send --to Wick --from "Sir B." --wav lamp.wav "Lamp lit."
bash projects/telegraph/run.sh send --to Wick --ogg lamp.ogg --wpm 12 --freq 600 "Lamp lit."
bash projects/telegraph/run.sh decode ".- .-. .-. .. ...- . / .--. --- .-. -.-. ...."
bash projects/telegraph/run.sh ledger            # today's takings (or --all, or --date 2026-12-05)
bash projects/telegraph/run.sh schedule          # the schedule of fees
bash projects/telegraph/run.sh test              # the Office's inspection
```

You need Java 8 or newer (`javac` and `java`). There are no libraries and no build tool. The script compiles into `build/`, which git ignores. To write `.ogg` the Office also needs `ffmpeg`. A `.wav` needs nothing more.

Other options for `send` are `--time "yyyy-MM-dd HH:mm"` to backdate the stamp and `--no-ledger` to leave a telegram out of the books. If you give no text, the message is read from standard input.

## The schedule of fees

| Item | Semicolons |
|---|---|
| Each word, at the ordinary rate | 3 |
| Minimum charge (ten words) | 30 |
| Each word of more than ten letters, extra (the *sesquipedalian surcharge*) | 5 |
| The word STOP | free of charge, a courtesy of the Office |
| Stamp duty, per telegram | 2 |
| Kale | not transmitted at any price |

How a message is put into telegraphese:

- It is set in upper case. Accents are removed, and characters with no Morse code are dropped.
- A full stop becomes STOP. Several STOPs in a row count as one, and a telegram never opens with STOP. A decimal point, as in `3.5`, stays a decimal point.
- Words are separated by spaces. When the Office counts the letters in a word for the surcharge, it counts letters and digits but not hyphens.

## On vegetables

**The Office does not transmit vegetables.** A message that mentions kale is refused wherever the kale appears: in the text, the addressee or the sender, with or without full stops (`K.A.L.E`), and in any case. "BRING NO KALE" is refused as well, because the Office will not even carry a refusal of kale. *Kaleidoscope* is refused too, as a precaution. The customer gets a Notice of Refusal and pays nothing, and the ledger records the attempt. Cabbage is accepted. The Office has views on cabbage but keeps them to itself.

## Morse

The Office keys all 54 characters of International Morse: A to Z, 0 to 9, and `. , ? ' ! / ( ) & : ; = + - _ " $ @`. When it prints Morse, letters are separated by one space and words by ` / `. If a line wraps, it ends in ` /`, so you can paste the printed block straight back into `decode`.

`decode` is lenient with what it is given:

- Extra spaces are fine.
- `/` or `|` marks a word gap. If neither appears, three spaces or a line break does.
- `·`, `•`, `—` and `_` are read as dots and dashes.
- A letter the Office doesn't recognise comes back as `*`.

## Recordings

The tone is a sine at 700 Hz by default, written by hand as 16-bit mono PCM `.wav` at 22050 Hz. The timing is standard, with one unit lasting 1.2 / WPM seconds (the PARIS standard):

- a dot is 1 unit and a dash is 3;
- the gap between the parts of a letter is 1 unit, between letters 3, and between words 7;
- each recording starts and ends with 7 units of silence.

Every tone fades in and out over 5 ms, so the key doesn't click. For `.ogg`, the `.wav` is passed through `ffmpeg` (libvorbis) without a sound being made.

`recordings/arrive-porch-2340.ogg` is the Office's sample: *ARRIVE PORCH 2340 STOP BRING TEA STOP*, to Baron Gerald, at 20 WPM, 22 seconds long. **The Office never plays anything aloud.** Listen to it yourself, at a volume you are comfortable with.

## The ledger

Every telegram is entered in `ledger.tsv`, which git ignores, refusals included. `ledger` prints the day's entries, the numbers sent and refused, and the takings in semicolons, audited by S.B.W. III. Telegram numbers carry on from the last entry in the ledger.

## Inspection

`TelegraphTest.java` is plain Java with no JUnit, and it exits non-zero if anything fails. It checks:

- the Morse round trip for every character, the whole table, and wrapped output;
- that `decode` copes with spacing and odd punctuation;
- telegraphese and STOP handling;
- word, STOP and fee counting, including the minimum and the surcharge;
- kale in every disguise the Office could think of;
- the form's width and contents;
- unit timing (PARIS is 50 units);
- the `.wav` header and its length at six speeds, the silences, and the soft edges;
- that the same telegram always gives the same form and the same recording;
- the ledger's takings.

*The Office's address is not given here. Those who need to send a telegram will find it.*

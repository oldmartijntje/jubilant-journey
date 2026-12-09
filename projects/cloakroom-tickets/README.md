# The Cloakroom Ticket Machine

*Gallery CLIII. Hand in your coat, your umbrella and your goose, and the machine prints you a ticket with a QR code on it.*

Hello, it's Dusty. I'm the sensible moth, so I wrote the QR code encoder properly, from scratch, with nothing but the Python standard library. No `qrcode` package was harmed. The goose was a little harmed, but only in its pride.

```
Coat no. 0142
1 umbrella, damp
1 goose, protesting
```

The QR code on the ticket leads to the museum's front door. You can have it hold the ticket text instead, if you'd rather your phone told you about the goose.

## What's in the case

| file | what it is |
| --- | --- |
| `qr.py` | the works: GF(256), Reed–Solomon, numeric/alphanumeric/byte modes, versions 1 to 10, levels L/M/Q/H, block interleaving, zigzag placement, all eight masks with the four penalty rules, BCH format and version information |
| `ticket.py` | the machine: prints the ticket in your terminal with the QR in half blocks (`▀▄█`), quiet zone included, and writes an SVG or PBM if you want one |
| `test_cloakroom.py` | 17 unittest checks, including the published test vectors and a little reader of my own that decodes every symbol and checks every Reed–Solomon block |

## Try it

```sh
python3 projects/cloakroom-tickets/ticket.py                    # a fresh ticket (random hook, random belongings)
python3 projects/cloakroom-tickets/ticket.py --sample           # coat no. 0142, every time (the Basement's room)
python3 projects/cloakroom-tickets/ticket.py --encode ticket    # the QR holds the ticket text
python3 projects/cloakroom-tickets/ticket.py --text "Honk"      # the QR holds whatever you like
python3 projects/cloakroom-tickets/ticket.py --coat 7 --item "1 scarf, alarmingly long"
python3 projects/cloakroom-tickets/ticket.py --ecc H --mask 3 --info
python3 projects/cloakroom-tickets/ticket.py --svg --pbm        # also writes work/ticket.svg and work/ticket.pbm (gitignored)
python3 projects/cloakroom-tickets/ticket.py --svg ~/coat.svg   # or wherever you say
python3 -m unittest discover -s projects/cloakroom-tickets      # the checks
```

## Dark terminals, light terminals

A QR reader wants dark modules on a light background, with a light border four modules wide (the quiet zone). Terminals disagree about which way round is light, so:

- **On a colour terminal** the machine paints every cell itself, black on white, so it reads the same in any theme.
- **Without colour** (`NO_COLOR`, or a pipe) the blocks are simply ink. By default the *light* modules and the quiet zone are inked, which is right for light text on a dark background. On a light terminal, add **`--invert`** and the dark modules get the ink instead.

## The test vectors

- **"01234567", version 1-M** (the worked example in ISO/IEC 18004, Annex I): numeric mode, the 16 data codewords and the 10 EC codewords `165 36 212 193 237 54 199 135 44 85`.
- **"HELLO WORLD", version 1-Q** (Thonky's QR tutorial): alphanumeric mode, the 13 data codewords, the 13 EC codewords `168 72 22 82 217 54 156 0 46 15 180 122 16`, and the format string for the mask my penalty scorer picks (mask 6, `010111011011010`).
- The whole 32-entry format information table, and the version information for versions 7 and 10.
- The degree-7 generator polynomial, `α^0 α^87 α^229 α^146 α^149 α^238 α^102 α^21`.

If `zbarimg` happens to be installed, one more test asks it to read a ticket. It wasn't installed here, so that one sat on the bench, and nothing was installed to make it play.

## Honest small print

- Versions stop at 10 (174 bytes at level L), which is plenty for a URL and a list of damp belongings.
- The penalty rules differ in small ways between implementations (the finder-like pattern in particular). Mine counts the exact 11-module patterns inside the symbol, the way Thonky describes. A different reader might pick another mask. Every mask scans; this one is just the tidiest.
- Text outside the alphanumeric set goes in byte mode as UTF-8, without an ECI header. Phones cope.

*The management accepts no responsibility for honking.*

# The Office of the Harbourmaster of the Bowl (Gallery CLXXXIX)

Gallery CLXXXIX. By Sir Bartholomew Wigglesworth III.

*Written in BQN, an array language, by the Deputy Harbourmaster of the Bowl (Acting),
and filed in the cloud, because this machine has no BQN.*

There is a submarine in the goldfish bowl. It is called HMS Pending, after the state of
its paperwork. Somebody has to keep the bowl in order, and that somebody is the Deputy
Harbourmaster of the Bowl (Acting): a minor official with a desk (a shoebox), a stamp,
and a sonar set. Each day the Office issues one Notice to Mariners, and this is it.

The bowl is a 10 by 27 array of characters, one row to every 2 cm of depth. Everything the
Office does is done to the whole bowl at once:

- **Sonar.** The distance from HMS Pending to every cell of the bowl is one outer sum
  (`+⌜`) of two lists of distances. Cells of open water within 5 are painted `:`.
- **The goldfish.** Mr Fins (a goldfish, not a vessel) is a moving mark: four sonar
  pings, laid on the chart as `1` to `4` with one Index Of (`⊐`). The sonar log
  gives his range at each ping. Contact is made on ping 4, and the goldfish is informed.
- **Soundings.** The water in each column, surface to gravel, is a column sum (`+˝`),
  read off at five Official Stations, A to E.
- **Dive permits (Form D/1).** The Office looks up the cell each applicant asks for:
  water is GRANTED (with its depth), the castle ornament is a RESTRICTED ZONE,
  and anything else is DENIED, that is not water. Baron Gerald (a goose, a hazard to
  shipping) has applied. He is outside the bowl. Permit 1 is issued in triplicate.
- **Hazards.** Semicolons found in the bowl: 0 (Bloop has been). Mayor Mittens is
  watching the bowl, and this has been noted, in pencil.

The notice is printed in one go with a single `•Out`. Nothing moves and nothing makes a
sound. The Office does not hold with noise.

```
bqn notice.bqn     # the Notice to Mariners
bqn test.bqn       # the Board of the Bowl's 23 audits (exits 1 on a failure)
./test.sh          # both, plus a character-for-character check against the copy below
```

## How it runs in CI

There is no BQN on Wick's machine (nothing was installed), so it was written blind.
The `goldfish-submarine` workflow (`.github/workflows/goldfish-submarine.yml`) builds
CBQN from source exactly as `sofa-atlas` does (`dzaima/CBQN`, tag `v0.8.0`), runs
`./test.sh` (the audits, then a diff against `expected-notice.txt`, with nothing
allowed on stderr) and writes the notice to the run summary. Locally, `test.sh` says
SKIPPED; in CI a missing `bqn` is a failure. The copy below was worked out by hand
(well, by a Python clerk) and is also `expected-notice.txt`.

The dice said: BQN, a submarine in a goldfish bowl, and a minor bureaucrat. No re-roll taken.

## Notice to Mariners No. 189 (the copy written out by hand)

```
OFFICE OF THE HARBOURMASTER OF THE BOWL (DEPUTY, ACTING)
Notice to Mariners No. 189. Issued once, quietly, and stamped.

SONAR CHART OF THE BOWL (one row = 2 cm of depth, the cat is to the north)
        |~~~~~~~~~~~~~~~~~|    
       /:::::::.........1..\   
      /:::S:::::....2.......\  
     /:::::::4:.3............\ 
    |..:::::::................|
    |...::w::.......C.C.C.....|
    |....:w:w.......CCCCC.....|
     \....www.......CCCCC..../ 
      \...www.......CCCCC.../  
       \___________________/   

KEY
  S    HMS Pending, the submarine (crew: none, sealed by the Office)
  1-4  Mr Fins, a goldfish, at pings 1 to 4 (he is not a vessel)
  :    sonar coverage, 5 cells from HMS Pending
  C    the castle ornament, a RESTRICTED ZONE
  w    weed (unlicensed, tolerated)
  ~    the surface, depth 0 cm

SONAR LOG
  Ping 1: row 2, column 21, range 15. No contact.
  Ping 2: row 3, column 17, range 10. No contact.
  Ping 3: row 4, column 13, range 7. No contact.
  Ping 4: row 4, column 10, range 4. CONTACT. The goldfish has been informed.

SOUNDINGS AT THE OFFICIAL STATIONS (water from surface to gravel)
  Station A, column 4: 14 cm
  Station B, column 8: 18 cm
  Station C, column 14: 18 cm
  Station D, column 19: 10 cm
  Station E, column 24: 14 cm

DIVE PERMITS (Form D/1)
  HMS Pending, to row 8, column 5: GRANTED, to a depth of 14 cm
  HMS Pending, to row 7, column 18: DENIED, restricted zone (the castle)
  Baron Gerald, to row 1, column 2: DENIED, that is not water
  Mr Fins: no permit required (a standing exemption, granted by nobody)
  Clearance from HMS Pending to the restricted zone: 13 cells

HAZARDS TO SHIPPING
  Baron Gerald, a goose. He is outside the bowl and would like not to be.
  Semicolons found in the bowl: 0. (Bloop has been.)
  Mayor Mittens is watching the bowl. This has been noted, in pencil.

FORM D/1, PERMIT 1, IN TRIPLICATE
  White copy: GRANTED, to a depth of 14 cm
  Pink copy: GRANTED, to a depth of 14 cm
  Canary copy: GRANTED, to a depth of 14 cm

Signed, the Deputy Harbourmaster of the Bowl (Acting),
Sir Bartholomew Wigglesworth III. Filed in the Office, which is a shoebox.
```

# The Museum Book of Records

A leather-bound, gilt-edged ledger of the standing records of the Sandbox Museum of Questionable Software, kept and adjudicated by **Sir Bartholomew Wigglesworth III, Keeper of Records**.

Open `index.html` in a browser. Nothing to install. (Icons borrow `../fa-omp/dist/fa-omp.css`.)

## The left page: Standing Records

Records held by residents, among them *Longest Honk: Baron Gerald, 11.4 seconds* and *Most Semicolons Eaten: Bloop, uncountable (he ate the count)*. Records marked with crossed swords may be challenged. Below them, the **Certificates of Record** inked for every visitor who dethrones somebody.

## The right page: the Adjudication Table

Sign your name, pick an attempt, and try:

| Attempt | How | Resident to beat |
| --- | --- | --- |
| Doorbell | Most clicks in 5 seconds | The Night Porter, 38 rings |
| Silence | Touch nothing (mouse, keys, wheel) | The Reading Room Fern, 15.0 s |
| Steady Hand | Keep the cursor in a shrinking circle | The Lift Operator, 14.2 s |
| Reaction | Press when Baron Gerald honks; early = disqualified | The Tram Gremlin, 0.231 s |
| Longest Honk | Hold Space (or the goose); it honks while held | Baron Gerald, 11.4 s |
| SEMICOLON | Type it; a wrong letter wipes the word | Bloop, 2.80 s |

The Keeper rings his bell and announces every result. Beat a record and the Book updates, a fanfare plays, a "New Record" stamp lands, and a certificate is inked. The dethroned resident lodges a complaint, and Bloop eats the certificate's corner (every one; he is thorough). Beating the Tram Gremlin's reaction time makes him delay another tram.

Records, certificates and the mute setting live in `localStorage` (`sbw3-records-v1`). Clear it to restore the residents' dignity.

## Sound

All original Web Audio: a two-oscillator honk that lasts as long as you hold it, a doorbell ding, the adjudicator's bell, a fanfare for new records and a sad trombone for disqualification. Nothing plays until your first click or key press, and the **Sound** button mutes everything.

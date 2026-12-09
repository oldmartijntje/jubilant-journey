;;; world.scm -- The Investiture: the world, as plain Scheme data.
;;;
;;; Nothing in this file does anything. It is a ledger of rooms, things,
;;; rules and hints, read and obeyed by adventure.scm.
;;;
;;; Text: runs of whitespace collapse to one space, and "~" starts a new
;;; line. A text may also be (if CONDITION THEN ELSE).
;;;
;;; Conditions: #t, (carrying X), (wearing X), (here X), (in-room R),
;;; (flag F), (not C), (and C ...), (or C ...).
;;;
;;; Effects: (say TEXT), (move X PLACE), (set F), (clear F),
;;; (score N TAG), (end).

;;; ---------------------------------------------------------------- rooms
;;; (id "Name" description (exit ...))
;;; exit: (dir destination) or (dir destination condition refusal)

(define world-rooms
  '((porch "The Porch"
     "You are on the museum's front porch, where it all began. The boards
      are warm and the night is soft. Above the door an empty brass bracket
      marks where the Porch Light hung before her coronation. The museum
      lies to the north."
     ((n foyer)))

    (foyer "The Grand Foyer"
     "A marble hall of questionable software. Exhibit cards line the walls,
      each one a little more questionable than the last. The cloakroom is
      west, the library east, and the Long Gallery north. A narrow stair
      leads down to the Basement, and the porch is south."
     ((s porch) (w cloakroom) (e library) (n gallery) (d corridor)))

    (cloakroom "The Cloakroom"
     "Rows of brass hooks hold coats, scarves and one very small hat. The
      cloakroom attendant presides over a ticket counter, and a basket of
      polishing cloths sits at the end of it, free to borrow. The foyer is
      east."
     ((e foyer)))

    (library "The Library"
     "Shelves climb into the dark. On the desk stand a green reading lamp
      and a brass desk lamp, and beside them a sign that says QUIET in very
      large, very quiet letters. Mrs Quireworth, the librarian, watches you
      over her spectacles. The foyer is west."
     ((w foyer)))

    (gallery "The Long Gallery"
     "Portraits of the museum's moths hang here in gilt frames, painted
      after a patron's painting that everyone in the museum admires. The
      armoury is west, the kitchen east, and the antechamber north. The
      foyer is south."
     ((s foyer) (w armoury) (e kitchen) (n antechamber)))

    (armoury "The Armoury"
     "Shields hang from every wall, a rack of swords stands in the middle,
      and in the corner there is a velvet cushion shaped exactly like a
      goose. The Long Gallery is east."
     ((e gallery)))

    (kitchen "The Kitchen"
     "Copper pans, a cold stove, and a framed notice: NO SOUP. BY ORDER.
      Mayor Mittens has signed it with a paw. A painted cupboard stands in
      the corner. The Long Gallery is west."
     ((w gallery)))

    (antechamber "The Antechamber"
     "A velvet rope, a bench for nervous moths, and an usher with a
      clipboard. Tall gilded doors lead north to the Throne Room. The Long
      Gallery is south."
     ((s gallery)
      (n throne
         (and (carrying sword) (wearing sash) (carrying semicolon)
              (flag polished))
         "The usher steps smartly in front of the doors. \"Regalia,
          please: sword in hand, sash worn, semicolon polished.\" (Talk to
          the usher to hear what is missing.)")))

    (throne "The Throne Room"
     "Moths circle the high ceiling in slow and reverent orbits. On a
      velvet throne sits Her Radiance the Porch Light, crowned, glowing a
      warm and steady gold. The antechamber is south."
     ((s antechamber)))

    (corridor "The Basement Corridor"
     "A low corridor under the museum, papered with posters for the Little
      Stage. A boiler grumbles to the west, the stage is east, and the
      stair climbs back up to the foyer."
     ((u foyer) (e stage) (w boiler)))

    (stage "The Little Stage"
     "Red curtains, three rows of folding chairs, and a screen on which the
      Coronation Newsreel flickers in perfect silence, black and white and
      grand. The corridor is west."
     ((w corridor)))

    (boiler "The Boiler Room"
     "Warm, damp and full of pipes that knock politely. Nobody has tidied
      in here for forty years. The corridor is east."
     ((e corridor)))))

;;; -------------------------------------------------------------- objects
;;; (id (nouns ...) (adjectives ...) name start-place (property value) ...)
;;; Places: a room, player (carried), worn, or nowhere.
;;; Properties: desc, fixed (refusal text), person, proper, scenery,
;;; present (how it is listed in a room), wearable.

(define world-objects
  '((summons (summons letter scroll paper) (royal) "royal summons" player
     (desc "BY ORDER OF HER RADIANCE THE PORCH LIGHT: the moth bearing this
            summons is to present themself in the Throne Room for
            Investiture, bearing the Sword, the Sash, and a Polished
            Semicolon. Dress code: regalia. Soup: no."))

    (bracket (bracket) (empty brass) "empty brass bracket" porch
     (scenery #t) (fixed "It is bolted to the wall.")
     (desc "Empty. The Porch Light has moved up in the world."))

    (cards (cards card exhibits) (exhibit) "exhibit cards" foyer
     (scenery #t) (fixed "The curators would notice.")
     (desc "Gallery after gallery. The newest card is still blank. Perhaps
            it is waiting for you."))

    (attendant (attendant) (cloakroom) "cloakroom attendant" cloakroom
     (scenery #t) (person #t)
     (desc "A brisk moth with a pencil behind one antenna."))

    (cloth (cloth rag duster) (polishing soft) "polishing cloth" cloakroom
     (present (if (in-room cloakroom)
                  "A basket of polishing cloths waits at the end of the
                   counter."
                  "A polishing cloth lies here, neatly folded."))
     (desc "Soft, clean, and faintly smelling of brass."))

    (lamp-green (lamp light) (green reading) "green reading lamp" library
     (scenery #t) (fixed "It is screwed to the desk, as all good lamps
                          are.")
     (desc "A banker's lamp with a green glass shade. It glows at exactly
            the brightness of a whisper."))

    (lamp-brass (lamp light) (brass desk) "brass desk lamp" library
     (scenery #t) (fixed "Mrs Quireworth would not hear of it.")
     (desc "A brass lamp on a hinged arm, bent politely over the
            returns."))

    (sign (sign) (quiet) "Quiet sign" library
     (scenery #t) (fixed "The sign stays. The sign always stays.")
     (desc "QUIET, it says, in letters a foot high. Somehow it manages to
            say it quietly."))

    (quireworth (quireworth librarian woman) (mrs) "Mrs Quireworth" library
     (scenery #t) (person #t) (proper #t)
     (desc "Spectacles, a cardigan, and a stamp that says RETURNED, held
            like a sceptre."))

    (sash (sash ribbon) (crimson red silk) "crimson sash" library
     (wearable #t)
     (present (if (in-room library)
                  "A crimson sash lies folded behind the Quiet sign."
                  "A crimson sash lies here, getting wrinkled."))
     (desc "Crimson silk, edged with gold thread. It is the library's own,
            lent for state occasions."))

    (portraits (portraits portrait paintings painting frames) (gilt)
     "portraits" gallery
     (scenery #t) (fixed "They are hung far too high, and far too
                          beautifully.")
     (desc "Dusty, mid-flutter. Flutter, mid-dust. And, naturally, Sir
            Bartholomew Wigglesworth III, in profile, showing his better
            side. The painter's patron would approve."))

    (rack (rack) (sword) "sword rack" armoury
     (scenery #t) (fixed "It is far too heavy, and full of swords.")
     (desc "Swords of every size, from goose-sized down to moth-sized."))

    (sword (sword blade) (ceremonial moth sized fine) "ceremonial sword"
     armoury
     (present (if (in-room armoury)
                  "A moth-sized ceremonial sword gleams in the rack."
                  "A ceremonial sword lies here. Baron Gerald would be
                   appalled."))
     (desc "Light as a feather, sharp as a remark. The hilt is engraved:
            PROPERTY OF BARON GERALD. RETURN AFTER USE."))

    (gerald (gerald baron goose) (baron) "Baron Gerald" armoury
     (person #t) (proper #t)
     (present (if (in-room throne)
                  "Baron Gerald stands at the back, eyeing his sword."
                  "Baron Gerald, a goose of the old nobility, stands guard
                   over the rack, honking softly to himself."))
     (desc "Every feather in place. A monocle. Opinions."))

    (notice (notice) (framed) "framed notice" kitchen
     (scenery #t) (fixed "It is framed, and the frame is nailed.")
     (desc "NO SOUP. BY ORDER. -- M. Mittens, Mayor (paw print)."))

    (cupboard (cupboard door) (painted) "painted cupboard" kitchen
     (scenery #t) (fixed "It is a cupboard. It stays where cupboards stay.")
     (desc (if (flag bloop-fed)
               "Its door hangs open. Inside there is only a lace doily."
               "Bloop is sitting on it, firmly.")))

    (bloop (bloop creature gremlin) () "Bloop" kitchen
     (person #t) (proper #t)
     (present "Bloop sits on the cupboard, crunching the last of a bag of
               semicolons and eyeing you hungrily.")
     (desc "Small, round, and made almost entirely of appetite."))

    (semicolon (semicolon) (last tarnished polished)
     (if (flag polished) "polished semicolon" "tarnished semicolon") nowhere
     (desc (if (flag polished)
               "The last semicolon in the museum, polished until both its
                dot and its comma shine like little moons."
               "The very last semicolon in the museum. It is tarnished and
                a bit nibbled at the edges.")))

    (usher (usher) () "usher" antechamber
     (scenery #t) (person #t)
     (desc "A stern moth with a clipboard and a list of regalia."))

    (porchlight (light lamp radiance queen) (porch her) "the Porch Light"
     throne
     (scenery #t) (person #t) (proper #t)
     (fixed "One does not pick up a monarch.")
     (desc "Her Radiance the Porch Light: crowned, glowing, kind. She has
            been waiting for you."))

    (comma (comma) (small fallen) "small comma" stage
     (present (if (in-room stage)
                  "A small comma lies on the boards, where it fell during
                   the last showing."
                  "A small comma lies here, pausing."))
     (desc "Mayor Mittens' famous ruling, in physical form: a comma will
            do."))

    (screen (screen newsreel film) (silent) "screen" stage
     (scenery #t) (fixed "The newsreel is showing.")
     (desc "Moths circle the lamp. Baron Gerald bows. Bloop steals a
            semicolon. Mayor Mittens rules that a comma will do. THE END.
            It starts again."))

    (book (book) (damp library overdue) "damp library book" boiler
     (desc "\"Soups of the Realm\", forty years overdue and very nearly
            contraband. Inside, a stamp: PROPERTY OF MRS QUIREWORTH. RETURN
            QUIETLY."))))

;;; ---------------------------------------------------------------- rules
;;; (verb direct-object indirect-object condition effect ...)
;;; Objects may be #f (none given) or * (anything). The first rule whose
;;; verb, objects and condition all match wins, and the verb's ordinary
;;; behaviour is skipped.

(define world-rules
  '(;; the cloth
    (take cloth #f (not (carrying cloth))
     (move cloth player)
     (say "You borrow a polishing cloth. The attendant notes it in a
           ledger.")
     (score 5 cloth))

    ;; the comma
    (take comma #f (not (carrying comma))
     (move comma player)
     (say "You pick up the comma. It feels like a ruling.")
     (score 5 comma))

    ;; the sash
    (talk quireworth #f (not (flag sash-allowed))
     (say "\"Shh,\" says Mrs Quireworth. Then, even more quietly: \"Forty
           years. Forty years that book has been out. Soups of the Realm.
           I would lend anything to whoever brought it back.\""))
    (talk quireworth #f #t
     (say "\"Shh,\" says Mrs Quireworth, but kindly."))
    (take sash #f (not (flag sash-allowed))
     (say "You reach behind the Quiet sign. Mrs Quireworth clears her
           throat. Very quietly. You withdraw."))
    (give book quireworth #t
     (move book nowhere)
     (set sash-allowed)
     (say "Mrs Quireworth's eyebrows rise. She takes the book and stamps it
           RETURNED with a thump that is somehow silent. Then she nods
           toward the crimson sash. \"For the ceremony,\" she whispers.
           \"Bring it back unwrinkled.\"")
     (score 10 book))
    (take sash #f (and (flag sash-allowed) (not (carrying sash)))
     (move sash player)
     (say "You take the crimson sash, folding it over one foreleg.")
     (score 10 sash))
    (wear sash #f (carrying sash)
     (move sash worn)
     (say "You put on the crimson sash. You look, if you say so yourself,
           magnificent.")
     (score 5 wear-sash))

    ;; the sword
    (talk gerald #f (not (flag sword-lent))
     (say "\"A sword? For a moth?\" Baron Gerald looks you up and down
           through his monocle. \"In my day a petitioner bowed before
           asking for anything.\""))
    (take sword #f (not (flag sword-lent))
     (say "Baron Gerald hisses like a kettle. \"Ask nicely,\" he says,
           which in goose means bow."))
    (bow gerald #f (not (flag sword-lent))
     (set sword-lent)
     (move sword player)
     (say "Baron Gerald returns your bow, very low, nearly toppling.
           \"Manners! At last!\" He draws the moth-sized sword from the rack
           and lays it across your forelegs. \"A loan, mind. I want it back
           after the ceremony.\"")
     (score 15 sword))
    (bow #f #f (and (here gerald) (not (flag sword-lent)) (in-room armoury))
     (set sword-lent)
     (move sword player)
     (say "You bow to Baron Gerald, who returns it, very low, nearly
           toppling. \"Manners! At last!\" He draws the moth-sized sword
           from the rack and lays it across your forelegs. \"A loan, mind.
           I want it back after the ceremony.\"")
     (score 15 sword))
    (give sword gerald (not (flag knighted))
     (say "Baron Gerald pushes it back with a wing. \"Not until you have
           been dubbed, young moth.\""))
    (talk gerald #f (not (flag knighted))
     (say "\"Keep it pointed at the ceiling,\" says Baron Gerald. \"And
           bring it back.\""))
    (talk gerald #f #t
     (say "Baron Gerald clears his throat and looks pointedly at his
           sword."))

    ;; the semicolon
    (talk bloop #f (not (flag bloop-fed))
     (say "\"Blorp,\" says Bloop, which means hungry. Bloop pats the
           cupboard. Everybody knows that Mayor Mittens ruled that a comma
           will do."))
    (give comma bloop #t
     (move comma nowhere)
     (move bloop nowhere)
     (move semicolon kitchen)
     (set bloop-fed)
     (say "Bloop eats the comma in one bite, sighs with deep contentment,
           and toddles off to nap under the stove. The cupboard door swings
           open. Inside, on a lace doily, lies one tarnished semicolon: the
           very last one.")
     (score 10 bloop))
    (give * bloop #t
     (say "Bloop sniffs it and declines. It is not punctuation."))
    (take semicolon #f (not (carrying semicolon))
     (move semicolon player)
     (say "You take the last semicolon, very carefully.")
     (score 5 semicolon))
    (polish semicolon #f (and (carrying cloth) (not (flag polished)))
     (set polished)
     (say "You polish the semicolon with the cloth until both its dot and
           its comma shine like little moons.")
     (score 10 polish))
    (polish semicolon #f (not (carrying cloth))
     (say "You rub it with a foreleg. It smudges. A proper cloth is
           wanted."))

    ;; the usher, who checks the list
    (talk usher #f (not (carrying sword))
     (say "The usher consults the clipboard. \"No sword. Baron Gerald in
           the armoury keeps the good ones.\""))
    (talk usher #f (not (wearing sash))
     (say "The usher consults the clipboard. \"No sash, or not worn. The
           library lends one for state occasions.\""))
    (talk usher #f (not (carrying semicolon))
     (say "The usher consults the clipboard. \"No semicolon. I hear Bloop
           has eaten all but one.\""))
    (talk usher #f (not (flag polished))
     (say "The usher consults the clipboard. \"That semicolon wants
           polishing. Try the cloakroom.\""))
    (talk usher #f #t
     (say "The usher ticks three boxes with a flourish. \"Sword. Sash.
           Semicolon, polished. All in order. Through you go.\""))
    (talk attendant #f #t
     (say "\"Coat? Hat? Regalia?\" asks the attendant. \"We polish
           nothing ourselves, but the cloths are free to borrow.\""))

    ;; the investiture
    (bow #f #f (and (in-room throne) (not (flag knighted))
                    (carrying sword))
     (set knighted)
     (move gerald throne)
     (say "You bow low before Her Radiance. She glows a shade brighter.
           Baron Gerald waddles in at the back, Mrs Quireworth shushes the
           crowd, and Bloop wakes up just in time to clap.~ ~The Porch Light
           touches the sword to each of your shoulders with a single beam of
           light. \"Arise,\" she says, \"Knight of the Order of the Porch
           Light.\"~ ~Baron Gerald clears his throat meaningfully, and looks
           at his sword.")
     (score 15 knighted))
    (bow porchlight #f (and (not (flag knighted)) (carrying sword))
     (set knighted)
     (move gerald throne)
     (say "You bow low before Her Radiance. She glows a shade brighter.
           Baron Gerald waddles in at the back, Mrs Quireworth shushes the
           crowd, and Bloop wakes up just in time to clap.~ ~The Porch Light
           touches the sword to each of your shoulders with a single beam of
           light. \"Arise,\" she says, \"Knight of the Order of the Porch
           Light.\"~ ~Baron Gerald clears his throat meaningfully, and looks
           at his sword.")
     (score 15 knighted))
    (talk porchlight #f #t
     (say "Her Radiance glows warmly. Monarchs of light speak mostly in
           brightness."))
    (give sword gerald (flag knighted)
     (move sword nowhere)
     (say "Baron Gerald takes back his sword, buffs a fingerprint off the
           blade with his wing, and then he bows to you. To YOU. The
           moths overhead loop the loop. The investiture is complete.")
     (score 10 returned)
     (end))))

;;; ---------------------------------------------------------------- hints
;;; (condition hint): the first that holds is given.

(define world-hints
  '(((flag knighted)
     "Baron Gerald would like his sword back. Give it to him.")
    ((in-room throne) "Bow before Her Radiance.")
    ((not (flag sword-lent))
     "Baron Gerald, in the armoury, is old-fashioned. Try bowing to him.")
    ((and (not (flag sash-allowed)) (not (carrying book)))
     "Mrs Quireworth wants an overdue book back. Look somewhere damp: the
      Basement, perhaps.")
    ((not (flag sash-allowed)) "Give the book to Mrs Quireworth.")
    ((not (or (carrying sash) (wearing sash)))
     "The sash, behind the Quiet sign, is yours to take now.")
    ((not (wearing sash)) "Wear the sash.")
    ((and (not (flag bloop-fed)) (not (carrying comma)))
     "Bloop is hungry, and Mayor Mittens ruled that a comma will do. One
      fell on the Little Stage, in the Basement.")
    ((not (flag bloop-fed)) "Give the comma to Bloop.")
    ((not (carrying semicolon)) "Take the semicolon from the cupboard.")
    ((and (not (carrying cloth)) (not (flag polished)))
     "The cloakroom lends polishing cloths.")
    ((not (flag polished)) "Polish the semicolon.")
    (#t "You have all the regalia. Go north through the antechamber.")))

;;; ---------------------------------------------------------------- ranks
;;; (minimum-score "Rank")

(define world-ranks
  '((100 "Knight of the Order of the Porch Light")
    (80 "Knight-Bachelor of the Moth")
    (60 "Esquire of the Lamp")
    (40 "Squire of the Cloakroom")
    (20 "Page of the Porch")
    (0 "Commoner")))

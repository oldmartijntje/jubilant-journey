# bowl.bqn: the Office of the Harbourmaster of the Bowl (Gallery CLXXXIX).
# By Sir Bartholomew Wigglesworth III, Deputy Harbourmaster of the Bowl (Acting).
# A library: notice.bqn prints the Notice to Mariners, test.bqn inspects it.
# The whole bowl is one array, and every survey of it is done all at once.

Num ← •Fmt

# The bowl, row 0 at the surface, one row to every 2 cm of depth.
#   ~ surface   . water   w weed   C the castle ornament (restricted)
bowl ⇐ > ⟨
  "    |~~~~~~~~~~~~~~~~~|    "
  "   /...................\   "
  "  /.....................\  "
  " /.......................\ "
  "|.........................|"
  "|.....w.........C.C.C.....|"
  "|.....w.w.......CCCCC.....|"
  " \....www.......CCCCC..../ "
  "  \...www.......CCCCC.../  "
  "   \___________________/   "
⟩
h ← ⊑ ≢ bowl
w ← 1 ⊑ ≢ bowl

water ⇐ (bowl = '~') ∨ (bowl = '.') ∨ bowl = 'w'
castle ⇐ bowl = 'C'

# HMS Pending (row, column, counting from 0) and Mr Fins at four sonar pings
sub ⇐ 2‿6
sr ← ⊑ sub
sc ← 1 ⊑ sub
sonarRange ⇐ 5
track ⇐ ⟨1‿20, 2‿16, 3‿12, 3‿9⟩

# How far every cell of the bowl is from HMS Pending (in cells, as the sub swims)
dist ⇐ (| (↕h) - sr) +⌜ | (↕w) - sc
ranges ⇐ {(| sr - ⊑ 𝕩) + | sc - 1 ⊑ 𝕩}¨ track
contacts ⇐ ranges ≤ sonarRange

# 𝕨 is mask‿top: put top on 𝕩 wherever mask is 1
Lay ← {mask‿top ← 𝕨 ⋄ 𝕩 + mask × top - 𝕩}

cover ⇐ (bowl = '.') ∧ dist ≤ sonarRange
flat ← {(w × ⊑ 𝕩) + 1 ⊑ 𝕩}¨ track
ping ← h‿w ⥊ flat ⊐ ↕ h × w
subMask ← (sr = ↕h) ∧⌜ sc = ↕w
chart ⇐ subMask‿'S' Lay (ping < ≠ track)‿('1' + ping) Lay cover‿':' Lay bowl

# Soundings: the water in each column, surface to gravel, in cm
depths ⇐ 2 × +˝ water
stations ⇐ 3‿7‿13‿18‿23
soundings ⇐ stations ⊏ depths

clearance ⇐ ⌊´ (⥊ castle) / ⥊ dist
semicolons ⇐ +´ ⥊ bowl = ';'

Row ← {"row " ∾ (Num 1 + ⊑ 𝕩) ∾ ", column " ∾ Num 1 + 1 ⊑ 𝕩}

# Form D/1: may this applicant go to this cell?
Verdict ⇐ {
  c ← 𝕩 ⊑ bowl
  wet ← ∨´ c = "~.w"
  no ← (c = 'C') ⊑ "DENIED, that is not water"‿"DENIED, restricted zone (the castle)"
  wet ⊑ ⟨no, "GRANTED, to a depth of " ∾ (Num 2 × ⊑ 𝕩) ∾ " cm"⟩
}
permits ⇐ ⟨"HMS Pending"‿(7‿4), "HMS Pending"‿(6‿17), "Baron Gerald"‿(0‿1)⟩

PingLine ← {
  r ← 𝕩 ⊑ ranges
  said ← (r ≤ sonarRange) ⊑ "No contact."‿"CONTACT. The goldfish has been informed."
  "  Ping " ∾ (Num 1 + 𝕩) ∾ ": " ∾ (Row 𝕩 ⊑ track) ∾ ", range " ∾ (Num r) ∾ ". " ∾ said
}
StationLine ← {
  "  Station " ∾ ⟨𝕩 ⊑ "ABCDE"⟩ ∾ ", column " ∾ (Num 1 + 𝕩 ⊑ stations) ∾ ": " ∾ (Num 𝕩 ⊑ soundings) ∾ " cm"
}
PermitLine ← {name‿at ← 𝕩 ⋄ "  " ∾ name ∾ ", to " ∾ (Row at) ∾ ": " ∾ Verdict at}
Copy ← {"  " ∾ 𝕩 ∾ " copy: " ∾ Verdict 1 ⊑ ⊑ permits}

lines ⇐ ⟨
  "OFFICE OF THE HARBOURMASTER OF THE BOWL (DEPUTY, ACTING)"
  "Notice to Mariners No. 189. Issued once, quietly, and stamped."
  ""
  "SONAR CHART OF THE BOWL (one row = 2 cm of depth, the cat is to the north)"
⟩ ∾ ({"    " ∾ 𝕩}¨ <˘ chart) ∾ ⟨
  ""
  "KEY"
  "  S    HMS Pending, the submarine (crew: none, sealed by the Office)"
  "  1-4  Mr Fins, a goldfish, at pings 1 to 4 (he is not a vessel)"
  "  :    sonar coverage, " ∾ (Num sonarRange) ∾ " cells from HMS Pending"
  "  C    the castle ornament, a RESTRICTED ZONE"
  "  w    weed (unlicensed, tolerated)"
  "  ~    the surface, depth 0 cm"
  ""
  "SONAR LOG"
⟩ ∾ (PingLine¨ ↕ ≠ track) ∾ ⟨
  ""
  "SOUNDINGS AT THE OFFICIAL STATIONS (water from surface to gravel)"
⟩ ∾ (StationLine¨ ↕ ≠ stations) ∾ ⟨
  ""
  "DIVE PERMITS (Form D/1)"
⟩ ∾ (PermitLine¨ permits) ∾ ⟨
  "  Mr Fins: no permit required (a standing exemption, granted by nobody)"
  "  Clearance from HMS Pending to the restricted zone: " ∾ (Num clearance) ∾ " cells"
  ""
  "HAZARDS TO SHIPPING"
  "  Baron Gerald, a goose. He is outside the bowl and would like not to be."
  "  Semicolons found in the bowl: " ∾ (Num semicolons) ∾ ". (Bloop has been.)"
  "  Mayor Mittens is watching the bowl. This has been noted, in pencil."
  ""
  "FORM D/1, PERMIT 1, IN TRIPLICATE"
⟩ ∾ (Copy¨ "White"‿"Pink"‿"Canary") ∾ ⟨
  ""
  "Signed, the Deputy Harbourmaster of the Bowl (Acting),"
  "Sir Bartholomew Wigglesworth III. Filed in the Office, which is a shoebox."
⟩

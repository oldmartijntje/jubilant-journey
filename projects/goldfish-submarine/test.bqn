# test.bqn: the Board of the Bowl audits the Harbourmaster's Office.
# By Sir Bartholomew Wigglesworth III.   Run:  bqn test.bqn   (exits 1 on a failure)
b ← •Import "bowl.bqn"

checks ← ⟨
  "the bowl is 10 rows by 27 columns"‿(10‿27 ≡ ≢ b.bowl)
  "the top row is the surface"‿(17 = +´ '~' = 0 ⊏ b.bowl)
  "the castle is 18 cells of ornament"‿(18 = +´ ⥊ b.castle)
  "HMS Pending is in the water"‿(b.sub ⊑ b.water)
  "HMS Pending appears on the chart exactly once"‿(1 = +´ ⥊ 'S' = b.chart)
  "the goldfish is in the water at every ping"‿(∧´ {𝕩 ⊑ b.water}¨ b.track)
  "the goldfish appears on the chart four times"‿(4 = +´ ⥊ (b.chart ≥ '1') ∧ b.chart ≤ '4')
  "ping 4 is marked where the goldfish was"‿('4' = (3 ⊑ b.track) ⊑ b.chart)
  "the ranges are 15, 10, 7 and 4"‿(15‿10‿7‿4 ≡ b.ranges)
  "contact on ping 4 only"‿(0‿0‿0‿1 ≡ b.contacts)
  "the sonar never paints the castle"‿(18 = +´ ⥊ 'C' = b.chart)
  "the sonar covers only water"‿(∧´ (⥊ b.cover) ≤ ⥊ b.water)
  "the glass at the far left holds no water"‿(0 = ⊑ b.depths)
  "the soundings are 14, 18, 18, 10 and 14 cm"‿(14‿18‿18‿10‿14 ≡ b.soundings)
  "the restricted zone is 13 cells away"‿(13 = b.clearance)
  "a dive to row 8, column 5 is granted"‿("GRANTED" ≡ 7 ↑ b.Verdict 7‿4)
  "the castle is a restricted zone"‿("DENIED, restricted zone (the castle)" ≡ b.Verdict 6‿17)
  "the goose may not go where there is no water"‿("DENIED, that is not water" ≡ b.Verdict 0‿1)
  "no semicolons in the bowl"‿(0 = b.semicolons)
  "no semicolons in the notice (Bloop would know)"‿(¬ ∨´ ';' = ∾ b.lines)
  "every line fits in 80 columns"‿(∧´ 80 ≥ ≠¨ b.lines)
  "the notice is plain ASCII"‿(∧´ (∾ b.lines) < @+127)
  "the notice is quiet: no bell, no escape codes"‿(¬ ∨´ (∾ b.lines) ∊ @ + 7‿27)
⟩

Say ← {name‿ok ← 𝕩 ⋄ •Out (ok ⊑ "FAIL  "‿"ok    ") ∾ name ⋄ ok}
passed ← +´ Say¨ checks
•Out (•Fmt passed) ∾ " of " ∾ (•Fmt ≠ checks) ∾ " audits passed."
•Exit passed ≠ ≠ checks

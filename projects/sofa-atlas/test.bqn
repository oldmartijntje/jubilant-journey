# test.bqn: the Board of Ordnance inspects the Royal Survey of the Chesterfield.
# By Sir Bartholomew Wigglesworth III.   Run:  bqn test.bqn   (exits 1 on a failure)
s ← •Import "survey.bqn"

checks ← ⟨
  "the sheet is 12 rows by 30 columns"‿(12‿30 ≡ ≢ s.map)
  "the features lie exactly over the heights"‿((≢ s.heights) ≡ ≢ s.features)
  "every height is a single digit"‿(∧´ (⥊ s.heights) ∊ ↕10)
  "the summit is the Backrest, at 9"‿(9 = s.summit)
  "there is exactly one lowest point"‿(1 = +´ ⥊ s.low)
  "it lies at row 9, column 21 (counting from 1)"‿(8‿20 ≡ s.lowRC)
  "and it is 0 cushion-inches high"‿(0 = s.lowest)
  "an X marks it on the map"‿('X' = s.lowRC ⊑ s.map)
  "the crumbs per cushion are 3, 8 and 1"‿(3‿8‿1 ≡ s.crumbs)
  "the Crumb Archipelago is on the Middle Cushion"‿(1 = ⊑ ⍒ s.crumbs)
  "no crumb has fallen off the cushions"‿((+´ s.crumbs) = +´ ⥊ ',' = s.features)
  "the Great Crease is a contour from arm to arm"‿(∧´ 2 ↓ ¯2 ↓ 3 ⊏ s.contour)
  "the coin is lost in the Great Crease"‿(∨´ '$' = 3 ⊏ s.map)
  "the Remote Control Depression stays unsurveyed (7 cells)"‿(7 = s.unsurveyed)
  "here be geese, exactly once"‿(1 = +´ ⥊ 'g' = s.map)
  "the map is framed above and below"‿(∧´ (3‿16 ⊏ s.lines) ≡¨ <"+" ∾ (30 ⥊ '-') ∾ "+")
  "every line fits in 80 columns"‿(∧´ 80 ≥ ≠¨ s.lines)
  "the sheet is plain ASCII"‿(∧´ (∾ s.lines) < @+127)
  "the sheet is quiet: no bell, no escape codes"‿(¬ ∨´ (∾ s.lines) ∊ @ + 7‿27)
⟩

Say ← {name‿ok ← 𝕩 ⋄ •Out (ok ⊑ "FAIL  "‿"ok    ") ∾ name ⋄ ok}
passed ← +´ Say¨ checks
•Out (•Fmt passed) ∾ " of " ∾ (•Fmt ≠ checks) ∾ " inspections passed."
•Exit passed ≠ ≠ checks

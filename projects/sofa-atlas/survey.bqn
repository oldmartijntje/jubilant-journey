# survey.bqn: The Royal Survey of the Chesterfield (Gallery CLXVI).
# By Sir Bartholomew Wigglesworth III, Surveyor Royal of Upholstery.
# A library: atlas.bqn prints the sheet, test.bqn checks it. Nothing here
# makes a sound, and nothing moves.

# Heights in cushion-inches, one digit a cell. Row 0 is the top of the back,
# row 11 the front edge. Columns 0-1 and 28-29 are the arms.
heights ⇐ '0' -˜ > ⟨
  "889999999999999999999999999988"
  "888777777777777777777777777888"
  "884444444444444444444444444488"
  "882222222212222222212222222288"
  "886666666636666666636666666688"
  "886668866535668866535668866688"
  "886688886535688886534688886688"
  "886668866535668866533668866688"
  "886666666535666666530666666688"
  "884444444434444444434444444488"
  "883333333333333333333333333388"
  "777777777777777777777777777777"
⟩

# What lies on top: , crumb   $ coin   ? unsurveyed   g geese
features ⇐ > ⟨
  "                              "
  "                           g  "
  "                              "
  "     ,    $       ,           "
  "                              "
  "   ,         ,  ,      ???    "
  "            , ,  ,     ???    "
  "              ,,        ?     "
  "                              "
  "       ,              ,       "
  "                              "
  "                              "
⟩

# Which cushion owns each column (¯1: arm or crease, owned by nobody)
cushion ← ¯1 + '0' -˜ "001111111102222222203333333300"

w ← 1 ⊑ ≢ heights
Dn ← {(1↓𝕩) ∾ ¯1↑𝕩}    # each cell's southern neighbour (last row repeats)
Rt ← Dn˘               # each cell's eastern neighbour (last column repeats)

band ⇐ ⌊ heights ÷ 2
contour ⇐ (band ≠ Dn band) ∨ band ≠ Rt band

lowest ⇐ ⌊´ ⥊ heights
summit ⇐ ⌈´ ⥊ heights
low ⇐ heights = lowest

# 𝕨 is mask‿top: put top on 𝕩 wherever mask is 1
Lay ← {mask‿top ← 𝕨 ⋄ 𝕩 + mask × top - 𝕩}

plain ← ' ' + contour × ('0' + heights) - ' '
map ⇐ low‿'X' Lay (features ≠ ' ')‿features Lay plain

crumbs ⇐ +´¨ cushion ⊔ +˝ features = ','
unsurveyed ⇐ +´ ⥊ features = '?'

at ← ⊑ / ⥊ low
lowRC ⇐ (⌊ at ÷ w)‿(w | at)

Num ← •Fmt
frame ← "+" ∾ (w ⥊ '-') ∾ "+"
names ← "Left"‿"Middle"‿"Right"

lines ⇐ ⟨
  "THE ROYAL SURVEY OF THE CHESTERFIELD"
  "Sheet 1 of 1. Scale 1:1, it being a sofa."
  ""
  frame
⟩ ∾ ({"|" ∾ 𝕩 ∾ "|"}¨ <˘ map) ∾ ⟨
  frame
  ""
  "LEGEND"
  "  0-9  contour, with its spot height (in cushion-inches)"
  "  ,    crumb (the Crumb Archipelago)"
  "  $    a coin, lost in the Great Crease"
  "  ?    the Remote Control Depression (permanently unsurveyed)"
  "  g    Here be geese"
  "  X    the floor of the Lost Coin Trench, where everything ends up"
  ""
  "GAZETTEER"
⟩ ∾ (names {"  Crumbs on the " ∾ 𝕨 ∾ " Cushion: " ∾ Num 𝕩}¨ crumbs) ∾ ⟨
  "  Summit: " ∾ (Num summit) ∾ ", the Backrest"
  "  Lowest point: row " ∾ (Num 1 + ⊑ lowRC) ∾ ", column " ∾ (Num 1 + 1 ⊑ lowRC) ∾ ", height " ∾ Num lowest
  "  Unsurveyed: " ∾ (Num unsurveyed) ∾ " cells"
  ""
  "Surveyed by Sir Bartholomew Wigglesworth III, quietly."
⟩

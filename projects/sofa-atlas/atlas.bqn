# atlas.bqn: print Sheet 1 of the Royal Survey of the Chesterfield, all at once.
# By Sir Bartholomew Wigglesworth III.   Run:  bqn atlas.bqn
s ← •Import "survey.bqn"
•Out 1 ↓ ∾ (@+10) ∾¨ s.lines

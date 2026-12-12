# notice.bqn: print the Harbourmaster's Notice to Mariners, all at once.
# By Sir Bartholomew Wigglesworth III.   Run:  bqn notice.bqn
b ← •Import "bowl.bqn"
•Out 1 ↓ ∾ (@+10) ∾¨ b.lines

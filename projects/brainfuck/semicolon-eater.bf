SEMICOLON EATER
Bloop sits on the tape and reads your text one byte at a time
Every byte goes straight back out again
except semicolons which Bloop eats
EOF on stdin reads as zero which ends the meal

Tape layout
  cell 0  the byte just read
  cell 1  a copy we can print
  cell 2  a copy we can test against semicolon which is 59

Read the first byte
,
While the byte is not zero
[
  Move cell 0 into cells 1 and 2 at the same time
  [->+>+<<]

  Go to cell 2 and take away 59 in groups of ten and nine
  >>
  ----------
  ----------
  ----------
  ----------
  ----------
  ---------

  If cell 2 is not zero then the byte was not a semicolon
  [
    so step back to cell 1 and print it then come home
    <.>
    and empty cell 2 so this only happens once
    [-]
  ]
  If it was a semicolon we skipped all that and Bloop says nom

  Empty cell 1 and walk back to cell 0
  <[-]<

  Read the next byte
  ,
]
Burp

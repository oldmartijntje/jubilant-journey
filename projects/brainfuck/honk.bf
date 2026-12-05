HONK
Reads ONE digit from stdin and honks that many times
Send it 3 and it says HONK three times on three lines
Send it 0 and it stays dignified and silent
Anything that is not a digit gets you a very long goose
and no input at all counts as zero minus 48 which wraps to 208 honks
so please feed the goose a digit

Tape layout
  cell 0      how many honks are left
  cells 1 to 5  the letters H O N K and a newline
  cell 6      a loop counter used to build the letters

Read the digit into cell 0
,
Subtract 48 so the character 3 becomes the number 3
------------------------------------------------

Build the letters with ten trips round a loop
Each trip adds 7 8 8 7 1 to cells 1 to 5
giving 70 80 80 70 10
>>>>>>
++++++++++
[
  <<<<< +++++++
  >     ++++++++
  >     ++++++++
  >     +++++++
  >     +
  >     -
]

Nudge each letter into place
<<<<< ++       cell 1 is now 72 which is H
>     -        cell 2 is now 79 which is O
>     --       cell 3 is now 78 which is N
>     +++++    cell 4 is now 75 which is K
               cell 5 is already 10 which is newline

Walk back to the honk counter
<<<<

While there are honks left
[
  print H O N K and newline
  >.>.>.>.>.
  walk home and use up one honk
  <<<<< -
]

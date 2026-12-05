MOTTO
Prints the museum motto and a small portrait of Bloop
No input needed

Tape layout after setup
  cell 1  newline   10
  cell 2  space     32
  cell 3  paren     40
  cell 4  capitals  starts at 64 just below A
  cell 5  lowercase starts at 104 which is h
  cell 6  squiggles starts at 120 which is x

Setup: eight trips round a loop adding 1 4 5 8 13 15
++++++++
[
  > +
  > ++++
  > +++++
  > ++++++++
  > +++++++++++++
  > +++++++++++++++
  <<<<<< -
]
Newline wants 10 not 8
> ++

LINE ONE   B L O O P   W A S   H E R E
>>>
++ .                      B  66
++++++++++ .              L  76
+++ . .                   O  79 twice
+ .                       P  80
<< .                      space
>> +++++++ .              W  87
---------------------- .  A  65
++++++++++++++++++ .      S  83
<< .                      space
>> ----------- .          H  72
--- .                     E  69
+++++++++++++ .           R  82
------------- .           E  69
<<< .                     newline

LINE TWO   the eyes
> .                       space
> .                       open paren
>> +++++++ .              o  111
<<< .                     space
>>> .                     o again
<< + .                    close paren 41
<< .                      newline

LINE THREE   the mouth and a burp
> .                       space
> - .                     open paren 40
>>> ++++++ . . .          squiggle 126 three times
<<< + .                   close paren
< .                       space
>>> ------------- .       b  98
+++++++++++++++++++ .     u  117
--- .                     r  114
-- .                      p  112
<<<< .                    newline

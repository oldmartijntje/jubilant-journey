% The Slow Stakes: the world's slowest horse race
% Gallery CLXXXI of the Sandbox Museum of Questionable Software. By Dusty.
%
% Four horses, one staff each, and a commentator who only speaks in
% tempo markings. The race never gets faster. Every new marking is slower
% than the one before, and race.py (and its test) make sure of that.
%
% Black and white only. There is no colour anywhere in this file:
% the race is run on an old television. The test checks.
%
% There are no semicolons in this file either. Bloop got here first.
%
% Written without LilyPond (it lives only in the cloud). The slow-stakes
% workflow engraves it to PDF, PNG and a MIDI file for a black-and-white
% instrument (the piano).

\version "2.24.0"

% A little smaller, so the field fits on the page. (The first engraving in
% CI warned that page 1 was over-full and had to be squashed.)
#(set-global-staff-size 16)

\paper {
  ragged-last-bottom = ##t
}

\header {
  title = "The Slow Stakes"
  subtitle = "the world's slowest horse race, for four horses and a commentator"
  composer = "Dusty (a moth)"
  opus = "Gallery CLXXXI"
  tagline = "Engraved in black and white by LilyPond, in the cloud. The race is still being run."
}

% The commentator. Speaks only in tempo markings and rehearsal marks.
% Rides along on the top staff, so every word is said once.
commentary = {
  \tempo "Larghissimo" 4 = 30
  \mark \markup \box "They're off (in principle)"
  s1*4 |
  \tempo "Slower still" 4 = 24
  \mark \markup \box "Hedgerow Harry has seen a hedge"
  s1*6 |
  \tempo "Molto meno mosso" 4 = 18
  \mark \markup \box "Goose on the course: all horses give way to Baron Gerald"
  s1 |
  \mark \markup \box "The goose has gone. Nobody hurries."
  s1*3 |
  \tempo "Slower than that" 4 = 12
  \mark \markup \box "The final furlong (it is also the first furlong)"
  s1*7 |
  \tempo "Photo finish, as slow as the photograph developing" 4 = 8
  \mark \markup \box "Photo finish (three bars, Mayor Mittens judging)"
  s1*2 |
  \tempo "Slower than a photograph" 4 = 6
  \mark \markup \box "The finish line is at the end of this bar"
  s1 |
  \bar "|."
}

treacle = {
  \clef treble
  c'1\pp^\markup \italic "the favourite, plodding" | d'1 | e'1 | f'1 |
  g'1 | f'1 | g'1 | a'1 | g'1 | a'1 |
  r1^\markup \italic "stops for the goose" |
  a'1 | b'1 | a'1 |
  b'1 | c''1 | b'1 | c''1 | b'1 | c''2 b'2 | c''1 |
  c''1~ | c''1~ | c''1\fermata |
}

harry = {
  \clef treble
  e'2\pp^\markup \italic "a brisk trot, briefly" e'2 | f'1 | e'1 | d'1 |
  R1*6^\markup \italic "stops to eat a hedge" |
  r1^\markup \italic "the goose eats some of his hedge" |
  c'1^\markup \italic "remembers he is in a race" | d'1 | e'1 |
  f'1 | g'1 | f'1 | g'1 | a'1 | g'1 | a'1 |
  b'1~^\markup \italic "full of hedge" | b'1~ | b'1\fermata |
}

glacier = {
  \clef treble
  g'1~\ppp^\markup \italic "does not appear to move" | g'1~ | g'1~ | g'1~ |
  g'1~ | g'1~ | g'1~ | g'1~ | g'1~ | g'1~ |
  g'1~^\markup \italic "the goose gives way to Glacier" |
  g'1~ | g'1~ | g'1~ |
  g'1~ | g'1~ | g'1~ | g'1~ | g'1~ | g'1~ | g'1~ |
  g'1~^\markup \italic "is in front, somehow" | g'1~ | g'1\fermata |
}

monday = {
  \clef bass
  R1*4^\markup \italic "still in the stall, thinking about it" |
  c1\pp^\markup \italic "leaves the stall" | c1 | d1 | c1 | d1 | e1 |
  r1^\markup \italic "stops for the goose (was already stopped)" |
  e1 | f1 | e1 |
  f1 | g1 | f1 | g1 | a1 | g1 | a1 |
  g1~ | g1~ | g1\fermata |
}

\score {
  \new StaffGroup \with { instrumentName = "The Field" } <<
    \new Staff \with { instrumentName = "Old Treacle" shortInstrumentName = "O.T." } <<
      \commentary
      \treacle
    >>
    \new Staff \with { instrumentName = "Hedgerow Harry" shortInstrumentName = "H.H." } { \harry }
    \new Staff \with { instrumentName = "Glacier" shortInstrumentName = "Gl." } { \glacier }
    \new Staff \with { instrumentName = "Monday Morning" shortInstrumentName = "M.M." } { \monday }
  >>
  \layout {
    indent = 3.5\cm
  }
  \midi { }
}

% The stewards' notice, on its own page: the result takes a while.
\pageBreak

\markup {
  \vspace #2
  \column {
    \line { \bold "Result, declared by Mayor Mittens (judge) after a short nap." }
    \line { "First: Glacier, by a nose. Glacier did not, strictly, move. The course moved round him." }
    \line { "Second: Old Treacle, the favourite, who plodded beautifully." }
    \line { "Third: Hedgerow Harry, full of hedge." }
    \line { "Fourth: Monday Morning, who is still thinking about it." }
    \line { \italic "Bloop searched this score for semicolons to eat. There were none. Bloop is still looking." }
    \line { \italic "Spectators are reminded that a goose, Baron Gerald, has right of way on the course." }
  }
}

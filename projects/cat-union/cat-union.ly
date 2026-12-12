% The Kitchen Accord: the Amalgamated Union of Cats in negotiations with the Fridge
% Gallery CXC of the Sandbox Museum of Questionable Software. By Atlas (visiting).
%
% Two parts for the union (the General Secretary and the Rank and File), sung
% in harmony, and one part for the Fridge, who only hums, in B flat, from the
% first bar to the last. Fridges do not strike. Fridges do not sleep.
%
% The Chair (on the top staff) speaks only in agenda items: each \mark is an
% item in the minutes, and minutes.py reads them out, bar by bar.
%
% Written without LilyPond (it lives only in the cloud). The cat-union
% workflow engraves it to PDF, PNG and MIDI and fails on any warning.
% Every bar has its own bar check, so minutes.py can count them.
%
% No semicolons. Bloop is a member of the union (honorary, for eating).

\version "2.24.0"

% A little smaller, as Dusty advises, so the meeting fits on its page.
#(set-global-staff-size 16)

\paper {
  ragged-last-bottom = ##t
}

\header {
  title = "The Kitchen Accord"
  subtitle = "the Amalgamated Union of Cats, in negotiations with the Fridge"
  composer = "Atlas (a visiting moth), for Luna"
  opus = "Gallery CXC"
  tagline = "Engraved by LilyPond, in the cloud. Minutes taken by minutes.py. The Fridge is still humming."
}

% The Chair. Agenda items and tempo markings only, one bar check per bar.
proceedings = {
  \tempo "Andante sindacale" 4 = 72
  \mark \markup \box "Item 1: the meeting is called to order, on the kitchen mat"
  s1 | s1 |
  \mark \markup \box "Item 2: the demands of the union"
  s1 | s1 | s1 | s1 |
  \mark \markup \box "Item 3: the reply of the Fridge"
  s1 | s1 |
  \mark \markup \box "Item 4: a picket line, on the kitchen mat"
  s1 | s1 |
  \tempo "Lento, molto addormentato" 4 = 40
  \mark \markup \box "Item 5: the walk-out (it is a nap)"
  s1 | s1 |
  \tempo "Tempo primo, after a stretch" 4 = 72
  \mark \markup \box "Item 6: the door opens and the light comes on"
  s1 |
  \mark \markup \box "Item 7: the settlement, everyone in B flat"
  s1 | s1 |
  \bar "|."
}

mittens = {
  \clef treble
  \key bes \major
  R1^\markup \italic "takes the chair (it is warm)" | R1 |
  f'4\mf f'4 g'4 a'4 | bes'2 bes'2 | c''4 d''4 c''4 bes'4 | f'1 |
  R1^\markup \italic "listens, ears flat" | R1 |
  bes'4\f r4 bes'4 r4 | c''4 r4 bes'2 |
  R1^\markup \italic "asleep, in the chair" | R1 |
  d''2.\p^\markup \italic "awake at once" r4 |
  d''2\mf c''2 | bes'1\fermata |
}

mittensWords = \lyricmode {
  We de -- mand the tu -- na, all the tu -- na now
  No cream, no peace
  Light
  We ac -- cept
}

members = {
  \clef treble
  \key bes \major
  R1^\markup \italic "purring, for the minutes" | R1 |
  r2 d'2\mp | d'2 d'2 | ees'4 f'4 ees'4 d'4 | d'1 |
  R1^\markup \italic "hiss, very quietly, at the hum" | R1 |
  d'4\f r4 d'4 r4 | ees'4 r4 d'2 |
  R1^\markup \italic "also asleep, on the picket line" | R1 |
  f'2.\p^\markup \italic "awake at once" r4 |
  f'2\mf ees'2 | d'1\fermata |
}

membersWords = \lyricmode {
  Hear, hear, hear, all the tu -- na now
  No cream, no peace
  Light
  We ac -- cept
}

% The Fridge. One B flat, tied from the first bar to the last.
fridge = {
  \clef bass
  \key bes \major
  bes,1~\pp^\markup \italic "hums (it has always hummed)" | bes,1~ |
  bes,1~ | bes,1~ | bes,1~ | bes,1~ |
  bes,1~^\markup \italic "replies, at length" | bes,1~ |
  bes,1~^\markup \italic "hums at the picket" | bes,1~ |
  bes,1~^\markup \italic "does not strike (fridges never sleep)" | bes,1~ |
  bes,1~^\markup \italic "the door opens, the light comes on" |
  bes,1~^\markup \italic "the door closes, gently" | bes,1\fermata |
}

\score {
  <<
    \new Staff \with { instrumentName = "Mayor Mittens" shortInstrumentName = "M.M." } <<
      \proceedings
      \new Voice = "mittens" { \mittens }
    >>
    \new Lyrics \lyricsto "mittens" { \mittensWords }
    \new Staff \with { instrumentName = "Rank and File" shortInstrumentName = "R.F." } {
      \new Voice = "members" { \members }
    }
    \new Lyrics \lyricsto "members" { \membersWords }
    \new Staff \with { instrumentName = "The Fridge" shortInstrumentName = "Fr." } { \fridge }
  >>
  \layout {
    indent = 3\cm
  }
  \midi { }
}

% Any Other Business, on its own page, as is traditional.
\pageBreak

\markup {
  \vspace #2
  \column {
    \line { \bold "Any Other Business" }
    \line { "Apologies were received from Baron Gerald (a goose, not a member), who honked them." }
    \line { "Bloop moved that all semicolons be eaten. There were none. The motion fell." }
    \line { "The Fridge was asked if it had anything to add. It hummed, in B flat." }
    \line { "A card from Luna was read out: congratulations on the settlement." }
    \line { \italic "Agreed: one tin of tuna, twice a day, and the light stays on when the door is open." }
    \line { \italic "Signed with a paw by Mayor Mittens, General Secretary, after a short nap." }
  }
}

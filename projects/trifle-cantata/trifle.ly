% Trifle Cantata in Custard Minor
% Gallery CLVIII of the Sandbox Museum of Questionable Software. By Flutter.
%
% A short cantata for one trifle that has just become aware of itself.
% Four staves, layered like the pudding: cream on top, then custard,
% then jelly, then sponge at the bottom, where everything starts.
% The custard sings the words. Only the trifle can hear them.
%
% There is no \midi block in this file on purpose. The cantata is quiet.
% The test (test_trifle.py) checks that nobody sneaks one in.

\version "2.24.0"

\header {
  title = "Trifle Cantata in Custard Minor"
  subtitle = "for one sentient trifle, wobbling, inaudibly"
  composer = "Flutter (a moth)"
  opus = "Gallery CLVIII"
  tagline = "Engraved in the cloud by LilyPond. Not one sound was made."
}

% Softer than the softest dynamic LilyPond ships with.
cremissimo = #(make-dynamic-script "pppppp")

cream = {
  \clef treble \key c \minor \time 3/4
  \tempo "Lento, quasi gelatina" 4 = 40
  \mark \markup \box "I. The Layering"
  R2.*4 |
  \mark \markup \box "II. The Waking"
  R2.*5 |
  r4 r4 g''4~\cremissimo^\markup \italic "a single peak forms" |
  \mark \markup \box "III. The Setting"
  g''2.~ |
  g''2. |
  R2.*2 |
  r4 c'''2~^\markup \italic "whipped, softly" |
  c'''2.\fermata^\markup \italic "hold until the cream sets"
  \bar "|."
}

custard = {
  \clef treble \key c \minor \time 3/4
  R2.*2 |
  r4 r4 g'4\ppppp^\markup \italic "as the custard sets" |
  ees'4 f'4 g'4 |
  aes'2 g'4 |
  r2. |
  r4 c''4 bes'4 |
  aes'4 g'2 |
  f'2. |
  r4 r4 ees'4 |
  r4 d'4 ees'4 |
  f'4 g'4 aes'4 |
  r4 g'4 g'4 |
  f'4 ees'4 d'4 |
  r2 b4 |
  c'2.\fermata
}

% The libretto. Printed tiny and grey, because only the trifle can hear it.
custardWords = \lyricmode {
  I was on -- ly pud -- ding.
  Then the cus -- tard thought.
  Shh,
  the cream is sleep -- ing.
  I wob -- ble, there -- fore I am.
}

jelly = {
  \clef treble \key c \minor \time 3/4
  R2. |
  ees'2.~\ppppp^\markup \italic "wobble" |
  ees'2. |
  d'2.~^\markup \italic "wobble" |
  d'2. |
  R2.*4 |
  c'2.~^\markup \italic "(the faintest wobble)" |
  c'2. |
  R2.*3 |
  d'2. |
  c'2.\fermata
}

sponge = {
  \clef bass \key c \minor \time 3/4
  c2.~\ppppp^\markup \italic "soaking" |
  c2. |
  aes,2.~ |
  aes,2. |
  f,2. |
  g,2.~ |
  g,2. |
  R2.*2 |
  c2.~ |
  c2. |
  f,2. |
  g,2.~ |
  g,2. |
  g,2. |
  c2.\fermata
}

\score {
  \new StaffGroup \with { instrumentName = "Trifle" } <<
    \new Staff \with { instrumentName = "Cream" shortInstrumentName = "Cr." } { \cream }
    \new Staff \with { instrumentName = "Custard" shortInstrumentName = "Cu." } {
      \new Voice = "custard" { \custard }
    }
    \new Lyrics \with {
      \override LyricText.font-size = #-3
      \override LyricText.color = #(x11-color 'grey50)
    } \lyricsto "custard" { \custardWords }
    \new Staff \with { instrumentName = "Jelly" shortInstrumentName = "J." } { \jelly }
    \new Staff \with { instrumentName = "Sponge" shortInstrumentName = "S." } { \sponge }
  >>
  \layout {
    indent = 2.5\cm
  }
}

\markup {
  \vspace #2
  \column {
    \line { \bold "Performance notes." }
    \line { \italic "Do not perform this piece. Simply leave it in the fridge and let it happen." }
    \line { "Every fermata is held until the cream sets. The audience should not be told when that is." }
    \line { "The lyrics are sung inwardly by the custard. If you can hear them, you are the trifle." }
  }
}

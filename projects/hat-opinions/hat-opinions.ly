% A Hat With Opinions About Heads. Gallery of the Sandbox Museum of Questionable Software. By Dusty.
%
% A top hat tries on heads, one by one, and tells you what it thinks. The lower
% staff is the head (a sweet potato, a watermelon, a frog, a mushroom, a
% pumpkin, and at last a person), and the upper staff is the hat, which sings
% its verdict.
%
% The rule of the score: nothing on the engraved page may be a word. Titles,
% names, marks, lyrics and instrument names are emoji and symbols only, all set
% in Symbola, and the tagline and page numbers are switched off. Dynamics are
% the standard musical glyphs (p, f and friends), which are allowed; written
% instructions such as cresc. or dolce are words and are not. These comments
% are not engraved, so they may use words.
%
% Written without LilyPond (it lives only in the cloud). milliner.py checks the
% score with the standard library (bars, syllables and the no-words rule), and
% the hat-opinions workflow engraves it, fails on any warning, and checks with
% pdffonts that the only fonts on the page are the music font and Symbola.

\version "2.24.0"

#(set-global-staff-size 18)

% The one font for everything that is not music. It only changes the font.
#(define-markup-command (emoji layout props arg) (markup?)
   (interpret-markup layout props
     (make-override-markup '(font-name . "Symbola") arg)))

\paper {
  ragged-last-bottom = ##t
  print-page-number = ##f
  print-first-page-number = ##f
}

\header {
  title = \markup \emoji "🎩 💭 👤"
  subtitle = \markup \emoji "🍠 🍉 🐸 🍄 🎃 😊"
  composer = \markup \emoji "✍ 🐛"
  tagline = ##f
}

% Time signatures, one bar check per bar. Both staves share it.
global = {
  \key c \major
  \time 4/4 s1 | s1 |
  \time 5/4 s4*5 | s4*5 |
  \time 4/4 s1 | s1 |
  \time 6/8 s2. | s2. |
  \time 2/4 s2 | s2 |
  \time 3/4 s2. | s2. |
  \time 4/4 s1 | s1 | s1 | s1 |
  \bar "|."
}

% Which head is on: one rehearsal mark per head, on the hat's staff only.
marks = {
  \mark \markup \emoji "🎩 💭" s1 | s1 |
  \mark \markup \emoji "🎩 → 🍠" s4*5 | s4*5 |
  \mark \markup \emoji "🎩 → 🍉" s1 | s1 |
  \mark \markup \emoji "🎩 → 🐸" s2. | s2. |
  \mark \markup \emoji "🎩 → 🍄" s2 | s2 |
  \mark \markup \emoji "🎩 → 🎃" s2. | s2. |
  \mark \markup \emoji "🎩 → 😊" s1 | s1 | s1 | s1 |
}

% The hat. It thinks, it is unimpressed, it is alarmed, it is damp, it is
% jealous (the mushroom already has a hat), it is spooked, and then it is home.
hat = {
  r2 r4 g'4\mp | c''2. r4 |
  r2 r4 e''4 d''4 | c''4 b'4 r4 r4 f'4\p |
  a''4\f r4 r2 | r4 c'8\p c'8 c'2 |
  r4. e''8\mf r8 e''8 | r4. f'4.\p |
  r8 g''8\f g''8 r8 | r4 f''4 |
  r4 ees''4\pp ees''4 | d''2. |
  e''4\mf d''4 c''4 g'4 | a'4 c''4 f''2 | e''4 d''4 b'2 | c''1\fermata^\markup \emoji "🎩 ❤ 😊" |
}

% What the hat says, one symbol per note.
hatSays = \lyricmode {
  "🎩" "💭"
  "💭" "💭" "😒" "😒" "👎"
  "😱" "✗" "✗" "👎"
  "💦" "💦" "👎"
  "😠" "😠" "👎"
  "👻" "👻" "👎"
  "😊" "😊" "✓" "✓" "😍" "❤" "❤" "👍" "👍" "✓" "❤"
}

% The heads. Nobody yet; a lumpy sweet potato in five; a watermelon, enormous
% and low; a frog, hopping; a mushroom, round and smug in its own cap; a
% pumpkin, hollow; and a person, in C major, just right.
heads = {
  R1 | R1 |
  c4-. ees8-. r8 d4-. r4 bes,4-. | c4-. r8 ees8-. des4-. c4-. r4 |
  <c, g,>1\ff~ | <c, g,>1 |
  c8-.\mp r8 g8-. c'8-. r8 g8-. | c8-. r8 g8-. c'4. |
  <c e>4\p <c e>4 | <c e>2 |
  <c g>2.\pp | <d a>2. |
  c4\mf e4 g4 c'4 | f4 a4 c'4 a4 | g2 g,2 | c1\fermata |
}

\score {
  <<
    \new Staff = "hatStaff" \with { instrumentName = \markup \emoji "🎩" }
      \new Voice = "hat" << \global \marks { \clef treble \hat } >>
    \new Lyrics \lyricsto "hat" { \hatSays }
    \new Staff = "headStaff" \with { instrumentName = \markup \emoji "👤" }
      \new Voice = "head" << \global { \clef bass \heads } >>
  >>
  \layout {
    \context {
      \Score
      \omit BarNumber
    }
    \context {
      \Lyrics
      \override LyricText.font-name = "Symbola"
      \override LyricText.font-size = #2
    }
  }
  \midi {
    \tempo 4 = 96
  }
}

% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2007 (IMSLP #392128)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key c \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  <g' c'' e''>2 <c'' e'' g''>4 <g' c'' e''> | <a' c'' f''>4 <g' c'' e''> <f' h' d''>2\prall | <e' g' c''>2 r2 | }
lower = { \clef bass \key c \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  c'2 b4 b | a8 h c' f g2 | <c c'>2 r2 | }
figuredBass = \figuremode { s2 <4\+ 2>4 <4\+ 2> | <6>8 s s s <7>2 | s1 | }
numerals = \lyricmode { I2 "V/IV"2 | IV4 I V2 | I1 | }

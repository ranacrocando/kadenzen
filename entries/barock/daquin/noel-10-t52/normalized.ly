% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2007 (IMSLP #392128)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key c \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  <c'' e'' g''>2 c''4. d''8 | <g' c'' e''>4 <a' c'' d'' f''> <f' h' d''>2\prall | <e' g' c''>2 r2 | }
lower = { \clef bass \key c \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  <c c'>2 a4. h8 | c'4 f g2 | <c c'>2 r2 | }
figuredBass = \figuremode { s2 s4. <6>8 | s4 <6 5> <7>2 | s1 | }
numerals = \lyricmode { I2 VI4. V8 | I4 II V2 | I1 | }

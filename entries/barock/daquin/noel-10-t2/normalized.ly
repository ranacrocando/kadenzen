% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2007 (IMSLP #392128)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key c \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  e''2\prall g''4 c'' | f''4\mordent e'' d''2\prall | c''2 r2 | }
lower = { \clef treble \key c \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  c''2 b'4 b' | a'4 f' g'2 | c'2 r2 | }
figuredBass = \figuremode { s2 <6>4 <2> | <6>4 <7> s2 | s1 | }
numerals = \lyricmode { I2 "V/IV"2 | IV4 IV V2 | I1 | }

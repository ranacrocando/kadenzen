% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2007 (IMSLP #392128)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key g \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  h'2\prall d''4 g' | c''4\mordent h' a'2\prall | g'2 r2 | }
lower = { \clef treble \key g \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  g'2 f'4 f' | e'4 c' d'2 | g2 r2 | }

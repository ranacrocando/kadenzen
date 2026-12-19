% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2007 (IMSLP #392128)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key g \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  <g' h' d''>2 g'4. a'8 | <d' g' h'>4 <e' g' a' c''> <c' fis' a'>2\prall | <h d' g'>2 r2 | }
lower = { \clef bass \key g \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  <g, g>2 e4. fis8 | g4 c d2 | <g, g>2 r2 | }

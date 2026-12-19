% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2007 (IMSLP #392128)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key g \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  <d' g' h'>2 <g' h' d''>4 <d' g' h'> | <e' g' c''>4 <d' g' h'> <c' fis' a'>2\prall | <h d' g'>2 r2 | }
lower = { \clef bass \key g \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  g2 f4 f | e8 fis g c d2 | <g, g>2 r2 | }

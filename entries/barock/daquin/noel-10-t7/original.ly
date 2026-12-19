% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2007 (IMSLP #392128)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key g \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  c''8 d'' h' c'' a'4.\trill( g'16 a') | g'2 r2 | }
lower = { \clef treble \key g \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  e'8 fis' g' c' d'4 \clef bass d4 | g2 r2 | }

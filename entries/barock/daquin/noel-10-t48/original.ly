% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2007 (IMSLP #392128)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key g \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  <d' g' h'>4 <g' h'>8 <a' c''> <h' d''>4 <h' d''> | <h' d''>4 <g' h'>8 <a' c''> <h' d''>4 <h' d''> | <h' d''>4 <g' h'>8 <a' c''> <h' d''>4 <g' h'>8 <a' c''> | <h' d''>4 <h' d''> <g' c'' e''>2 | }
lower = { \clef bass \key g \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  <g, g>2 <g, g> | <g, g>2 <g, g> | <g, g>2 <g, g> | <g, g>2 c2 | }

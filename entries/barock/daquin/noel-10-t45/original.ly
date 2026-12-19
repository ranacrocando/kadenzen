% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2007 (IMSLP #392128)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key g \major \time 2/2 \partial 2 \override Staff.TimeSignature.style = #'single-number
  <h' d'' g''>4 <h' d'' g''> | <a' d'' fis''>4 <a' d'' fis''> <g' cis'' e''> <g' cis'' e''> | <fis' a' d''>2 << { d''4 e'' } \\ { g'2 } >> | <g' d''>4 <fis' c''>8 <g' h'> <a' c''>4 <fis' a' d''> | <d' g' h'>4 r4 r2 | }
lower = { \clef bass \key g \major \time 2/2 \partial 2 \override Staff.TimeSignature.style = #'single-number
  g8 a h g | d'4 d a a, | d4 d'8 c' h4 c' | h4 a8 g fis4 d | <g, g>2 r2 | }

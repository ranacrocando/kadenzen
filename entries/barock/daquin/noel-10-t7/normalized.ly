% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2007 (IMSLP #392128)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key c \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  f''8 g'' e'' f'' d''4.\trill( c''16 d'') | c''2 r2 | }
lower = { \clef treble \key c \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  a'8 h' c'' f' g'4 \clef bass g4 | c'2 r2 | }
figuredBass = \figuremode { <6>8 <6> s4 s2 | s1 | }
numerals = \lyricmode { IV8 V I IV V2 | I1 | }

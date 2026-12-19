% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2010 (IMSLP #500093)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key c \major \time 4/4 
  << { c''4 g' a' g' | f'4 g' e' r } \\ { e'1 | d'2 c'4 r } >> | }
lower = { \clef bass \key c \major \time 4/4 
  << { g2 c' | a4 g2 r4 } \\ { c1~ | c4 h, c r } >> | }
figuredBass = \figuremode { s1 | <4 2>4 <6> s2 | }
numerals = \lyricmode { I1 | II4 V I2 | }

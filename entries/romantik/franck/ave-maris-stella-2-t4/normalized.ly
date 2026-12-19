% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2010 (IMSLP #500093)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key c \major \time 4/4 
  << { d''4 f' g' f' | e'4 r r2 } \\ { d'1 | c'4 r r2 } >> | }
lower = { \clef bass \key c \major \time 4/4 
  << { a4 as g2~ | g4 r r2 } \\ { h,1 | c4 r r2 } >> | }
figuredBass = \figuremode { <7>4 <7-> <6> <6 5> | s1 | }
numerals = \lyricmode { VII2 V | I1 | }

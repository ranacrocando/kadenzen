% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2010 (IMSLP #500093)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key c \major \time 4/4 
  << { e'4 f' d' e' | c'4 r r2 } \\ { c'2. h4 | c'4 r r2 } >> | }
lower = { \clef bass \key c \major \time 4/4 
  << { g4 f fis g | e4 r r2 } \\ { c4 a, as, g, | c4 r r2 } >> | }
figuredBass = \figuremode { s4 <6> <6+ 4+ 3> <6> | s1 | }
numerals = \lyricmode { I4 IV "Ü6" V | I1 | }

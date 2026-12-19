% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2010 (IMSLP #500093)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key c \major \time 4/4 
  << { e'2 d'4. c'8 | c'4 g' e' d' | c'4 g' e' d' | c'1 } \\ { g2 f | c'2 g~ | g2. as4 | g1 } >> | }
lower = { \clef bass \key c \major \time 4/4 
  << { c2 h, | e2. f4 | e2. f4 | e1 } \\ { g,1 | c2. h,4 | c2. c4 | c1 } >> | }
pedal = { \clef bass \key c \major \time 4/4 
  R1 | c,1~ | c,1~ | c,1 | }
figuredBass = \figuremode { <6 4>2 <7> | s2. <7 5 4 2>4 | s2. <6- 4 2>4 | s1 | }
numerals = \lyricmode { I2 V | I2. V4 | I2. IV4 | I1 | }

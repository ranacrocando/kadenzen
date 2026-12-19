% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2010 (IMSLP #500093)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key c \major \time 4/4 
  << { f'4 e' d' c' | e'2 d'4. c'8 } \\ { c'2 a | g2 f } >> | }
lower = { \clef bass \key c \major \time 4/4 
  << { g2 f4 e | c2 h, } \\ { c2 f,4 fis, | g,1 } >> | }
figuredBass = \figuremode { <4>4 <3> <6> <7> | <6 4>2 <7> | }
numerals = \lyricmode { I2 II4 "VII/V" | I2 V | }

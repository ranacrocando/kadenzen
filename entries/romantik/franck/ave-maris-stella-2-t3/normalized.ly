% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2010 (IMSLP #500093)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key c \major \time 4/4 \partial 2
  << { e'4 g'8 f' | d'4 e' f'2 } \\ { c'4 d' | h4 cis' d'2 } >> | }
lower = { \clef bass \key c \major \time 4/4 \partial 2
  << { g4 a | g2 a } \\ { c4 f | g4 e d c } >> | }
figuredBass = \figuremode { s4 <6> | s4 <6+> s <4 2> | }
numerals = \lyricmode { I4 II | V4 "V/II" II2 | }

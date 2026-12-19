% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2010 (IMSLP #500093)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key d \major \time 4/4 
  << { fis'2 e'4. d'8 | d'4 a' fis' e' | d'4 a' fis' e' | d'1 } \\ { a2 g | d'2 a~ | a2. b4 | a1 } >> | }
lower = { \clef bass \key d \major \time 4/4 
  << { d2 cis | fis2. g4 | fis2. g4 | fis1 } \\ { a,1 | d2. cis4 | d2. d4 | d1 } >> | }
pedal = { \clef bass \key d \major \time 4/4 
  R1 | d,1~ | d,1~ | d,1 | }

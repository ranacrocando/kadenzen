% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2007 (IMSLP #392128)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key c \major \time 2/2 \partial 2 \override Staff.TimeSignature.style = #'single-number
  <e' g' c''>4 <e' g' c''> | <d' g' h'>4 <d' g' h'> <c' fis' a'> <c' fis' a'> | <h d' g'>2 << { g'4 a' } \\ { c'2 } >> | <c' g'>4 <h f'>8 <c' e'> <d' f'>4 <h d' g'> | <g c' e'>4 r4 r2 | }
lower = { \clef bass \key c \major \time 2/2 \partial 2 \override Staff.TimeSignature.style = #'single-number
  c8 d e c | g4 g, d d, | g,4 g8 f e4 f | e4 d8 c h,4 g, | <c, c>2 r2 | }
figuredBass = \figuremode { s2 | s2 <_+>4 <_+> | s4 s8 <4 2> <6>4 s | <6>4 <4 3>8 s <6 5>4 s | s1 | }
numerals = \lyricmode { I2 | V2 "V/V"2 | V2 I4 IV | I4 V8 I V2 | I1 | }

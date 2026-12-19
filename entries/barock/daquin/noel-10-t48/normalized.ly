% Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2007 (IMSLP #392128)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key c \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  <g' c'' e''>4 <c'' e''>8 <d'' f''> <e'' g''>4 <e'' g''> | <e'' g''>4 <c'' e''>8 <d'' f''> <e'' g''>4 <e'' g''> | <e'' g''>4 <c'' e''>8 <d'' f''> <e'' g''>4 <c'' e''>8 <d'' f''> | <e'' g''>4 <e'' g''> <c'' f'' a''>2 | }
lower = { \clef bass \key c \major \time 2/2 \override Staff.TimeSignature.style = #'single-number
  <c c'>2 <c c'> | <c c'>2 <c c'> | <c c'>2 <c c'> | <c c'>2 f2 | }
figuredBass = \figuremode { s4 s8 <4 2> s2 | s4 s8 <4 2> s2 | s4 s8 <4 2> s4 s8 <4 2> | s1 | }
numerals = \lyricmode { I1 | I1 | I1 | I2 IV2 | }

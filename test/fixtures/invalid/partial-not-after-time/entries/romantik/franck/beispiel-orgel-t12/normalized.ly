% Nach der Ausgabe von M. Muster, Musterverlag 2007 (IMSLP #123456)
% Lizenz: cc-by-sa-4.0
\version "2.26.0"
\language "deutsch"
upper = { \clef treble \key a \minor \time 3/4 \partial 4 e''4 | <c'' e''>2 <h' d''>4 | <a' c''>2. | }
lower = { \clef bass \key a \minor \time 3/4 \partial 4 r4 | <a c'>2 <gis h>4 | <a c'>2. | }
pedal = { \clef bass \key a \minor \time 3/4 r4 \partial 4 | a,2 e,4 | a,2. | }
figuredBass = \figuremode { s4 | s2 <_+>4 | s2. | }

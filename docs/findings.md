# Engine findings

Measured with `scripts/lib/engine.mjs` (`runLily`: device `kobo-sage`, profile `organ`, `keepTagline: false`),
LilyPond 2.26.0 (Guile 3.0, backend `cairo`) from `@lily-on-eink/engine-wasm`. Throwaway scripts lived in `out/`.
PDFs were inspected by inflating all FlateDecode streams (`zlib.inflateSync`) and searching raw plus inflated bytes;
PNG output (`outputs: ['png']`) was viewed where visual proof was needed. The produced PDFs do not use object streams
(`/ObjStm` absent), so raw-byte search is conclusive.

## Log output

`#(ly:message "KDZ|x|length|1/1")` appears verbatim in `log` (no `ly:warning` needed, not counted as warning).
`display` / `format` to the error port were not needed.

## 1. Six scores, markups, `\pageBreak`

Source: six `\score { { c'1 d'1 e'1 f'1 } \header { piece = "Sn" } }`, each followed by `\markup { Mark n }`,
`\pageBreak` after every second pair.
Result: **1 page, not 3.** Pages counted as `/Type /Page` objects (not `/Pages`) and cross-checked with `/Count`: both 1.
Page size: `/MediaBox [0 0 346 461]` pt = 122.06 x 162.63 mm (matches the expected 122 x 163).
Cause: the lily-on-eink overlay redefines `\pageBreak`, `\noPageBreak`, `\pageTurn`, `\noPageTurn`, `\allowPageTurn`
(and `\break`, `\noBreak`, `\autoPageBreaksOff` ...) as neutral no-ops. Verified: `\pageBreak` between scores, inside a
`\book`, and inside score music (`c'1 \break \pageBreak d'1`) all give 1 page. `\markup \pageBreak` is a syntax error.
What works: `\bookpart { ... }` blocks. Three `\bookpart`s (two scores plus two markups each) inside one `\book`
gave **3 pages**, no warnings, same MediaBox.

## 2. Later assignment `upper = ...`

Source:
```
showLen = #(define-music-function (tag m) (string? ly:music?) (ly:message "KDZ|~a|length|~a" tag (ly:moment-main (ly:music-length m))) m)
upper = { c'1 }
\score { \showLen "first" \upper }
upper = { d'1 e'1 f'1 }
\score { \showLen "second" \upper }
```
Result (log): `KDZ|first|length|1`, `KDZ|second|length|3`, no errors or warnings. Each score captures the variable's value
at the point where it is parsed; redefinition at top level is allowed without warning. Verified by the length dump
only (not by comparing rendered output of both scores). Measured.

## 3. `\tocItem` and outline

Source: `\markuplist \table-of-contents` then two `\score { { \tocItem \markup "Alpha" c'1 } }` (Alpha, Beta).
Result: the PDF contains `/Type /Outlines` (visible in raw bytes, uncompressed) with `/Title (Alpha)` and `/Title (Beta)`
entries, each with `/Dest`; catalog has `/Outlines`. A PDF without `\tocItem` has no `/Outlines`.
Nesting: **not nested.** `\tocItem parent.child \markup "Child"` compiles without warning, but the outline has two
sibling entries (`Parent`, `Child`) directly under the root (`/First 2 0 R /Last 3 0 R /Count -2`, no `/First` on the
parent entry). A dotted parent path is not an outline feature of this LilyPond; `\tocItem` takes only a markup.
(Tried: plain `\tocItem` pair, dotted form, `\tocItem #'(parent) \markup`.)

## 4. FiguredBass and Lyrics below a PianoStaff

Source: `\score { << \new PianoStaff << \new Staff { \clef treble c''1 d''1 } \new Staff { \clef bass c1 g,1 } >>
\new FiguredBass { \figuremode { <6>1 <6 4>1 } } \new Lyrics \lyricmode { I2 V I1 } >> }`.
Result: compiles, no errors, no warnings. Viewed as PNG: figures "6" and "6 over 4" are printed under the bass
staff, and lyrics "I V I" below that. Both print. Each also compiles alone beside a Staff without warnings.

## 5. `\label`, `\page-ref`, table of contents page numbers

Source: three `\bookpart`s; part 1 has `\markup { Front page }`, `\markuplist \table-of-contents` and a score with
`\tocItem \markup "One"`; part 2 a score with `\tocItem \markup "Two" \label #'second`; part 3 a score with
`\tocItem \markup "Three" \label #'third` and `\markup { Second is on page \page-ref #'second "0" "?" and third on \page-ref #'third "0" "?" }`.
Result: 3 pages, no errors or warnings. PNG: page 3 prints "Second is on page 2 and third on 3" (correct);
the table of contents prints page numbers One 1, Two 2, Three 3 (correct). `print-page-number = ##f` does not affect these.

## 6. Music names and properties

`\displayMusic` of `{ \time 3/4 c'4 }`:
`(make-music 'SequentialMusic 'elements (list (make-music 'ReferenceTimeSignatureMusic 'beat-structure '() 'time-signature (cons 3 4)) (make-music 'NoteEvent 'duration (ly:make-duration 2) 'pitch (ly:make-pitch 0 0))))`
`\displayMusic` of `{ \partial 4 c'4 }`:
`(make-music 'SequentialMusic 'elements (list (make-music 'ContextSpeccedMusic 'context-type 'Timing 'element (make-music 'PartialSet 'duration (ly:make-duration 2))) (make-music 'NoteEvent ...)))`
So: `\time` = music name `ReferenceTimeSignatureMusic`, properties `time-signature` (a pair `(3 . 4)`) and
`beat-structure`. `\partial` = `ContextSpeccedMusic` (`context-type Timing`) whose `element` is `PartialSet` with
property `duration`.
The suggested `for-some-music` snippet (wrapped in a `define-music-function`, applied to `{ c'4 r4 \time 3/4 \partial 4 d'8 }`)
prints, in order: `SequentialMusic NoteEvent RestEvent ReferenceTimeSignatureMusic ContextSpeccedMusic PartialSet NoteEvent`,
so it descends into the `element` of `ContextSpeccedMusic`. Reading values works:
`(ly:music-property x 'time-signature)` gives `(3 . 4)`; for `PartialSet`, `(ly:duration-log d)` gives 2 and
`(ly:duration-dot-count d)` gives 0 for `\partial 4`. Rests are `RestEvent` with `duration` `4`.
Gotchas: a variable name cannot contain digits (`mus1` is a syntax error); `\score { \dump \m }` over a music
with no notes warns "skipping zero-duration score"; `\time` after a note in a bar warns "mid-measure time signature
without \partial".

## 7. Timing of one `runLily` call

Trivial source, fresh process, 5 sequential calls: 1903, 478, 458, 478, 629 ms. First call is about 2 s (engine start),
later calls about 0.45 to 0.65 s. Test runs showed 2.5 s for the first call. Scores with more music were not timed.

## 8. Embedding the source with `embed-source-code`

Source: `#(ly:set-option 'embed-source-code #t)` as the first statement after `\version`, main file includes `inc.ly`.
Result: compiles with no errors and no warnings, but the PDF contains **no** `/EmbeddedFiles`, `/Filespec` or
`/EmbeddedFile` (checked on raw and inflated bytes; also absent in the baseline). `(ly:get-option 'embed-source-code)`
prints `#t` and `(ly:get-option 'backend)` prints `cairo`, so the option is set but has no effect. Likely reason (not
verified in the LilyPond sources here): embedding is implemented in the PostScript backend, and this engine uses cairo.
Log is the normal success log, nothing about embedding. No workaround built.

## 9. German note names

`inc.ly`: `\version "2.26.0"`, `\language "deutsch"`, `upper = { \key es \major b4 h as fis }`.
- Main file `\include "inc.ly"` + `\score { \upper }`: compiles, no warnings.
- After the include the main file is parsed with German names: `\transpose es c \upper` works (no warnings);
  `\transpose ees c \upper` fails ("wrong type for argument 1. Expecting pitch, found "ees"").
- The language stays active in a second file included later without `\language`: `more = { c'1 es'1 fis'1 }` compiles
  without warnings; `more = { ees'1 }` fails with "not a note name: ees".
- Before the include, English names still apply (`\score { { ees'1 } }` then the include compiles).

## 10. `\tocItem` inside `\bookpart`s: outline entries exist, their titles are empty

Source (three book parts, as in item 5 but with outline in focus):
```
\version "2.26.0"
\bookpart { \markup { Front } \markuplist \table-of-contents }
\bookpart { \score { { \tocItem \markup "Two" c'1 } } }
\bookpart { \score { { \tocItem \markup "Three" \label #'third c'1 } } }
```
Result: no errors or warnings, 3 pages. The PDF has `/Outlines` with two entries (`/Count -2`), each with a `/Dest` on the
right page (parts 2 and 3). **But every `/Title` is empty: `/Title ()`.** The table of contents markup lists "Two 2" and
"Three 3" with the right text and page numbers (viewed as PNG). Same empty titles for: `\tocItem` as a markup before the
score inside the book part; one single `\bookpart` holding the table of contents and two scores; an explicit `\book`
around the book parts; the table of contents at top level followed by book parts. Titles are present only when the file
has no `\bookpart` at all (item 3, and the same source with `\markuplist \table-of-contents` first and two scores:
`/Title (Alpha)`, `/Title (Beta)`). Without a table of contents and without book parts they are empty too (a single score
with `\tocItem`). So with book parts, the outline is not usable as a table of contents. Measured; the cause is not
yet known (LilyPond 2.26 itself or the lily-on-eink overlay). kadenzen keeps the `\tocItem`s.

## 11. `\label` and `\page-ref` across `\bookpart`s

Source: item 5 with an added fourth book part `\bookpart { \markup { Third on page \page-ref #'third "0" "?" } }` and
the `\label` in the score music of part 3. Result: PNG shows "Third on page 3" (correct) and the table of contents shows
"Two 2", "Three 3" (correct). No warnings.

## 12. Assignments and includes between `\bookpart`s

Source: `\bookpart { \markup { front } }`, then at top level `foo = { c'1 }`, `\include "inc.ly"` (defines `incv`),
`bar = \incv`, then `\bookpart { \score { \foo } \score { \bar } }`, then `foo = { d'1 e'1 }`, then
`\bookpart { \score { \foo } }`. Result: 3 pages, no errors or warnings. Top-level assignments and includes between book
parts work, and a later assignment affects only the book parts after it (the first part was not re-read; page count and
absence of warnings only, music not compared). An assignment inside `\bookpart` is a syntax error
(`\bookpart { foo = { c'1 } \score { \foo } }` gives "syntax error, unexpected SYMBOL", "unknown command: `\foo'",
and no PDF).

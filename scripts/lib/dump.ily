\version "2.26.0"

% Prints musical facts of a variable to the LilyPond log, one line per fact.
% Line formats are documented in scripts/lib/compare.mjs (parseDump).

#(define (kdz:ratio m)
   (format #f "~a/~a" (ly:moment-main-numerator m) (ly:moment-main-denominator m)))

#(define (kdz:dump name music)
   (ly:message "KDZ|~a|length|~a" name (kdz:ratio (ly:music-length music)))
   (for-some-music
    (lambda (m)
      (let ((kind (ly:music-property m 'name)))
        (cond
         ((eq? kind 'EventChord)
          (ly:message "KDZ|~a|chord|~a" name
                      (length (filter (lambda (e) (eq? (ly:music-property e 'name) 'NoteEvent))
                                      (ly:music-property m 'elements))))
          #f)
         ((eq? kind 'NoteEvent)
          (let ((p (ly:music-property m 'pitch)) (d (ly:music-property m 'duration)))
            (ly:message "KDZ|~a|note|~a|~a|~a|~a|~a" name
                        (ly:pitch-notename p) (ly:pitch-alteration p) (ly:pitch-octave p)
                        (ly:duration-log d) (ly:duration-dot-count d)))
          #t)
         ((eq? kind 'RestEvent)
          (let ((d (ly:music-property m 'duration)))
            (ly:message "KDZ|~a|rest|~a|~a" name (ly:duration-log d) (ly:duration-dot-count d)))
          #t)
         ((eq? kind 'ReferenceTimeSignatureMusic)
          (let ((ts (ly:music-property m 'time-signature)))
            (ly:message "KDZ|~a|time|~a|~a" name (car ts) (cdr ts)))
          #t)
         ((eq? kind 'PartialSet)
          (ly:message "KDZ|~a|partial|~a" name
                      (kdz:ratio (ly:duration->moment (ly:music-property m 'duration))))
          #t)
         (else #f))))
    music))

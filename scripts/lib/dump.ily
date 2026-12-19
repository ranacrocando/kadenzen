\version "2.26.0"

% Prints the structure of a music variable to the LilyPond log, one line per fact.
% Line formats are documented in scripts/lib/compare.mjs (parseDump).

#(define (kdz:ratio m)
   (format #f "~a/~a" (ly:moment-main-numerator m) (ly:moment-main-denominator m)))

% Music names of markings that the comparison does not care about.
% A node with one of these names is skipped together with its children.
% Everything else, including node types not known here, is printed.
#(define kdz:ignored-music
   '(ArticulationEvent      ; \prall \mordent \trill -. -> and other articulations
     SlurEvent              ; ( )
     PhrasingSlurEvent      ; \( \)
     BeamEvent              ; [ ]
     AbsoluteDynamicEvent   ; \f \p ...
     CrescendoEvent         ; \< and \!
     DecrescendoEvent       ; \>
     TextScriptEvent        ; ^"text"
     FingeringEvent         ; -1
     TrillSpanEvent         ; \startTrillSpan \stopTrillSpan
     BarCheckEvent))        % | (a bar check is a test, not music)

% Children of a music node. for-some-music also reaches articulations, but the walk is done
% here on purpose so that the order and the set of children are explicit.
#(define (kdz:children m)
   (append
    (let ((e (ly:music-property m 'element))) (if (ly:music? e) (list e) '()))
    (filter ly:music? (ly:music-property m 'elements))
    (filter ly:music? (ly:music-property m 'articulations))))

#(define (kdz:simple? v)
   (or (string? v) (symbol? v) (number? v) (boolean? v)))

% Attributes of a node as space separated key=value words.
%   pitch=step:alteration:octave   dur=log:dots:scale   tonic=step:alteration (no octave)
%   numerator, denominator, repeat-count, time=n/d, and a few words that change meaning.
#(define (kdz:attrs m)
   (let* ((attrs '())
          (add! (lambda (key value) (set! attrs (cons (format #f "~a=~a" key value) attrs))))
          (get (lambda (key) (ly:music-property m key))))
     (let ((p (get 'pitch)))
       (if (ly:pitch? p)
           (add! "pitch" (format #f "~a:~a:~a" (ly:pitch-notename p) (ly:pitch-alteration p)
                                 (ly:pitch-octave p)))))
     (let ((d (get 'duration)))
       (if (ly:duration? d)
           (add! "dur" (format #f "~a:~a:~a/~a" (ly:duration-log d) (ly:duration-dot-count d)
                               (numerator (ly:duration-scale d)) (denominator (ly:duration-scale d))))))
     (let ((p (get 'tonic)))
       (if (ly:pitch? p)
           (add! "tonic" (format #f "~a:~a" (ly:pitch-notename p) (ly:pitch-alteration p)))))
     (let ((ts (get 'time-signature)))
       (if (pair? ts) (add! "time" (format #f "~a/~a" (car ts) (cdr ts)))))
     (for-each
      (lambda (key)
        (let ((v (get key)))
          (if (kdz:simple? v) (add! key v))))
      '(numerator denominator repeat-count context-type symbol bar-type))
     (let ((v (get 'value)))
       (if (and (eq? (ly:music-property m 'name) 'PropertySet) (not (null? v)))
           (add! "value" (if (kdz:simple? v) v "complex"))))
     (string-join (reverse attrs) " ")))

#(define (kdz:walk name m)
   (let ((kind (ly:music-property m 'name)))
     (if (not (memq kind kdz:ignored-music))
         (begin
           (cond
            ((eq? kind 'ReferenceTimeSignatureMusic)
             (let ((ts (ly:music-property m 'time-signature)))
               (ly:message "KDZ|~a|time|~a|~a" name (car ts) (cdr ts))))
            ((eq? kind 'PartialSet)
             (ly:message "KDZ|~a|partial|~a" name
                         (kdz:ratio (ly:duration->moment (ly:music-property m 'duration))))))
           (ly:message "KDZ|~a|open|~a|~a" name kind (kdz:attrs m))
           (for-each (lambda (c) (kdz:walk name c)) (kdz:children m))
           (ly:message "KDZ|~a|close" name)))))

% compare.mjs wraps the music of an original in \\transpose, which leaves a TransposedMusic node at
% the root with the already transposed music inside. That wrapper is an artifact of the check,
% not of the transcription, so it is peeled off at the root (and only there).
#(define (kdz:unwrap music)
   (if (eq? (ly:music-property music 'name) 'TransposedMusic)
       (kdz:unwrap (ly:music-property music 'element))
       music))

#(define (kdz:dump name music)
   (ly:message "KDZ|~a|length|~a" name (kdz:ratio (ly:music-length music)))
   (kdz:walk name (kdz:unwrap music)))

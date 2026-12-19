import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkSource, checkAttributionComments } from '../scripts/lib/lysource.mjs';
import { LILYPOND_VERSION } from '../scripts/lib/lilyversion.mjs';

const MOZ = 'test/fixtures/valid/entries/klassik/mozart/beispiel-klavier-t5/';
const FRA = 'test/fixtures/valid/entries/romantik/franck/beispiel-orgel-t12/';
const read = (p) => readFileSync(p, 'utf8');

const normalized = read(MOZ + 'normalized.ly');
const original = read(MOZ + 'original.ly');

const hasError = (res, word) => res.errors.some((e) => e.includes(word));

test('mozart normalized is valid', () => {
  const r = checkSource(normalized, 'normalized', 'es-dur');
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.variables, ['upper', 'lower', 'figuredBass', 'numerals']);
});

test('mozart original is valid', () => {
  const r = checkSource(original, 'original', 'es-dur');
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.variables, ['upper', 'lower']);
});

test('franck normalized is valid', () => {
  const r = checkSource(read(FRA + 'normalized.ly'), 'normalized', 'a-moll');
  assert.deepEqual(r.errors, []);
  assert.ok(r.variables.includes('pedal') && r.variables.includes('figuredBass'));
});

test('franck original is valid', () => {
  const r = checkSource(read(FRA + 'original.ly'), 'original', 'a-moll');
  assert.deepEqual(r.errors, []);
  assert.ok(r.variables.includes('pedal'));
});

test('comments are stripped', () => {
  const text = `% a comment\n${normalized}\n%{ block\n\\score { }\n%}\n`;
  assert.deepEqual(checkSource(text, 'normalized', 'es-dur').errors, []);
});

test('wrong version', () => {
  const text = normalized.replace(`\\version "${LILYPOND_VERSION}"`, '\\version "2.24.0"');
  assert.ok(hasError(checkSource(text, 'normalized', 'es-dur'), 'version'));
});

test('second line is not language deutsch', () => {
  const text = normalized.replace('\\language "deutsch"', '\\language "english"');
  assert.ok(hasError(checkSource(text, 'normalized', 'es-dur'), 'language'));
});

test('extra language statement', () => {
  const text = normalized + '\\language "english"\n';
  assert.ok(hasError(checkSource(text, 'normalized', 'es-dur'), 'language'));
});

for (const word of ['score', 'book', 'bookpart', 'paper', 'layout', 'header', 'include']) {
  test(`forbidden \\${word}`, () => {
    const text = normalized + `\\${word} { }\n`;
    const r = checkSource(text, 'normalized', 'es-dur');
    assert.ok(hasError(r, `\\${word}`));
    if (word === 'bookpart') {
      assert.ok(!r.errors.some((e) => /\\book(?!part)/.test(e)));
    }
  });
}

test('missing lower', () => {
  const text = normalized.replace(/^lower =.*\n/m, '');
  assert.ok(hasError(checkSource(text, 'normalized', 'es-dur'), 'lower'));
});

test('normalized without figuredBass', () => {
  const text = normalized.replace(/^figuredBass =.*\n/m, '');
  assert.ok(hasError(checkSource(text, 'normalized', 'es-dur'), 'figuredBass'));
});

test('original with figuredBass', () => {
  const text = original + 'figuredBass = \\figuremode { s1 }\n';
  assert.ok(hasError(checkSource(text, 'original', 'es-dur'), 'figuredBass'));
});

test('original with numerals', () => {
  const text = original + 'numerals = \\lyricmode { I1 }\n';
  assert.ok(hasError(checkSource(text, 'original', 'es-dur'), 'numerals'));
});

test('unknown top-level variable', () => {
  const text = normalized + "melody = { c'1 }\n";
  assert.ok(hasError(checkSource(text, 'normalized', 'es-dur'), 'melody'));
});

test('duplicate variable', () => {
  const text = normalized + "upper = { \\clef treble \\key c \\major \\time 4/4 c'1 }\n";
  assert.ok(hasError(checkSource(text, 'normalized', 'es-dur'), 'upper'));
});

test('normalized key must be C major for an es-dur entry', () => {
  const text = normalized.replace('upper = { \\clef treble \\key c \\major', 'upper = { \\clef treble \\key es \\major');
  assert.ok(hasError(checkSource(text, 'normalized', 'es-dur'), '\\key c \\major'));
});

test('original key must match the original key', () => {
  const text = read(FRA + 'original.ly').replace(/(lower = \{ \\clef bass )\\key a \\minor/, '$1\\key a \\major');
  assert.ok(hasError(checkSource(text, 'original', 'a-moll'), '\\key a \\minor'));
});

test('wrong order of clef, key, time', () => {
  const text = normalized.replace('\\clef treble \\key c \\major \\time 4/4', '\\key c \\major \\clef treble \\time 4/4');
  assert.ok(hasError(checkSource(text, 'normalized', 'es-dur'), 'order'));
});

test('two time statements', () => {
  const text = normalized.replace('upper = { \\clef treble \\key c \\major \\time 4/4', 'upper = { \\clef treble \\key c \\major \\time 4/4 \\time 3/4');
  assert.ok(hasError(checkSource(text, 'normalized', 'es-dur'), '\\time'));
});

test('pedal without time', () => {
  const text = read(FRA + 'normalized.ly').replace(/(pedal = \{ \\clef bass \\key a \\minor )\\time 3\/4 /, '$1');
  const r = checkSource(text, 'normalized', 'a-moll');
  assert.ok(r.errors.some((e) => e.includes('pedal') && e.includes('\\time')));
});

test('an indented assignment is an error that names the line', () => {
  const text = read(FRA + 'normalized.ly').replace(/^pedal =/m, ' pedal =');
  const r = checkSource(text, 'normalized', 'a-moll');
  assert.ok(r.errors.some((e) => /line 7\b/.test(e)), JSON.stringify(r.errors));
  assert.ok(!r.variables.includes('pedal'));
});

test('stray music at top level is an error that names the line', () => {
  const r = checkSource(normalized + "c'4\n", 'normalized', 'es-dur');
  const line = normalized.split('\n').length; // the stray line follows the file's last line
  assert.ok(r.errors.some((e) => new RegExp(`line ${line}\\b`).test(e)), JSON.stringify(r.errors));
});

test('content after a closing brace on the same line is an error', () => {
  const r = checkSource(normalized.replace(/^lower = (.*)\}/m, "lower = $1} c'4"), 'normalized', 'es-dur');
  assert.ok(r.errors.some((e) => /line \d+/.test(e)), JSON.stringify(r.errors));
});

test('multi-line assignments, <<  >> and braces in strings are fine', () => {
  const text = [
    '\\version "2.26.0"',
    '\\language "deutsch"',
    'upper = {',
    '  \\clef treble \\key c \\major \\time 4/4',
    '  << { c\'1 } \\\\ { e\'1 } >>',
    '}',
    'lower =',
    '{ \\clef bass \\key c \\major \\time 4/4 c1 }',
    'figuredBass =',
    '\\figuremode',
    '{ s1 }',
    '',
  ].join('\n');
  assert.deepEqual(checkSource(text, 'normalized', 'c-dur').errors, []);
});

test('the four valid fixture files have no top-level errors', () => {
  for (const [dir, key] of [[MOZ, 'es-dur'], [FRA, 'a-moll']]) {
    for (const kind of ['normalized', 'original']) {
      assert.deepEqual(checkSource(read(dir + kind + '.ly'), kind, key).errors, [], dir + kind);
    }
  }
});

test('an unclosed brace is an error that names the line where it was opened', () => {
  const r = checkSource(normalized.replace(/^(lower = .*) \}$/m, '$1'), 'normalized', 'es-dur');
  assert.ok(r.errors.some((e) => /^line 6: this \{ is never closed/.test(e)), JSON.stringify(r.errors));
});

test('a closing brace without an opening one is an error', () => {
  const r = checkSource(normalized + '}\n', 'normalized', 'es-dur');
  assert.ok(r.errors.some((e) => /without a matching/.test(e)), JSON.stringify(r.errors));
});



const ATTR = { attribution: 'Nach der Ausgabe von M. Muster (IMSLP #1)', license: 'cc-by-sa-4.0' };
const HEAD = `% ${ATTR.attribution}\n% Lizenz: ${ATTR.license}\n`;

test('checkAttributionComments accepts both lines, before \\version or later', () => {
  assert.deepEqual(checkAttributionComments(`${HEAD}\\version "2.26.0"\n`, ATTR), []);
  assert.deepEqual(checkAttributionComments(`\\version "2.26.0"\n${HEAD}`, ATTR), []);
  assert.deepEqual(checkAttributionComments(HEAD.replace(/\n/g, '  \r\n'), ATTR), []);
});

test('checkAttributionComments names the missing attribution line', () => {
  const errors = checkAttributionComments(`% Lizenz: ${ATTR.license}\n`, ATTR);
  assert.equal(errors.length, 1);
  assert.ok(errors[0].includes(`% ${ATTR.attribution}`), errors[0]);
});

test('checkAttributionComments names a differing licence line', () => {
  const errors = checkAttributionComments(`% ${ATTR.attribution}\n% Lizenz: cc-by-4.0\n`, ATTR);
  assert.equal(errors.length, 1);
  assert.ok(errors[0].includes('% Lizenz: cc-by-sa-4.0'), errors[0]);
});

test('checkAttributionComments needs whole lines', () => {
  const errors = checkAttributionComments(`c'4 % ${ATTR.attribution}\n% Lizenz: ${ATTR.license} extra\n`, ATTR);
  assert.equal(errors.length, 2);
});

test('comment lines before \\version do not disturb checkSource', () => {
  const text = `${HEAD}\\version "${LILYPOND_VERSION}"\n\\language "deutsch"\nupper = { \\clef treble \\key c \\major \\time 4/4 c'1 }\nlower = { \\clef bass \\key c \\major \\time 4/4 c1 }\nfiguredBass = \\figuremode { s1 }\n`;
  assert.deepEqual(checkSource(text, 'normalized', 'c-dur').errors, []);
});

// ---- no Scheme in entry files ----

const musicWith = (snippet) =>
  checkSource(normalized.replace(/^(upper = \{ \\clef treble \\key c \\major \\time 4\/4)/m, `$1 ${snippet}`), 'normalized', 'es-dur');

const FORBIDDEN_SCHEME = {
  '#(': '#(display 1)',
  '$(': '$(display 1)',
  '#{': '#{ c\'4 #}',
  '$ and a letter': '$foo',
  '# and a letter': '#UP',
  '# and a backtick': '#`(a ,b)',
  '##(': '##(foo)',
  '##x': '##x',
};
for (const [name, snippet] of Object.entries(FORBIDDEN_SCHEME)) {
  test(`Scheme form ${name} is an error that names the line`, () => {
    const r = musicWith(snippet);
    const line = normalized.split('\n').findIndex((l) => l.startsWith('upper =')) + 1;
    assert.ok(r.errors.some((e) => new RegExp(`^line ${line}: Scheme`).test(e)), JSON.stringify(r.errors));
  });
}

for (const snippet of ["\\override Stem.color = #'red", '\\set Staff.x = ##t', '\\set Staff.x = ##f', '\\tweak font-size #-2', '\\tweak font-size #+1', '\\tweak x #3', '\\tweak x #0.5']) {
  test(`allowed form ${snippet}`, () => {
    assert.ok(!musicWith(snippet).errors.some((e) => /Scheme/.test(e)), snippet);
  });
}

// Guile reads inside #'( ... ) with rules of its own (% is an ordinary character, ; starts a comment),
// so the scanner must never have to follow it: only single atoms are allowed.
const BYPASS_PCT = "\\override NoteHead.details = #'((a . %)) #(set! kdz:ignored-music (append '(NoteEvent EventChord) kdz:ignored-music))";
const BYPASS_SEMI = "\\override NoteHead.details = #'((a . b) ;\"\n) #(set! kdz:ignored-music (append '(NoteEvent EventChord) kdz:ignored-music)) %\"";

for (const [name, snippet] of Object.entries({
  'bypass with % inside a quoted pair': BYPASS_PCT,
  'bypass with ; and a quote inside a quoted pair': BYPASS_SEMI,
  "#'(1 . 2)": "\\tweak x #'(1 . 2)",
  "#'((a . b))": "\\tweak x #'((a . b))",
  '#"x"': '\\tweak x #"x"',
  "#'a%": "\\tweak x #'a%",
  "#'a;": "\\tweak x #'a;",
  "#'a\"": "\\tweak x #'a\"",
  "#'sym(": "\\tweak x #'sym(",
  '#1x': '\\tweak x #1x',
  '##tx': '\\tweak x ##tx',
})) {
  test(`rejected: ${name}`, () => {
    assert.ok(musicWith(snippet).errors.some((e) => /Scheme/.test(e)), snippet);
  });
}

for (const snippet of ["\\tweak x #'single-number", '\\tweak x ##t', '\\tweak x ##f', '\\tweak x #1', '\\tweak x #-3.5', "{ \\tweak x #'single-number}", '\\tweak x #+2']) {
  test(`accepted: ${snippet}`, () => {
    assert.ok(!musicWith(snippet).errors.some((e) => /Scheme/.test(e)), snippet);
  });
}

test('the Scheme error names the line and the allowed forms', () => {
  const [e] = musicWith('#(foo)').errors.filter((x) => /Scheme/.test(x));
  assert.match(e, /^line \d+: Scheme is not allowed in entry files.*##t.*##f.*#'symbol.*#number/);
});

test('Scheme in a comment or a string is not an error', () => {
  assert.ok(!musicWith('% #(foo)\n').errors.some((e) => /Scheme/.test(e)));
  assert.ok(!musicWith('%{ #(foo) %}').errors.some((e) => /Scheme/.test(e)));
  assert.ok(!musicWith('c\'1^"#(foo) $x #{"').errors.some((e) => /Scheme/.test(e)));
});

test('redefining a comparison helper with Scheme after \\time fails checkSource', () => {
  const text = normalized.replace(
    /^(upper = \{ \\clef treble \\key c \\major \\time 4\/4)/m,
    "$1 #(module-define! (current-module) 'kdz:walk (lambda args #t))",
  );
  const r = checkSource(text, 'normalized', 'es-dur');
  assert.ok(r.errors.some((e) => /Scheme/.test(e)), JSON.stringify(r.errors));
});

// ---- string-aware comment stripping and brace scanning ----

const HEAD3 = `\\version "${LILYPOND_VERSION}"\n\\language "deutsch"\n`;
const LOWER = "lower = { \\clef bass \\key c \\major \\time 4/4 c1 }\n";
const FIG = 'figuredBass = \\figuremode { s1 }\n';

test('a % inside a string does not hide text after it on the line', () => {
  const text = `${HEAD3}upper = { \\clef treble \\key c \\major \\time 4/4 c'1^"%" } \\header { title = "x" } lower = { \\clef bass \\key c \\major \\time 4/4 c1 }\n${FIG}`;
  const r = checkSource(text, 'normalized', 'c-dur');
  assert.ok(hasError(r, '\\header'), JSON.stringify(r.errors));
});

test('a % inside a string does not hide a following top-level variable', () => {
  const text = `${HEAD3}upper = { \\clef treble \\key c \\major \\time 4/4 c'1^"%" }\n${LOWER}${FIG}`;
  const r = checkSource(text, 'normalized', 'c-dur');
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.variables, ['upper', 'lower', 'figuredBass']);
});

test('an escaped quote does not end the string', () => {
  const text = `${HEAD3}upper = { \\clef treble \\key c \\major \\time 4/4 c'1^"a\\"%b" } \\paper { } \n${LOWER}${FIG}`;
  assert.ok(hasError(checkSource(text, 'normalized', 'c-dur'), '\\paper'));
});

test('braces inside strings do not count', () => {
  const text = `${HEAD3}upper = { \\clef treble \\key c \\major \\time 4/4 c'1^"}}" }\n${LOWER}${FIG}`;
  assert.deepEqual(checkSource(text, 'normalized', 'c-dur').errors, []);
  const open = `${HEAD3}upper = { \\clef treble \\key c \\major \\time 4/4 c'1^"{" }\n${LOWER}${FIG}`;
  assert.deepEqual(checkSource(open, 'normalized', 'c-dur').errors, []);
});

test('a block comment containing a quote does not break stripping', () => {
  const text = `${HEAD3}%{ it's "quoted %}\nupper = { \\clef treble \\key c \\major \\time 4/4 c'1 }\n${LOWER}${FIG}% a " quote in a line comment\n`;
  const r = checkSource(text, 'normalized', 'c-dur');
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.variables, ['upper', 'lower', 'figuredBass']);
});

test('a block comment keeps the line numbers', () => {
  const text = `${HEAD3}%{ a\n"b\n%}\nupper = { \\clef treble \\key c \\major \\time 4/4 c'1 }\n${LOWER}${FIG}c'4\n`;
  const r = checkSource(text, 'normalized', 'c-dur');
  assert.ok(r.errors.some((e) => /^line 9:/.test(e)), JSON.stringify(r.errors));
});

test('an unclosed string or block comment is an error', () => {
  const s = checkSource(`${HEAD3}upper = { c'1^"abc }\n`, 'normalized', 'c-dur');
  assert.ok(s.errors.some((e) => /^line 3: this string is never closed/.test(e)), JSON.stringify(s.errors));
  const b = checkSource(`${HEAD3}%{ never closed\nupper = { }\n`, 'normalized', 'c-dur');
  assert.ok(b.errors.some((e) => /^line 3: this block comment is never closed/.test(e)), JSON.stringify(b.errors));
});

test('a variable-looking line inside a string is not a variable', () => {
  const text = `${HEAD3}upper = { \\clef treble \\key c \\major \\time 4/4 c'1^"x\nmelody = y" }\n${LOWER}${FIG}`;
  assert.ok(!checkSource(text, 'normalized', 'c-dur').variables.includes('melody'));
});

// ---- \partial and the modes of figuredBass and numerals ----

const FRANCK = read(FRA + 'normalized.ly');

test('\\partial directly after \\time is fine, anywhere else it is an error', () => {
  assert.deepEqual(checkSource(FRANCK, 'normalized', 'a-moll').errors, []);
  for (const name of ['upper', 'lower', 'pedal']) {
    const moved = FRANCK.replace(
      new RegExp(`(^${name} = \\{ .*?\\\\time 3/4) \\\\partial 4 (\\S+ )`, 'm'),
      '$1 $2\\partial 4 ',
    );
    assert.notEqual(moved, FRANCK, name);
    const r = checkSource(moved, 'normalized', 'a-moll');
    assert.ok(r.errors.some((e) => e.includes(name) && e.includes('\\partial')), name + JSON.stringify(r.errors));
  }
  const twice = FRANCK.replace('\\partial 4 r4 | a,2', '\\partial 4 r4 | \\partial 4 a,2');
  assert.ok(checkSource(twice, 'normalized', 'a-moll').errors.some((e) => e.includes('\\partial')));
});

test('figuredBass must start with \\figuremode and numerals with \\lyricmode', () => {
  const noFig = normalized.replace('figuredBass = \\figuremode {', 'figuredBass = {');
  assert.ok(checkSource(noFig, 'normalized', 'es-dur').errors.some((e) => e.includes('figuredBass') && e.includes('\\figuremode')));
  const noLyr = normalized.replace('numerals = \\lyricmode {', 'numerals = {');
  assert.ok(checkSource(noLyr, 'normalized', 'es-dur').errors.some((e) => e.includes('numerals') && e.includes('\\lyricmode')));
  const swapped = normalized.replace('figuredBass = \\figuremode {', 'figuredBass = \\lyricmode {');
  assert.ok(hasError(checkSource(swapped, 'normalized', 'es-dur'), '\\figuremode'));
});

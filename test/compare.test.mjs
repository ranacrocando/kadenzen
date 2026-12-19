import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, cpSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadEntries } from '../scripts/lib/entries.mjs';
import { disposeEngine } from '../scripts/lib/engine.mjs';
import { parseDump, checkBars, compareNotes, checkEntryMusic, checkEntryTexts, dumpSource, runCheck } from '../scripts/lib/compare.mjs';

after(() => disposeEngine());

const root = (name) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

// --- parseDump ---

test('parseDump reads lengths, times, partials and the tree', () => {
  const log = [
    'noise line',
    'KDZ|upper|length|3/2',
    'KDZ|upper|time|3|4',
    'KDZ|upper|partial|1/4',
    'KDZ|upper|open|SequentialMusic|',
    'KDZ|upper|open|NoteEvent|pitch=2:0:1 dur=2:0:1/1',
    'KDZ|upper|close',
    'KDZ|upper|open|RestEvent|dur=2:1:1/1',
    'KDZ|upper|close',
    'KDZ|upper|open|NoteEvent|pitch=6:-1/2:0 dur=3:0:2/3',
    'KDZ|upper|close',
    'KDZ|upper|close',
  ].join('\n');
  const d = parseDump(log);
  assert.deepEqual(Object.keys(d), ['upper']);
  assert.equal(d.upper.length, '3/2');
  assert.deepEqual(d.upper.times, ['3/4']);
  assert.deepEqual(d.upper.partials, ['1/4']);
  assert.equal(d.upper.balanced, true);
  const root = d.upper.tree;
  assert.equal(root.name, 'SequentialMusic');
  assert.equal(root.children.length, 3);
  assert.deepEqual(root.children[0].attrs, {
    pitch: { step: 2, alteration: '0', octave: 1 },
    other: { dur: '2:0:1/1' },
  });
  assert.deepEqual(root.children[1].attrs, { other: { dur: '2:1:1/1' } });
  assert.equal(root.children[2].attrs.pitch.alteration, '-1/2');
  assert.equal(root.children[2].attrs.other.dur, '3:0:2/3');
});

test('parseDump nests children and reports an unbalanced tree', () => {
  const log = [
    'KDZ|upper|length|1/2',
    'KDZ|upper|open|EventChord|',
    'KDZ|upper|open|NoteEvent|pitch=4:0:1 dur=1:0:1/1',
    'KDZ|upper|close',
    'KDZ|upper|open|NoteEvent|pitch=0:0:1 dur=1:0:1/1',
    'KDZ|upper|close',
  ].join('\n');
  const d = parseDump(log).upper;
  assert.equal(d.tree.children.length, 2);
  assert.equal(d.balanced, false);
});

// --- checkBars ---

const dumpOf = (over = {}) => {
  const v = (extra = {}) => ({ length: '2/1', times: ['4/4'], partials: [], events: [], ...extra });
  return {
    upper: v(over.upper),
    lower: v(over.lower),
    figuredBass: { length: over.fbLength ?? '2/1', times: [], partials: [], events: [] },
  };
};

test('checkBars accepts matching count', () => {
  assert.deepEqual(checkBars(dumpOf(), { from: 5, to: 6 }), []);
});

test('checkBars accepts upbeat', () => {
  const d = dumpOf({ upper: { partials: ['1/4'] }, lower: { partials: ['1/4'] } });
  for (const v of Object.values(d)) v.length = '9/4';
  assert.deepEqual(checkBars(d, { from: 5, to: 6, upbeat: true }), []);
});

test('checkBars reports differing lengths', () => {
  const errs = checkBars(dumpOf({ fbLength: '7/4' }), { from: 5, to: 6 });
  assert.ok(errs.some((e) => e.includes('length')), JSON.stringify(errs));
});

test('checkBars reports a non-integer number of bars', () => {
  const d = dumpOf();
  for (const v of Object.values(d)) v.length = '7/4';
  const errs = checkBars(d, { from: 5, to: 6 });
  assert.ok(errs.some((e) => e.includes('bars')), JSON.stringify(errs));
});

test('checkBars reports a wrong bar count', () => {
  const errs = checkBars(dumpOf(), { from: 5, to: 7 });
  assert.ok(errs.some((e) => e.includes('bar count')), JSON.stringify(errs));
});

test('checkBars reports differing time signatures', () => {
  const errs = checkBars(dumpOf({ lower: { times: ['3/4'] } }), { from: 5, to: 6 });
  assert.ok(errs.some((e) => e.includes('time')), JSON.stringify(errs));
});

test('checkBars reports upbeat declared but missing, and undeclared but present', () => {
  let errs = checkBars(dumpOf(), { from: 5, to: 6, upbeat: true });
  assert.ok(errs.some((e) => e.includes('upbeat')), JSON.stringify(errs));
  const d = dumpOf({ upper: { partials: ['1/4'] }, lower: { partials: ['1/4'] } });
  errs = checkBars(d, { from: 5, to: 6 });
  assert.ok(errs.some((e) => e.includes('upbeat')), JSON.stringify(errs));
});

// --- compareNotes ---

const node = (name, attrs = {}, children = []) => ({ name, attrs: { other: {}, ...attrs }, children });
const dur = (log = 2, dots = 0, scale = '1/1') => ({ dur: `${log}:${dots}:${scale}` });
const note = (step, octave, alteration = '0', log = 2) =>
  node('NoteEvent', { pitch: { step, alteration, octave }, other: dur(log) });
const rest = (log = 2) => node('RestEvent', { other: dur(log) });
const chord = (...notes) => node('EventChord', {}, notes);
const mk = (...events) => ({ length: '1/1', times: [], partials: [], tree: node('SequentialMusic', {}, events) });

test('compareNotes accepts equal music', () => {
  const d = { upper: mk(note(0, 1), rest()), lower: mk(note(3, 0)) };
  assert.deepEqual(compareNotes(d, structuredClone(d)), []);
});

test('compareNotes names variable and 1-based event index of a mismatch', () => {
  const n = { upper: mk(note(0, 1), note(1, 1), note(2, 1)) };
  const o = { upper: mk(note(0, 1), note(1, 1), note(3, 1)) };
  const errs = compareNotes(n, o);
  assert.equal(errs.length, 1);
  assert.equal(errs[0], "upper, event 3: expected f' quarter, found e' quarter");
});

test('compareNotes reports a different spelling', () => {
  const n = { upper: mk(note(6, 0)) };
  const o = { upper: mk(note(0, 0, '-1/2')) };
  const errs = compareNotes(n, o);
  assert.equal(errs.length, 1);
  assert.match(errs[0], /^upper, event 1: expected ces quarter, found h quarter/);
});

test('compareNotes accepts a consistent octave shift across variables', () => {
  const n = { upper: mk(note(0, 0), note(1, 0)), lower: mk(note(2, -1)) };
  const o = { upper: mk(note(0, 1), note(1, 1)), lower: mk(note(2, 0)) };
  assert.deepEqual(compareNotes(n, o), []);
});

test('compareNotes rejects an inconsistent octave shift', () => {
  const n = { upper: mk(note(0, 0), note(1, 1)) };
  const o = { upper: mk(note(0, 1), note(1, 1)) };
  const errs = compareNotes(n, o);
  assert.equal(errs.length, 1);
  assert.match(errs[0], /^upper, event 2: .*octave differs/);
  const n2 = { upper: mk(note(0, 0)), lower: mk(note(2, -1)) };
  const o2 = { upper: mk(note(0, 1)), lower: mk(note(2, -1)) };
  const errs2 = compareNotes(n2, o2);
  assert.equal(errs2.length, 1);
  assert.match(errs2[0], /^lower, event 1: .*octave differs/);
});

test('compareNotes reports differing variable sets', () => {
  const a = { upper: mk(note(0, 1)), lower: mk(note(0, 0)) };
  const errs = compareNotes(a, { upper: a.upper });
  assert.deepEqual(errs, ['variables differ: normalized has upper, lower, original has upper']);
});

test('compareNotes reports differing element counts', () => {
  const errs = compareNotes({ upper: mk(note(0, 1)) }, { upper: mk(note(0, 1), note(1, 1)) });
  assert.equal(errs.length, 1);
  assert.match(errs[0], /^upper, event \d+: expected SequentialMusic with 2 elements, found 1$/);
});

test('compareNotes reports differing kinds of node', () => {
  const errs = compareNotes({ upper: mk(note(0, 1), rest()) }, { upper: mk(note(0, 1), note(1, 1)) });
  assert.equal(errs.length, 1);
  assert.equal(errs[0], "upper, event 2: expected d' quarter, found rest quarter");
});

test('compareNotes ignores the order in which chord notes are written', () => {
  const n = { upper: mk(chord(note(0, 1), note(2, 1))) };
  const o = { upper: mk(chord(note(2, 1), note(0, 1))) };
  assert.deepEqual(compareNotes(n, o), []);
});

test('compareNotes notices a tuplet scale', () => {
  const n = { upper: mk(node('NoteEvent', { pitch: { step: 0, alteration: '0', octave: 1 }, other: dur(3, 0, '2/3') })) };
  const o = { upper: mk(note(0, 1, '0', 3)) };
  assert.equal(compareNotes(n, o).length, 1);
});

// --- integration through LilyPond ---

async function check(name, index = 0) {
  const entry = loadEntries(root(name))[index];
  assert.deepEqual(entry.errors, []);
  return { entry, errors: await checkEntryMusic(root(name), entry) };
}

test('valid fixtures have no errors', async () => {
  for (const i of [0, 1]) {
    const { errors } = await check('valid', i);
    assert.deepEqual(errors, []);
  }
});

test('valid-octave has no errors', async () => {
  assert.deepEqual((await check('valid-octave')).errors, []);
});

test('invalid/wrong-note names variable and event index', async () => {
  const { entry, errors } = await check('invalid/wrong-note');
  assert.ok(errors.some((e) => /upper, event \d+/.test(e)), JSON.stringify(errors));
  for (const e of errors) assert.ok(e.startsWith(entry.dir), e);
});

test('invalid/wrong-note-simplified has no errors', async () => {
  assert.deepEqual((await check('invalid/wrong-note-simplified')).errors, []);
});

test('invalid/wrong-spelling names variable and event index', async () => {
  const { errors } = await check('invalid/wrong-spelling');
  assert.ok(errors.some((e) => /upper, event \d+/.test(e)), JSON.stringify(errors));
});

test('invalid/octave-shift-one-note says the octave differs', async () => {
  const { errors } = await check('invalid/octave-shift-one-note');
  assert.ok(errors.some((e) => /octave differs/.test(e)), JSON.stringify(errors));
});

test('invalid/incomplete-bar mentions bars', async () => {
  const { errors } = await check('invalid/incomplete-bar');
  assert.ok(errors.some((e) => e.includes('bars')), JSON.stringify(errors));
});

test('invalid/bar-count mentions the bar count', async () => {
  const { errors } = await check('invalid/bar-count');
  assert.ok(errors.some((e) => e.includes('bar count')), JSON.stringify(errors));
});

test('invalid/upbeat-undeclared mentions the upbeat', async () => {
  const { errors } = await check('invalid/upbeat-undeclared');
  assert.ok(errors.some((e) => e.includes('upbeat')), JSON.stringify(errors));
});

test('invalid/upbeat-missing mentions the upbeat', async () => {
  const { errors } = await check('invalid/upbeat-missing');
  assert.ok(errors.some((e) => e.includes('upbeat')), JSON.stringify(errors));
});

test('invalid/barcheck contains the bar-check warning', async () => {
  const { errors } = await check('invalid/barcheck');
  assert.ok(errors.some((e) => /bar check/i.test(e)), JSON.stringify(errors));
});

test('invalid/syntax has an error with a line number', async () => {
  const { errors } = await check('invalid/syntax');
  assert.ok(errors.some((e) => /line \d+/.test(e)), JSON.stringify(errors));
});


// --- inline pairs through LilyPond ---

/** Runs the entry check on two inline versions of one entry in C major 4/4.
 *  A side is either the music of `upper` as a string or an object {upper, lower, pedal}. */
async function checkPair(normalized, original, bars = 1, options = {}) {
  const build = (side, isNormalized) => {
    const v = typeof side === 'string' ? { upper: side } : side;
    const staff = (clef, music) => `{ \\clef ${clef} \\key c \\major \\time 4/4 ${music} }`;
    const lines = ['\\version "2.26.0"', '\\language "deutsch"'];
    lines.push(`upper = ${staff('treble', v.upper)}`);
    lines.push(`lower = ${staff('bass', v.lower ?? `R1*${bars}`)}`);
    if (v.pedal !== undefined) lines.push(`pedal = ${staff('bass', v.pedal)}`);
    if (isNormalized) lines.push(`figuredBass = \\figuremode { s1*${bars} }`);
    return lines.join('\n') + '\n';
  };
  const entry = { dir: 'inline', meta: { original_key: 'c-dur', bars: { from: 1, to: bars } } };
  return checkEntryTexts(entry, { normalized: build(normalized, true), original: build(original, false) }, options);
}

test('bar checks are not music: with and without them the pair is equal', async () => {
  const errors = await checkPair("c'2 d'2 | e'1 |", "c'2 d'2 e'1", 2);
  assert.deepEqual(errors, []);
  assert.deepEqual(await checkPair("c'2 d'2 e'1", "c'2 d'2 | e'1 |", 2), []);
});

const DIFFERENT = [
  ['chord split differently', "<e' g'>2 c''2", "e'2 <g' c''>2", 1],
  ['skip moved', "c'4 s4 d'2", "c'4 d'2 s4", 1],
  ['multi-measure rest moved', "R1 c'1", "c'1 R1", 2],
  [
    'tuplet moved',
    "\\tuplet 3/2 { c'8 d' e' } f'8 g' a' r8 r4",
    "c'8 d' e' \\tuplet 3/2 { f'8 g' a' } r8 r4",
    1,
  ],
  [
    'repeat counts differ',
    "\\repeat unfold 2 { c'2 } \\repeat unfold 4 { e'4 }",
    "\\repeat unfold 3 { c'2 } \\repeat unfold 2 { e'4 }",
    2,
  ],
  ['grace note becomes normal note', "\\grace c'8 d'4 r4 r2", "c'8 d'4 r8 r2", 1],
  [
    'voices moved',
    "<< { c''2 d'' } \\\\ { e'2 f' } >> g'1",
    "c''2 d'' << { e'2 f' } \\\\ g'1 >>",
    2,
  ],
  ['chord repetition moved', "<c' e'>4 q <d' f'>4 r4", "<c' e'>4 <d' f'>4 q r4", 1],
  ['tie removed', "c'2~ c'2", "c'2 c'2", 1],
];

for (const [label, a, b, bars] of DIFFERENT) {
  test(`inline pair is reported as different: ${label}`, async () => {
    const errors = await checkPair(a, b, bars);
    assert.ok(errors.some((e) => /(upper|lower|pedal), event \d+/.test(e)), JSON.stringify(errors));
  });
}

test('inline pair: chord note order does not matter', async () => {
  assert.deepEqual(await checkPair("<c' e' g'>1", "<g' e' c'>1"), []);
});

test('inline pair: ignored markings do not matter', async () => {
  assert.deepEqual(
    await checkPair("c'4\\prall d'4-. e'4( f'4)", "c'4 d'4 e'4 f'4"),
    [],
  );
});

test('inline pair: a wrong note in lower is reported for lower', async () => {
  const errors = await checkPair({ upper: "c'1", lower: 'c1' }, { upper: "c'1", lower: 'd1' });
  assert.ok(errors.some((e) => /lower, event \d+/.test(e)), JSON.stringify(errors));
});

test('inline pair: a wrong note in pedal is reported for pedal', async () => {
  const errors = await checkPair(
    { upper: "c'1", lower: 'c1', pedal: 'c,1' },
    { upper: "c'1", lower: 'c1', pedal: 'd,1' },
  );
  assert.ok(errors.some((e) => /pedal, event \d+/.test(e)), JSON.stringify(errors));
});

test('inline pair: a markings-only difference in a different variable is still equal', async () => {
  assert.deepEqual(await checkPair("c'1", "c'1\\f"), []);
});

// --- never pass without having checked; unlocated log lines ---

const fakeRun = (log) => async () => ({ pdf: undefined, errors: [], warnings: [], log });

test('an incomplete dump is an error that names file and variable', async () => {
  const errors = await checkPair("c'1", "c'1", 1, { run: fakeRun('Parsing...\nSuccess: compilation successfully completed') });
  assert.ok(errors.some((e) => /inline\/normalized\.ly: .*variable upper.*incomplete/.test(e)), JSON.stringify(errors));
  assert.ok(errors.some((e) => /inline\/original\.ly: .*variable lower.*incomplete/.test(e)), JSON.stringify(errors));
  assert.ok(errors.every((e) => /incomplete/.test(e)), JSON.stringify(errors));
});

test('a missing entry.meta is an error, not a pass', async () => {
  const errors = await checkEntryTexts({ dir: 'inline' }, { normalized: '', original: '' });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^inline: .*metadata/);
  const viaFiles = await checkEntryMusic(root('valid'), { dir: 'inline' });
  assert.equal(viaFiles.length, 1);
});

test('log lines without a file position are reported as errors of the entry', async () => {
  const log = ['warning: something odd', 'programming error: broken', 'error: boom', 'fatal error: failed files: "x"'].join('\n');
  const errors = await checkPair("c'1", "c'1", 1, { run: fakeRun(log) });
  for (const word of ['warning: something odd', 'programming error: broken', 'error: boom']) {
    assert.ok(errors.some((e) => e.startsWith('inline/normalized.ly: ') && e.includes(word)), word + JSON.stringify(errors));
  }
  assert.ok(!errors.some((e) => e.includes('failed files')), JSON.stringify(errors));
});

test('breve and longa have names, bar-count messages use reduced fractions', () => {
  const errs = compareNotes(
    { upper: mk(note(0, 1, '0', -1)) },
    { upper: mk(note(1, 1, '0', -1)) },
  );
  assert.match(errs[0], /expected d' breve, found c' breve/);
  const d = dumpOf();
  for (const v of Object.values(d)) v.length = '6/4';
  const bars = checkBars(d, { from: 5, to: 6 });
  assert.ok(bars.some((e) => e.includes('(3/2 whole notes in 4/4 time)')), JSON.stringify(bars));
});

test('valid-minor (original in E minor) has no errors', async () => {
  assert.deepEqual((await check('valid-minor')).errors, []);
});

test('valid-minor with one wrong note in the transposed original is an error', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kdz-'));
  try {
    cpSync(root('valid-minor'), dir, { recursive: true });
    const f = join(dir, 'entries/romantik/franck/beispiel-orgel-t12/original.ly');
    writeFileSync(f, readFileSync(f, 'utf8').replace('<e g>2. |', '<e a>2. |'));
    const entry = loadEntries(dir)[0];
    const errors = await checkEntryMusic(dir, entry);
    assert.ok(errors.some((e) => /lower, event \d+/.test(e)), JSON.stringify(errors));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- Scheme in entry files cannot switch the comparison off ----

const MOZART = 'entries/klassik/mozart/beispiel-klavier-t5';
const PAYLOAD = "\\override NoteHead.details = #'((a . %)) #(set! kdz:ignored-music (append '(NoteEvent EventChord) kdz:ignored-music))";
const withPayload = (text) => text.replace(/^(upper = \{ \\clef treble \\key [a-z]+ \\major \\time 4\/4)/m, `$1 ${PAYLOAD}`);
const WRONG_BASS = (text) => text.replace('g,2 g,2', 'a,2 g,2');

test('bypass 1 in both files and a wrong bass note fails checkEntryMusic', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kdz-'));
  try {
    cpSync(root('valid'), dir, { recursive: true });
    for (const kind of ['normalized', 'original']) {
      const f = join(dir, MOZART, `${kind}.ly`);
      let text = readFileSync(f, 'utf8');
      const before = text;
      text = text.replace(/^(upper = \{ \\clef treble \\key [a-z]+ \\major \\time 4\/4)/m, `$1 ${PAYLOAD}`);
      assert.notEqual(text, before);
      if (kind === 'normalized') {
        const wrong = WRONG_BASS(text);
        assert.notEqual(wrong, text);
        text = wrong;
      }
      writeFileSync(f, text);
    }
    const errors = await checkEntryMusic(dir, loadEntries(dir).find((e) => e.dir.includes('mozart')));
    assert.ok(errors.some((e) => /Scheme/.test(e)), JSON.stringify(errors));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the check file includes the entry file before dump.ily', () => {
  const src = dumpSource('normalized', 'entry.ly', ['upper', 'lower'], 'c-dur');
  const lines = src.split('\n');
  assert.equal(lines[0], '\\version "2.26.0"');
  const entryAt = lines.indexOf('\\include "entry.ly"');
  const dumpAt = lines.indexOf('\\include "dump.ily"');
  assert.ok(entryAt > 0 && dumpAt > entryAt, src);
  assert.ok(lines.findIndex((l) => l.startsWith('#(kdz:dump')) > dumpAt, src);
});

test('the payload of bypass 1 does not hide a wrong note, even without the scanner', async () => {
  const dir = root('valid');
  const entry = loadEntries(dir).find((e) => e.dir.includes('mozart'));
  const base = readFileSync(join(dir, entry.dir, 'normalized.ly'), 'utf8');
  const orig = readFileSync(join(dir, entry.dir, 'original.ly'), 'utf8');
  const run = (await import('../scripts/lib/engine.mjs')).runLily;
  const dumps = {};
  for (const [kind, text] of [['normalized', WRONG_BASS(withPayload(base))], ['original', withPayload(orig)]]) {
    assert.ok(text.includes('kdz:ignored-music'), kind);
    const vars = kind === 'normalized' ? ['upper', 'lower', 'figuredBass', 'numerals'] : ['upper', 'lower'];
    dumps[kind] = (await runCheck(entry, kind, text, vars, run)).dump;
  }
  const errors = compareNotes(dumps.normalized, dumps.original);
  assert.ok(errors.some((e) => /lower, event/.test(e)), JSON.stringify(errors));
});

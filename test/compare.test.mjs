import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadEntries } from '../scripts/lib/entries.mjs';
import { disposeEngine } from '../scripts/lib/engine.mjs';
import { parseDump, checkBars, compareNotes, checkEntryMusic } from '../scripts/lib/compare.mjs';

after(() => disposeEngine());

const root = (name) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

// --- parseDump ---

test('parseDump reads lengths, times, partials, notes and rests', () => {
  const log = [
    'noise line',
    'KDZ|upper|length|3/2',
    'KDZ|upper|time|3|4',
    'KDZ|upper|partial|1/4',
    'KDZ|upper|note|2|0|1|2|0',
    'KDZ|upper|rest|2|1',
    'KDZ|upper|note|6|-1/2|0|3|0',
  ].join('\n');
  const d = parseDump(log);
  assert.deepEqual(Object.keys(d), ['upper']);
  assert.equal(d.upper.length, '3/2');
  assert.deepEqual(d.upper.times, ['3/4']);
  assert.deepEqual(d.upper.partials, ['1/4']);
  assert.equal(d.upper.events.length, 3);
  assert.deepEqual(d.upper.events[0], { kind: 'note', step: 2, alteration: '0', octave: 1, log: 2, dots: 0 });
  assert.deepEqual(d.upper.events[1], { kind: 'rest', log: 2, dots: 1 });
  assert.equal(d.upper.events[2].alteration, '-1/2');
});

test('parseDump sorts chord notes ascending', () => {
  const log = [
    'KDZ|upper|length|1/2',
    'KDZ|upper|chord|3',
    'KDZ|upper|note|4|0|1|1|0',
    'KDZ|upper|note|0|0|1|1|0',
    'KDZ|upper|note|2|0|0|1|0',
    'KDZ|upper|note|1|0|1|1|0',
  ].join('\n');
  const { events } = parseDump(log).upper;
  assert.deepEqual(events.map((e) => [e.octave, e.step]), [[0, 2], [1, 0], [1, 4], [1, 1]]);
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

const note = (step, octave, alteration = '0', log = 2, dots = 0) => ({ kind: 'note', step, alteration, octave, log, dots });
const rest = (log = 2) => ({ kind: 'rest', log, dots: 0 });
const mk = (events) => ({ length: '1/1', times: [], partials: [], events });

test('compareNotes accepts equal music', () => {
  const d = { upper: mk([note(0, 1), rest()]), lower: mk([note(3, 0)]) };
  assert.deepEqual(compareNotes(d, structuredClone(d)), []);
});

test('compareNotes names variable and 1-based event index of a mismatch', () => {
  const n = { upper: mk([note(0, 1), note(1, 1), note(2, 1)]) };
  const o = { upper: mk([note(0, 1), note(1, 1), note(3, 1)]) };
  const errs = compareNotes(n, o);
  assert.equal(errs.length, 1);
  assert.ok(errs[0].includes('upper') && errs[0].includes('event 3'), errs[0]);
});

test('compareNotes reports a different spelling', () => {
  const n = { upper: mk([note(6, 0)]) };
  const o = { upper: mk([note(0, 0, '-1/2')]) };
  assert.equal(compareNotes(n, o).length, 1);
});

test('compareNotes accepts a consistent octave shift across variables', () => {
  const n = { upper: mk([note(0, 0), note(1, 0)]), lower: mk([note(2, -1)]) };
  const o = { upper: mk([note(0, 1), note(1, 1)]), lower: mk([note(2, 0)]) };
  assert.deepEqual(compareNotes(n, o), []);
});

test('compareNotes rejects an inconsistent octave shift', () => {
  const n = { upper: mk([note(0, 0), note(1, 1)]) };
  const o = { upper: mk([note(0, 1), note(1, 1)]) };
  assert.ok(compareNotes(n, o).length > 0);
  const n2 = { upper: mk([note(0, 0)]), lower: mk([note(2, -1)]) };
  const o2 = { upper: mk([note(0, 1)]), lower: mk([note(2, -1)]) };
  assert.ok(compareNotes(n2, o2).length > 0);
});

test('compareNotes reports differing variable sets and event counts', () => {
  const a = { upper: mk([note(0, 1)]), lower: mk([note(0, 0)]) };
  assert.ok(compareNotes(a, { upper: a.upper }).length > 0);
  const errs = compareNotes({ upper: mk([note(0, 1)]) }, { upper: mk([note(0, 1), note(1, 1)]) });
  assert.ok(errs.some((e) => e.includes('upper')), JSON.stringify(errs));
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
  assert.ok(errors.some((e) => /upper/.test(e) && /event \d+/.test(e)), JSON.stringify(errors));
  for (const e of errors) assert.ok(e.startsWith(entry.dir), e);
});

test('invalid/wrong-note-simplified has no errors', async () => {
  assert.deepEqual((await check('invalid/wrong-note-simplified')).errors, []);
});

test('invalid/wrong-spelling is an error', async () => {
  assert.ok((await check('invalid/wrong-spelling')).errors.length > 0);
});

test('invalid/octave-shift-one-note is an error', async () => {
  assert.ok((await check('invalid/octave-shift-one-note')).errors.length > 0);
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

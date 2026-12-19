import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEntries } from '../scripts/lib/entries.mjs';

const root = (name) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

test('valid root', () => {
  const entries = loadEntries(root('valid'));
  assert.equal(entries.length, 2);
  assert.deepEqual(entries.map((e) => e.errors), [[], []]);
  assert.deepEqual(entries.map((e) => e.dir), [
    'entries/klassik/mozart/beispiel-klavier-t5',
    'entries/romantik/franck/beispiel-orgel-t12',
  ]);
  assert.equal(entries[0].epoch, 'klassik');
  assert.equal(entries[0].composerSlug, 'mozart');
  assert.equal(entries[0].slug, 'beispiel-klavier-t5');
  assert.equal(entries[0].meta.composer, 'Wolfgang Amadeus Mozart');
});

const cases = {
  'missing-field': ['analysis'],
  'unknown-key': ['tempo'],
  'bad-epoch-value': ['epoch'],
  'epoch-folder-mismatch': ['epoch', 'folder'],
  'bars-too-long': ['bars'],
  'bars-reversed': ['bars'],
  'bad-folder-name': ['folder name'],
  'slug-bar-mismatch': ['-t7'],
  'extra-file': ['exactly'],
  'missing-file': ['original.ly'],
  'yaml-syntax': [],
  'licence-sharealike-mismatch': ['cc-by-sa-4.0'],
  'licence-noncommercial-dropped': ['nc'],
  'licence-no-derivatives': ['license_decision'],
  'licence-unknown': ['license_decision'],
  'licence-imslp-without-file': ['imslp_file'],
  'licence-missing': ['license'],
  'attribution-comment-missing': ['normalized.ly', 'Erfundenes Beispiel für die Tests'],
  'licence-comment-differs': ['original.ly', 'Lizenz'],
  'licence-nc-nd-not-nc': ['non-commercial'],
};

for (const [name, needles] of Object.entries(cases)) {
  test(`invalid: ${name}`, () => {
    const entries = loadEntries(root(`invalid/${name}`));
    assert.equal(entries.length, 1);
    const [e] = entries;
    assert.ok(e.errors.length > 0, 'expected errors');
    for (const err of e.errors) assert.ok(err.startsWith(e.dir), err);
    for (const n of needles) {
      assert.ok(e.errors.some((err) => err.includes(n)), `${n} not in ${JSON.stringify(e.errors)}`);
    }
  });
}

test('valid-no-derivatives passes with a license_decision', () => {
  const entries = loadEntries(root('valid-no-derivatives'));
  assert.equal(entries.length, 1);
  assert.deepEqual(entries[0].errors, []);
});

test('licence fixtures fail for their own reason only', () => {
  for (const name of ['licence-sharealike-mismatch', 'licence-noncommercial-dropped', 'licence-no-derivatives', 'licence-unknown', 'licence-nc-nd-not-nc', 'licence-imslp-without-file', 'licence-missing', 'attribution-comment-missing', 'licence-comment-differs']) {
    const [e] = loadEntries(root(`invalid/${name}`));
    assert.equal(e.errors.length, 1, `${name}: ${JSON.stringify(e.errors)}`);
  }
});

test('missing or empty entries/ returns []', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'kdz-'));
  try {
    assert.deepEqual(loadEntries(tmp), []);
    mkdirSync(join(tmp, 'entries'));
    writeFileSync(join(tmp, 'entries', '.gitkeep'), '');
    assert.deepEqual(loadEntries(tmp), []);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

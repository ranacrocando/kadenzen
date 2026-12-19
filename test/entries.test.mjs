import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, readFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEntries, checkEntriesTree } from '../scripts/lib/entries.mjs';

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

// ---- stray files, deep folders and symbolic links below entries/ ----

function withTree(fn) {
  const tmp = mkdtempSync(join(tmpdir(), 'kdz-tree-'));
  try {
    return fn(tmp);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const ENTRY = 'entries/klassik/mozart/beispiel-klavier-t5';
const copyValid = (tmp) => cpSync(root('valid'), tmp, { recursive: true });

test('checkEntriesTree: a clean tree and entries/.gitkeep are fine', () => {
  assert.deepEqual(checkEntriesTree(root('valid')), []);
  withTree((tmp) => {
    assert.deepEqual(checkEntriesTree(tmp), []); // no entries/ at all
    mkdirSync(join(tmp, 'entries'));
    writeFileSync(join(tmp, 'entries', '.gitkeep'), '');
    assert.deepEqual(checkEntriesTree(tmp), []);
  });
});

for (const rel of ['entries/notes.txt', 'entries/klassik/scan.jpg', 'entries/klassik/mozart/photo.png', 'entries/.hidden', 'entries/klassik/.gitkeep']) {
  test(`checkEntriesTree: stray file ${rel}`, () => {
    withTree((tmp) => {
      copyValid(tmp);
      writeFileSync(join(tmp, rel), 'x');
      const errors = checkEntriesTree(tmp);
      assert.equal(errors.length, 1, JSON.stringify(errors));
      assert.ok(errors[0].startsWith(rel), errors[0]);
    });
  });
}

test('checkEntriesTree: a file or folder inside an entry folder deeper than the entry', () => {
  withTree((tmp) => {
    copyValid(tmp);
    mkdirSync(join(tmp, ENTRY, 'scans'));
    writeFileSync(join(tmp, ENTRY, 'scans', 'page.png'), 'x');
    const errors = checkEntriesTree(tmp);
    assert.ok(errors.some((e) => e.startsWith(`${ENTRY}/scans`)), JSON.stringify(errors));
  });
});

test('checkEntriesTree: a directory named like an entry file is an error', () => {
  withTree((tmp) => {
    copyValid(tmp);
    rmSync(join(tmp, ENTRY, 'original.ly'));
    mkdirSync(join(tmp, ENTRY, 'original.ly'));
    assert.ok(checkEntriesTree(tmp).some((e) => e.startsWith(`${ENTRY}/original.ly`)));
    const [e] = loadEntries(tmp);
    assert.ok(e.errors.some((m) => m.includes('original.ly')), JSON.stringify(e.errors));
  });
});

function trySymlink(target, path, type) {
  try {
    symlinkSync(target, path, type);
    return true;
  } catch (err) {
    if (err.code === 'EPERM' || err.code === 'EACCES') return false;
    throw err;
  }
}

test('checkEntriesTree: a symbolic link to a file is an error', (t) => {
  withTree((tmp) => {
    copyValid(tmp);
    const link = join(tmp, ENTRY, 'entry.yaml');
    const real = join(tmp, 'real.yaml');
    writeFileSync(real, readFileSync(link));
    rmSync(link);
    if (!trySymlink(real, link, 'file')) return t.skip('cannot create symbolic links here');
    const errors = checkEntriesTree(tmp);
    assert.ok(errors.some((e) => e.startsWith(`${ENTRY}/entry.yaml`) && /symbolic link/.test(e)), JSON.stringify(errors));
    const [e] = loadEntries(tmp);
    assert.ok(e.errors.some((m) => m.includes('entry.yaml')), JSON.stringify(e.errors));
  });
});

test('checkEntriesTree: a link to a directory (junction on Windows) is an error', () => {
  withTree((tmp) => {
    copyValid(tmp);
    assert.ok(trySymlink(join(tmp, 'entries'), join(tmp, 'entries', 'klassik', 'loop'), 'junction'));
    const errors = checkEntriesTree(tmp);
    assert.ok(errors.some((e) => e.startsWith('entries/klassik/loop') && /symbolic link/.test(e)), JSON.stringify(errors));
  });
});

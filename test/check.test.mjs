import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, rm, readdir, writeFile, cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEntries } from '../scripts/lib/entries.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const script = join(root, 'scripts', 'check.mjs');
const fixtures = join(root, 'test', 'fixtures');
const TIMEOUT = 300_000;

function run(dir) {
  return new Promise((resolve) => {
    execFile(process.execPath, [script, dir], { timeout: TIMEOUT }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code : 0, stdout, stderr, lines: stdout.split(/\r?\n/).filter(Boolean) });
    });
  });
}

test('valid fixtures pass', { timeout: TIMEOUT }, async () => {
  const r = await run(join(fixtures, 'valid'));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(r.lines, ['2 entries, 0 errors']);
});

test('empty directory is success', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kdz-empty-'));
  try {
    const r = await run(dir);
    assert.equal(r.code, 0);
    assert.deepEqual(r.lines, ['0 entries, 0 errors']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('valid-octave passes', { timeout: TIMEOUT }, async () => {
  const r = await run(join(fixtures, 'valid-octave'));
  assert.equal(r.code, 0, r.stdout + r.stderr);
});

test('valid-no-derivatives passes', { timeout: TIMEOUT }, async () => {
  const r = await run(join(fixtures, 'valid-no-derivatives'));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(r.lines, ['1 entries, 0 errors']);
});

test('wrong-note-simplified passes', { timeout: TIMEOUT }, async () => {
  const r = await run(join(fixtures, 'invalid', 'wrong-note-simplified'));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.lines.at(-1), '1 entries, 0 errors');
});

test('invalid fixtures fail', { concurrency: true, timeout: TIMEOUT * 2 }, async (t) => {
  const names = (await readdir(join(fixtures, 'invalid'), { withFileTypes: true }))
    .filter((d) => d.isDirectory() && d.name !== 'wrong-note-simplified')
    .map((d) => d.name);
  const extra = {
    'wrong-normalized-key': '\\key c \\major',
    'wrong-original-key': '\\key a \\minor',
    'licence-sharealike-mismatch': 'cc-by-sa-4.0',
    'licence-noncommercial-dropped': 'nc',
    'licence-no-derivatives': 'license_decision',
    'licence-unknown': 'license_decision',
    'licence-imslp-without-file': 'imslp_file',
    'licence-missing': 'license',
    'attribution-comment-missing': 'normalized.ly',
    'licence-comment-differs': 'Lizenz',
  };
  await Promise.all(
    names.map((name) =>
      t.test(name, { timeout: TIMEOUT }, async () => {
        const dir = join(fixtures, 'invalid', name);
        const [entry] = loadEntries(dir);
        const r = await run(dir);
        assert.equal(r.code, 1, r.stdout + r.stderr);
        assert.ok(r.stdout.includes(entry.dir), `stdout lacks ${entry.dir}:\n${r.stdout}`);
        assert.match(r.lines.at(-1), /^1 entries, [1-9]\d* errors$/);
        if (extra[name]) assert.ok(r.stdout.includes(extra[name]), r.stdout);
        if (name === 'attribution-comment-missing') assert.ok(r.stdout.includes('Erfundenes Beispiel für die Tests'), r.stdout);
        if (name === 'licence-comment-differs') assert.ok(r.stdout.includes('original.ly'), r.stdout);
      }),
    ),
  );
});

test('a file as rootDir is an error', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kdz-file-'));
  try {
    const file = join(dir, 'x.txt');
    await writeFile(file, 'x');
    const r = await run(file);
    assert.equal(r.code, 2);
    assert.ok(!r.stdout.includes('0 entries'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a non-existent rootDir is an error', async () => {
  const r = await run(join(tmpdir(), 'kdz-does-not-exist-xyz'));
  assert.equal(r.code, 2);
});

test('stray files below entries/ fail the check, even with zero entries', async () => {
  for (const rel of ['entries/notes.txt', 'entries/klassik/scan.jpg', 'entries/klassik/mozart/photo.png']) {
    const dir = await mkdtemp(join(tmpdir(), 'kdz-stray-'));
    try {
      await mkdir(join(dir, 'entries', 'klassik', 'mozart'), { recursive: true });
      await writeFile(join(dir, ...rel.split('/')), 'x');
      const r = await run(dir);
      assert.equal(r.code, 1, rel + r.stdout + r.stderr);
      assert.ok(r.stdout.includes(rel), r.stdout);
      assert.match(r.lines.at(-1), /^0 entries, [1-9]\d* errors$/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
});

test('a photo next to a valid entry fails the check', { timeout: TIMEOUT }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kdz-photo-'));
  try {
    await cp(join(fixtures, 'valid'), dir, { recursive: true });
    await writeFile(join(dir, 'entries', 'klassik', 'mozart', 'photo.png'), 'x');
    const r = await run(dir);
    assert.equal(r.code, 1, r.stdout + r.stderr);
    assert.ok(r.stdout.includes('entries/klassik/mozart/photo.png'), r.stdout);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

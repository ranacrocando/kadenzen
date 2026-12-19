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

// Every directory under test/fixtures/invalid/ needs a pattern for the reason it must fail with.
// null marks the one fixture that must pass (see its own test above).
const EXPECTED = {
  'attribution-comment-missing': /normalized\.ly: missing comment line "% Erfundenes Beispiel für die Tests"/,
  'bad-epoch-value': /entry\.yaml \/epoch must be equal to one of the allowed values/,
  'bad-folder-name': /folder name "Beispiel_Klavier-t5" \(slug\) must match/,
  'bar-count': /bar count 2 does not match bars 5-7 \(3\)/,
  barcheck: /original\.ly: line 5: bar check failed/,
  'bars-reversed': /bars\.to \(4\) must be >= bars\.from \(5\)/,
  'bars-too-long': /bars span too long: 5-9/,
  'composer-spelling-differs': /composer "W\. A\. Mozart" differs from "Wolfgang Amadeus Mozart"/,
  'epoch-folder-mismatch': /epoch "klassik" does not match folder "barock"/,
  'extra-file': /unexpected: notes\.txt/,
  'figuredbass-no-figuremode': /normalized\.ly: figuredBass must start with \\figuremode/,
  'incomplete-bar': /not a whole number of bars \(7\/4 whole notes in 4\/4 time\)/,
  'licence-comment-differs': /original\.ly: missing comment line "% Lizenz: cc-by-sa-4\.0"/,
  'licence-imslp-without-file': /source\.imslp needs source\.imslp_file/,
  'licence-missing': /missing required field "license"/,
  'licence-nc-nd-not-nc': /cc-by-nc-nd-4\.0 is non-commercial: license must contain -nc-, found cc-by-sa-4\.0/,
  'licence-no-derivatives': /cc-by-nc-nd-3\.0 forbids derivatives or is unknown: the owner must decide whether the excerpt may be published/,
  'licence-noncommercial-dropped': /cc-by-nc-4\.0 is non-commercial: license must contain -nc-, found cc-by-4\.0/,
  'licence-sharealike-mismatch': /cc-by-sa-4\.0 is share-alike: license must be cc-by-sa-4\.0, found cc-by-4\.0/,
  'licence-unknown': /source licence unknown forbids derivatives or is unknown: the owner must decide whether the excerpt may be published/,
  'license-decision-blank': /\/license_decision must match pattern/,
  'missing-field': /missing required field "analysis"/,
  'missing-file': /missing file original\.ly/,
  'numerals-no-lyricmode': /normalized\.ly: numerals must start with \\lyricmode/,
  'octave-shift-one-note': /lower, event 1: expected g,, half, found g, half/,
  'partial-not-after-time': /pedal: \\partial must follow \\time directly/,
  'schema-comment-missing': /first line of entry\.yaml must be "# yaml-language-server/,
  'schema-comment-wrong-path': /first line of entry\.yaml must be "# yaml-language-server/,
  'slug-bar-mismatch': /slug "beispiel-klavier-t5" must end in -t7/,
  syntax: /original\.ly: line 5: this \{ is never closed/,
  'unknown-key': /unknown key "tempo"/,
  'upbeat-missing': /upbeat declared in entry\.yaml, but upper has 0 \\partial/,
  'upbeat-undeclared': /upper has a \\partial, but entry\.yaml declares no upbeat/,
  'wrong-normalized-key': /normalized\.ly: upper must use \\key c \\major/,
  'wrong-note': /upper, event 1: expected c' half, found d' half/,
  'wrong-note-simplified': null,
  'wrong-original-key': /original\.ly: upper must use \\key a \\minor/,
  'wrong-spelling': /upper, event 2: expected h half, found ces' half/,
  'yaml-syntax': /entry\.yaml is not valid YAML/,
};
const ENTRY_COUNT = { 'composer-spelling-differs': 2 };

test('every invalid fixture has an expected reason', async () => {
  const names = (await readdir(join(fixtures, 'invalid'), { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
  const missing = names.filter((n) => !Object.hasOwn(EXPECTED, n));
  assert.deepEqual(missing, [], `add these fixtures to EXPECTED: ${missing.join(', ')}`);
  const stale = Object.keys(EXPECTED).filter((n) => !names.includes(n));
  assert.deepEqual(stale, [], `EXPECTED names a fixture that does not exist: ${stale.join(', ')}`);
});

test('invalid fixtures fail', { concurrency: true, timeout: TIMEOUT * 2 }, async (t) => {
  const names = (await readdir(join(fixtures, 'invalid'), { withFileTypes: true }))
    .filter((d) => d.isDirectory() && EXPECTED[d.name])
    .map((d) => d.name);
  await Promise.all(
    names.map((name) =>
      t.test(name, { timeout: TIMEOUT }, async () => {
        const dir = join(fixtures, 'invalid', name);
        const entries = loadEntries(dir);
        const r = await run(dir);
        assert.equal(r.code, 1, r.stdout + r.stderr);
        assert.match(r.stdout, EXPECTED[name]);
        assert.ok(r.stdout.includes(entries[0].dir), `stdout lacks ${entries[0].dir}:\n${r.stdout}`);
        assert.match(r.lines.at(-1), new RegExp(`^${ENTRY_COUNT[name] ?? 1} entries, [1-9]\\d* errors$`));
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

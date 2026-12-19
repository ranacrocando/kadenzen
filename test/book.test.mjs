import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEntries } from '../scripts/lib/entries.mjs';
import { runLily, disposeEngine } from '../scripts/lib/engine.mjs';
import { bookSource, CADENCE_TYPE_NAMES, EPOCH_NAMES, INSTRUMENT_NAMES } from '../scripts/lib/book.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const valid = join(root, 'test', 'fixtures', 'valid');
const script = join(root, 'scripts', 'build.mjs');
const outPdf = join(root, 'out', 'kadenzen-kobo-sage.pdf');
const TIMEOUT = 300_000;
const DATE = '2026-12-19';

after(() => disposeEngine());

const count = (s, sub) => s.split(sub).length - 1;
const latin1 = (pdf) => Buffer.from(pdf).toString('latin1');
const pageCount = (pdf) => (latin1(pdf).match(/\/Type \/Page(?![a-zA-Z])/g) ?? []).length;

function build(dir, env = {}) {
  return new Promise((resolve) => {
    execFile(process.execPath, [script, ...(dir ? [dir] : [])], { timeout: TIMEOUT, env: { ...process.env, ...env } }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code : 0, stdout, stderr });
    });
  });
}

test('bookSource of the valid fixtures', () => {
  const entries = loadEntries(valid);
  const { files } = bookSource(entries, valid, { date: DATE });
  const main = files[0].content;
  const paths = files.map((f) => f.path);
  assert.equal(files.length, 5);
  for (const e of entries) {
    assert.ok(paths.includes(`${e.dir}/normalized.ly`), paths.join());
    assert.ok(paths.includes(`${e.dir}/original.ly`));
    assert.ok(main.includes(`\\include "${e.dir}/normalized.ly"`));
    assert.ok(main.includes(`\\include "${e.dir}/original.ly"`));
  }
  assert.ok(main.indexOf('klassik/mozart') < main.indexOf('romantik/franck'));
  assert.equal(count(main, '\\new Staff \\kdzNormPedal'), 1);
  assert.equal(count(main, 'kdzNormPedal = \\pedal'), 1);
  assert.equal(count(main, '\\new Staff \\pedal'), 1);
  assert.equal(count(main, '\\kdzNumerals'), 1); // the use, mozart only
  assert.equal(count(main, 'kdzNumerals = \\numerals'), 1);
  assert.ok(main.includes('Beispiel \\"mit Pedal\\"'), 'quotes must be escaped');
  assert.ok(!main.includes('Beispiel "mit Pedal"'));
  assert.ok(main.includes('"Klassik"') && main.includes('"Romantik"'));
  assert.ok(main.includes('Auftakt zu T. 12–13'));
  assert.ok(main.includes('[Ganzschluss, Quartsextvorhalt]'));
  assert.ok(main.includes('2 Einträge'));
});

test('a display name exists for every cadence type in the schema', () => {
  const schema = JSON.parse(readFileSync(join(root, 'schema', 'entry.schema.json'), 'utf8'));
  const types = schema.properties.types.items.enum;
  for (const t of types) assert.ok(CADENCE_TYPE_NAMES[t], `no name for ${t}`);
  assert.deepEqual(Object.keys(CADENCE_TYPE_NAMES).sort(), [...types].sort());
});

test('empty book builds', { timeout: TIMEOUT }, async () => {
  const { files } = bookSource([], valid, { date: DATE });
  assert.equal(files.length, 1);
  const r = await runLily(files);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.equal(latin1(r.pdf.slice(0, 4)), '%PDF');
});

test('fixture book builds', { timeout: TIMEOUT }, async () => {
  const { files } = bookSource(loadEntries(valid), valid, { date: DATE });
  const r = await runLily(files);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.equal(latin1(r.pdf.slice(0, 4)), '%PDF');
  assert.ok(latin1(r.pdf).includes('/Outlines'));
  assert.ok(pageCount(r.pdf) >= 7, `pages: ${pageCount(r.pdf)}`);

  // Each entry's attribution sits in that entry's own book part, and the index points to its own label.
  const entries = loadEntries(valid);
  const main = files[0].content;
  const parts = main.split(/^\\bookpart \{/m);
  entries.forEach((e, i) => {
    const label = `kdzentry${i + 1}`;
    const own = parts.filter((p) => p.includes(`\\label #'${label} `));
    assert.equal(own.length, 1, `label ${label} must be in exactly one book part`);
    assert.ok(own[0].includes(e.meta.attribution.replace(/"/g, '\\"')), `attribution of ${e.dir} not in its part`);
    for (const other of entries.filter((x) => x !== e)) {
      assert.ok(!own[0].includes(other.meta.attribution), `part of ${e.dir} holds the attribution of ${other.dir}`);
    }
    const indexLines = main.split('\n').filter((l) => l.includes(`\\page-ref #'${label} `));
    assert.ok(indexLines.length >= e.meta.types.length, `index lacks references to ${label}`);
    assert.ok(indexLines.every((l) => l.includes(e.meta.piece.replace(/"/g, '\\"'))), `index line of ${label} names another entry`);
  });
});

test(
  'outline entries have titles',
  { timeout: TIMEOUT, todo: 'outline titles are empty with bookparts until lily-on-eink is fixed' },
  async () => {
    const { files } = bookSource(loadEntries(valid), valid, { date: DATE });
    const r = await runLily(files);
    const titles = [...latin1(r.pdf).matchAll(/\/Title\s*(?:\(([^)]*)\)|<([0-9A-Fa-f]*)>)/g)].map((m) => m[1] ?? m[2]);
    assert.ok(titles.length > 0 && titles.every((t) => t !== ''), JSON.stringify(titles));
  },
);

test('build.mjs on the valid fixtures', { timeout: TIMEOUT }, async () => {
  rmSync(outPdf, { force: true });
  const r = await build(valid);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.ok(existsSync(outPdf));
  assert.equal(readFileSync(outPdf).subarray(0, 4).toString('latin1'), '%PDF');
  assert.match(r.stdout, /2 entries, \d+ pages, \d+(\.\d+)? x \d+(\.\d+)? mm/);
});

test('build.mjs refuses entries with errors', { timeout: TIMEOUT }, async () => {
  rmSync(outPdf, { force: true });
  const r = await build(join(root, 'test', 'fixtures', 'invalid', 'wrong-note'));
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.ok(!existsSync(outPdf));
});

test('build.mjs on a missing directory', async () => {
  const r = await build(join(root, 'test', 'fixtures', 'does-not-exist'));
  assert.equal(r.code, 2);
});

test('build.mjs on the real, empty collection', { timeout: TIMEOUT }, async () => {
  const r = await build();
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.ok(statSync(outPdf).size > 0);
});

test('a display name exists for every epoch and instrument in the schema', () => {
  const schema = JSON.parse(readFileSync(join(root, 'schema', 'entry.schema.json'), 'utf8'));
  const epochs = schema.properties.epoch.enum;
  const instruments = schema.properties.instrument.enum;
  for (const e of epochs) assert.ok(EPOCH_NAMES[e], `no name for epoch ${e}`);
  for (const i of instruments) assert.ok(INSTRUMENT_NAMES[i], `no name for instrument ${i}`);
  assert.deepEqual(Object.keys(EPOCH_NAMES).sort(), [...epochs].sort());
  assert.deepEqual(Object.keys(INSTRUMENT_NAMES).sort(), [...instruments].sort());
});

test('bookSource throws a clear error for a missing display name', () => {
  const [first] = loadEntries(valid);
  const withMeta = (patch) => [{ ...first, meta: { ...first.meta, ...patch } }];
  assert.throws(() => bookSource(withMeta({ epoch: 'neuzeit' }), valid, { date: DATE }), /epoch.*neuzeit/);
  assert.throws(() => bookSource(withMeta({ instrument: 'harfe' }), valid, { date: DATE }), /instrument.*harfe/);
  assert.throws(() => bookSource(withMeta({ types: ['zzz'] }), valid, { date: DATE }), /cadence type.*zzz/);
  assert.throws(() => bookSource(withMeta({ license: 'nope' }), valid, { date: DATE }), /licen[cs]e.*nope/);
  assert.throws(() => bookSource(withMeta({ source: { ...first.meta.source, license: 'nope' } }), valid, { date: DATE }), /licen[cs]e.*nope/);
});

test('bookSource prints the version on the title page only when given', () => {
  const entries = loadEntries(valid);
  const plain = bookSource(entries, valid, { date: DATE }).files[0].content;
  assert.ok(!plain.includes('Version'));
  const versioned = bookSource(entries, valid, { date: DATE, version: 'v0.1.0' }).files[0].content;
  assert.equal(count(versioned, '"Version v0.1.0"'), 1);
  assert.ok(versioned.includes('Stand: 19.12.2026'));
});

test('build.mjs rejects a malformed KADENZEN_VERSION', { timeout: TIMEOUT }, async () => {
  for (const v of ['1.0', 'v1.0', 'v1.0.0-rc1', 'latest']) {
    const r = await build(valid, { KADENZEN_VERSION: v });
    assert.notEqual(r.code, 0, `${v} must fail`);
    assert.match(r.stderr, /KADENZEN_VERSION/);
  }
});

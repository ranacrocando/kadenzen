import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkLicences, licenceName } from '../scripts/lib/licences.mjs';

const schema = JSON.parse(readFileSync(new URL('../schema/entry.schema.json', import.meta.url), 'utf8'));
const sourceIds = schema.properties.source.properties.license.enum;
const entryIds = schema.properties.license.enum;

const meta = (source, license = 'cc-by-sa-4.0', extra = {}) => ({
  source: { edition: 'x', license: source },
  license,
  ...extra,
});

test('licenceName has a name for every identifier in both schema enums', () => {
  for (const id of [...sourceIds, ...entryIds]) {
    assert.equal(typeof licenceName(id), 'string', id);
    assert.ok(licenceName(id).length > 0, id);
  }
});

test('licenceName gives German display names', () => {
  assert.equal(licenceName('cc-by-sa-4.0'), 'CC BY-SA 4.0');
  assert.equal(licenceName('cc-by-nc-nd-3.0'), 'CC BY-NC-ND 3.0');
  assert.equal(licenceName('cc-by-nc-sa-4.0'), 'CC BY-NC-SA 4.0');
  assert.equal(licenceName('cc0-1.0'), 'CC0 1.0');
  assert.equal(licenceName('public-domain'), 'gemeinfrei');
  assert.equal(licenceName('all-rights-reserved'), 'urheberrechtlich geschützt');
  assert.equal(licenceName('unknown'), 'unbekannt');
});

test('licenceName rejects an unknown identifier', () => {
  assert.throws(() => licenceName('mit'));
});

test('schema enums match the specification', () => {
  assert.equal(sourceIds.length, 16);
  assert.equal(entryIds.length, 9);
  for (const id of entryIds) assert.ok(sourceIds.includes(id), id);
  assert.ok(!entryIds.some((id) => id.includes('-nd-') || id === 'public-domain'));
});

test('rule 1: imslp and imslp_file need each other', () => {
  const a = meta('public-domain');
  a.source.imslp = 'https://imslp.org/wiki/X';
  assert.ok(checkLicences(a).some((e) => e.includes('imslp_file')));
  const b = meta('public-domain');
  b.source.imslp_file = 5;
  assert.ok(checkLicences(b).some((e) => e.includes('imslp')));
  const c = meta('public-domain');
  c.source.imslp = 'https://imslp.org/wiki/X';
  c.source.imslp_file = 5;
  assert.deepEqual(checkLicences(c), []);
});

test('rule 2: share-alike source needs the same entry licence', () => {
  for (const src of ['cc-by-sa-3.0', 'cc-by-sa-4.0', 'cc-by-nc-sa-4.0']) {
    assert.deepEqual(checkLicences(meta(src, src)), [], src);
    const errors = checkLicences(meta(src, 'cc0-1.0'));
    assert.equal(errors.length, 1, src);
    assert.ok(errors[0].includes(src), errors[0]);
  }
  assert.equal(checkLicences(meta('cc-by-sa-4.0', 'cc-by-4.0')).length, 1);
});

test('rule 3: non-commercial source keeps nc in the entry licence', () => {
  for (const src of ['cc-by-nc-3.0', 'cc-by-nc-4.0']) {
    assert.deepEqual(checkLicences(meta(src, 'cc-by-nc-4.0')), [], src);
    assert.deepEqual(checkLicences(meta(src, 'cc-by-nc-sa-4.0')), [], src);
    const errors = checkLicences(meta(src, 'cc-by-4.0'));
    assert.equal(errors.length, 1, src);
    assert.ok(errors[0].includes('nc'), errors[0]);
  }
});

test('rule 4: no-derivatives and unknown need license_decision', () => {
  for (const src of ['cc-by-nd-3.0', 'cc-by-nd-4.0', 'cc-by-nc-nd-3.0', 'cc-by-nc-nd-4.0', 'unknown']) {
    const errors = checkLicences(meta(src, 'cc-by-nc-4.0'));
    assert.equal(errors.length, 1, src);
    assert.ok(errors[0].includes('forbids derivatives or is unknown'), errors[0]);
    assert.deepEqual(checkLicences(meta(src, 'cc-by-nc-4.0', { license_decision: 'frei' })), [], src);
  }
});

test('rule 5: other source licences leave the entry licence free', () => {
  for (const src of ['public-domain', 'cc0-1.0', 'cc-by-3.0', 'cc-by-4.0', 'all-rights-reserved']) {
    for (const lic of entryIds) assert.deepEqual(checkLicences(meta(src, lic)), [], `${src} ${lic}`);
  }
});

test('missing or malformed fields give no licence error of their own', () => {
  assert.deepEqual(checkLicences({}), []);
  assert.deepEqual(checkLicences({ source: 'text', license: 'cc-by-4.0' }), []);
  assert.deepEqual(checkLicences({ source: { license: 'cc-by-sa-4.0' } }), []);
});

test('matrix: every source licence class against entry licences', () => {
  const sa = ['cc-by-sa-3.0', 'cc-by-sa-4.0', 'cc-by-nc-sa-3.0', 'cc-by-nc-sa-4.0'];
  const ncOnly = ['cc-by-nc-3.0', 'cc-by-nc-4.0'];
  const nd = ['cc-by-nd-3.0', 'cc-by-nd-4.0'];
  const ncNd = ['cc-by-nc-nd-3.0', 'cc-by-nc-nd-4.0'];
  const others = ['public-domain', 'cc0-1.0', 'cc-by-3.0', 'cc-by-4.0', 'all-rights-reserved'];
  const all = [...sa, ...ncOnly, ...nd, ...ncNd, ...others, 'unknown'];
  assert.deepEqual([...all].sort(), [...sourceIds].sort(), 'matrix covers the schema list');
  for (const src of all) {
    for (const lic of entryIds) {
      for (const decision of [undefined, 'frei']) {
        const m = meta(src, lic, decision === undefined ? {} : { license_decision: decision });
        const expected = [];
        if (sa.includes(src) && lic !== src) expected.push('share-alike');
        if (src.includes('-nc-') && !src.includes('-sa-') && !lic.includes('-nc-')) expected.push('non-commercial');
        if ((nd.includes(src) || ncNd.includes(src) || src === 'unknown') && decision === undefined) {
          expected.push('forbids derivatives or is unknown');
        }
        const errors = checkLicences(m);
        const label = `${src} / ${lic} / decision=${decision}`;
        assert.equal(errors.length, expected.length, `${label}: ${JSON.stringify(errors)}`);
        for (const word of expected) assert.ok(errors.some((e) => e.includes(word)), `${label}: ${word}`);
      }
    }
  }
});

test('nc-nd source with a non-nc entry licence is an error even with license_decision', () => {
  const errors = checkLicences(meta('cc-by-nc-nd-4.0', 'cc-by-sa-4.0', { license_decision: 'x' }));
  assert.equal(errors.length, 1);
  assert.ok(errors[0].includes('non-commercial'), errors[0]);
});

test('the no-derivatives and unknown error does not name the field that turns the check green', () => {
  for (const src of ['cc-by-nd-4.0', 'unknown']) {
    const [e] = checkLicences(meta(src, 'cc-by-nc-4.0'));
    assert.ok(!/license_decision/.test(e), e);
    assert.match(e, /forbids derivatives or is unknown/);
    assert.match(e, /owner must decide whether the excerpt may be published/);
  }
});

test('a blank license_decision does not count as a decision', () => {
  for (const blank of ['', ' ', '  \n\t ']) {
    const errors = checkLicences(meta('unknown', 'cc-by-nc-4.0', { license_decision: blank }));
    assert.equal(errors.length, 1, JSON.stringify(blank));
    assert.ok(errors[0].includes('forbids derivatives or is unknown'));
  }
});

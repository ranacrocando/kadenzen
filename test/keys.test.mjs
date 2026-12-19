import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEYS, parseKey, keyStatement, normalizedKeyStatement } from '../scripts/lib/keys.mjs';

test('KEYS has 30 entries', () => {
  assert.equal(KEYS.length, 30);
});

test('KEYS entries are unique', () => {
  assert.equal(new Set(KEYS).size, 30);
});

test('parseKey minor key', () => {
  assert.deepEqual(parseKey('a-moll'), {
    tonic: 'a',
    mode: 'minor',
    display: 'a-Moll',
    normalizedTonic: 'a',
  });
});

test('parseKey major key with German b (B flat)', () => {
  assert.deepEqual(parseKey('b-dur'), {
    tonic: 'b',
    mode: 'major',
    display: 'B-Dur',
    normalizedTonic: 'c',
  });
});

test('parseKey minor key with German h (B)', () => {
  assert.deepEqual(parseKey('h-moll'), {
    tonic: 'h',
    mode: 'minor',
    display: 'h-Moll',
    normalizedTonic: 'a',
  });
});

test('parseKey keeps tonic and capitalises display for es-dur', () => {
  assert.equal(parseKey('es-dur').tonic, 'es');
  assert.equal(parseKey('es-dur').display, 'Es-Dur');
});

test('parseKey rejects unknown key', () => {
  assert.throws(() => parseKey('x-dur'), Error);
});

test('parseKey accepts h-dur and rejects gis-dur (not in list)', () => {
  assert.doesNotThrow(() => parseKey('h-dur'));
  assert.throws(() => parseKey('gis-dur'), Error);
});

test('keyStatement for minor key', () => {
  assert.equal(keyStatement('fis-moll'), '\\key fis \\minor');
});

test('keyStatement for major key', () => {
  assert.equal(keyStatement('b-dur'), '\\key b \\major');
});

test('normalizedKeyStatement for minor key', () => {
  assert.equal(normalizedKeyStatement('fis-moll'), '\\key a \\minor');
});

test('normalizedKeyStatement for major key', () => {
  assert.equal(normalizedKeyStatement('es-dur'), '\\key c \\major');
});

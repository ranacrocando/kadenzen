import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { runLily, disposeEngine } from '../scripts/lib/engine.mjs';

after(() => disposeEngine());

const run = (content) => runLily([{ path: 'main.ly', content }]);

test('compiles', async () => {
  const r = await run('\\version "2.26.0" { c\'1 }');
  assert.ok(r.pdf);
  assert.equal(Buffer.from(r.pdf.slice(0, 4)).toString('latin1'), '%PDF');
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
});

test('bar check warns', async () => {
  const r = await run('\\version "2.26.0" { \\time 4/4 c\'2 | c\'1 }');
  assert.ok(r.warnings.some((w) => /bar/i.test(w.message)), JSON.stringify(r.warnings));
});

test('syntax error', async () => {
  const r = await run('\\version "2.26.0" { c\'1 ');
  assert.ok(r.pdf === undefined || r.errors.length > 0);
});

test('log output', async () => {
  const r = await run('\\version "2.26.0"\n#(ly:message "KDZ|x|length|1/1")\n{ c\'1 }');
  assert.ok(r.log.includes('KDZ|x|length|1/1'), r.log);
});

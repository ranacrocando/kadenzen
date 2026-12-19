import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runLily, disposeEngine } from '../scripts/lib/engine.mjs';
import { KEYS } from '../scripts/lib/keys.mjs';

after(() => disposeEngine());

test('schema original_key enum equals KEYS', () => {
  const schema = JSON.parse(readFileSync(new URL('../schema/entry.schema.json', import.meta.url), 'utf8'));
  assert.deepEqual(schema.properties.original_key.enum, KEYS);
});

const dir = 'test/fixtures/valid/entries';
const files = [
  `${dir}/klassik/mozart/beispiel-klavier-t5/original.ly`,
  `${dir}/klassik/mozart/beispiel-klavier-t5/normalized.ly`,
  `${dir}/romantik/franck/beispiel-orgel-t12/original.ly`,
  `${dir}/romantik/franck/beispiel-orgel-t12/normalized.ly`,
];

function mainFile(file, content) {
  const has = (v) => new RegExp(`^${v}\\s*=`, 'm').test(content);
  let staves = `\\new PianoStaff << \\new Staff { \\upper } \\new Staff { \\lower } >>\n`;
  if (has('pedal')) staves += `\\new Staff { \\pedal }\n`;
  if (has('figuredBass')) staves += `\\new FiguredBass { \\figuredBass }\n`;
  if (has('numerals')) staves += `\\new Lyrics { \\numerals }\n`;
  return `\\version "2.26.0"\n\\include "${file}"\n\\score { << ${staves} >> \\layout { } }\n`;
}

for (const file of files) {
  test(`fixture compiles cleanly: ${file}`, async () => {
    const content = readFileSync(file, 'utf8');
    const r = await runLily([
      { path: 'main.ly', content: mainFile(file, content) },
      { path: file, content },
    ]);
    assert.ok(r.pdf, r.log);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.warnings, []);
  });
}

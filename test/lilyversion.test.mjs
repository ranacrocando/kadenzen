import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { runLily, disposeEngine } from '../scripts/lib/engine.mjs';
import { LILYPOND_VERSION } from '../scripts/lib/lilyversion.mjs';

after(() => disposeEngine());

test('LILYPOND_VERSION equals the version of the engine', async () => {
  const content = `\\version "${LILYPOND_VERSION}"
#(ly:message "KDZ|version|~a" (lilypond-version))
{ c'1 }
`;
  const { log } = await runLily([{ path: 'version.ly', content }]);
  const m = /KDZ\|version\|(\S+)/.exec(log);
  assert.ok(m, `no version line in log: ${log}`);
  assert.equal(m[1], LILYPOND_VERSION);
});

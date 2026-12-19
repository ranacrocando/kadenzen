import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('CLAUDE.md forbids the assistant to set license_decision and simplified itself', () => {
  const text = read('CLAUDE.md');
  assert.match(text, /Never add `license_decision`[^\n]*never set `simplified: true`[^\n]*in their own words/);
  assert.match(text, /Quote the owner's words in the pull request/);
  assert.match(text, /fix the entry or ask/);
});

test('the pull request template asks for license_decision and simplified', () => {
  const text = read('.github/pull_request_template.md');
  assert.ok(text.includes("Uses license_decision: yes/no, owner's words:"));
  assert.ok(text.includes('Uses simplified: yes/no, why:'));
});

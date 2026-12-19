import { keyStatement, normalizedKeyStatement } from './keys.mjs';
import { LILYPOND_VERSION } from './lilyversion.mjs';

const ALLOWED = ['upper', 'lower', 'pedal', 'figuredBass', 'numerals'];
const STAFF_VARS = ['upper', 'lower', 'pedal'];
const FORBIDDEN = ['score', 'bookpart', 'book', 'paper', 'layout', 'header', 'include'];

const collapse = (s) => s.replace(/\s+/g, ' ').trim();

function stripComments(text) {
  return text.replace(/%\{[\s\S]*?%\}/g, ' ').replace(/%[^\n]*/g, '');
}

function count(re, s) {
  return (s.match(re) ?? []).length;
}

/**
 * Checks the file contract of a normalized.ly / original.ly on the source text.
 * @param {string} text  file content
 * @param {'normalized'|'original'} kind
 * @param {string} originalKey  e.g. 'es-dur'
 * @returns {{variables: string[], errors: string[]}}  variables in file order
 */
export function checkSource(text, kind, originalKey) {
  const errors = [];
  const src = stripComments(text).replace(/\r\n?/g, '\n');
  const lines = src.split('\n').filter((l) => l.trim() !== '');

  if (collapse(lines[0] ?? '') !== `\\version "${LILYPOND_VERSION}"`) {
    errors.push(`The first line must be \\version "${LILYPOND_VERSION}".`);
  }
  if (collapse(lines[1] ?? '') !== '\\language "deutsch"') {
    errors.push('The second line must be \\language "deutsch".');
  }
  if (count(/\\language(?![a-zA-Z])/g, src) > 1) {
    errors.push('There must be no other \\language statement.');
  }

  for (const word of FORBIDDEN) {
    if (new RegExp(`\\\\${word}(?![a-zA-Z])`).test(src)) {
      errors.push(`\\${word} is not allowed.`);
    }
  }

  // Top-level variables and their text blocks.
  const found = [...src.matchAll(/^([a-zA-Z]+)\s*=/gm)].map((m) => ({
    name: m[1],
    start: m.index + m[0].length,
    begin: m.index,
  }));
  const variables = found.map((v) => v.name);
  const blocks = new Map();
  found.forEach((v, i) => {
    const body = src.slice(v.start, found[i + 1]?.begin ?? src.length);
    if (!blocks.has(v.name)) blocks.set(v.name, body);
  });

  const seen = new Set();
  for (const name of variables) {
    if (!ALLOWED.includes(name)) errors.push(`Variable ${name} is not allowed.`);
    else if (seen.has(name)) errors.push(`Variable ${name} is defined twice.`);
    seen.add(name);
  }

  for (const name of ['upper', 'lower']) {
    if (!seen.has(name)) errors.push(`Variable ${name} is missing.`);
  }
  if (kind === 'normalized') {
    if (!seen.has('figuredBass')) errors.push('Variable figuredBass is missing.');
  } else {
    for (const name of ['figuredBass', 'numerals']) {
      if (seen.has(name)) errors.push(`Variable ${name} must not be present in an original.`);
    }
  }

  const expectedKey = collapse(
    kind === 'normalized' ? normalizedKeyStatement(originalKey) : keyStatement(originalKey),
  );
  for (const name of STAFF_VARS) {
    const body = blocks.get(name);
    if (body === undefined) continue;
    const keys = count(/\\key(?![a-zA-Z])/g, body);
    const times = count(/\\time(?![a-zA-Z])/g, body);
    if (keys !== 1) errors.push(`${name} must contain exactly one \\key statement.`);
    if (times !== 1) errors.push(`${name} must contain exactly one \\time statement.`);
    if (keys !== 1 || times !== 1) continue;
    const m = /^\s*\{\s*\\clef\s+\S+\s+(\\key\s+[a-z]+\s+\\(?:major|minor))\s+\\time\s+\d+\/\d+/.exec(body);
    if (!m) {
      errors.push(`${name} must start with \\clef, \\key, \\time in this order.`);
      continue;
    }
    if (collapse(m[1]) !== expectedKey) {
      errors.push(`${name} must use ${expectedKey}.`);
    }
  }

  return { variables, errors };
}

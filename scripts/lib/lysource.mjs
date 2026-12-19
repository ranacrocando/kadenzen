import { keyStatement, normalizedKeyStatement } from './keys.mjs';
import { LILYPOND_VERSION } from './lilyversion.mjs';

const ALLOWED = ['upper', 'lower', 'pedal', 'figuredBass', 'numerals'];
const STAFF_VARS = ['upper', 'lower', 'pedal'];
const FORBIDDEN = ['score', 'bookpart', 'book', 'paper', 'layout', 'header', 'include'];

const collapse = (s) => s.replace(/\s+/g, ' ').trim();

/**
 * Removes comments, reading double-quoted strings (with \\" escapes) so that a % inside a string
 * does not start a comment. Block comments keep their line breaks so that line numbers stay true;
 * the text of a line comment is removed up to its line break.
 * `marked` is the same text with every comment replaced by a COMMENT character (a block comment keeps
 * its line breaks), so that checkNoScheme sees where a comment touched a token.
 * @returns {{text: string, marked: string, errors: string[]}}  errors for a block comment or string that never ends
 */
const COMMENT = '\u0001';

function stripComments(text) {
  const errors = [];
  let out = '';
  let marked = '';
  let line = 1;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '"') {
      const start = line;
      let j = i + 1;
      let closed = false;
      while (j < text.length) {
        if (text[j] === '\\') {
          if (text[j + 1] === '\n') line++;
          j += 2;
          continue;
        }
        if (text[j] === '\n') line++;
        if (text[j] === '"') {
          closed = true;
          break;
        }
        j++;
      }
      if (!closed) errors.push(`line ${start}: this string is never closed`);
      const str = text.slice(i, Math.min(j + 1, text.length));
      out += str;
      marked += str;
      i = j + 1;
    } else if (c === '%' && text[i + 1] === '{') {
      const end = text.indexOf('%}', i + 2);
      const stop = end < 0 ? text.length : end + 2;
      if (end < 0) errors.push(`line ${line}: this block comment is never closed`);
      const block = text.slice(i, stop);
      out += block.replace(/[^\n]/g, ' ');
      marked += COMMENT + block.replace(/[^\n]/g, ' ').slice(1);
      line += (block.match(/\n/g) ?? []).length;
      i = stop;
    } else if (c === '%') {
      marked += COMMENT;
      while (i < text.length && text[i] !== '\n') i++;
    } else {
      if (c === '\n') line++;
      out += c;
      marked += c;
      i++;
    }
  }
  return { text: out, marked, errors };
}

/** Same length as src, line breaks kept; everything between the quotes of a string becomes a blank. */
function maskStrings(src) {
  let out = '';
  let inString = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inString) {
      if (c === '\\' && i + 1 < src.length) {
        out += ' ' + (src[i + 1] === '\n' ? '\n' : ' ');
        i++;
      } else if (c === '"') {
        inString = false;
        out += c;
      } else out += c === '\n' ? c : ' ';
    } else {
      if (c === '"') inString = true;
      out += c;
    }
  }
  return out;
}

/**
 * Entry files hold music only: no Scheme and no LilyPond-in-Scheme, because Scheme could redefine
 * the helpers of the comparison. Wherever Guile's reader takes over, this scanner cannot follow it
 * reliably, so only forms that Guile reads as one atom are allowed. Looks outside strings and
 * comments. Every $ is an error. A # is an error except in ##t, ##f, #'symbol (letters and hyphens)
 * and #number, each followed by whitespace, } or > or the end of the text.
 */
const SCHEME_ATOM = /^(?:##[tf]|#'[A-Za-z][A-Za-z-]*|#[+-]?\d+(?:\.\d+)?)(?=[\s}>]|$)/;

function checkNoScheme(src) {
  const masked = maskStrings(src);
  const errors = [];
  let line = 1;
  const report = (at) =>
    errors.push(
      `line ${line}: Scheme is not allowed in entry files ("${masked.slice(at, at + 3).replace(COMMENT, '%').trimEnd()}"); the only allowed forms are ##t, ##f, #'symbol and #number`,
    );
  for (let i = 0; i < masked.length; i++) {
    const c = masked[i];
    if (c === '\n') line++;
    else if (c === '$') report(i);
    else if (c === '#') {
      const atom = SCHEME_ATOM.exec(masked.slice(i));
      if (atom) i += atom[0].length - 1;
      else report(i);
    }
  }
  return errors;
}

function count(re, s) {
  return (s.match(re) ?? []).length;
}

const VERSION_LINE = /^\\version\s+"[^"]*"$/;
const LANGUAGE_LINE = /^\\language\s+"[^"]*"$/;
const ASSIGNMENT = /^[a-zA-Z]+\s*=(?:\s*\\[a-zA-Z]+)*$/;
const RHS_WORDS = /^(?:\s*\\[a-zA-Z]+)*\s*$/;

/**
 * Walks the comment-free source once. Returns the brace depth in front of every character and the
 * errors for everything at depth 0 that is not allowed there. Strings are read, but their
 * braces are not counted.
 */
function scanTopLevel(src) {
  const depthAt = new Array(src.length + 1).fill(0);
  const stringAt = new Array(src.length + 1).fill(false); // true for every character inside a string
  const errors = [];
  let depth = 0;
  const openedAt = []; // line of every { that is still open
  let inString = false;
  let line = 1;
  let outside = ''; // text at depth 0 on the current line, braces left out
  let awaitingBody = false; // an assignment was seen and its first { has not come yet
  const endLine = () => {
    const text = outside.trim();
    if (text !== '') {
      const assignment = /^[a-zA-Z]/.test(outside) && ASSIGNMENT.test(outside.trimEnd());
      const rhsWords = awaitingBody && RHS_WORDS.test(outside);
      if (!(VERSION_LINE.test(text) || LANGUAGE_LINE.test(text) || assignment || rhsWords)) {
        errors.push(`line ${line}: only \\version, \\language and assignments starting in column 0 are allowed outside braces`);
      }
      awaitingBody = assignment || rhsWords;
    }
    outside = '';
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    depthAt[i] = depth;
    stringAt[i] = inString;
    if (c === '\n') {
      endLine();
      line++;
      continue;
    }
    if (inString) {
      if (c === '\\') {
        i++;
        depthAt[i] = depth;
        stringAt[i] = true;
        if (src[i] === '\n') line++;
      } else if (c === '"') inString = false;
      if (depth === 0) outside += c;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '{') {
      if (depth === 0) awaitingBody = false;
      depth++;
      openedAt.push(line);
      continue;
    } else if (c === '}') {
      if (depth === 0) errors.push(`line ${line}: } without a matching {`);
      depth = Math.max(0, depth - 1);
      openedAt.pop();
      continue;
    }
    if (depth === 0) outside += c;
  }
  endLine();
  for (const at of openedAt) errors.push(`line ${at}: this { is never closed`);
  return { depthAt, stringAt, errors };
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
  const stripped = stripComments(text.replace(/\r\n?/g, '\n'));
  const src = stripped.text;
  errors.push(...stripped.errors);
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

  errors.push(...checkNoScheme(stripped.marked));

  for (const word of FORBIDDEN) {
    if (new RegExp(`\\\\${word}(?![a-zA-Z])`).test(src)) {
      errors.push(`\\${word} is not allowed.`);
    }
  }

  // Top-level structure: braces are counted, `<<` and `>>` are neutral. Outside all braces the file
  // may only hold the \version line, the \language line and assignments that start in column 0.
  const { depthAt, stringAt, errors: structure } = scanTopLevel(src);
  errors.push(...structure);

  const found = [...src.matchAll(/^([a-zA-Z]+)\s*=/gm)]
    .filter((m) => depthAt[m.index] === 0 && !stringAt[m.index])
    .map((m) => ({ name: m[1], start: m.index + m[0].length, begin: m.index }));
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

  for (const [name, word] of [['figuredBass', 'figuremode'], ['numerals', 'lyricmode']]) {
    const body = blocks.get(name);
    if (body !== undefined && !new RegExp(`^\\s*\\\\${word}(?![a-zA-Z])`).test(body)) {
      errors.push(`${name} must start with \\${word}.`);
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
    const partials = count(/\\partial(?![a-zA-Z])/g, body);
    if (partials > 0 && !(partials === 1 && /^\s*\\partial\s/.test(body.slice(m[0].length)))) {
      errors.push(`${name}: \\partial must follow \\time directly and occur only once.`);
    }
    if (collapse(m[1]) !== expectedKey) {
      errors.push(`${name} must use ${expectedKey}.`);
    }
  }

  return { variables, errors };
}

/**
 * Checks that a .ly file carries the attribution as comment lines: `% <attribution>` and
 * `% Lizenz: <license>`, each as a whole line (trailing whitespace ignored), anywhere in the file.
 * @param {string} text  file content
 * @param {{attribution: string, license: string}} meta  values of the entry
 * @returns {string[]} one message per missing line, saying which line was expected
 */
export function checkAttributionComments(text, { attribution, license }) {
  const lines = new Set(text.split(/\r\n?|\n/).map((l) => l.trimEnd()));
  return [`% ${attribution}`, `% Lizenz: ${license}`]
    .filter((expected) => !lines.has(expected))
    .map((expected) => `missing comment line "${expected}"`);
}

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSource } from './lysource.mjs';
import { parseKey } from './keys.mjs';
import { runLily } from './engine.mjs';

const DUMP_ILY = readFileSync(fileURLToPath(new URL('./dump.ily', import.meta.url)), 'utf8');
const STAFF_VARS = ['upper', 'lower', 'pedal'];
const ENTRY_FILE = 'entry.ly';
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const altNum = (s) => {
  const [n, d = '1'] = s.split('/');
  return Number(n) / Number(d);
};

/** Source of the check file for one entry file.
 *  It includes the entry file and then dump.ily, so that the helpers and the ignore list are defined
 *  after the entry file has been read and nothing in the entry file can redefine them. It dumps every variable in `variables`, and ends with a
 *  \score that puts every variable in its context, so that LilyPond typesets the music and
 *  reports bar-check and other warnings. For kind 'original' the dumped music of upper, lower
 *  and pedal is wrapped in \transpose <tonic> <normalizedTonic>; the \score uses the
 *  untransposed music. */
export function dumpSource(kind, entryFileName, variables, originalKey) {
  const has = (v) => variables.includes(v);
  const lines = ['\\version "2.26.0"', `\\include "${entryFileName}"`, '\\include "dump.ily"'];
  const { tonic, normalizedTonic } = parseKey(originalKey);
  for (const v of variables) {
    if (kind === 'original' && STAFF_VARS.includes(v)) {
      lines.push(`kdzTrans${cap(v)} = \\transpose ${tonic} ${normalizedTonic} \\${v}`);
      lines.push(`#(kdz:dump "${v}" kdzTrans${cap(v)})`);
    } else {
      lines.push(`#(kdz:dump "${v}" ${v})`);
    }
  }
  let staves = '\\new PianoStaff << \\new Staff { \\upper } \\new Staff { \\lower } >>';
  if (has('pedal')) staves += ' \\new Staff { \\pedal }';
  if (has('figuredBass')) staves += ' \\new FiguredBass { \\figuredBass }';
  if (has('numerals')) staves += ' \\new Lyrics { \\numerals }';
  lines.push(`\\score { << ${staves} >> \\layout { } }`, '');
  return lines.join('\n');
}

/**
 * Parses the KDZ lines of a LilyPond log.
 * Line formats (all start with KDZ|<variable>|):
 *   length|<n/d>  time|<n>|<d>  partial|<n/d>   facts used by checkBars
 *   open|<MusicName>|<attrs>  and  close      one node of the music tree, depth first
 * <attrs> is a space separated list of key=value words: pitch=step:alteration:octave,
 * dur=log:dots:scale and others (see dump.ily). A node is {name, attrs: {pitch?, other}, children}
 * with pitch = {step, alteration (string such as '-1/2'), octave} and other = {key: value}.
 * @returns {Record<string, {length: string, times: string[], partials: string[], tree: object|null, balanced: boolean}>}
 */
export function parseDump(log) {
  const result = {};
  const stacks = {};
  for (const raw of log.split(/\r?\n/)) {
    const at = raw.indexOf('KDZ|');
    if (at < 0) continue;
    const [, name, what, ...f] = raw.slice(at).trim().split('|');
    const v = (result[name] ??= { length: '', times: [], partials: [], tree: null, balanced: true });
    const stack = (stacks[name] ??= []);
    if (what === 'open') {
      const node = { name: f[0], attrs: parseAttrs(f.slice(1).join('|')), children: [] };
      if (stack.length) stack[stack.length - 1].children.push(node);
      else if (!v.tree) v.tree = node;
      else v.balanced = false; // a second root
      stack.push(node);
    } else if (what === 'close') {
      if (stack.pop() === undefined) v.balanced = false;
    } else if (what === 'length') v.length = f[0];
    else if (what === 'time') v.times.push(`${f[0]}/${f[1]}`);
    else if (what === 'partial') v.partials.push(f[0]);
  }
  for (const [name, stack] of Object.entries(stacks)) if (stack.length) result[name].balanced = false;
  return result;
}

function parseAttrs(text) {
  const attrs = { other: {} };
  for (const m of text.matchAll(/([A-Za-z-]+)=(.*?)(?=\s[A-Za-z-]+=|$)/g)) {
    if (m[1] === 'pitch') {
      const [step, alteration, octave] = m[2].split(':');
      attrs.pitch = { step: +step, alteration, octave: +octave };
    } else attrs.other[m[1]] = m[2];
  }
  return attrs;
}

const gcd = (a, b) => (b === 0n ? a : gcd(b, a % b));
const reduce = (n, d) => {
  const g = gcd(n, d) || 1n;
  return `${n / g}/${d / g}`;
};
const frac = (s) => {
  const [n, d] = s.split('/').map(BigInt);
  return [n, d];
};

/** @returns {string[]} errors */
export function checkBars(dump, bars) {
  const errors = [];
  const names = Object.keys(dump);
  const lengths = new Set(names.map((n) => dump[n].length));
  if (lengths.size > 1) {
    errors.push(`variables differ in length: ${names.map((n) => `${n} ${dump[n].length}`).join(', ')}`);
  }
  const staves = STAFF_VARS.filter((n) => dump[n]);
  let timesOk = true;
  for (const n of staves) {
    if (dump[n].times.length !== 1) {
      errors.push(`${n} must have exactly one time signature, found ${dump[n].times.length}`);
      timesOk = false;
    }
  }
  if (timesOk && new Set(staves.map((n) => dump[n].times[0])).size > 1) {
    errors.push(`time signatures differ: ${staves.map((n) => `${n} ${dump[n].times[0]}`).join(', ')}`);
    timesOk = false;
  }
  let partialOk = true;
  for (const n of staves) {
    const want = bars.upbeat ? 1 : 0;
    if (dump[n].partials.length !== want) {
      errors.push(
        bars.upbeat
          ? `upbeat declared in entry.yaml, but ${n} has ${dump[n].partials.length} \\partial (expected 1)`
          : `${n} has a \\partial, but entry.yaml declares no upbeat`,
      );
      partialOk = false;
    }
  }
  if (partialOk && new Set(staves.map((n) => dump[n].partials[0])).size > 1) {
    errors.push(`upbeat lengths differ: ${staves.map((n) => `${n} ${dump[n].partials[0]}`).join(', ')}`);
    partialOk = false;
  }
  if (lengths.size === 1 && timesOk && partialOk && staves.length > 0) {
    let [ln, ld] = frac([...lengths][0]);
    if (bars.upbeat) {
      const [pn, pd] = frac(dump[staves[0]].partials[0]);
      ln = ln * pd - pn * ld;
      ld *= pd;
    }
    const [tn, td] = dump[staves[0]].times[0].split('/').map(BigInt);
    const num = ln * td; // bars = (ln/ld) / (tn/td) = num / den
    const den = ld * tn;
    if (num % den !== 0n) {
      errors.push(`the music is not a whole number of bars (${reduce(ln, ld)} whole notes in ${tn}/${td} time)`);
    } else {
      const count = num / den;
      const expected = BigInt(bars.to - bars.from + 1);
      if (count !== expected) {
        errors.push(`bar count ${count} does not match bars ${bars.from}-${bars.to} (${expected})`);
      }
    }
  }
  return errors;
}

const LETTERS = ['c', 'd', 'e', 'f', 'g', 'a', 'h'];
const DURATIONS = new Map([
  [-2, 'longa'],
  [-1, 'breve'],
  [0, 'whole'],
  [1, 'half'],
  [2, 'quarter'],
  [3, 'eighth'],
  [4, 'sixteenth'],
]);

function pitchName(step, alteration, octave) {
  const half = Math.round(altNum(alteration) * 2);
  let base = LETTERS[step];
  if (half > 0) base += 'is'.repeat(half);
  else if (half < 0) {
    if (half === -1 && step === 6) base = 'b';
    else base += (['e', 'a'].includes(base) ? 's' : 'es') + (half < -1 ? 'es'.repeat(-half - 1) : '');
  }
  const marks = octave >= 0 ? "'".repeat(octave) : ','.repeat(-octave);
  return base + marks;
}

/** 'log:dots:n/d' as words, e.g. 'half.' or 'eighth (scale 2/3)'. */
function describeDuration(text) {
  const [log, dots, scale] = text.split(':');
  const name = DURATIONS.get(+log) ?? `1/${2 ** +log}`;
  return `${name}${'.'.repeat(+dots)}${scale === '1/1' ? '' : ` (scale ${scale})`}`;
}

const EVENT_NODES = ['NoteEvent', 'RestEvent', 'SkipEvent', 'MultiMeasureRestMusic', 'MultiMeasureRestEvent'];

/** True for the nodes that count as "event N": chords, and notes, rests and skips outside a chord. */
const isEvent = (node, parent) =>
  node.name === 'EventChord' || (EVENT_NODES.includes(node.name) && parent?.name !== 'EventChord');

/** The node in LilyPond-like words, e.g. "c' half", "rest quarter", "TimeScaledMusic numerator=3 denominator=2". */
function describe(node, octaveShift = 0) {
  const { dur, ...rest } = node.attrs.other;
  const duration = dur === undefined ? '' : describeDuration(dur);
  const extras = Object.entries(rest).map(([k, v]) => `${k}=${v}`);
  const pitched = node.attrs.pitch
    ? pitchName(node.attrs.pitch.step, node.attrs.pitch.alteration, node.attrs.pitch.octave + octaveShift)
    : '';
  if (node.name === 'NoteEvent') return [pitched, duration].filter(Boolean).join(' ');
  if (node.name === 'RestEvent') return `rest ${duration}`;
  if (node.name === 'SkipEvent') return `skip ${duration}`;
  if (node.name === 'EventChord') {
    return ['chord', duration, `of ${node.children.length} elements`].filter(Boolean).join(' ');
  }
  return [node.name, pitched, duration, ...extras].filter(Boolean).join(' ');
}

const comparePitch = (a, b) =>
  a.octave - b.octave || a.step - b.step || altNum(a.alteration) - altNum(b.alteration);

/** Children of a node in comparison order: the notes of a chord are sorted by pitch, unpitched children follow. */
function orderedChildren(node) {
  if (node.name !== 'EventChord') return node.children;
  const pitched = node.children.filter((c) => c.attrs.pitch);
  const rest = node.children.filter((c) => !c.attrs.pitch);
  pitched.sort((x, y) => comparePitch(x.attrs.pitch, y.attrs.pitch));
  return [...pitched, ...rest];
}

const samePitchClass = (a, b) => a.step === b.step && altNum(a.alteration) === altNum(b.alteration);
const sameOther = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

/**
 * Compares two music trees node by node. Returns the first difference as a message without the
 * variable name, or null. ctx = {events, shift}: event counter and octave shift (original minus normalized).
 */
function compareTrees(a, b, ctx, parentA, parentB) {
  if (isEvent(a, parentA) || isEvent(b, parentB)) ctx.events++;
  const at = `event ${Math.max(1, ctx.events)}`;
  if (a.name !== b.name || !sameOther(a.attrs.other, b.attrs.other) || !!a.attrs.pitch !== !!b.attrs.pitch) {
    return `${at}: expected ${describe(b, -(ctx.shift ?? 0))}, found ${describe(a)}`;
  }
  if (a.attrs.pitch) {
    if (!samePitchClass(a.attrs.pitch, b.attrs.pitch)) {
      return `${at}: expected ${describe(b, -(ctx.shift ?? 0))}, found ${describe(a)}`;
    }
    const d = b.attrs.pitch.octave - a.attrs.pitch.octave;
    if (ctx.shift === undefined) ctx.shift = d;
    else if (d !== ctx.shift) {
      return `${at}: expected ${describe(b, -ctx.shift)}, found ${describe(a)} (octave differs from the rest of the entry)`;
    }
  }
  const ca = orderedChildren(a);
  const cb = orderedChildren(b);
  for (let i = 0; i < Math.min(ca.length, cb.length); i++) {
    const err = compareTrees(ca[i], cb[i], ctx, a, b);
    if (err) return err;
  }
  if (ca.length !== cb.length) {
    return `event ${Math.max(1, ctx.events)}: expected ${describe(b, -(ctx.shift ?? 0))} with ${cb.length} elements, found ${ca.length}`;
  }
  return null;
}

/**
 * Two pieces of music are equal when their trees are the same, node by node (see dump.ily for the
 * markings that are left out). Pitches must agree in step and alteration; the octave difference
 * (original minus normalized) must be the same for every pitched node of the entry.
 * @param {object} normalizedDump
 * @param {object} originalDump  already transposed to the normalized key
 * @returns {string[]} errors
 */
export function compareNotes(normalizedDump, originalDump) {
  const errors = [];
  const norm = STAFF_VARS.filter((n) => normalizedDump[n]);
  const orig = STAFF_VARS.filter((n) => originalDump[n]);
  if (norm.join() !== orig.join()) {
    errors.push(`variables differ: normalized has ${norm.join(', ')}, original has ${orig.join(', ')}`);
    return errors;
  }
  const ctx = { events: 0, shift: undefined };
  for (const name of norm) {
    const n = normalizedDump[name].tree;
    const o = originalDump[name].tree;
    if (!n || !o) {
      errors.push(`${name}: no music tree to compare`);
      continue;
    }
    ctx.events = 0;
    const err = compareTrees(n, o, ctx, null, null);
    if (err) errors.push(`${name}, ${err}`);
  }
  return errors;
}

// Log lines that LilyPond prints without a file position. The log of a clean run has none of them.
const UNLOCATED = /^(?:programming error|warning|error|fatal error)\s*:/i;
const FAILED_FILES = /^fatal error: failed files/i; // follows every failed run, adds nothing

export async function runCheck(entry, kind, text, variables, run) {
  const label = `${entry.dir}/${kind}.ly`;
  const main = dumpSource(kind, ENTRY_FILE, variables, entry.meta.original_key);
  const r = await run([
    { path: 'main.ly', content: main },
    { path: 'dump.ily', content: DUMP_ILY },
    { path: ENTRY_FILE, content: text },
  ]);
  // A broken entry file derails the generated main file; report only the entry file's own diagnostics then.
  const all = [...r.errors, ...r.warnings];
  const own = all.filter((d) => d.file === ENTRY_FILE);
  const errors = (own.length ? own : all).map(
    (d) => `${label}: line ${d.file === ENTRY_FILE ? d.line : `${d.line} of ${d.file}`}: ${d.message}`,
  );
  for (const line of r.log.split(/\r?\n/)) {
    if (UNLOCATED.test(line) && !FAILED_FILES.test(line)) errors.push(`${label}: ${line.trim()}`);
  }
  const dump = parseDump(r.log);
  const missing = variables.filter((v) => !dump[v]?.length || !dump[v].tree || !dump[v].balanced);
  return { errors, dump, missing };
}

/** Runs LilyPond for both files of an entry and returns all errors, each starting with the entry's dir. */
export async function checkEntryMusic(rootDir, entry) {
  if (!entry.meta) return [`${entry.dir}: entry.yaml has no usable metadata, the music was not checked`];
  const texts = {};
  for (const kind of ['normalized', 'original']) {
    texts[kind] = readFileSync(join(rootDir, entry.dir, `${kind}.ly`), 'utf8');
  }
  return checkEntryTexts(entry, texts);
}

/**
 * The check behind checkEntryMusic, for file contents given as {normalized, original}.
 * @param {{dir: string, meta?: object}} entry
 * @param {{run?: Function}} [options]  run replaces runLily (for tests)
 */
export async function checkEntryTexts(entry, texts, { run = runLily } = {}) {
  if (!entry.meta) return [`${entry.dir}: entry.yaml has no usable metadata, the music was not checked`];
  const errors = [];
  const vars = {};
  for (const kind of ['normalized', 'original']) {
    const s = checkSource(texts[kind], kind, entry.meta.original_key);
    for (const e of s.errors) errors.push(`${entry.dir}/${kind}.ly: ${e}`);
    vars[kind] = s.variables;
  }
  if (errors.length) return errors;

  const dumps = {};
  const missing = {};
  for (const kind of ['normalized', 'original']) {
    const r = await runCheck(entry, kind, texts[kind], vars[kind], run);
    errors.push(...r.errors);
    dumps[kind] = r.dump;
    missing[kind] = r.missing;
    if (!r.missing.length) {
      for (const e of checkBars(r.dump, entry.meta.bars)) errors.push(`${entry.dir}/${kind}.ly: ${e}`);
    }
  }
  // Never pass without having checked.
  if (!errors.length) {
    for (const kind of ['normalized', 'original']) {
      for (const v of missing[kind]) {
        errors.push(`${entry.dir}/${kind}.ly: the dump of variable ${v} is incomplete, the music was not checked`);
      }
    }
  }
  if (!missing.normalized.length && !missing.original.length && !entry.meta.simplified) {
    for (const e of compareNotes(dumps.normalized, dumps.original)) errors.push(`${entry.dir}: ${e}`);
  }
  return errors;
}

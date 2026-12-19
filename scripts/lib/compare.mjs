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
 *  It includes dump.ily and the entry file, dumps every variable in `variables`, and ends with a
 *  \score that puts every variable in its context, so that LilyPond typesets the music and
 *  reports bar-check and other warnings. For kind 'original' the dumped music of upper, lower
 *  and pedal is wrapped in \transpose <tonic> <normalizedTonic>; the \score uses the
 *  untransposed music. */
export function dumpSource(kind, entryFileName, variables, originalKey) {
  const has = (v) => variables.includes(v);
  const lines = ['\\version "2.26.0"', '\\include "dump.ily"', `\\include "${entryFileName}"`];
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
 * Parses the KDZ lines of a LilyPond log. Notes of a chord are sorted ascending.
 * Event: {kind: 'note', step, alteration (string), octave, log, dots} or {kind: 'rest', log, dots}.
 * @returns {Record<string, {length: string, times: string[], partials: string[], events: object[]}>}
 */
export function parseDump(log) {
  const result = {};
  let pending = null; // {name, left, notes}
  const flush = () => {
    if (!pending) return;
    pending.notes.sort(
      (a, b) =>
        a.octave - b.octave || a.step - b.step || altNum(a.alteration) - altNum(b.alteration),
    );
    result[pending.name].events.push(...pending.notes);
    pending = null;
  };
  for (const raw of log.split(/\r?\n/)) {
    const at = raw.indexOf('KDZ|');
    if (at < 0) continue;
    const [, name, what, ...f] = raw.slice(at).trim().split('|');
    const v = (result[name] ??= { length: '', times: [], partials: [], events: [] });
    if (what === 'note') {
      const note = { kind: 'note', step: +f[0], alteration: f[1], octave: +f[2], log: +f[3], dots: +f[4] };
      if (pending && pending.left > 0) {
        pending.notes.push(note);
        if (--pending.left === 0) flush();
      } else {
        v.events.push(note);
      }
      continue;
    }
    flush();
    if (what === 'length') v.length = f[0];
    else if (what === 'time') v.times.push(`${f[0]}/${f[1]}`);
    else if (what === 'partial') v.partials.push(f[0]);
    else if (what === 'chord') pending = { name, left: +f[0], notes: [] };
    else if (what === 'rest') v.events.push({ kind: 'rest', log: +f[0], dots: +f[1] });
  }
  flush();
  return result;
}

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
      errors.push(`the music is not a whole number of bars (${ln}/${ld} whole notes in ${tn}/${td} time)`);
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
const DURATIONS = ['whole', 'half', 'quarter', 'eighth', 'sixteenth'];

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

function describe(e, octaveShift = 0) {
  const dur = `${DURATIONS[e.log] ?? `1/${2 ** e.log}`}${'.'.repeat(e.dots)}`;
  if (e.kind === 'rest') return `rest ${dur}`;
  return `${pitchName(e.step, e.alteration, e.octave + octaveShift)} ${dur}`;
}

const sameAlt = (a, b) => altNum(a) === altNum(b);

/**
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
  let shift; // original minus normalized octave, set by the first note
  for (const name of norm) {
    const n = normalizedDump[name].events;
    const o = originalDump[name].events;
    if (n.length !== o.length) {
      errors.push(`${name}: normalized has ${n.length} events, original has ${o.length}`);
      continue;
    }
    for (let i = 0; i < n.length; i++) {
      const a = n[i];
      const b = o[i];
      const same =
        a.kind === b.kind &&
        a.log === b.log &&
        a.dots === b.dots &&
        (a.kind === 'rest' || (a.step === b.step && sameAlt(a.alteration, b.alteration)));
      if (!same) {
        errors.push(`${name}, event ${i + 1}: expected ${describe(b, -(shift ?? 0))}, found ${describe(a)}`);
        break;
      }
      if (a.kind === 'note') {
        const d = b.octave - a.octave;
        if (shift === undefined) shift = d;
        else if (d !== shift) {
          errors.push(`${name}, event ${i + 1}: expected ${describe(b, -shift)}, found ${describe(a)} (octave differs from the rest of the entry)`);
          break;
        }
      }
    }
  }
  return errors;
}

async function runCheck(rootDir, entry, kind, text, variables) {
  const label = `${entry.dir}/${kind}.ly`;
  const main = dumpSource(kind, ENTRY_FILE, variables, entry.meta.original_key);
  const r = await runLily([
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
  const dump = parseDump(r.log);
  const complete = variables.every((v) => dump[v]?.length);
  return { errors, dump, complete };
}

/** Runs LilyPond for both files of an entry and returns all errors, each starting with the entry's dir. */
export async function checkEntryMusic(rootDir, entry) {
  if (!entry.meta) return [];
  const errors = [];
  const texts = {};
  const vars = {};
  for (const kind of ['normalized', 'original']) {
    texts[kind] = readFileSync(join(rootDir, entry.dir, `${kind}.ly`), 'utf8');
    const s = checkSource(texts[kind], kind, entry.meta.original_key);
    for (const e of s.errors) errors.push(`${entry.dir}/${kind}.ly: ${e}`);
    vars[kind] = s.variables;
  }
  if (errors.length) return errors;

  const dumps = {};
  const complete = {};
  for (const kind of ['normalized', 'original']) {
    const r = await runCheck(rootDir, entry, kind, texts[kind], vars[kind]);
    errors.push(...r.errors);
    dumps[kind] = r.dump;
    complete[kind] = r.complete;
    if (r.complete) {
      for (const e of checkBars(r.dump, entry.meta.bars)) errors.push(`${entry.dir}/${kind}.ly: ${e}`);
    }
  }
  if (complete.normalized && complete.original && !entry.meta.simplified) {
    for (const e of compareNotes(dumps.normalized, dumps.original)) errors.push(`${entry.dir}: ${e}`);
  }
  return errors;
}

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkSource } from './lysource.mjs';
import { licenceName } from './licences.mjs';
import { parseKey } from './keys.mjs';

export const CADENCE_TYPE_NAMES = {
  ganzschluss: 'Ganzschluss',
  halbschluss: 'Halbschluss',
  trugschluss: 'Trugschluss',
  plagalschluss: 'Plagalschluss',
  'phrygischer-halbschluss': 'Phrygischer Halbschluss',
  neapolitaner: 'Neapolitaner',
  'uebermaessiger-sextakkord': 'Übermäßiger Sextakkord',
  quartsextvorhalt: 'Quartsextvorhalt',
  vorhalt: 'Vorhalt',
  zwischendominante: 'Zwischendominante',
  sequenz: 'Sequenz',
  orgelpunkt: 'Orgelpunkt',
  chromatik: 'Chromatik',
  modulation: 'Modulation',
};

export const EPOCH_NAMES = {
  barock: 'Barock',
  klassik: 'Klassik',
  romantik: 'Romantik',
  spaetromantik: 'Spätromantik',
  moderne: 'Moderne',
};

export const INSTRUMENT_NAMES = { orgel: 'Orgel', klavier: 'Klavier' };

/** Display name from a table; a missing name is an error, never "undefined" in the book. */
function nameOf(table, kind, key) {
  if (!Object.hasOwn(table, key)) {
    throw new Error(`no display name for ${kind} "${key}": add it to the table in scripts/lib/book.mjs`);
  }
  return table[key];
}

/** A LilyPond string literal; escapes backslash and double quote. */
const str = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

function barsLabel({ from, to, upbeat }) {
  const range = from === to ? `${from}` : `${from}–${to}`;
  return upbeat ? `Auftakt zu T. ${range}` : `T. ${range}`;
}

const germanDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
};

const read = (rootDir, dir, name) => readFileSync(join(rootDir, dir, name), 'utf8');

const LEGEND = [
  'Ziffern unter dem Bass (Generalbass): Sie geben die Intervalle über dem Basston an, die in den',
  'Oberstimmen erklingen. Eine 6 meint Terz und Sexte (Sextakkord), 6 und 4 darunter den Quartsextakkord,',
  'eine 7 die Septime. Fehlt eine Ziffer, steht der Dreiklang in Grundstellung. Ein Kreuz oder b neben',
  'der Ziffer erhöht oder erniedrigt das Intervall; ein Kreuz allein meint die erhöhte Terz.',
  '',
  'Römische Zahlen: Sie bezeichnen die Stufe der Tonart, auf der der Akkord steht. Große Zahlen (V) sind',
  'Durakkorde, kleine (ii) Mollakkorde. I ist die Tonika, V die Dominante, IV die Subdominante.',
  'Die Auszüge stehen normiert in C-Dur oder a-Moll; das Original folgt darunter in der echten Tonart.',
];

/**
 * Generates the LilyPond book for all entries.
 * @param {object[]} entries  from loadEntries (error-free), sorted
 * @param {string} rootDir
 * @param {{date?: string, version?: string}} [options]  date printed on the title page (ISO date;
 *   default today); version (vMAJOR.MINOR.PATCH) printed there too when given
 * @returns {{files: {path: string, content: string}[]}} generated main file first, then every
 *   entry's two .ly files under their paths relative to rootDir
 */
export function bookSource(entries, rootDir, options = {}) {
  const date = options.date ?? new Date().toISOString().slice(0, 10);
  const files = [];
  const out = [];
  const w = (line = '') => out.push(line);

  const entryText = (e, withTypes) => {
    const m = e.meta;
    const head = `${m.composer} · ${m.piece} · ${barsLabel(m.bars)}`;
    return withTypes ? `${head} · ${nameOf(INSTRUMENT_NAMES, 'instrument', m.instrument)}` : head;
  };
  const label = (i) => `kdzentry${i + 1}`;

  w('\\version "2.26.0"');
  w('\\language "deutsch"');
  w();
  w('\\paper {');
  w(`  tocTitleMarkup = \\markup \\column { \\fontsize #4 \\bold ${str('Inhalt')} \\vspace #0.5 }`);
  w("  tocItemMarkup = \\markup { \\fill-line { \\override #'(line-width . 56) \\fromproperty #'toc:text \\fromproperty #'toc:page } }");
  w('}');
  w();
  w('\\bookpart {');
  w('  \\markup \\column {');
  w('    \\vspace #6');
  w(`    \\fontsize #8 \\bold ${str('Kadenzen')}`);
  w('    \\vspace #1');
  w(`    \\fontsize #2 ${str(`${entries.length} ${entries.length === 1 ? 'Eintrag' : 'Einträge'}`)}`);
  if (options.version !== undefined) w(`    \\fontsize #2 ${str(`Version ${options.version}`)}`);
  w(`    \\fontsize #2 ${str(`Stand: ${germanDate(date)}`)}`);
  w('  }');
  w('}');
  w('\\bookpart {');
  w(`  \\markup \\fontsize #4 \\bold ${str('Legende')}`);
  w('  \\markup \\column {');
  w('    \\vspace #1');
  for (const line of LEGEND) w(line === '' ? '    \\vspace #1' : `    ${str(line)}`);
  w('  }');
  w('}');
  w('\\bookpart { \\markuplist \\table-of-contents }');
  w();

  let prev;
  entries.forEach((e, i) => {
    const m = e.meta;
    const norm = read(rootDir, e.dir, 'normalized.ly');
    const orig = read(rootDir, e.dir, 'original.ly');
    files.push({ path: `${e.dir}/normalized.ly`, content: norm });
    files.push({ path: `${e.dir}/original.ly`, content: orig });
    const nv = checkSource(norm, 'normalized', m.original_key).variables;
    const ov = checkSource(orig, 'original', m.original_key).variables;

    w(`% ${e.dir}`);
    w(`\\include "${e.dir}/normalized.ly"`);
    w('kdzNormUpper = \\upper');
    w('kdzNormLower = \\lower');
    if (nv.includes('pedal')) w('kdzNormPedal = \\pedal');
    w('kdzFiguredBass = \\figuredBass');
    if (nv.includes('numerals')) w('kdzNumerals = \\numerals');
    w(`\\include "${e.dir}/original.ly"`);

    const toc = `${nameOf(EPOCH_NAMES, 'epoch', m.epoch)} · ${entryText(e, false)}`;
    const types = `[${m.types.map((t) => nameOf(CADENCE_TYPE_NAMES, 'cadence type', t)).join(', ')}]`;
    const keyName = parseKey(m.original_key).display;

    w('\\bookpart {');
    if (!prev || prev.meta.epoch !== m.epoch) {
      w(`  \\markup \\fontsize #4 \\bold ${str(nameOf(EPOCH_NAMES, 'epoch', m.epoch))}`);
    }
    if (!prev || prev.meta.epoch !== m.epoch || prev.meta.composer !== m.composer) {
      w(`  \\markup \\fontsize #2 \\bold ${str(m.composer)}`);
    }
    w(`  \\markup \\bold \\wordwrap-string ${str(entryText(e, true))}`);
    w(`  \\markup \\fill-line { \\null \\small ${str(types)} }`);
    w('  \\score {');
    w('    <<');
    w('      \\new PianoStaff <<');
    w(`        \\new Staff { \\tocItem \\markup \\wordwrap-string ${str(toc)} \\label #'${label(i)} \\kdzNormUpper }`);
    w('        \\new Staff \\kdzNormLower');
    w('      >>');
    if (nv.includes('pedal')) w('      \\new Staff \\kdzNormPedal');
    w('      \\new FiguredBass \\kdzFiguredBass');
    if (nv.includes('numerals')) w('      \\new Lyrics \\kdzNumerals');
    w('    >>');
    w('    \\layout { }');
    w('  }');
    w('  \\markup \\vspace #0.5');
    w(`  \\markup \\wordwrap-string ${str(m.analysis)}`);
    w('  \\markup \\vspace #0.5');
    w(`  \\markup \\italic ${str(`Original (${keyName})`)}`);
    w('  \\score {');
    w('    <<');
    w('      \\new PianoStaff <<');
    w('        \\new Staff \\upper');
    w('        \\new Staff \\lower');
    w('      >>');
    if (ov.includes('pedal')) w('      \\new Staff \\pedal');
    w('    >>');
    w('    \\layout { }');
    w('  }');
    w(`  \\markup \\small \\wordwrap-string ${str(`${m.attribution} · Lizenz: ${licenceName(m.license)}`)}`);
    w('}');
    w();
    prev = e;
  });

  // Index by cadence type
  w('\\bookpart {');
  w(`  \\markup \\fontsize #4 \\bold ${str('Register nach Kadenztyp')}`);
  for (const [type, name] of Object.entries(CADENCE_TYPE_NAMES)) {
    const hits = entries.map((e, i) => ({ e, i })).filter(({ e }) => e.meta.types.includes(type));
    if (hits.length === 0) continue;
    w(`  \\markup \\bold ${str(name)}`);
    for (const { e, i } of hits) {
      w(`  \\markup \\fill-line { \\override #'(line-width . 56) \\wordwrap-string ${str(entryText(e, false))} \\page-ref #'${label(i)} "0" "?" }`);
    }
  }
  w('}');

  // Sources and licences
  w('\\bookpart {');
  w(`  \\markup \\fontsize #4 \\bold ${str('Quellen und Lizenzen')}`);
  for (const e of entries) {
    const m = e.meta;
    w('  \\markup \\column {');
    w('    \\vspace #0.5');
    w(`    \\bold \\wordwrap-string ${str(entryText(e, false))}`);
    w(`    \\small \\wordwrap-string ${str(m.source.edition)}`);
    if (m.source.imslp !== undefined) {
      w(`    \\small \\wordwrap-string ${str(`IMSLP: ${m.source.imslp} #${m.source.imslp_file}`)}`);
    }
    w(`    \\small ${str(`Lizenz der Quelle: ${licenceName(m.source.license)}`)}`);
    w(`    \\small ${str(`Lizenz dieses Auszugs: ${licenceName(m.license)}`)}`);
    if (m.license_decision !== undefined) {
      w(`    \\small \\wordwrap-string ${str(`Entscheidung: ${m.license_decision}`)}`);
    }
    w('  }');
  }
  w('}');

  return { files: [{ path: 'kadenzen.ly', content: out.join('\n') + '\n' }, ...files] };
}

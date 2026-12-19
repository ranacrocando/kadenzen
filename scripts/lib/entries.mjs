import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { parse as parseYaml } from 'yaml';
import { checkLicences } from './licences.mjs';
import { checkAttributionComments } from './lysource.mjs';

const SCHEMA_PATH = fileURLToPath(new URL('../../schema/entry.schema.json', import.meta.url));
const schema = JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'));
const EPOCHS = schema.properties.epoch.enum;
const validate = new Ajv2020({ allErrors: true }).compile(schema);

const NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const FILES = ['entry.yaml', 'normalized.ly', 'original.ly'];
const MAX_BAR_SPAN = 3;

const subdirs = (p) =>
  readdirSync(p, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

function formatAjvError(e) {
  const path = e.instancePath || '(root)';
  if (e.keyword === 'additionalProperties') {
    return `${path}: unknown key "${e.params.additionalProperty}"`;
  }
  if (e.keyword === 'required') {
    return `${path}: missing required field "${e.params.missingProperty}"`;
  }
  return `${path} ${e.message}`;
}

function loadEntry(rootDir, epoch, composerSlug, slug) {
  const dir = `entries/${epoch}/${composerSlug}/${slug}`;
  const abs = join(rootDir, dir);
  const errors = [];
  const fail = (msg) => errors.push(`${dir}: ${msg}`);
  let meta;

  for (const [label, name] of [['epoch', epoch], ['composer', composerSlug], ['slug', slug]]) {
    if (!NAME_RE.test(name)) fail(`folder name "${name}" (${label}) must match [a-z0-9]+(-[a-z0-9]+)*`);
  }

  // Only regular files count; directories and symbolic links are reported by checkEntriesTree.
  const files = readdirSync(abs, { withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => d.name)
    .sort();
  const missing = FILES.filter((f) => !files.includes(f));
  const extra = files.filter((f) => !FILES.includes(f));
  for (const f of missing) fail(`missing file ${f}`);
  if (extra.length) fail(`folder must contain exactly ${FILES.join(', ')}; unexpected: ${extra.join(', ')}`);

  if (!missing.includes('entry.yaml')) {
    let parsed;
    const yamlText = readFileSync(join(abs, 'entry.yaml'), 'utf8');
    const schemaLine = /^# yaml-language-server: \$schema=(\S+)[ \t]*$/.exec(yamlText.split(/\r?\n/, 1)[0]);
    const target = schemaLine?.[1];
    const resolves =
      target !== undefined &&
      !isAbsolute(target) &&
      !/^[a-z][a-z0-9+.-]*:/i.test(target) &&
      basename(target) === 'entry.schema.json' &&
      existsSync(resolve(abs, target)) &&
      statSync(resolve(abs, target)).isFile();
    if (!resolves) {
      fail(
        'the first line of entry.yaml must be "# yaml-language-server: $schema=<relative path>" and the path must lead to an existing entry.schema.json',
      );
    }
    try {
      parsed = parseYaml(yamlText);
    } catch (err) {
      fail(`entry.yaml is not valid YAML: ${err.message.split('\n')[0]}`);
    }
    if (parsed !== undefined) {
      if (!validate(parsed)) {
        for (const e of validate.errors) fail(`entry.yaml ${formatAjvError(e)}`);
      }
      if (parsed && typeof parsed === 'object') meta = parsed;
    }
  }

  if (meta) {
    if (typeof meta.epoch === 'string' && meta.epoch !== epoch) {
      fail(`epoch "${meta.epoch}" does not match folder "${epoch}"`);
    }
    for (const msg of checkLicences(meta)) fail(msg);
    if (typeof meta.attribution === 'string' && typeof meta.license === 'string') {
      for (const name of ['normalized.ly', 'original.ly']) {
        if (!files.includes(name)) continue;
        const text = readFileSync(join(abs, name), 'utf8');
        for (const msg of checkAttributionComments(text, meta)) fail(`${name}: ${msg}`);
      }
    }
    const bars = meta.bars;
    if (bars && Number.isInteger(bars.from) && Number.isInteger(bars.to)) {
      if (bars.to < bars.from) fail(`bars.to (${bars.to}) must be >= bars.from (${bars.from})`);
      else if (bars.to - bars.from > MAX_BAR_SPAN) {
        fail(`bars span too long: ${bars.from}-${bars.to} (at most ${MAX_BAR_SPAN + 1} bars)`);
      }
      if (!slug.endsWith(`-t${bars.from}`)) fail(`slug "${slug}" must end in -t${bars.from} (bars.from)`);
    }
  }

  return { dir, epoch, composerSlug, slug, meta, errors };
}

function sortKey(e) {
  const m = e.meta ?? {};
  const idx = EPOCHS.indexOf(typeof m.epoch === 'string' ? m.epoch : e.epoch);
  const epochIdx = idx >= 0 ? idx : EPOCHS.indexOf(e.epoch) >= 0 ? EPOCHS.indexOf(e.epoch) : EPOCHS.length;
  const from = Number.isInteger(m.bars?.from) ? m.bars.from : 0;
  return [epochIdx, e.composerSlug, String(m.piece ?? ''), Number.isInteger(m.order) ? m.order : from];
}

function compare(a, b) {
  const ka = sortKey(a);
  const kb = sortKey(b);
  for (let i = 0; i < ka.length; i++) {
    if (ka[i] < kb[i]) return -1;
    if (ka[i] > kb[i]) return 1;
  }
  return a.dir < b.dir ? -1 : a.dir > b.dir ? 1 : 0;
}

/**
 * Checks the shape of everything below rootDir/entries. Only entry folders (entries/<epoch>/<composer>/<slug>/)
 * with their files may exist there, plus entries/.gitkeep. Reported: every other file (a photo of a printed
 * edition must never be committed), every directory below an entry folder, every symbolic link.
 * Independent of loadEntries so that it also works when there are no entries.
 * @param {string} rootDir
 * @returns {string[]} messages that start with the path relative to rootDir
 */
export function checkEntriesTree(rootDir) {
  const errors = [];
  const base = join(rootDir, 'entries');
  let top;
  try {
    top = lstatSync(base);
  } catch {
    return errors;
  }
  if (top.isSymbolicLink()) return ['entries: symbolic link not allowed'];
  if (!top.isDirectory()) return ['entries: must be a directory'];
  const LEVELS = ['epoch folder', 'composer folder', 'entry folder'];
  const walk = (rel, level) => {
    const names = readdirSync(join(rootDir, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
    for (const d of names) {
      const path = `${rel}/${d.name}`;
      if (d.isSymbolicLink()) errors.push(`${path}: symbolic link not allowed below entries/`);
      else if (d.isDirectory()) {
        if (level < LEVELS.length) walk(path, level + 1);
        else errors.push(`${path}: directory not allowed inside an entry folder`);
      } else if (level === LEVELS.length) {
        // files of an entry folder: names are checked by loadEntry
      } else if (!(level === 0 && d.name === '.gitkeep' && d.isFile())) {
        errors.push(`${path}: file not allowed here; below entries/ only entry folders (<epoch>/<composer>/<slug>/) and entries/.gitkeep may exist`);
      }
    }
  };
  walk('entries', 0);
  return errors;
}

/**
 * Finds, loads and validates all entries below rootDir/entries.
 * @param {string} rootDir
 * @returns {{dir: string, epoch: string, composerSlug: string, slug: string, meta: object|undefined, errors: string[]}[]} sorted
 */
export function loadEntries(rootDir) {
  const base = join(rootDir, 'entries');
  if (!existsSync(base) || !statSync(base).isDirectory()) return [];
  const result = [];
  for (const epoch of subdirs(base)) {
    for (const composerSlug of subdirs(join(base, epoch))) {
      for (const slug of subdirs(join(base, epoch, composerSlug))) {
        result.push(loadEntry(rootDir, epoch, composerSlug, slug));
      }
    }
  }
  result.sort(compare);
  checkComposerSpellings(result);
  return result;
}

/** Entries in one <epoch>/<composer> folder must spell the composer alike, or the book repeats the heading. */
function checkComposerSpellings(entries) {
  const first = new Map();
  for (const e of entries) {
    if (typeof e.meta?.composer !== 'string') continue;
    const key = `${e.epoch}/${e.composerSlug}`;
    const seen = first.get(key);
    if (!seen) first.set(key, e);
    else if (seen.meta.composer !== e.meta.composer) {
      e.errors.push(
        `${e.dir}: composer "${e.meta.composer}" differs from "${seen.meta.composer}" in ${seen.dir}; all entries in entries/${key} must spell the composer alike`,
      );
    }
  }
}

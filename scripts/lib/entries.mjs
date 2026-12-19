import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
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

  const files = readdirSync(abs).sort();
  const missing = FILES.filter((f) => !files.includes(f));
  const extra = files.filter((f) => !FILES.includes(f));
  for (const f of missing) fail(`missing file ${f}`);
  if (extra.length) fail(`folder must contain exactly ${FILES.join(', ')}; unexpected: ${extra.join(', ')}`);

  if (!missing.includes('entry.yaml')) {
    let parsed;
    try {
      parsed = parseYaml(readFileSync(join(abs, 'entry.yaml'), 'utf8'));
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
  return result.sort(compare);
}

// Licence rules of an entry (design spec, section 3.5). Pure functions, no file access.

const NAMES = {
  'public-domain': 'gemeinfrei',
  'cc0-1.0': 'CC0 1.0',
  'cc-by-3.0': 'CC BY 3.0',
  'cc-by-4.0': 'CC BY 4.0',
  'cc-by-sa-3.0': 'CC BY-SA 3.0',
  'cc-by-sa-4.0': 'CC BY-SA 4.0',
  'cc-by-nc-3.0': 'CC BY-NC 3.0',
  'cc-by-nc-4.0': 'CC BY-NC 4.0',
  'cc-by-nc-sa-3.0': 'CC BY-NC-SA 3.0',
  'cc-by-nc-sa-4.0': 'CC BY-NC-SA 4.0',
  'cc-by-nd-3.0': 'CC BY-ND 3.0',
  'cc-by-nd-4.0': 'CC BY-ND 4.0',
  'cc-by-nc-nd-3.0': 'CC BY-NC-ND 3.0',
  'cc-by-nc-nd-4.0': 'CC BY-NC-ND 4.0',
  'all-rights-reserved': 'urheberrechtlich geschützt',
  unknown: 'unbekannt',
};

/** German display name of a licence identifier. Throws for an identifier that is not in the schema lists. */
export function licenceName(id) {
  if (!Object.hasOwn(NAMES, id)) throw new Error(`unknown licence identifier: ${id}`);
  return NAMES[id];
}

const isString = (v) => typeof v === 'string' && v !== '';

/**
 * Checks the licence rules on the metadata of an entry. Fields that are missing or have the wrong
 * type are the schema's business and give no message here.
 * @param {object} meta  parsed entry.yaml
 * @returns {string[]} messages, without the entry's dir
 */
export function checkLicences(meta) {
  const errors = [];
  const source = meta?.source;
  if (!source || typeof source !== 'object') return errors;

  const hasUrl = source.imslp !== undefined;
  const hasFile = source.imslp_file !== undefined;
  if (hasUrl && !hasFile) errors.push('source.imslp needs source.imslp_file');
  if (hasFile && !hasUrl) errors.push('source.imslp_file needs source.imslp');

  const src = source.license;
  if (!isString(src)) return errors;
  const entry = meta.license;

  // The rules are independent: a source licence can fall under more than one of them.
  if (src.includes('-sa-')) {
    if (isString(entry) && entry !== src) {
      errors.push(`source licence ${src} is share-alike: license must be ${src}, found ${entry}`);
    }
  } else if (src.includes('-nc-')) {
    if (isString(entry) && !entry.includes('-nc-')) {
      errors.push(`source licence ${src} is non-commercial: license must contain -nc-, found ${entry}`);
    }
  }
  if (src.includes('-nd-') || src === 'unknown') {
    if (!isString(meta.license_decision) || meta.license_decision.trim() === '') {
      errors.push(
        `source licence ${src} needs the owner's decision: the owner must decide and state the decision in their own words; only then is license_decision added`,
      );
    }
  }
  return errors;
}

// Allowed keys. Tonics use German LilyPond note names:
// 'b' is B flat, 'h' is B, 'es' is E flat, 'as' is A flat.
const MAJOR_TONICS = ['c', 'g', 'd', 'a', 'e', 'h', 'fis', 'cis', 'f', 'b', 'es', 'as', 'des', 'ges', 'ces'];
const MINOR_TONICS = ['a', 'e', 'h', 'fis', 'cis', 'gis', 'dis', 'ais', 'd', 'g', 'c', 'f', 'b', 'es', 'as'];

export const KEYS = [
  ...MAJOR_TONICS.map((t) => `${t}-dur`),
  ...MINOR_TONICS.map((t) => `${t}-moll`),
];

/**
 * Parses a German key name such as 'fis-moll' or 'b-dur'.
 * @param {string} name
 * @returns {{tonic: string, mode: 'major'|'minor', display: string, normalizedTonic: 'c'|'a'}}
 */
export function parseKey(name) {
  if (!KEYS.includes(name)) {
    throw new Error(`Unknown key: ${name}`);
  }
  const [tonic, suffix] = name.split('-');
  if (suffix === 'dur') {
    return {
      tonic,
      mode: 'major',
      display: `${tonic[0].toUpperCase()}${tonic.slice(1)}-Dur`,
      normalizedTonic: 'c',
    };
  }
  return {
    tonic,
    mode: 'minor',
    display: `${tonic}-Moll`,
    normalizedTonic: 'a',
  };
}

/** LilyPond key statement for the key, e.g. '\key fis \minor'. */
export function keyStatement(name) {
  const { tonic, mode } = parseKey(name);
  return `\\key ${tonic} \\${mode === 'major' ? 'major' : 'minor'}`;
}

/** LilyPond key statement for the normalized key (C major or A minor). */
export function normalizedKeyStatement(name) {
  const { normalizedTonic, mode } = parseKey(name);
  return `\\key ${normalizedTonic} \\${mode === 'major' ? 'major' : 'minor'}`;
}

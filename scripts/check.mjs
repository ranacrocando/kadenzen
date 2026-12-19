import { existsSync, statSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEntries, checkEntriesTree } from './lib/entries.mjs';
import { checkEntryMusic } from './lib/compare.mjs';
import { disposeEngine } from './lib/engine.mjs';

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));

/** Checks all entries below rootDir. Entries with metadata or folder errors skip the music checks. */
export async function runChecks(rootDir) {
  if (!existsSync(rootDir) || !statSync(rootDir).isDirectory()) {
    throw new Error(`not a directory: ${rootDir}`);
  }
  const entries = loadEntries(rootDir);
  const errors = checkEntriesTree(rootDir); // also reported when there are no entries
  try {
    for (const entry of entries) {
      if (entry.errors.length) errors.push(...entry.errors);
      else errors.push(...(await checkEntryMusic(rootDir, entry)));
    }
  } finally {
    disposeEngine();
  }
  return { entryCount: entries.length, errors };
}

async function main() {
  try {
    const rootDir = process.argv[2] ? resolve(process.argv[2]) : REPO_ROOT;
    const { entryCount, errors } = await runChecks(rootDir);
    for (const e of errors) console.log(e);
    console.log(`${entryCount} entries, ${errors.length} errors`);
    process.exitCode = errors.length > 0 ? 1 : 0;
  } catch (err) {
    console.error(err?.message ?? String(err));
    process.exitCode = 2;
  } finally {
    disposeEngine();
  }
}

const isEntryPoint = (() => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();
if (isEntryPoint) await main();

import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runChecks } from './check.mjs';
import { loadEntries } from './lib/entries.mjs';
import { bookSource } from './lib/book.mjs';
import { runLily, disposeEngine } from './lib/engine.mjs';

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT_FILE = join(REPO_ROOT, 'out', 'kadenzen-kobo-sage.pdf');

const PT_TO_MM = 25.4 / 72;
const round1 = (n) => Math.round(n * 10) / 10;

const VERSION_PATTERN = /^v[0-9]+\.[0-9]+\.[0-9]+$/;

async function main() {
  const version = process.env.KADENZEN_VERSION;
  if (version !== undefined && version !== '' && !VERSION_PATTERN.test(version)) {
    console.error(`KADENZEN_VERSION must look like v1.2.3, got "${version}"`);
    return 2;
  }
  const rootDir = process.argv[2] ? resolve(process.argv[2]) : REPO_ROOT;
  if (!existsSync(rootDir) || !statSync(rootDir).isDirectory()) {
    console.error(`not a directory: ${rootDir}`);
    return 2;
  }

  const { entryCount, errors } = await runChecks(rootDir);
  if (errors.length > 0) {
    for (const e of errors) console.log(e);
    console.log(`${entryCount} entries, ${errors.length} errors; no book built`);
    return 1;
  }

  const { files } = bookSource(loadEntries(rootDir), rootDir, version ? { version } : {});
  const r = await runLily(files);
  const logProblems = r.log.split(/\r?\n/).filter((l) => /\b(warning|error):/.test(l));
  const problems = [
    ...r.errors.map((d) => `error: ${d.message}`),
    ...r.warnings.map((d) => `warning: ${d.message}`),
    ...logProblems.filter((l) => !r.errors.concat(r.warnings).some((d) => l.includes(d.message))),
  ];
  if (problems.length > 0 || !r.pdf) {
    for (const p of problems) console.log(p);
    if (!r.pdf) console.log('no PDF produced');
    return 1;
  }

  mkdirSync(join(REPO_ROOT, 'out'), { recursive: true });
  writeFileSync(OUT_FILE, r.pdf);
  const text = Buffer.from(r.pdf).toString('latin1');
  const pages = (text.match(/\/Type \/Page(?![a-zA-Z])/g) ?? []).length;
  const box = /\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(text);
  const size = box
    ? `${round1((box[3] - box[1]) * PT_TO_MM)} x ${round1((box[4] - box[2]) * PT_TO_MM)} mm`
    : 'unknown size';
  console.log(`${entryCount} entries, ${pages} pages, ${size}`);
  console.log(OUT_FILE);
  return 0;
}

try {
  process.exitCode = await main();
} catch (err) {
  console.error(err?.message ?? String(err));
  process.exitCode = 2;
} finally {
  disposeEngine();
}

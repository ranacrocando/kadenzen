import { convert } from '@lily-on-eink/core';
import { createWasmEngine } from '@lily-on-eink/engine-wasm';

let engine;

/**
 * Runs one LilyPond source (kobo-sage, organ profile).
 * @param {{path: string, content: string}[]} files  main file first
 * @returns {Promise<{pdf: Uint8Array|undefined, errors: object[], warnings: object[], log: string}>}
 */
export async function runLily(files) {
  engine ??= createWasmEngine();
  const main = files[0].path;
  const { outputs, diagnostics, logs } = await convert(
    files,
    { device: 'kobo-sage', profile: 'organ', keepTagline: false, mainFiles: [main] },
    engine,
  );
  return {
    pdf: outputs[0]?.pdf,
    errors: diagnostics.filter((d) => d.severity === 'error'),
    warnings: diagnostics.filter((d) => d.severity === 'warning'),
    log: Object.values(logs).join('\n'),
  };
}

export function disposeEngine() {
  engine?.dispose();
  engine = undefined;
}

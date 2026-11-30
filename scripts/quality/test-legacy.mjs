import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { buildIsolatedPackage } from '../../tests/build-isolated-package.mjs';

let cleanup = () => {};
try {
  if (!process.env.BURGER_BUILD_OUTPUT_DIR) {
    const build = buildIsolatedPackage();
    process.env.BURGER_BUILD_OUTPUT_DIR = build.output;
    cleanup = build.cleanup;
  }
  const result = spawnSync(process.execPath, [resolve('node_modules/vitest/vitest.mjs'), 'run', '--config', 'vitest.legacy.config.ts', ...process.argv.slice(2)], { stdio: 'inherit', env: process.env, windowsHide: true });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally { cleanup(); }

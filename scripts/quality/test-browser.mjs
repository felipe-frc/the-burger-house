import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { validateBrowserReport } from './browser-report.mjs';

if (!process.env.BURGER_BUILD_OUTPUT_DIR) throw new Error('Build and verify the official package before the browser gate.');
const root = resolve('test-results/quality/browser');
mkdirSync(root, { recursive: true });
const run = mkdtempSync(join(root, 'run-'));
const summaries = [];
let failed = false;
for (const [suite, config, key] of [['integration', 'playwright.integration.config.ts', 'TBH_PLAYWRIGHT_INTEGRATION_RUN'], ['owner', 'playwright.owner.config.js', 'TBH_PLAYWRIGHT_OWNER-REACT_RUN']]) {
  const destination = join(run, suite);
  const result = spawnSync(process.execPath, [resolve('node_modules/@playwright/test/cli.js'), 'test', '--config', config], {
    stdio: 'inherit', windowsHide: true, env: { ...process.env, [key]: destination },
  });
  try {
    if (result.error || result.status !== 0) throw result.error ?? new Error(`Browser process failed: ${suite} (${result.status}).`);
    summaries.push(validateBrowserReport(JSON.parse(readFileSync(join(destination, 'report.json'), 'utf8')), suite));
  } catch (error) { failed = true; console.error(error.message); }
}
writeFileSync(join(run, 'summary.json'), JSON.stringify(summaries, null, 2));
if (failed) process.exitCode = 1;
else console.log('Browser gates passed:', summaries);

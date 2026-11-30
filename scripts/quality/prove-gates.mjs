// Generate invalid inputs only in an ignored, isolated directory; never modify app code.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateBrowserReport } from './browser-report.mjs';

const base = resolve('test-results/quality/negative');
mkdirSync(base, { recursive: true });
const run = mkdtempSync(join(base, 'run-'));
function execute(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8', windowsHide: true });
  if (result.error) throw result.error;
  return result;
}
const node = (script, args = []) => execute(process.execPath, [resolve(script), ...args]);
const proofs = [];

const source = join(run, 'invalid.tsx');
writeFileSync(source, 'import { useState } from "react";\nexport function Invalid({enabled}: {enabled: boolean}) { if (enabled) useState(0); return null; }\n');
let result = node('node_modules/eslint/bin/eslint.js', ['--no-ignore', source]);
assert.equal(result.status, 1, 'ESLint must reject invalid hooks');
assert.match(result.stdout, /react-hooks\/rules-of-hooks/);
proofs.push('ESLint rejected a conditional hook');
writeFileSync(source, 'const count: number = "invalid"; export { count };\n');
result = node('node_modules/typescript/bin/tsc', ['--noEmit', '--skipLibCheck', '--types', 'node', source]);
assert.equal(result.status, 2, 'TypeScript must reject the incompatible type');
assert.match(result.stdout, /TS2322/);
proofs.push('TypeScript rejected an incompatible assignment');

const secrets = join(run, 'secrets');
mkdirSync(secrets);
// Random, nonfunctional token material; the redacted scanner report is the only evidence.
writeFileSync(join(secrets, 'synthetic.txt'), 'token="' + ['gh', 'p_'].join('') + randomBytes(27).toString('base64url') + '"\n');
const secretReport = join(run, 'gitleaks-redacted.json');
result = execute('gitleaks', ['dir', secrets, '--redact', '--no-banner', '--report-format', 'json', '--report-path', secretReport]);
unlinkSync(join(secrets, 'synthetic.txt'));
assert.equal(result.status, 1, 'Gitleaks must block the synthetic secret');
const leaks = JSON.parse(readFileSync(secretReport, 'utf8'));
assert.ok(leaks.length > 0 && leaks.every(leak => leak.Secret === 'REDACTED'));
proofs.push('Gitleaks rejected synthetic token material with redaction');

const asImport = file => JSON.stringify(pathToFileURL(resolve(file)).href);
const spec = join(run, 'negative.spec.mjs');
writeFileSync(spec, `import { test, expect } from ${asImport('node_modules/@playwright/test/index.mjs')};
import AxeBuilder from ${asImport('node_modules/@axe-core/playwright/dist/index.mjs')};
test('synthetic broken contract', async () => { expect({total: 10}).toEqual({total: 20}); });
test('synthetic axe violation', async ({page}) => {
 await page.route('**/*', route => route.fulfill({contentType:'text/html', body:'<!doctype html><html lang="pt-BR"><title>Synthetic gate probe</title><main><img src="data:,x"></main></html>'}));
 await page.goto('http://probe.invalid');
 const results=await new AxeBuilder({page}).withRules(['image-alt']).analyze();
 expect(results.violations).toHaveLength(0);
});
`);
const report = join(run, 'playwright.json');
const config = join(run, 'playwright.config.mjs');
writeFileSync(config, `export default ${JSON.stringify({testDir: run, testMatch: 'negative.spec.mjs', workers: 1, retries: 0, timeout: 15000, reporter: [['json', {outputFile: report}]], outputDir: join(run, 'artifacts'), use: {channel: process.env.CI ? undefined : 'chrome', serviceWorkers: 'block'}})};`);
result = node('node_modules/@playwright/test/cli.js', ['test', '--config', config]);
writeFileSync(join(run, 'playwright.stderr.log'), result.stderr);
assert.equal(result.status, 1, 'The runner must reject both broken scenarios');
const browser = JSON.parse(readFileSync(report, 'utf8'));
assert.equal(browser.stats.unexpected, 2);
assert.equal(browser.errors.length, 0);
const cases = browser.suites.flatMap(suite => suite.specs ?? []);
assert.equal(cases.length, 2);
assert.match(JSON.stringify(cases.find(spec => spec.title.includes('axe')).tests[0].results[0].errors), /image-alt/);
assert.throws(() => validateBrowserReport(browser, 'integration'));
proofs.push('Playwright and the report gate blocked contract and axe failures without retries');
writeFileSync(join(run, 'summary.json'), JSON.stringify(proofs, null, 2));
console.log(proofs.join('\n'));
console.log('Negative evidence:', run);

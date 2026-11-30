import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSecurity } from '../scripts/quality/security-policy.mjs';
import { validateBrowserReport } from '../scripts/quality/browser-report.mjs';
import { checkWorkflow } from '../scripts/quality/check-workflows.mjs';

test('npm gate accepts a clean report and rejects high/critical advisories and scanner errors', () => {
  const clean = { metadata: { vulnerabilities: { total: 0, high: 0, critical: 0 } }, vulnerabilities: {} };
  assert.equal(checkSecurity('npm', clean).blockingFindings, 0);
  for (const severity of ['high', 'critical']) assert.throws(() => checkSecurity('npm', { ...clean, vulnerabilities: { synthetic: { severity } } }), /block approval/);
  assert.throws(() => checkSecurity('npm', { error: { code: 'SCANNER_UNAVAILABLE' } }));
  assert.throws(() => checkSecurity('npm', {}));
});
test('NuGet gate includes transitive advisories and rejects incomplete scans', () => {
  const clean = { version: 1, parameters: '--vulnerable --include-transitive', projects: [{ path: 'synthetic.csproj' }] };
  assert.equal(checkSecurity('nuget', clean).blockingFindings, 0);
  for (const severity of ['High', 'Critical']) assert.throws(() => checkSecurity('nuget', { ...clean, projects: [{ frameworks: [{ transitivePackages: [{ id: 'synthetic', vulnerabilities: [{ severity }] }] }] }] }), /block approval/);
  assert.throws(() => checkSecurity('nuget', { ...clean, projects: [] }));
  assert.throws(() => checkSecurity('nuget', { ...clean, problems: [{ level: 'error' }] }));
});
test('SARIF gate rejects high security results and unsuccessful analyzers', () => {
  const run = { tool: { driver: { name: 'Synthetic scanner', rules: [{ id: 'synthetic-rule', properties: { 'security-severity': '8.1' } }] } }, results: [] };
  assert.equal(checkSecurity('sarif', { version: '2.1.0', runs: [run] }).blockingFindings, 0);
  assert.throws(() => checkSecurity('sarif', { version: '2.1.0', runs: [{ ...run, results: [{ ruleId: 'synthetic-rule' }] }] }), /block approval/);
  assert.throws(() => checkSecurity('sarif', { version: '2.1.0', runs: [{ ...run, invocations: [{ executionSuccessful: false }] }] }));
});
test('browser gate rejects zero collection, errors and unexpected failures', () => {
  for (const report of [{}, { suites: [], errors: [], stats: {} }, { suites: [], errors: ['synthetic error'], stats: {} }, { suites: [], errors: [], stats: { unexpected: 1 } }]) assert.throws(() => validateBrowserReport(report, 'integration'));
});
test('workflow policy blocks mutable actions, token escalation and privileged PR execution', () => {
  const clean = { on: { pull_request: {} }, permissions: { contents: 'read' }, jobs: { quality: { steps: [{ uses: 'actions/checkout@' + 'a'.repeat(40) }] } } };
  checkWorkflow(clean, 'synthetic.yml');
  for (const on of ['pull_request_target', ['pull_request_target'], { pull_request_target: null }]) assert.throws(() => checkWorkflow({ ...clean, on }, 'synthetic.yml'));
  assert.throws(() => checkWorkflow({ ...clean, jobs: { quality: { steps: [{ uses: 'actions/checkout@v4' }] } } }, 'synthetic.yml'));
  assert.throws(() => checkWorkflow({ ...clean, jobs: { quality: { permissions: { 'id-token': 'write' } } } }, 'synthetic.yml'));
});

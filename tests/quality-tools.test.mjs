import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSecurity } from '../scripts/quality/security-policy.mjs';
import { validateBrowserReport } from '../scripts/quality/browser-report.mjs';
import { checkWorkflow } from '../scripts/quality/check-workflows.mjs';

test('npm gate accepts a clean report and rejects high/critical advisories and scanner errors', () => {
  const clean = { metadata: { vulnerabilities: { total: 0, high: 0, critical: 0 } }, vulnerabilities: {} };
  assert.equal(checkSecurity('npm', clean).blockingFindings, 0);
  for (const severity of ['high', 'critical']) assert.throws(() => checkSecurity('npm', { ...clean, vulnerabilities: { synthetic: { severity } } }), /block approval/);
  assert.throws(() => checkSecurity('npm', { ...clean, metadata: { vulnerabilities: { total: 1, high: 1, critical: 0 } } }), /metadata-high-critical|high=1/);
  assert.throws(() => checkSecurity('npm', {
    ...clean,
    metadata: { vulnerabilities: { total: 1, high: 1, critical: 0 } },
    vulnerabilities: {
      ws: {
        severity: 'high',
        isDirect: false,
        range: '8.0.0 - 8.22.2',
        fixAvailable: true,
        via: [{ title: 'Memory exhaustion DoS', url: 'https://github.com/advisories/GHSA-37g9-w4hg-h9qr' }],
      },
    },
  }), err => {
    assert.match(err.message, /block approval \(1\)/);
    assert.match(err.message, /ws \[high, transitive\]/);
    assert.match(err.message, /range=8\.0\.0 - 8\.22\.2/);
    assert.match(err.message, /GHSA-37g9-w4hg-h9qr/);
    assert.match(err.message, /fix=fix available/);
    return true;
  });
  assert.throws(() => checkSecurity('npm', { error: { code: 'SCANNER_UNAVAILABLE' } }));
  assert.throws(() => checkSecurity('npm', {}));
});
test('non-blocking advisory diagnostic lists moderate and low findings without blocking', async () => {
  const { listNonBlockingFindings } = await import('../scripts/quality/security-policy.mjs');
  const report = {
    metadata: { vulnerabilities: { total: 2, low: 0, moderate: 1, high: 1, critical: 0 } },
    vulnerabilities: {
      semver: { severity: 'moderate', isDirect: false, range: '6.0.0 - 6.3.1', fixAvailable: true, via: [{ title: 'ReDoS' }] },
      ws: { severity: 'high', isDirect: false, range: '8.0.0 - 8.22.2', fixAvailable: true },
    },
  };
  const warnings = listNonBlockingFindings('npm', report);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /semver \[moderate, transitive\]/);
});
test('NuGet gate includes transitive advisories and rejects incomplete scans', () => {
  const clean = { version: 1, parameters: '--vulnerable --include-transitive', projects: [{ path: 'synthetic.csproj' }] };
  assert.equal(checkSecurity('nuget', clean).blockingFindings, 0);
  for (const severity of ['High', 'Critical']) assert.throws(() => checkSecurity('nuget', { ...clean, projects: [{ frameworks: [{ transitivePackages: [{ id: 'synthetic', vulnerabilities: [{ severity }] }] }] }] }), /block approval/);
  assert.throws(() => checkSecurity('nuget', { ...clean, projects: [] }));
  assert.throws(() => checkSecurity('nuget', { ...clean, problems: [{ level: 'error' }] }));
  assert.throws(() => checkSecurity('nuget', { ...clean, problems: [{ level: 'warning', text: 'NU1900: vulnerability data unavailable' }] }));
});
test('SARIF gate rejects high security results and unsuccessful analyzers', () => {
  const run = { tool: { driver: { name: 'Synthetic scanner', rules: [{ id: 'synthetic-rule', properties: { 'security-severity': '8.1' } }] } }, results: [] };
  assert.equal(checkSecurity('sarif', { version: '2.1.0', runs: [run] }).blockingFindings, 0);
  assert.throws(() => checkSecurity('sarif', { version: '2.1.0', runs: [{ ...run, results: [{ ruleId: 'synthetic-rule' }] }] }), /block approval/);
  assert.throws(() => checkSecurity('sarif', { version: '2.1.0', runs: [{ ...run, invocations: [{ executionSuccessful: false }] }] }));
  assert.throws(() => checkSecurity('sarif', { version: '2.1.0', runs: [{ ...run, results: [{ ruleId: 'unknown-rule' }] }] }), /no rule metadata/);
});
test('SARIF gate resolves CodeQL extension rules via toolComponent, ruleIndex and ruleId', () => {
  const baseRun = {
    tool: {
      driver: { name: 'CodeQL', rules: [] },
      extensions: [
        { name: 'codeql-action/pr-diff-range', rules: [] },
        {
          name: 'codeql/javascript-queries',
          rules: [
            { id: 'js/medium-finding', properties: { tags: ['security'], 'security-severity': '5.3' } },
            { id: 'js/high-finding', properties: { tags: ['security'], 'security-severity': '7.8' } },
            { id: 'js/unscored-security', properties: { tags: ['security'] } },
          ],
        },
      ],
    },
    results: [],
  };
  assert.equal(checkSecurity('sarif', {
    version: '2.1.0',
    runs: [{ ...baseRun, results: [{ ruleId: 'js/medium-finding', rule: { id: 'js/medium-finding', index: 0, toolComponent: { index: 1 } } }] }],
  }).blockingFindings, 0);
  assert.throws(() => checkSecurity('sarif', {
    version: '2.1.0',
    runs: [{ ...baseRun, results: [{ ruleId: 'js/high-finding', rule: { id: 'js/high-finding', index: 1, toolComponent: { index: 1 } } }] }],
  }), /block approval/);
  assert.throws(() => checkSecurity('sarif', {
    version: '2.1.0',
    runs: [{ ...baseRun, results: [{ ruleId: 'js/high-finding' }] }],
  }), /block approval/);
  assert.throws(() => checkSecurity('sarif', {
    version: '2.1.0',
    runs: [{ ...baseRun, results: [{ ruleId: 'js/unscored-security', rule: { id: 'js/unscored-security', index: 2, toolComponent: { index: 1 } } }] }],
  }), /no severity/);
  assert.throws(() => checkSecurity('sarif', {
    version: '2.1.0',
    runs: [{ ...baseRun, results: [{ ruleId: 'js/missing-rule', rule: { id: 'js/missing-rule', index: 99, toolComponent: { index: 1 } } }] }],
  }), /no rule metadata/);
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

test('full SARIF analysis rejects diff-informed reports even when no alert remains in the diff', () => {
  assert.throws(() => checkSecurity('sarif', { version: '2.1.0', runs: [{ properties: { incrementalMode: 'diff-informed' },
    tool: { driver: { name: 'CodeQL', rules: [] } }, results: [] }] }), /Full CodeQL analysis/);
});

test('CodeQL review accepts only six exact identities with unchanged trust controls', async () => {
  const { createReviewMatcher } = await import('../scripts/quality/sarif-reviewed-findings.mjs');
  const rule = { id: 'cs/web/missing-token-validation', properties: { tags: ['security'], 'security-severity': '8.8' } };
  const identities = [
    ["backend/BurgerHouse.Api/Controllers/DeliveryTrackingController.cs", "Start", "a8ee0421f4f16b0f:1", "33"],
    ["backend/BurgerHouse.Api/Controllers/CheckoutController.cs", "CreateCheckoutAsync", "f615d4080f8303a2:1", "33"],
    ["backend/BurgerHouse.Api/Controllers/OrdersController.cs", "Quote", "b70cc0107d55c08e:1", "33"],
    ["backend/BurgerHouse.Api/Controllers/OrdersController.cs", "CreateAsync", "26831113779a7636:1", "53"],
    ["backend/BurgerHouse.Api/Controllers/PagBankWebhooksController.cs", "Receive", "486121a5257f5563:1", "33"],
    ["backend/BurgerHouse.Api/Privacy/PrivacyModule.cs", "Submit", "4bad5578d472719d:1", "33"]
  ];
  const samples = identities.map(([path, method, lineHash, column]) => ({ ruleId: rule.id,
    locations: [{ physicalLocation: { artifactLocation: { uri: path, uriBaseId: '%SRCROOT%' } } }],
    message: { text: `Method '${method}' handles a POST request without performing CSRF token validation.` },
    partialFingerprints: { primaryLocationLineHash: lineHash, primaryLocationStartColumnFingerprint: column },
  }));
  const report = results => ({ version: '2.1.0', runs: [{ tool: { driver: { name: 'CodeQL', rules: [rule] } }, results }] });
  const check = (results, acceptReviewedFinding) => checkSecurity('sarif', report(results), { acceptReviewedFinding });
  assert.equal(check(samples, createReviewMatcher()).blockingFindings, 0);
  assert.throws(() => checkSecurity('sarif', report(samples)), /block approval/);
  assert.throws(() => check(samples, createReviewMatcher({ verifySource: () => false })), /block approval/);
  assert.throws(() => check([...samples, samples[0]], createReviewMatcher()), /block approval/);
  assert.throws(() => check([{ ...samples[0], partialFingerprints: { primaryLocationLineHash: 'new-finding' } }], createReviewMatcher()), /block approval/);
  assert.throws(() => check([{ ...samples[0], message: { text: 'different finding' } }], createReviewMatcher()), /block approval/);
  assert.throws(() => check([{ ...samples[0], locations: [{ physicalLocation: { artifactLocation: { uri: 'backend/NewController.cs', uriBaseId: '%SRCROOT%' } } }] }], createReviewMatcher()), /block approval/);
  const failed = report(samples);
  failed.runs[0].invocations = [{ executionSuccessful: false }];
  assert.throws(() => checkSecurity('sarif', failed, { acceptReviewedFinding: createReviewMatcher() }), /Static analyzer failed/);
});

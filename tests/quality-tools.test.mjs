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

test('CodeQL review is restricted to the six exact CSRF findings and unchanged reviewed sources', async () => {
  const { createReviewMatcher } = await import('../scripts/quality/sarif-reviewed-findings.mjs');
  const rule = { id: 'cs/web/missing-token-validation', properties: { tags: ['security'], 'security-severity': '8.8' } };
  const samples = [
  {
    "ruleId": "cs/web/missing-token-validation",
    "locations": [
      {
        "physicalLocation": {
          "artifactLocation": {
            "uri": "backend/BurgerHouse.Api/Controllers/DeliveryTrackingController.cs",
            "uriBaseId": "%SRCROOT%"
          }
        }
      }
    ],
    "message": {
      "text": "Method 'Start' handles a POST request without performing CSRF token validation."
    },
    "partialFingerprints": {
      "primaryLocationLineHash": "a8ee0421f4f16b0f:1",
      "primaryLocationStartColumnFingerprint": "33"
    }
  },
  {
    "ruleId": "cs/web/missing-token-validation",
    "locations": [
      {
        "physicalLocation": {
          "artifactLocation": {
            "uri": "backend/BurgerHouse.Api/Controllers/CheckoutController.cs",
            "uriBaseId": "%SRCROOT%"
          }
        }
      }
    ],
    "message": {
      "text": "Method 'CreateCheckoutAsync' handles a POST request without performing CSRF token validation."
    },
    "partialFingerprints": {
      "primaryLocationLineHash": "f615d4080f8303a2:1",
      "primaryLocationStartColumnFingerprint": "33"
    }
  },
  {
    "ruleId": "cs/web/missing-token-validation",
    "locations": [
      {
        "physicalLocation": {
          "artifactLocation": {
            "uri": "backend/BurgerHouse.Api/Controllers/OrdersController.cs",
            "uriBaseId": "%SRCROOT%"
          }
        }
      }
    ],
    "message": {
      "text": "Method 'Quote' handles a POST request without performing CSRF token validation."
    },
    "partialFingerprints": {
      "primaryLocationLineHash": "b70cc0107d55c08e:1",
      "primaryLocationStartColumnFingerprint": "33"
    }
  },
  {
    "ruleId": "cs/web/missing-token-validation",
    "locations": [
      {
        "physicalLocation": {
          "artifactLocation": {
            "uri": "backend/BurgerHouse.Api/Controllers/OrdersController.cs",
            "uriBaseId": "%SRCROOT%"
          }
        }
      }
    ],
    "message": {
      "text": "Method 'CreateAsync' handles a POST request without performing CSRF token validation."
    },
    "partialFingerprints": {
      "primaryLocationLineHash": "26831113779a7636:1",
      "primaryLocationStartColumnFingerprint": "53"
    }
  },
  {
    "ruleId": "cs/web/missing-token-validation",
    "locations": [
      {
        "physicalLocation": {
          "artifactLocation": {
            "uri": "backend/BurgerHouse.Api/Controllers/PagBankWebhooksController.cs",
            "uriBaseId": "%SRCROOT%"
          }
        }
      }
    ],
    "message": {
      "text": "Method 'Receive' handles a POST request without performing CSRF token validation."
    },
    "partialFingerprints": {
      "primaryLocationLineHash": "486121a5257f5563:1",
      "primaryLocationStartColumnFingerprint": "33"
    }
  },
  {
    "ruleId": "cs/web/missing-token-validation",
    "locations": [
      {
        "physicalLocation": {
          "artifactLocation": {
            "uri": "backend/BurgerHouse.Api/Privacy/PrivacyModule.cs",
            "uriBaseId": "%SRCROOT%"
          }
        }
      }
    ],
    "message": {
      "text": "Method 'Submit' handles a POST request without performing CSRF token validation."
    },
    "partialFingerprints": {
      "primaryLocationLineHash": "4bad5578d472719d:1",
      "primaryLocationStartColumnFingerprint": "33"
    }
  }
];
  const report = results => ({ version: '2.1.0', runs: [{ tool: { driver: { name: 'CodeQL', rules: [rule] } }, results }] });
  const check = (results, acceptReviewedFinding) => checkSecurity('sarif', report(results), { acceptReviewedFinding });
  assert.equal(check(samples, createReviewMatcher()).blockingFindings, 0);
  assert.throws(() => checkSecurity('sarif', report(samples)), /block approval/);
  assert.throws(() => check(samples, createReviewMatcher({ verifySource: () => false })), /block approval/);
  assert.throws(() => check([...samples, samples[0]], createReviewMatcher()), /block approval/);
  assert.throws(() => check([{ ...samples[0], partialFingerprints: { ...samples[0].partialFingerprints, primaryLocationLineHash: 'new-finding' } }], createReviewMatcher()), /block approval/);
  assert.throws(() => check([{ ...samples[0], message: { text: 'different finding' } }], createReviewMatcher()), /block approval/);
  assert.throws(() => check([{ ...samples[0], locations: [{ physicalLocation: { artifactLocation: { uri: 'backend/NewController.cs', uriBaseId: '%SRCROOT%' } } }] }], createReviewMatcher()), /block approval/);
  const failed = report(samples);
  failed.runs[0].invocations = [{ executionSuccessful: false }];
  assert.throws(() => checkSecurity('sarif', failed, { acceptReviewedFinding: createReviewMatcher() }), /Static analyzer failed/);
});

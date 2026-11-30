import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function validateBrowserReport(report, suite) {
  if (!report.stats || !Array.isArray(report.suites) || !Array.isArray(report.errors) || report.errors.length || report.stats.unexpected || report.stats.flaky) throw new Error('Browser report contains failures or invalid results.');
  const cases = [];
  function visit(suites) {
    for (const group of suites) {
      for (const spec of group.specs ?? []) for (const test of spec.tests ?? []) {
        const result = test.results?.at(-1);
        if (test.expectedStatus === 'skipped') {
          if (result?.status !== 'skipped' || !test.annotations?.some(note => ['skip', 'fixme'].includes(note.type) && note.description)) throw new Error('Unexplained browser exclusion.');
        } else if (test.expectedStatus !== 'passed' || result?.status !== 'passed' || test.status !== 'expected' || test.results.length !== 1) throw new Error(`Unsuccessful browser case: ${spec.title}`);
        cases.push({ file: spec.file, project: test.projectName, status: result.status });
      }
      visit(group.suites ?? []);
    }
  }
  visit(report.suites);
  const passed = cases.filter(test => test.status === 'passed');
  const minimums = suite === 'integration' ? { desktop: 59, mobile: 41 } : suite === 'owner' ? { '': 105 } : null;
  if (!minimums) throw new Error('Unknown browser suite.');
  for (const [project, count] of Object.entries(minimums)) if (passed.filter(test => test.project === project).length < count) throw new Error(`Insufficient collected cases for ${suite}/${project}.`);
  const requiredFiles = suite === 'integration' ? ['checkout.spec.ts', 'privacy.spec.ts', 'frontend-audit.spec.ts', 'menu-images.spec.ts'] : ['owner-react.contract.spec.js', 'owner-react.structural.spec.js', 'owner-react.entrypoints.spec.js', 'owner-react.smoke.spec.js'];
  for (const file of requiredFiles) if (!passed.some(test => test.file === file)) throw new Error(`Required browser coverage missing: ${file}`);
  return { suite, passed: passed.length, skipped: cases.length - passed.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) console.log(validateBrowserReport(JSON.parse(readFileSync(process.argv[2], 'utf8')), process.argv[3]));

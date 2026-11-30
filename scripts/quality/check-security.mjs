import { readFileSync } from 'node:fs';
import { checkSecurity } from './security-policy.mjs';
import { createReviewMatcher } from './sarif-reviewed-findings.mjs';
const [kind, ...paths] = process.argv.slice(2);
if (!paths.length) throw new Error('Scanner reports are required.');
for (const path of paths) console.log(checkSecurity(kind, JSON.parse(readFileSync(path, 'utf8')), kind === 'sarif' ? { acceptReviewedFinding: createReviewMatcher() } : undefined));

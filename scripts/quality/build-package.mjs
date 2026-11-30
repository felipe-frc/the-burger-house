import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { buildIsolatedPackage } from '../../tests/build-isolated-package.mjs';

const { output } = buildIsolatedPackage();
const manifest = resolve(process.argv[2] || 'test-results/quality/package-path.txt');
mkdirSync(dirname(manifest), { recursive: true });
writeFileSync(manifest, output + '\n');
if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, `BURGER_BUILD_OUTPUT_DIR=${output}\n`);
console.log(`Fresh isolated package: ${output}`);

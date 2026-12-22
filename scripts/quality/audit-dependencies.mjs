import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { checkSecurity, listNonBlockingFindings } from './security-policy.mjs';
const scope = process.argv[2];
const output = resolve(process.env.QUALITY_AUDIT_DIR || 'test-results/quality/security');
mkdirSync(output, { recursive: true });
function audit(kind, label, command, args, accepted) {
  const result = spawnSync(command, args, { encoding: 'utf8', windowsHide: true, maxBuffer: 20 * 1024 * 1024 });
  writeFileSync(join(output, label + '.json'), result.stdout || '');
  writeFileSync(join(output, label + '.stderr.log'), result.stderr || '');
  if (result.error || !accepted.includes(result.status)) throw result.error ?? new Error(`${label}: scanner failed (${result.status}).`);
  const parsed = JSON.parse(result.stdout);
  const warnings = listNonBlockingFindings(kind, parsed);
  if (warnings.length) {
    console.warn(`${label}: ${warnings.length} non-blocking advisory warning(s):\n  - ${warnings.join('\n  - ')}`);
  }
  console.log(label, checkSecurity(kind, parsed));
}
if (scope === 'npm') {
  if (!process.env.npm_execpath) throw new Error('Run this gate through its npm script.');
  for (const [directory, label] of [['.', 'npm-root'], ['frontend', 'npm-frontend'], ['owner-ui', 'npm-owner']]) audit('npm', label, process.execPath, [process.env.npm_execpath, 'audit', '--prefix', directory, '--json'], [0, 1]);
} else if (scope === 'nuget') audit('nuget', 'nuget', 'dotnet', ['package', 'list', '--project', 'backend/BurgerHouse.sln', '--vulnerable', '--include-transitive', '--no-restore', '--format', 'json'], [0]);
else throw new Error('Select npm or nuget explicitly.');

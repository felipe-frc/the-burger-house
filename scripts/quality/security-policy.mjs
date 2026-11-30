const severities = new Set(['low', 'moderate', 'medium', 'high', 'critical']);
const blocked = severity => ['high', 'critical'].includes(severity.toLowerCase());

export function checkSecurity(kind, report) {
  if (!report || typeof report !== 'object') throw new Error('Invalid scanner report.');
  const findings = [];
  if (kind === 'npm') {
    if (report.error || !Number.isInteger(report.metadata?.vulnerabilities?.total) || !Number.isInteger(report.metadata?.vulnerabilities?.high) || !Number.isInteger(report.metadata?.vulnerabilities?.critical) || !report.vulnerabilities || Array.isArray(report.vulnerabilities) || typeof report.vulnerabilities !== 'object') throw new Error('npm audit did not produce a valid successful report.');
    if (report.metadata.vulnerabilities.high || report.metadata.vulnerabilities.critical) findings.push('metadata-high-critical');
    for (const [name, item] of Object.entries(report.vulnerabilities)) {
      if (!severities.has(item.severity)) throw new Error('Unknown npm advisory severity.');
      if (blocked(item.severity)) findings.push(name);
    }
  } else if (kind === 'nuget') {
    if (report.version !== 1 || !Array.isArray(report.projects) || !report.projects.length || !report.parameters?.includes('--include-transitive') || !report.parameters?.includes('--vulnerable') || report.problems?.some(problem => problem.level?.toLowerCase() === 'error')) throw new Error('Invalid or incomplete NuGet audit.');
    for (const project of report.projects) for (const framework of project.frameworks ?? []) for (const item of [...framework.topLevelPackages ?? [], ...framework.transitivePackages ?? []]) {
      for (const advisory of item.vulnerabilities ?? []) {
        if (!severities.has(advisory.severity?.toLowerCase())) throw new Error('Unknown NuGet advisory severity.');
        if (blocked(advisory.severity)) findings.push(item.id);
      }
    }
  } else if (kind === 'sarif') {
    if (report.version !== '2.1.0' || !Array.isArray(report.runs) || !report.runs.length) throw new Error('Invalid SARIF analysis.');
    for (const run of report.runs) {
      if (!run.tool?.driver?.name || !Array.isArray(run.tool.driver.rules) || !Array.isArray(run.results) || run.invocations?.some(invocation => invocation.executionSuccessful === false || invocation.toolExecutionNotifications?.some(note => note.level === 'error'))) throw new Error('Static analyzer failed.');
      for (const item of run.results) {
        const rule = run.tool?.driver?.rules?.find(rule => rule.id === item.ruleId) ?? run.tool?.driver?.rules?.[item.ruleIndex];
        if (!rule) throw new Error('SARIF result has no rule metadata.');
        const rawScore = rule.properties?.['security-severity'];
        const score = rawScore === null || rawScore === '' ? NaN : Number(rawScore);
        if (Number.isFinite(score) && score >= 7) findings.push(item.ruleId);
        else if (rule?.properties?.tags?.includes('security') && !Number.isFinite(score)) throw new Error('Security result has no severity.');
      }
    }
  } else throw new Error('Unknown scanner kind.');
  if (findings.length) throw new Error(`${kind}: high/critical findings block approval (${findings.length}).`);
  return { kind, blockingFindings: 0 };
}

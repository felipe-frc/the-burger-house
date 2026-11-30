const severities = new Set(['low', 'moderate', 'medium', 'high', 'critical']);
const blocked = severity => ['high', 'critical'].includes(severity.toLowerCase());

function resolveSarifRule(run, item) {
  const driverRules = Array.isArray(run.tool?.driver?.rules) ? run.tool.driver.rules : [];
  const extensions = Array.isArray(run.tool?.extensions) ? run.tool.extensions : [];
  const targetId = item.rule?.id ?? item.ruleId;
  const componentRef = item.rule?.toolComponent;
  if (componentRef && typeof componentRef === 'object') {
    const component = Number.isInteger(componentRef.index)
      ? extensions[componentRef.index]
      : componentRef.name === run.tool?.driver?.name
        ? run.tool.driver
        : extensions.find(ext => ext?.name === componentRef.name);
    const rules = Array.isArray(component?.rules) ? component.rules : [];
    const byIndex = Number.isInteger(item.rule?.index) ? rules[item.rule.index] : undefined;
    if (byIndex && (!targetId || byIndex.id === targetId)) return byIndex;
    const byId = targetId ? rules.find(rule => rule?.id === targetId) : undefined;
    if (byId) return byId;
  }
  if (Number.isInteger(item.ruleIndex) && driverRules[item.ruleIndex] && (!targetId || driverRules[item.ruleIndex].id === targetId)) {
    return driverRules[item.ruleIndex];
  }
  if (targetId) {
    const driverMatch = driverRules.find(rule => rule?.id === targetId);
    if (driverMatch) return driverMatch;
    for (const ext of extensions) {
      const extMatch = Array.isArray(ext?.rules) ? ext.rules.find(rule => rule?.id === targetId) : undefined;
      if (extMatch) return extMatch;
    }
  }
  return undefined;
}

export function checkSecurity(kind, report, { acceptReviewedFinding = () => false } = {}) {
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
    if (report.version !== 1 || !Array.isArray(report.projects) || !report.projects.length || !report.parameters?.includes('--include-transitive') || !report.parameters?.includes('--vulnerable') || report.problems?.some(problem => ['error', 'warning'].includes(problem.level?.toLowerCase()))) throw new Error('Invalid or incomplete NuGet audit.');
    for (const project of report.projects) for (const framework of project.frameworks ?? []) for (const item of [...framework.topLevelPackages ?? [], ...framework.transitivePackages ?? []]) {
      for (const advisory of item.vulnerabilities ?? []) {
        if (!severities.has(advisory.severity?.toLowerCase())) throw new Error('Unknown NuGet advisory severity.');
        if (blocked(advisory.severity)) findings.push(item.id);
      }
    }
  } else if (kind === 'sarif') {
    if (report.version !== '2.1.0' || !Array.isArray(report.runs) || !report.runs.length) throw new Error('Invalid SARIF analysis.');
    for (const run of report.runs) {
      if (String(run.properties?.incrementalMode ?? '').includes('diff-informed')) throw new Error('Full CodeQL analysis is required; a diff-only report cannot approve this gate.');
      if (!run.tool?.driver?.name || !Array.isArray(run.tool.driver.rules) || !Array.isArray(run.results) || run.invocations?.some(invocation => invocation.executionSuccessful === false || invocation.toolExecutionNotifications?.some(note => note.level === 'error'))) throw new Error('Static analyzer failed.');
      for (const item of run.results) {
        const rule = resolveSarifRule(run, item);
        if (!rule) throw new Error('SARIF result has no rule metadata.');
        const rawScore = rule.properties?.['security-severity'];
        const score = rawScore === null || rawScore === '' ? NaN : Number(rawScore);
        if (Number.isFinite(score) && score >= 7) {
          if (!acceptReviewedFinding(run, item, rule, score)) findings.push(item.ruleId ?? item.rule?.id ?? rule.id);
        }
        else if (rule?.properties?.tags?.includes('security') && !Number.isFinite(score)) throw new Error('Security result has no severity.');
      }
    }
  } else throw new Error('Unknown scanner kind.');
  if (findings.length) throw new Error(`${kind}: high/critical findings block approval (${findings.length}).`);
  return { kind, blockingFindings: 0 };
}

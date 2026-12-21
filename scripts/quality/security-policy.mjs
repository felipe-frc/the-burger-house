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

function formatNpmFix(fixAvailable) {
  if (fixAvailable === true) return 'fix available';
  if (fixAvailable === false || fixAvailable == null) return 'no automatic fix';
  if (typeof fixAvailable === 'object' && fixAvailable.name) {
    return `${fixAvailable.name}@${fixAvailable.version ?? 'latest'}${fixAvailable.isSemVerMajor ? ' (major)' : ''}`;
  }
  return 'unknown';
}

function summarizeNpmFinding(name, item) {
  const advisory = Array.isArray(item.via) ? item.via.find(entry => entry && typeof entry === 'object' && entry.title) : undefined;
  const scope = item.isDirect ? 'direct' : 'transitive';
  const parts = [`${name} [${item.severity}, ${scope}]`];
  if (item.range) parts.push(`range=${item.range}`);
  if (advisory?.url) parts.push(advisory.url);
  else if (advisory?.title) parts.push(advisory.title);
  parts.push(`fix=${formatNpmFix(item.fixAvailable)}`);
  return parts.join(' ');
}

function summarizeNugetFinding(item, advisory) {
  const parts = [`${item.id}`];
  if (item.resolvedVersion) parts.push(`version=${item.resolvedVersion}`);
  parts.push(`[${advisory.severity.toLowerCase()}]`);
  if (advisory.advisoryurl) parts.push(advisory.advisoryurl);
  return parts.join(' ');
}

export function checkSecurity(kind, report, { acceptReviewedFinding = () => false } = {}) {
  if (!report || typeof report !== 'object') throw new Error('Invalid scanner report.');
  const findings = [];
  const details = [];
  if (kind === 'npm') {
    if (report.error || !Number.isInteger(report.metadata?.vulnerabilities?.total) || !Number.isInteger(report.metadata?.vulnerabilities?.high) || !Number.isInteger(report.metadata?.vulnerabilities?.critical) || !report.vulnerabilities || Array.isArray(report.vulnerabilities) || typeof report.vulnerabilities !== 'object') throw new Error('npm audit did not produce a valid successful report.');
    for (const [name, item] of Object.entries(report.vulnerabilities)) {
      if (!severities.has(item.severity)) throw new Error('Unknown npm advisory severity.');
      if (blocked(item.severity)) {
        findings.push(name);
        details.push(summarizeNpmFinding(name, item));
      }
    }
    if ((report.metadata.vulnerabilities.high || report.metadata.vulnerabilities.critical) && !findings.length) {
      findings.push('metadata-high-critical');
      details.push(`metadata reports high=${report.metadata.vulnerabilities.high} critical=${report.metadata.vulnerabilities.critical}`);
    }
  } else if (kind === 'nuget') {
    if (report.version !== 1 || !Array.isArray(report.projects) || !report.projects.length || !report.parameters?.includes('--include-transitive') || !report.parameters?.includes('--vulnerable') || report.problems?.some(problem => ['error', 'warning'].includes(problem.level?.toLowerCase()))) throw new Error('Invalid or incomplete NuGet audit.');
    for (const project of report.projects) for (const framework of project.frameworks ?? []) for (const item of [...framework.topLevelPackages ?? [], ...framework.transitivePackages ?? []]) {
      for (const advisory of item.vulnerabilities ?? []) {
        if (!severities.has(advisory.severity?.toLowerCase())) throw new Error('Unknown NuGet advisory severity.');
        if (blocked(advisory.severity)) {
          findings.push(item.id);
          details.push(summarizeNugetFinding(item, advisory));
        }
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
          if (!acceptReviewedFinding(run, item, rule, score)) {
            const id = item.ruleId ?? item.rule?.id ?? rule.id;
            findings.push(id);
            details.push(`${id} [security-severity=${score}]`);
          }
        }
        else if (rule?.properties?.tags?.includes('security') && !Number.isFinite(score)) throw new Error('Security result has no severity.');
      }
    }
  } else throw new Error('Unknown scanner kind.');
  if (findings.length) {
    const summary = details.length ? `\n  - ${details.join('\n  - ')}` : '';
    throw new Error(`${kind}: high/critical findings block approval (${findings.length}).${summary}`);
  }
  return { kind, blockingFindings: 0 };
}

export function listNonBlockingFindings(kind, report) {
  if (!report || typeof report !== 'object') return [];
  const warnings = [];
  if (kind === 'npm' && report.vulnerabilities && typeof report.vulnerabilities === 'object' && !Array.isArray(report.vulnerabilities)) {
    for (const [name, item] of Object.entries(report.vulnerabilities)) {
      if (severities.has(item.severity) && !blocked(item.severity)) warnings.push(summarizeNpmFinding(name, item));
    }
  } else if (kind === 'nuget' && Array.isArray(report.projects)) {
    for (const project of report.projects) for (const framework of project.frameworks ?? []) for (const item of [...framework.topLevelPackages ?? [], ...framework.transitivePackages ?? []]) {
      for (const advisory of item.vulnerabilities ?? []) {
        const sev = advisory.severity?.toLowerCase();
        if (severities.has(sev) && !blocked(sev)) warnings.push(summarizeNugetFinding(item, advisory));
      }
    }
  }
  return warnings;
}

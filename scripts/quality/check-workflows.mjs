import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import yaml from 'js-yaml';

export function checkWorkflow(workflow, name) {
  if (workflow.on === 'pull_request_target' || (Array.isArray(workflow.on) && workflow.on.includes('pull_request_target')) || (workflow.on && Object.hasOwn(workflow.on, 'pull_request_target'))) throw new Error(`${name}: privileged PR execution is forbidden.`);
  if (workflow.permissions?.contents !== 'read') throw new Error(`${name}: explicit contents: read is required.`);
  for (const [id, job] of Object.entries(workflow.jobs ?? {})) {
    if (job.permissions?.['id-token'] === 'write' && !(name === 'backend-deploy-manual.yml' && id === 'deploy')) throw new Error('OIDC is restricted to the existing Production deployment job.');
    for (const [permission, access] of Object.entries(job.permissions ?? {})) {
      if (access === 'write' && !((permission === 'id-token' && name === 'backend-deploy-manual.yml' && id === 'deploy') || (permission === 'security-events' && name === 'codeql.yml' && id === 'analyze'))) throw new Error('Unexpected workflow write permission.');
    }
    for (const use of [job.uses, ...(job.steps ?? []).map(step => step.uses)].filter(Boolean)) if (!use.startsWith('./') && !/^[\w.-]+\/[\w./-]+@[a-f0-9]{40}$/.test(use)) throw new Error(`${name}: external action is not pinned to a full commit SHA.`);
  }
  if (Object.values(workflow.permissions).some(permission => permission === 'write')) throw new Error('Workflow-wide write permissions are forbidden.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  for (const name of readdirSync('.github/workflows').filter(name => /\.ya?ml$/.test(name))) {
    checkWorkflow(yaml.load(readFileSync(`.github/workflows/${name}`, 'utf8')), name);
  }
  console.log('All workflows use pinned actions and explicitly restricted permissions.');
}

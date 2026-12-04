import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'yaml';

export interface WorkflowContractResult {
  ok: boolean;
  errors: string[];
}

export const CANONICAL_CI_RUNS: ReadonlySet<string> = new Set([
  './scripts/ci-local.ps1 -CI',
  'pwsh ./scripts/ci-local.ps1 -CI',
  'pwsh -File ./scripts/ci-local.ps1 -CI',
]);

export const EXACT_STEP_ALLOWLIST: ReadonlyMap<string, string> = new Map([
  ['verify/Install dependencies', 'npm ci'],
  ['verify/Install Playwright browsers', 'npx playwright install chromium --only-shell'],
]);

/**
 * Return true if `value` is a non-null, non-array plain object mapping.
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.prototype.toString.call(value) === '[object Object]'
  );
}

interface PermissionsBlockOptions {
  fileName: string;
  subject: string;
  missingError: string;
  writeAllError: string;
  requireContentsRead: boolean;
  contentsReadError: string;
  isAllowedWrite?: (scope: string) => boolean;
  writeError: (scope: string) => string;
}

/**
 * Validate a root or job-level `permissions` block as a plain-object mapping.
 */
function validatePermissionsBlock(
  perms: unknown,
  opts: PermissionsBlockOptions,
  errors: string[]
): void {
  if (perms === undefined || perms === null) {
    errors.push(opts.missingError);
    return;
  }
  if (perms === 'write-all') {
    errors.push(opts.writeAllError);
    return;
  }
  if (!isPlainObject(perms)) {
    errors.push(
      `${opts.fileName}: ${opts.subject} must be a plain object mapping (e.g. { contents: read }). Found: ${JSON.stringify(perms)}.`
    );
    return;
  }
  if (opts.requireContentsRead && perms.contents !== 'read') {
    errors.push(opts.contentsReadError);
  }
  for (const [scope, level] of Object.entries(perms)) {
    if (level === 'write' && !opts.isAllowedWrite?.(scope)) {
      errors.push(opts.writeError(scope));
    }
  }
}

export function validateWorkflowContent(
  yamlContent: string,
  fileName = 'workflow.yml'
): string[] {
  const errors: string[] = [];

  const doc = parseDocument(yamlContent);
  if (doc.errors.length > 0) {
    return doc.errors.map(
      (e) => `${fileName}: YAML parse error at line ${e.linePos?.[0]?.line ?? '?'}: ${e.message}`
    );
  }

  const data = doc.toJS();
  if (!data || typeof data !== 'object') {
    return [`${fileName}: workflow file is empty or not a valid YAML object.`];
  }

  // 1. Root permissions check
  const permissions = data.permissions;
  validatePermissionsBlock(
    permissions,
    {
      fileName,
      subject: 'root permissions',
      missingError: `${fileName}: root permissions block is required and must enforce least-privilege (contents: read).`,
      writeAllError: `${fileName}: root permissions: write-all is forbidden.`,
      requireContentsRead: true,
      contentsReadError: `${fileName}: root permissions must specify 'contents: read'. Found: ${JSON.stringify((permissions as Record<string, unknown> | undefined)?.contents)}.`,
      writeError: (scope) =>
        `${fileName}: root permissions must not grant write privileges. Found '${scope}: write'. Use job-level permissions instead.`,
    },
    errors
  );

  // 2. Jobs check
  const jobs = data.jobs;
  if (!jobs || typeof jobs !== 'object') {
    errors.push(`${fileName}: workflow must define a 'jobs' object.`);
    return errors;
  }

  const isCiWorkflow =
    fileName.endsWith('ci.yml') ||
    fileName.endsWith('ci.yaml') ||
    data.name === 'CI';

  // 3. Concurrency check for CI
  if (isCiWorkflow) {
    const concurrency = data.concurrency;
    if (!concurrency) {
      errors.push(
        `${fileName}: CI workflow must define caller-isolated concurrency: group: \${{ github.workflow }}-\${{ github.ref }}.`
      );
    } else {
      const groupStr =
        typeof concurrency === 'string'
          ? concurrency
          : typeof concurrency.group === 'string'
            ? concurrency.group
            : '';
      if (!groupStr.includes('github.workflow') || !groupStr.includes('github.ref')) {
        errors.push(
          `${fileName}: CI concurrency group must be caller-isolated containing \${{ github.workflow }}-\${{ github.ref }}. Found: '${groupStr}'.`
        );
      }

      const cancelInProgress =
        typeof concurrency === 'object' && concurrency !== null
          ? String(concurrency['cancel-in-progress'] ?? '')
          : '';
      const normalizedCancel = cancelInProgress.replace(/\s+/g, ' ').trim();
      if (
        normalizedCancel !== "${{ github.workflow == 'CI' }}" &&
        normalizedCancel !== '${{ github.workflow == "CI" }}'
      ) {
        errors.push(
          `${fileName}: CI concurrency must specify caller-isolated 'cancel-in-progress: \${{ github.workflow == \\'CI\\' }}'. Found: '${cancelInProgress}'.`
        );
      }
    }
  }

  // Inspect each job
  for (const [jobId, jobRaw] of Object.entries(jobs)) {
    const job = jobRaw as Record<string, any>;
    if (!job || typeof job !== 'object') {
      continue;
    }

    // Job permissions check
    const jobPerms = job.permissions;
    validatePermissionsBlock(
      jobPerms,
      {
        fileName,
        subject: `job '${jobId}' permissions`,
        missingError: `${fileName}: job '${jobId}' must declare explicit job-level permissions (least-privilege, e.g. 'permissions: { contents: read }').`,
        writeAllError: `${fileName}: job '${jobId}' specifies 'permissions: write-all' which is forbidden.`,
        requireContentsRead:
          isCiWorkflow && (jobId === 'verify' || jobId === 'test-and-build'),
        contentsReadError: `${fileName}: job '${jobId}' must specify 'permissions: { contents: read }'. Found: ${JSON.stringify(jobPerms)}.`,
        isAllowedWrite: (scope) =>
          (jobId === 'security' && scope === 'security-events') ||
          (jobId === 'deploy' && (scope === 'pages' || scope === 'id-token')),
        writeError: (scope) =>
          `${fileName}: job '${jobId}' requests elevated write privilege '${scope}: write' violating least-privilege.`,
      },
      errors
    );

    const steps = job.steps;
    if (!Array.isArray(steps)) {
      if (!job.uses) {
        errors.push(`${fileName}: job '${jobId}' has no steps.`);
      }
      continue;
    }

    // Step-executing jobs must enforce timeout-minutes <= 30
    const timeoutMinutes = job['timeout-minutes'];
    if (timeoutMinutes === undefined || timeoutMinutes === null) {
      errors.push(
        `${fileName}: job '${jobId}' must specify 'timeout-minutes' (must be a positive integer <= 30).`
      );
    } else if (
      typeof timeoutMinutes !== 'number' ||
      !Number.isInteger(timeoutMinutes) ||
      timeoutMinutes <= 0 ||
      timeoutMinutes > 30
    ) {
      errors.push(
        `${fileName}: job '${jobId}' specifies invalid 'timeout-minutes: ${timeoutMinutes}'. Must be a positive integer <= 30.`
      );
    }

    let jobRunsCanonicalCi = false;

    for (let i = 0; i < steps.length; i++) {
      const step = steps[i] as Record<string, any>;
      if (!step || typeof step !== 'object') {
        continue;
      }

      const stepName = step.name || `step[${i}]`;

      // 40-char SHA pin check & persist-credentials check on uses:
      if (typeof step.uses === 'string') {
        const rawUses = step.uses.trim();
        const usesTarget = rawUses.split('#')[0].trim();

        if (
          !usesTarget.startsWith('./') &&
          !usesTarget.startsWith('../') &&
          !usesTarget.startsWith('docker://')
        ) {
          const atIdx = usesTarget.lastIndexOf('@');
          if (atIdx === -1) {
            errors.push(
              `${fileName}: job '${jobId}' step '${stepName}' uses action '${usesTarget}' without ref/SHA.`
            );
          } else {
            const ref = usesTarget.slice(atIdx + 1);
            if (!/^[0-9a-fA-F]{40}$/.test(ref)) {
              errors.push(
                `${fileName}: job '${jobId}' step '${stepName}' uses unpinned action '${usesTarget}'. Remote actions must be pinned to a 40-character commit SHA.`
              );
            }
          }
        }

        // Checkout persist-credentials: false
        if (usesTarget.startsWith('actions/checkout@')) {
          const persistCreds = step.with?.['persist-credentials'];
          if (persistCreds !== false && persistCreds !== 'false') {
            errors.push(
              `${fileName}: job '${jobId}' checkout step '${stepName}' must explicitly set 'with.persist-credentials: false'.`
            );
          }
        }
      }

      // Zero unescaped ${{ ... }} expressions in run:
      if (typeof step.run === 'string') {
        const runStr = step.run;
        const matches = runStr.match(/\$\{\{[\s\S]*?\}\}/g);
        if (matches && matches.length > 0) {
          errors.push(
            `${fileName}: job '${jobId}' step '${stepName}' contains unescaped expression(s) ${matches.map((m) => `'${m}'`).join(', ')} in 'run:'. Map expressions to 'env:' variables instead.`
          );
        }

        // Canonical CI check & exact allowlist check
        const trimmedRun = runStr.trim();
        const isCanonicalCi = CANONICAL_CI_RUNS.has(trimmedRun);
        if (isCanonicalCi) {
          jobRunsCanonicalCi = true;
        }

        if (isCiWorkflow && (jobId === 'verify' || jobId === 'test-and-build')) {
          const pairKey = `${jobId}/${stepName}`;
          const allowlistedCmd = EXACT_STEP_ALLOWLIST.get(pairKey);
          const isAllowlisted = allowlistedCmd !== undefined && trimmedRun === allowlistedCmd;

          if (!isCanonicalCi && !isAllowlisted) {
            errors.push(
              `${fileName}: job '${jobId}' step '${stepName}' runs script ('${trimmedRun}') instead of canonical './scripts/ci-local.ps1 -CI' and pair '${pairKey}' is not in the exact step allowlist.`
            );
          }
        }
      }
    }

    if (isCiWorkflow && (jobId === 'verify' || jobId === 'test-and-build')) {
      if (!jobRunsCanonicalCi) {
        errors.push(
          `${fileName}: verify job '${jobId}' defines steps but does not invoke canonical './scripts/ci-local.ps1 -CI'.`
        );
      }
    }
  }

  // Workflow-level checks for CI
  if (isCiWorkflow) {
    // Dedicated security job
    const secJob = jobs.security as Record<string, any> | undefined;
    if (!secJob) {
      errors.push(
        `${fileName}: must define a dedicated 'security' job running gitleaks and zizmor.`
      );
    } else {
      const secSteps = Array.isArray(secJob.steps) ? secJob.steps : [];
      const hasGitleaks = secSteps.some(
        (s: any) => typeof s?.uses === 'string' && s.uses.includes('gitleaks/gitleaks-action@')
      );
      const hasZizmor = secSteps.some(
        (s: any) => typeof s?.uses === 'string' && s.uses.includes('zizmorcore/zizmor-action@')
      );

      if (!hasGitleaks) {
        errors.push(
          `${fileName}: 'security' job must include a step running 'gitleaks/gitleaks-action'.`
        );
      }
      if (!hasZizmor) {
        errors.push(
          `${fileName}: 'security' job must include a step running 'zizmorcore/zizmor-action'.`
        );
      }
    }

    // Dedicated notify job
    const notifyJob = jobs.notify as Record<string, any> | undefined;
    if (!notifyJob) {
      errors.push(
        `${fileName}: must define a dedicated 'notify' job for Discord CI notifications.`
      );
    } else {
      const needs = notifyJob.needs;
      const needsArr = Array.isArray(needs) ? needs : typeof needs === 'string' ? [needs] : [];
      if (!needsArr.includes('security') || !needsArr.includes('verify')) {
        errors.push(
          `${fileName}: 'notify' job must declare 'needs: [security, verify]'. Found: ${JSON.stringify(needs)}.`
        );
      }

      const ifCond = String(notifyJob.if || '');
      if (!ifCond.includes('always()')) {
        errors.push(
          `${fileName}: 'notify' job must run on condition 'always()'. Found: '${ifCond}'.`
        );
      }

      const envStr = JSON.stringify(notifyJob.env || {});
      const stepsStr = JSON.stringify(notifyJob.steps || []);
      if (!envStr.includes('DISCORD_CI_WEBHOOK') && !stepsStr.includes('DISCORD_CI_WEBHOOK')) {
        errors.push(
          `${fileName}: 'notify' job must reference 'DISCORD_CI_WEBHOOK' for alert dispatching.`
        );
      }
    }
  }

  return errors;
}

export function validateWorkflowFile(filePath: string): string[] {
  if (!fs.existsSync(filePath)) {
    return [`Workflow file not found: ${filePath}`];
  }
  const content = fs.readFileSync(filePath, 'utf8');
  return validateWorkflowContent(content, path.basename(filePath));
}

export function runWorkflowContractGate(workflowsDir: string): WorkflowContractResult {
  if (!fs.existsSync(workflowsDir)) {
    return {
      ok: false,
      errors: [`Workflows directory not found: ${workflowsDir}`],
    };
  }

  const entries = fs.readdirSync(workflowsDir);
  const wfFiles = entries.filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'));

  if (wfFiles.length === 0) {
    return {
      ok: false,
      errors: [`No workflow files (*.yml, *.yaml) found in ${workflowsDir}`],
    };
  }

  const errors: string[] = [];
  for (const wf of wfFiles) {
    const fullPath = path.join(workflowsDir, wf);
    const fileErrors = validateWorkflowFile(fullPath);
    errors.push(...fileErrors);
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const targetDir = process.argv[2] || path.join(process.cwd(), '.github/workflows');
  const result = runWorkflowContractGate(targetDir);

  if (!result.ok) {
    console.error('Workflow Contract Gate FAILED:');
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log('Workflow Contract Gate PASSED: all workflows satisfy AST contract.');
}

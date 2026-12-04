import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  runWorkflowContractGate,
  validateWorkflowContent,
} from '../scripts/gates/workflow-contract.ts';

test('workflow-contract: live .github/workflows passes all checks', () => {
  const workflowsDir = path.join(process.cwd(), '.github/workflows');
  const result = runWorkflowContractGate(workflowsDir);

  assert.equal(
    result.ok,
    true,
    `Workflow contract gate failed on live files:\n${result.errors.join('\n')}`
  );
  assert.equal(result.errors.length, 0);
});

test('workflow-contract: minimal valid CI workflow passes cleanly', () => {
  const validCiYaml = `
name: CI
on:
  push:
    branches: [next, main]
permissions:
  contents: read
concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: \${{ github.workflow == 'CI' }}
jobs:
  security:
    name: Security
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read
      security-events: write
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
        with:
          persist-credentials: false
      - uses: gitleaks/gitleaks-action@e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e
      - uses: zizmorcore/zizmor-action@53290badfa369cb0bf7ad16342cb62c2fa47ac7b
  verify:
    name: Verify
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
        with:
          persist-credentials: false
      - name: Install dependencies
        run: npm ci
      - name: Install Playwright browsers
        run: npx playwright install chromium --only-shell
      - name: Run CI
        run: ./scripts/ci-local.ps1 -CI
  notify:
    name: Notify
    needs: [security, verify]
    if: always()
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read
    env:
      WEBHOOK_URL: \${{ secrets.DISCORD_CI_WEBHOOK }}
    steps:
      - name: Send card
        run: echo "Sending notification"
`;

  const errors = validateWorkflowContent(validCiYaml, 'ci.yml');
  assert.deepEqual(errors, []);
});

test('workflow-contract: rejects missing root permissions', () => {
  const yaml = `
name: CI
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo "hello"
`;
  const errors = validateWorkflowContent(yaml, 'test.yml');
  assert.ok(
    errors.some((e) => e.includes('root permissions block is required')),
    `Expected root permissions error, got: ${errors.join(', ')}`
  );
});

test('workflow-contract: rejects root permissions: write-all and root write grants', () => {
  const yamlWriteAll = `
name: CI
permissions: write-all
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo "hello"
`;
  const errors1 = validateWorkflowContent(yamlWriteAll, 'test.yml');
  assert.ok(
    errors1.some((e) => e.includes('root permissions: write-all is forbidden')),
    `Expected write-all error, got: ${errors1.join(', ')}`
  );

  const yamlWriteScope = `
name: CI
permissions:
  contents: write
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo "hello"
`;
  const errors2 = validateWorkflowContent(yamlWriteScope, 'test.yml');
  assert.ok(
    errors2.some((e) => e.includes('root permissions must not grant write privileges')),
    `Expected write scope error, got: ${errors2.join(', ')}`
  );
});

test('workflow-contract: rejects unpinned action SHAs', () => {
  const yaml = `
name: Test
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
`;
  const errors = validateWorkflowContent(yaml, 'test.yml');
  assert.ok(
    errors.some((e) => e.includes('Remote actions must be pinned to a 40-character commit SHA')),
    `Expected action pin error, got: ${errors.join(', ')}`
  );
});

test('workflow-contract: rejects actions/checkout without persist-credentials: false', () => {
  const yaml = `
name: Test
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
`;
  const errors = validateWorkflowContent(yaml, 'test.yml');
  assert.ok(
    errors.some((e) => e.includes('must explicitly set \'with.persist-credentials: false\'')),
    `Expected persist-credentials error, got: ${errors.join(', ')}`
  );
});

test('workflow-contract: rejects unescaped expressions in run: steps', () => {
  const yaml = `
name: Test
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - name: Inject
        run: echo "PR title is \${{ github.event.issue.title }}"
`;
  const errors = validateWorkflowContent(yaml, 'test.yml');
  assert.ok(
    errors.some((e) => e.includes('contains unescaped expression(s)')),
    `Expected unescaped expression error, got: ${errors.join(', ')}`
  );
});

test('workflow-contract: rejects CI without caller-isolated concurrency', () => {
  const yaml = `
name: CI
permissions:
  contents: read
concurrency:
  group: fixed-ci-group
jobs:
  security:
    runs-on: ubuntu-latest
    steps:
      - uses: gitleaks/gitleaks-action@e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e
      - uses: zizmorcore/zizmor-action@53290badfa369cb0bf7ad16342cb62c2fa47ac7b
  verify:
    runs-on: ubuntu-latest
    steps:
      - run: ./scripts/ci-local.ps1 -CI
  notify:
    needs: [security, verify]
    if: always()
    runs-on: ubuntu-latest
    env:
      WEBHOOK: \${{ secrets.DISCORD_CI_WEBHOOK }}
    steps:
      - run: echo "done"
`;
  const errors = validateWorkflowContent(yaml, 'ci.yml');
  assert.ok(
    errors.some((e) => e.includes('CI concurrency group must be caller-isolated')),
    `Expected concurrency error, got: ${errors.join(', ')}`
  );
});

test('workflow-contract: rejects verify job missing canonical ./scripts/ci-local.ps1 -CI', () => {
  const yaml = `
name: CI
permissions:
  contents: read
concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
jobs:
  security:
    runs-on: ubuntu-latest
    steps:
      - uses: gitleaks/gitleaks-action@e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e
      - uses: zizmorcore/zizmor-action@53290badfa369cb0bf7ad16342cb62c2fa47ac7b
  verify:
    runs-on: ubuntu-latest
    steps:
      - name: Build only
        run: npm run build
  notify:
    needs: [security, verify]
    if: always()
    runs-on: ubuntu-latest
    env:
      WEBHOOK: \${{ secrets.DISCORD_CI_WEBHOOK }}
    steps:
      - run: echo "done"
`;
  const errors = validateWorkflowContent(yaml, 'ci.yml');
  assert.ok(
    errors.some((e) => e.includes('does not invoke canonical \'./scripts/ci-local.ps1 -CI\'')),
    `Expected missing canonical CI error, got: ${errors.join(', ')}`
  );
});

test('workflow-contract: rejects verify job with unallowlisted run steps', () => {
  const yaml = `
name: CI
permissions:
  contents: read
concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
jobs:
  security:
    runs-on: ubuntu-latest
    steps:
      - uses: gitleaks/gitleaks-action@e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e
      - uses: zizmorcore/zizmor-action@53290badfa369cb0bf7ad16342cb62c2fa47ac7b
  verify:
    runs-on: ubuntu-latest
    steps:
      - name: Unauthorized custom script
        run: node scripts/custom-hack.js
      - name: Run CI
        run: ./scripts/ci-local.ps1 -CI
  notify:
    needs: [security, verify]
    if: always()
    runs-on: ubuntu-latest
    env:
      WEBHOOK: \${{ secrets.DISCORD_CI_WEBHOOK }}
    steps:
      - run: echo "done"
`;
  const errors = validateWorkflowContent(yaml, 'ci.yml');
  assert.ok(
    errors.some((e) => e.includes('is not in the exact step allowlist')),
    `Expected unallowlisted step error, got: ${errors.join(', ')}`
  );
});

test('workflow-contract: rejects legacy Playwright install --with-deps command', () => {
  const yaml = `
name: CI
permissions:
  contents: read
concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
jobs:
  security:
    runs-on: ubuntu-latest
    steps:
      - uses: gitleaks/gitleaks-action@e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e
      - uses: zizmorcore/zizmor-action@53290badfa369cb0bf7ad16342cb62c2fa47ac7b
  verify:
    runs-on: ubuntu-latest
    steps:
      - name: Install Playwright browsers
        run: npx playwright install --with-deps chromium
      - name: Run CI
        run: ./scripts/ci-local.ps1 -CI
  notify:
    needs: [security, verify]
    if: always()
    runs-on: ubuntu-latest
    env:
      WEBHOOK: \${{ secrets.DISCORD_CI_WEBHOOK }}
    steps:
      - run: echo "done"
`;
  const errors = validateWorkflowContent(yaml, 'ci.yml');
  assert.ok(
    errors.some((e) => e.includes('is not in the exact step allowlist')),
    `Expected legacy --with-deps Playwright command to be rejected, got: ${errors.join(', ')}`
  );
});

test('workflow-contract: rejects missing security job in CI', () => {
  const yaml = `
name: CI
permissions:
  contents: read
concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - run: ./scripts/ci-local.ps1 -CI
  notify:
    needs: [verify]
    if: always()
    runs-on: ubuntu-latest
    env:
      WEBHOOK: \${{ secrets.DISCORD_CI_WEBHOOK }}
    steps:
      - run: echo "done"
`;
  const errors = validateWorkflowContent(yaml, 'ci.yml');
  assert.ok(
    errors.some((e) => e.includes('must define a dedicated \'security\' job running gitleaks and zizmor')),
    `Expected missing security job error, got: ${errors.join(', ')}`
  );
});

test('workflow-contract: rejects missing notify job or missing Discord webhook reference in CI', () => {
  const yamlNoNotify = `
name: CI
permissions:
  contents: read
concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
jobs:
  security:
    runs-on: ubuntu-latest
    steps:
      - uses: gitleaks/gitleaks-action@e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e
      - uses: zizmorcore/zizmor-action@53290badfa369cb0bf7ad16342cb62c2fa47ac7b
  verify:
    runs-on: ubuntu-latest
    steps:
      - run: ./scripts/ci-local.ps1 -CI
`;
  const errors1 = validateWorkflowContent(yamlNoNotify, 'ci.yml');
  assert.ok(
    errors1.some((e) => e.includes('must define a dedicated \'notify\' job for Discord CI notifications')),
    `Expected missing notify job error, got: ${errors1.join(', ')}`
  );

  const yamlNoWebhook = `
name: CI
permissions:
  contents: read
concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
jobs:
  security:
    runs-on: ubuntu-latest
    steps:
      - uses: gitleaks/gitleaks-action@e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e
      - uses: zizmorcore/zizmor-action@53290badfa369cb0bf7ad16342cb62c2fa47ac7b
  verify:
    runs-on: ubuntu-latest
    steps:
      - run: ./scripts/ci-local.ps1 -CI
  notify:
    needs: [security, verify]
    if: always()
    runs-on: ubuntu-latest
    steps:
      - run: echo "no webhook here"
`;
  const errors2 = validateWorkflowContent(yamlNoWebhook, 'ci.yml');
  assert.ok(
    errors2.some((e) => e.includes('must reference \'DISCORD_CI_WEBHOOK\'')),
    `Expected webhook reference error, got: ${errors2.join(', ')}`
  );
});

test('workflow-contract: rejects job-level unauthorized write privileges', () => {
  const yaml = `
name: Test
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - run: echo "write attempted"
`;
  const errors = validateWorkflowContent(yaml, 'test.yml');
  assert.ok(
    errors.some((e) => e.includes('requests elevated write privilege \'contents: write\'')),
    `Expected job write privilege error, got: ${errors.join(', ')}`
  );
});

test('workflow-contract: permits allowlisted deploy job write privileges (pages: write, id-token: write)', () => {
  const yaml = `
name: Test
permissions:
  contents: read
jobs:
  deploy:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read
      pages: write
      id-token: write
    steps:
      - uses: actions/deploy-pages@d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e # v4.0.5
`;
  const errors = validateWorkflowContent(yaml, 'test.yml');
  assert.equal(errors.length, 0);
});

test('workflow-contract: rejects pages/id-token write on non-deploy jobs and unallowlisted write on deploy job', () => {
  const nonDeployPagesWrite = `
name: Test
permissions:
  contents: read
jobs:
  verify:
    runs-on: ubuntu-latest
    permissions:
      pages: write
    steps:
      - run: echo "unauthorized pages write"
`;
  const errors1 = validateWorkflowContent(nonDeployPagesWrite, 'test.yml');
  assert.ok(
    errors1.some((e) => e.includes("job 'verify' requests elevated write privilege 'pages: write'")),
    `Expected verify pages: write rejection, got: ${errors1.join(', ')}`
  );

  const deployContentsWrite = `
name: Test
permissions:
  contents: read
jobs:
  deploy:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - uses: actions/deploy-pages@d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e # v4.0.5
`;
  const errors2 = validateWorkflowContent(deployContentsWrite, 'test.yml');
  assert.ok(
    errors2.some((e) => e.includes("job 'deploy' requests elevated write privilege 'contents: write'")),
    `Expected deploy contents: write rejection, got: ${errors2.join(', ')}`
  );
});

test('workflow-contract: rejects CI concurrency without caller-isolated cancel-in-progress', () => {
  const yaml = `
name: CI
permissions:
  contents: read
concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: true
jobs:
  verify:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read
    steps:
      - run: ./scripts/ci-local.ps1 -CI
`;
  const errors = validateWorkflowContent(yaml, 'ci.yml');
  assert.ok(
    errors.some((e) => e.includes("CI concurrency must specify caller-isolated 'cancel-in-progress:")),
    `Expected caller-isolated cancel-in-progress error, got: ${errors.join(', ')}`
  );
});

test('workflow-contract: rejects step-executing job missing timeout-minutes or exceeding 30', () => {
  const missingTimeout = `
name: Test
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - run: echo "no timeout"
`;
  const errors1 = validateWorkflowContent(missingTimeout, 'test.yml');
  assert.ok(
    errors1.some((e) => e.includes("job 'test' must specify 'timeout-minutes'")),
    `Expected missing timeout-minutes error, got: ${errors1.join(', ')}`
  );

  const excessiveTimeout = `
name: Test
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 45
    permissions:
      contents: read
    steps:
      - run: echo "too long"
`;
  const errors2 = validateWorkflowContent(excessiveTimeout, 'test.yml');
  assert.ok(
    errors2.some((e) => e.includes("job 'test' specifies invalid 'timeout-minutes: 45'")),
    `Expected invalid timeout-minutes error, got: ${errors2.join(', ')}`
  );
});

test('workflow-contract: rejects job missing explicit permissions or verify missing contents: read', () => {
  const missingPerms = `
name: Test
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - run: echo "no perms"
`;
  const errors1 = validateWorkflowContent(missingPerms, 'test.yml');
  assert.ok(
    errors1.some((e) => e.includes("job 'test' must declare explicit job-level permissions")),
    `Expected missing job permissions error, got: ${errors1.join(', ')}`
  );

  const badVerifyPerms = `
name: CI
permissions:
  contents: read
concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: \${{ github.workflow == 'CI' }}
jobs:
  verify:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      issues: read
    steps:
      - run: ./scripts/ci-local.ps1 -CI
`;
  const errors2 = validateWorkflowContent(badVerifyPerms, 'ci.yml');
  assert.ok(
    errors2.some((e) => e.includes("job 'verify' must specify 'permissions: { contents: read }'")),
    `Expected verify permissions contents: read requirement, got: ${errors2.join(', ')}`
  );
});

test('workflow-contract: permits timeout-minutes: 30 at upper boundary', () => {
  const boundaryYaml = `
name: Test
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    permissions:
      contents: read
    steps:
      - run: echo "at 30 limit"
`;
  const errors = validateWorkflowContent(boundaryYaml, 'test.yml');
  assert.deepEqual(errors, []);
});

test('workflow-contract: rejects boundary-violating timeout-minutes (31, 0, negative, non-integer)', () => {
  const cases = [
    { val: 31, desc: 'exceeds 30' },
    { val: 0, desc: 'zero' },
    { val: -5, desc: 'negative' },
    { val: 12.5, desc: 'non-integer' },
  ];

  for (const c of cases) {
    const yaml = `
name: Test
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: ${c.val}
    permissions:
      contents: read
    steps:
      - run: echo "bad timeout"
`;
    const errors = validateWorkflowContent(yaml, 'test.yml');
    assert.ok(
      errors.some((e) => e.includes(`specifies invalid 'timeout-minutes: ${c.val}'`)),
      `Expected invalid timeout-minutes error for ${c.desc} (${c.val}), got: ${errors.join(', ')}`
    );
  }
});

test('workflow-contract: rejects non-plain-object root permissions (scalars, primitives, arrays)', () => {
  const cases = [
    { raw: 'read-all', desc: 'read-all scalar' },
    { raw: '"read"', desc: 'arbitrary string scalar' },
    { raw: '""', desc: 'empty string scalar' },
    { raw: 'true', desc: 'boolean true' },
    { raw: 'false', desc: 'boolean false' },
    { raw: '123', desc: 'number' },
    { raw: '0', desc: 'zero' },
    { raw: '[read]', desc: 'non-empty array' },
    { raw: '[]', desc: 'empty array' },
  ];

  for (const c of cases) {
    const yaml = `
name: Test
permissions: ${c.raw}
jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read
    steps:
      - run: echo "bad root perms"
`;
    const errors = validateWorkflowContent(yaml, 'test.yml');
    assert.ok(
      errors.some((e) => e.includes('root permissions must be a plain object mapping')),
      `Expected plain-object rejection for root ${c.desc} (${c.raw}), got: ${errors.join(', ')}`
    );
  }
});

test('workflow-contract: rejects non-plain-object job permissions on verify/test-and-build and sibling jobs', () => {
  const cases = [
    { raw: 'read-all', desc: 'read-all scalar' },
    { raw: '"none"', desc: 'arbitrary string scalar' },
    { raw: '""', desc: 'empty string scalar' },
    { raw: 'true', desc: 'boolean true' },
    { raw: 'false', desc: 'boolean false' },
    { raw: '42', desc: 'number' },
    { raw: '[contents]', desc: 'non-empty array' },
    { raw: '[]', desc: 'empty array' },
  ];

  for (const c of cases) {
    const ciYaml = `
name: CI
permissions:
  contents: read
concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: \${{ github.workflow == 'CI' }}
jobs:
  security:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read
      security-events: write
    steps:
      - uses: gitleaks/gitleaks-action@e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e
      - uses: zizmorcore/zizmor-action@53290badfa369cb0bf7ad16342cb62c2fa47ac7b
  verify:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions: ${c.raw}
    steps:
      - run: ./scripts/ci-local.ps1 -CI
  test-and-build:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions: ${c.raw}
    steps:
      - run: ./scripts/ci-local.ps1 -CI
  notify:
    needs: [security, verify]
    if: always()
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions: ${c.raw}
    env:
      WEBHOOK: \${{ secrets.DISCORD_CI_WEBHOOK }}
    steps:
      - run: echo "done"
`;
    const errors = validateWorkflowContent(ciYaml, 'ci.yml');
    for (const jobId of ['verify', 'test-and-build', 'notify']) {
      assert.ok(
        errors.some((e) =>
          e.includes(`job '${jobId}' permissions must be a plain object mapping`)
        ),
        `Expected plain-object rejection for job '${jobId}' with ${c.desc} (${c.raw}), got: ${errors.join(', ')}`
      );
    }
  }
});

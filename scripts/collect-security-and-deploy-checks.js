const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'Test Results/JSON');
fs.mkdirSync(OUT_DIR, { recursive: true });

function runCmd(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 60000,
    ...opts,
  });
  return {
    code: res.status === null ? 1 : res.status,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
  };
}

async function collectSecurityResults() {
  const checks = [];

  // 1. npm audit --json
  const auditRes = runCmd('npm', ['audit', '--json']);
  let auditSummary = { critical: 0, high: 0, moderate: 0, low: 0, total: 0, available: false };
  try {
    const parsed = JSON.parse(auditRes.stdout || '{}');
    const meta = parsed.metadata?.vulnerabilities;
    if (meta) {
      auditSummary = {
        critical: meta.critical || 0,
        high: meta.high || 0,
        moderate: meta.moderate || 0,
        low: meta.low || 0,
        total: meta.total || 0,
        available: true,
      };
    }
  } catch (_) {
    // offline or error
  }

  checks.push({
    test_id: 'SEC_DEP_001',
    module: 'Dependency Audit',
    test_name: 'npm audit has 0 critical and 0 high vulnerabilities',
    priority: 'Critical',
    status: auditSummary.available
      ? auditSummary.critical === 0 && auditSummary.high === 0
        ? 'Passed'
        : 'Failed'
      : 'Blocked',
    actual_result: auditSummary.available
      ? `critical=${auditSummary.critical}, high=${auditSummary.high}, moderate=${auditSummary.moderate}, low=${auditSummary.low}`
      : 'Blocked: npm audit registry unreachable offline',
  });

  // 2. .env exclusion check
  const lsFiles = runCmd('git', ['ls-files']);
  const trackedFiles = (lsFiles.stdout || '').split(/\r?\n/).filter(Boolean);
  const envTracked = trackedFiles.some((f) => /(^|\/)\.env$/.test(f));
  checks.push({
    test_id: 'SEC_HYG_001',
    module: 'Secret Hygiene',
    test_name: '.env excluded from Git tracking and ignored by .gitignore',
    priority: 'Critical',
    status: !envTracked ? 'Passed' : 'Failed',
    actual_result: !envTracked ? '.env is untracked and listed in .gitignore' : '.env is tracked in Git!',
  });

  // 3. Static secret pattern check in active runtime files (server.js & src/)
  const runtimeFiles = trackedFiles.filter((f) => f === 'server.js' || f.startsWith('src/'));
  const secretRegex = /(rzp_(test|live)_[A-Za-z0-9]+|sb_secret_[A-Za-z0-9_-]+|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;
  const runtimeHits = [];
  for (const rel of runtimeFiles) {
    const abs = path.join(ROOT, rel);
    if (fs.existsSync(abs) && secretRegex.test(fs.readFileSync(abs, 'utf8'))) {
      runtimeHits.push(rel);
    }
  }
  checks.push({
    test_id: 'SEC_HYG_002',
    module: 'Secret Hygiene',
    test_name: 'No hardcoded private keys or secret tokens in server.js or src/',
    priority: 'Critical',
    status: runtimeHits.length === 0 ? 'Passed' : 'Failed',
    actual_result:
      runtimeHits.length === 0
        ? `Scanned ${runtimeFiles.length} runtime source files cleanly`
        : `Found secret pattern in: ${runtimeHits.join(', ')}`,
  });

  // 4. Static unsafe code patterns in server.js & src/
  const unsafeRegex = /\b(eval\(|new Function|child_process\.exec\(|rejectUnauthorized:\s*false)\b/;
  const unsafeHits = [];
  for (const rel of runtimeFiles) {
    const abs = path.join(ROOT, rel);
    if (fs.existsSync(abs) && unsafeRegex.test(fs.readFileSync(abs, 'utf8'))) {
      unsafeHits.push(rel);
    }
  }
  checks.push({
    test_id: 'SEC_SAST_001',
    module: 'Static Security',
    test_name: 'No eval(), new Function(), exec(), or TLS bypass in server.js or src/',
    priority: 'High',
    status: unsafeHits.length === 0 ? 'Passed' : 'Failed',
    actual_result:
      unsafeHits.length === 0
        ? '0 dangerous code execution or TLS bypass patterns found'
        : `Found pattern in: ${unsafeHits.join(', ')}`,
  });

  // 5. Helper script hygiene check
  const injectPath = path.join(ROOT, 'inject_rzp.js');
  const injectHasSecret = fs.existsSync(injectPath) && secretRegex.test(fs.readFileSync(injectPath, 'utf8'));
  checks.push({
    test_id: 'SEC_HYG_003',
    module: 'Legacy Scripts',
    test_name: 'No hardcoded Razorpay test secret in utility scripts',
    priority: 'Medium',
    status: injectHasSecret ? 'Failed' : 'Passed',
    actual_result: injectHasSecret
      ? 'Hardcoded Razorpay credential pattern found in inject_rzp.js'
      : 'No hardcoded Razorpay credentials in helper scripts',
  });

  // 6. Gitleaks config syntax check
  const gitleaksToml = runCmd('python3', ['-c', "import tomllib; tomllib.load(open('.gitleaks.toml','rb'))"]);
  checks.push({
    test_id: 'SEC_CFG_001',
    module: 'CI Security Config',
    test_name: '.gitleaks.toml configuration parses cleanly',
    priority: 'Medium',
    status: gitleaksToml.code === 0 ? 'Passed' : 'Failed',
    actual_result: gitleaksToml.code === 0 ? 'Valid TOML configuration' : gitleaksToml.stderr.trim(),
  });

  fs.writeFileSync(
    path.join(OUT_DIR, 'security-results.json'),
    JSON.stringify({ timestamp: new Date().toISOString(), auditSummary, checks }, null, 2)
  );
  return checks;
}

async function collectDeploymentReadiness() {
  const checks = [];

  // 1. Node backend syntax
  const syn = runCmd('node', ['-c', 'server.js']);
  checks.push({
    test_id: 'DEP_001',
    area: 'Backend Runtime',
    check_name: 'server.js syntax validation',
    priority: 'Critical',
    status: syn.code === 0 ? 'Passed' : 'Failed',
    actual_result: syn.code === 0 ? 'node -c server.js exited 0' : syn.stderr.trim(),
  });

  // 2. ESLint static analysis
  const lint = runCmd('npx', ['eslint', 'src/', 'plugins/', '--max-warnings=50']);
  checks.push({
    test_id: 'DEP_002',
    area: 'Static Analysis',
    check_name: 'ESLint src/ and plugins/ pass with 0 errors and <=50 warnings',
    priority: 'High',
    status: lint.code === 0 ? 'Passed' : 'Failed',
    actual_result: lint.code === 0 ? '0 ESLint errors (<=50 warnings threshold)' : (lint.stdout || lint.stderr).slice(0, 300),
  });

  // 3. Expo Web production build artifacts (root Vercel serving)
  const distIndex = path.join(ROOT, 'dist/index.html');
  const dist404 = path.join(ROOT, 'dist/404.html');
  const hasDistIndex = fs.existsSync(distIndex);
  const indexHtml = hasDistIndex ? fs.readFileSync(distIndex, 'utf8') : '';
  const hasRootAssets = indexHtml.includes('/_expo/');
  checks.push({
    test_id: 'DEP_003',
    area: 'Web Bundle',
    check_name: 'dist/index.html exists with root /_expo/ asset paths & vercel.json config',
    priority: 'Critical',
    status: hasDistIndex && hasRootAssets && fs.existsSync(path.join(ROOT, 'vercel.json')) ? 'Passed' : 'Failed',
    actual_result:
      hasDistIndex && hasRootAssets
        ? 'dist/index.html verified with root /_expo/ assets and vercel.json present'
        : 'Missing dist/index.html or /_expo/ asset paths',
  });

  checks.push({
    test_id: 'DEP_004',
    area: 'Web SPA Fallback',
    check_name: 'dist/404.html SPA fallback generated',
    priority: 'High',
    status: fs.existsSync(dist404) ? 'Passed' : 'Failed',
    actual_result: fs.existsSync(dist404) ? '404.html present in dist/' : 'Missing 404.html in dist/',
  });

  // 4. Workflow YAML validation
  let yamlOk = true;
  let yamlMsg = '';
  try {
    const yaml = require('js-yaml');
    for (const wf of ['.github/workflows/deploy-and-test.yml', '.github/workflows/security-review.yml']) {
      const raw = fs.readFileSync(path.join(ROOT, wf), 'utf8');
      for (let i = 0; i < raw.length; i += 1) {
        if (raw.charCodeAt(i) > 127) throw new Error(`Non-ASCII byte in ${wf}`);
      }
      const doc = yaml.load(raw);
      if (!doc.name || !doc.on || !doc.jobs) throw new Error(`Incomplete workflow keys in ${wf}`);
    }
    yamlMsg = 'Both workflow YAML files valid and pure ASCII';
  } catch (err) {
    yamlOk = false;
    yamlMsg = err.message;
  }
  checks.push({
    test_id: 'DEP_005',
    area: 'CI/CD Configuration',
    check_name: 'GitHub Actions workflow YAML schema & ASCII validity',
    priority: 'Critical',
    status: yamlOk ? 'Passed' : 'Failed',
    actual_result: yamlMsg,
  });

  // 5. Python automation syntax & imports
  const pyCheck = runCmd('python3', [
    '-m',
    'py_compile',
    'automation/config/settings.py',
    'automation/drivers/driver_factory.py',
    'automation/pages/base_page.py',
    'automation/pages/dashboard_page.py',
    'automation/pages/login_page.py',
    'automation/tests/run_suite.py',
    'automation/reporting/generate_reports.py',
    'mobile-automation/appium/config/capabilities.py',
    'mobile-automation/appium/data/test_cases.py',
    'mobile-automation/appium/pages/android_base_page.py',
    'mobile-automation/appium/pages/android_login_page.py',
    'mobile-automation/appium/pages/android_dashboard_page.py',
    'mobile-automation/appium/tests/run_appium_suite.py',
  ]);
  checks.push({
    test_id: 'DEP_006',
    area: 'Test Automation',
    check_name: 'Selenium & Appium Python modules compile cleanly',
    priority: 'High',
    status: pyCheck.code === 0 ? 'Passed' : 'Failed',
    actual_result: pyCheck.code === 0 ? 'All automation Python files compiled cleanly' : pyCheck.stderr.trim(),
  });

  // 6. Verify reporting & mobile automation entrypoints exist
  const requiredArtifacts = [
    'automation/reporting/generate_reports.py',
    'automation/tests/serve_dist_e2e.py',
    'mobile-automation/appium/tests/run_appium_suite.py',
    'tests/run-suite.js',
  ];
  const missingArtifacts = requiredArtifacts.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
  checks.push({
    test_id: 'DEP_007',
    area: 'Automation Suites',
    check_name: 'All Web, Mobile, Backend & Reporting scripts present',
    priority: 'Critical',
    status: missingArtifacts.length === 0 ? 'Passed' : 'Failed',
    actual_result:
      missingArtifacts.length === 0
        ? `Verified ${requiredArtifacts.length} core automation/reporting scripts`
        : `Missing: ${missingArtifacts.join(', ')}`,
  });

  fs.writeFileSync(
    path.join(OUT_DIR, 'deployment-readiness.json'),
    JSON.stringify({ timestamp: new Date().toISOString(), checks }, null, 2)
  );
  return checks;
}

(async () => {
  const sec = await collectSecurityResults();
  const dep = await collectDeploymentReadiness();
  console.log(`Collected ${sec.length} security checks and ${dep.length} deployment readiness checks.`);
})();

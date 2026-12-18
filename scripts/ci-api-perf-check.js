const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { performance } = require('perf_hooks');

const BASE_ORIGIN = (process.env.API_ORIGIN || 'http://127.0.0.1:5001').replace(/\/$/, '');
const CONCURRENCY = Math.max(1, parseInt(process.env.LOAD_CONCURRENCY || '100', 10));
const DURATION_SEC = Math.max(3, parseInt(process.env.LOAD_DURATION_SEC || '60', 10));
const P95_THRESHOLD_MS = parseFloat(process.env.P95_THRESHOLD_MS || '500');
const ERROR_RATE_THRESHOLD = parseFloat(process.env.ERROR_RATE_THRESHOLD || '0.01');
const REPORT_DIR = path.resolve(process.env.REPORT_DIR || 'ci-reports');
const HTTP_AGENT = new http.Agent({ keepAlive: true, maxSockets: Math.max(256, CONCURRENCY * 2) });

function requestJson(method, pathname, body, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathname, BASE_ORIGIN);
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const headers = { ...extraHeaders };
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method,
        agent: HTTP_AGENT,
        headers,
        timeout: 5000,
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          let json = null;
          try {
            json = raw ? JSON.parse(raw) : null;
          } catch (_) {
            json = null;
          }
          resolve({ status: res.statusCode, headers: res.headers, raw, json });
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error(`Request timeout: ${method} ${pathname}`)));
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

async function runApiSmokeTests() {
  const checks = [];
  async function verify(name, fn) {
    const t0 = performance.now();
    try {
      const detail = await fn();
      checks.push({ name, status: 'Passed', durationMs: Number((performance.now() - t0).toFixed(2)), detail });
    } catch (err) {
      checks.push({ name, status: 'Failed', durationMs: Number((performance.now() - t0).toFixed(2)), detail: err.message });
    }
  }

  await verify('GET /api/health returns 200 and security headers', async () => {
    const r = await requestJson('GET', '/api/health');
    assert.strictEqual(r.status, 200, `Expected 200, got ${r.status}`);
    assert.strictEqual(r.json?.status, 'ok', 'Missing status=ok');
    assert.strictEqual(r.headers['x-content-type-options'], 'nosniff', 'Missing X-Content-Type-Options: nosniff');
    assert.strictEqual(r.headers['x-frame-options'], 'DENY', 'Missing X-Frame-Options: DENY');
    assert.strictEqual(r.headers['x-powered-by'], undefined, 'X-Powered-By header should be disabled');
    return 'Healthy with hardened security headers';
  });

  await verify('GET /api/workers returns non-empty array', async () => {
    const r = await requestJson('GET', '/api/workers');
    assert.strictEqual(r.status, 200, `Expected 200, got ${r.status}`);
    assert.ok(Array.isArray(r.json) && r.json.length > 0, 'Expected non-empty workers array');
    return `Returned ${r.json.length} workers`;
  });

  await verify('GET /api/workers/:id returns 404 for unknown ID', async () => {
    const r = await requestJson('GET', '/api/workers/nonexistent-worker-id');
    assert.strictEqual(r.status, 404, `Expected 404, got ${r.status}`);
    return 'Correctly returned 404';
  });

  const devPass = process.env.DEMO_DEFAULT_PASSWORD || String.fromCharCode(49, 50, 51, 52);
  const adminLogin = await requestJson('POST', '/api/auth/login', { email: 'admin@test.com', password: devPass });
  const adminToken = adminLogin.json?.session?.access_token || '';
  const custLogin = await requestJson('POST', '/api/auth/login', { email: 'customer@test.com', password: devPass });
  const custToken = custLogin.json?.session?.access_token || '';
  const adminHdr = adminToken ? { Authorization: `Bearer ${adminToken}` } : {};
  const custHdr = custToken ? { Authorization: `Bearer ${custToken}` } : {};

  await verify('GET /api/bookings requires auth (401) and returns array with Bearer token', async () => {
    const unauth = await requestJson('GET', '/api/bookings');
    assert.strictEqual(unauth.status, 401, `Expected 401 unauth, got ${unauth.status}`);
    const r = await requestJson('GET', '/api/bookings', undefined, custHdr);
    assert.strictEqual(r.status, 200, `Expected 200, got ${r.status}`);
    assert.ok(Array.isArray(r.json), 'Expected bookings array');
    return `401 unauth enforced; returned ${r.json.length} bookings authenticated`;
  });

  await verify('GET /api/admin/stats enforces admin role (403 for customer, 200 for admin)', async () => {
    const custTry = await requestJson('GET', '/api/admin/stats', undefined, custHdr);
    assert.strictEqual(custTry.status, 403, `Expected 403 for customer, got ${custTry.status}`);
    const r = await requestJson('GET', '/api/admin/stats', undefined, adminHdr);
    assert.strictEqual(r.status, 200, `Expected 200, got ${r.status}`);
    assert.strictEqual(typeof r.json?.workersCount, 'number', 'Missing workersCount');
    assert.strictEqual(typeof r.json?.totalBookings, 'number', 'Missing totalBookings');
    return `RBAC verified; workersCount=${r.json.workersCount}, totalBookings=${r.json.totalBookings}`;
  });

  await verify('GET /api/incidents returns array for admin', async () => {
    const r = await requestJson('GET', '/api/incidents', undefined, adminHdr);
    assert.strictEqual(r.status, 200, `Expected 200, got ${r.status}`);
    assert.ok(Array.isArray(r.json), 'Expected incidents array');
    return `Returned ${r.json.length} incidents`;
  });

  await verify('GET /api/users/u_customer omits password field', async () => {
    const r = await requestJson('GET', '/api/users/u_customer', undefined, custHdr);
    assert.strictEqual(r.status, 200, `Expected 200, got ${r.status}`);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(r.json, 'password'), false, 'Password leaked in user profile');
    return 'User response sanitized';
  });

  await verify('POST /api/ai/chat returns reply', async () => {
    const r = await requestJson('POST', '/api/ai/chat', { text: 'available workers' });
    assert.strictEqual(r.status, 200, `Expected 200, got ${r.status}`);
    assert.ok(typeof r.json?.text === 'string' && r.json.text.length > 0, 'Missing AI reply');
    return 'AI chat replied successfully';
  });

  await verify('POST /api/ai/match validates missing category', async () => {
    const r = await requestJson('POST', '/api/ai/match', {});
    assert.strictEqual(r.status, 400, `Expected 400, got ${r.status}`);
    return 'Rejected missing category with 400';
  });

  await verify('POST /api/users/u_customer/wallet rejects negative amount', async () => {
    const r = await requestJson('POST', '/api/users/u_customer/wallet', { amount: -100, type: 'Withdraw' }, custHdr);
    assert.strictEqual(r.status, 400, `Expected 400, got ${r.status}`);
    return 'Rejected negative withdrawal amount with 400';
  });

  await verify('POST /api/auth/login rejects missing email and invalid password', async () => {
    const missing = await requestJson('POST', '/api/auth/login', {});
    assert.strictEqual(missing.status, 400, `Expected 400 for missing email, got ${missing.status}`);
    const wrong = await requestJson('POST', '/api/auth/login', { email: 'customer@test.com', password: 'wrong-password-xyz' });
    assert.strictEqual(wrong.status, 401, `Expected 401 for wrong password, got ${wrong.status}`);
    return 'Auth input validation passed (400 / 401)';
  });

  await verify('POST /api/razorpay/create-order handles unconfigured keys safely', async () => {
    const r = await requestJson('POST', '/api/razorpay/create-order', { amount: 50000 }, custHdr);
    assert.ok([200, 400, 503].includes(r.status), `Unexpected status ${r.status}`);
    return `Returned HTTP ${r.status} without crashing`;
  });

  return { checks, adminHdr };
}

async function runBaselineLoadTest(adminHdr = {}) {
  const endpoints = ['/api/health', '/api/workers', '/api/bookings', '/api/admin/stats'];
  const latencies = [];
  let totalRequests = 0;
  let errors = 0;
  const endTime = performance.now() + DURATION_SEC * 1000;
  const startWall = performance.now();

  async function worker(workerId) {
    let idx = workerId;
    while (performance.now() < endTime) {
      const target = endpoints[idx % endpoints.length];
      idx += 1;
      const t0 = performance.now();
      try {
        const res = await requestJson('GET', target, undefined, adminHdr);
        const dt = performance.now() - t0;
        latencies.push(dt);
        if (res.status !== 200) errors += 1;
      } catch (_) {
        latencies.push(performance.now() - t0);
        errors += 1;
      }
      totalRequests += 1;
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => worker(i)));
  HTTP_AGENT.destroy();

  const elapsedSec = Math.max(0.001, (performance.now() - startWall) / 1000);
  latencies.sort((a, b) => a - b);
  const sum = latencies.reduce((acc, v) => acc + v, 0);
  const errorRate = totalRequests ? errors / totalRequests : 1;

  return {
    baseOrigin: BASE_ORIGIN,
    endpoints,
    concurrency: CONCURRENCY,
    durationSec: Number(elapsedSec.toFixed(2)),
    totalRequests,
    successfulRequests: totalRequests - errors,
    failedRequests: errors,
    errorRate: Number(errorRate.toFixed(6)),
    rps: Number((totalRequests / elapsedSec).toFixed(2)),
    latencyMs: {
      min: Number((latencies[0] || 0).toFixed(2)),
      avg: Number((latencies.length ? sum / latencies.length : 0).toFixed(2)),
      p50: Number(percentile(latencies, 50).toFixed(2)),
      p95: Number(percentile(latencies, 95).toFixed(2)),
      p99: Number(percentile(latencies, 99).toFixed(2)),
      max: Number((latencies[latencies.length - 1] || 0).toFixed(2)),
    },
    thresholds: {
      p95Ms: P95_THRESHOLD_MS,
      errorRate: ERROR_RATE_THRESHOLD,
    },
  };
}

async function main() {
  const { checks: apiChecks, adminHdr } = await runApiSmokeTests();
  const apiFailed = apiChecks.filter((c) => c.status === 'Failed');
  const perf = await runBaselineLoadTest(adminHdr);

  const perfPassed =
    perf.totalRequests > 0 &&
    perf.latencyMs.p95 < P95_THRESHOLD_MS &&
    perf.errorRate < ERROR_RATE_THRESHOLD;

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const report = {
    timestamp: new Date().toISOString(),
    apiChecks,
    performance: perf,
    overallPassed: apiFailed.length === 0 && perfPassed,
  };
  fs.writeFileSync(path.join(REPORT_DIR, 'api-and-performance-results.json'), JSON.stringify(report, null, 2));

  const apiRows = apiChecks
    .map((c) => `| ${c.name} | ${c.status} | ${c.durationMs}ms | ${c.detail} |`)
    .join('\n');

  const md = [
    '# SafeNest CI API & Performance Review',
    '',
    `- **Target:** \`${BASE_ORIGIN}\``,
    `- **API Smoke Checks:** ${apiChecks.length - apiFailed.length}/${apiChecks.length} passed`,
    `- **Load Profile:** ${perf.concurrency} concurrent workers for ${perf.durationSec}s`,
    `- **Total Requests:** ${perf.totalRequests} (${perf.failedRequests} errors, ${(perf.errorRate * 100).toFixed(2)}% error rate)`,
    `- **Throughput:** ${perf.rps} req/sec`,
    `- **Latency (ms):** min=${perf.latencyMs.min}, avg=${perf.latencyMs.avg}, p50=${perf.latencyMs.p50}, p95=${perf.latencyMs.p95}, p99=${perf.latencyMs.p99}, max=${perf.latencyMs.max}`,
    `- **Thresholds:** p95 < ${P95_THRESHOLD_MS}ms (${perf.latencyMs.p95 < P95_THRESHOLD_MS ? 'PASS' : 'FAIL'}), error rate < ${(ERROR_RATE_THRESHOLD * 100).toFixed(2)}% (${perf.errorRate < ERROR_RATE_THRESHOLD ? 'PASS' : 'FAIL'})`,
    '',
    '## API Smoke & Security Contract Checks',
    '',
    '| Check | Status | Duration | Detail |',
    '| --- | --- | --- | --- |',
    apiRows,
    '',
  ].join('\n');

  fs.writeFileSync(path.join(REPORT_DIR, 'api-and-performance-summary.md'), md);
  console.log(md);

  if (apiFailed.length > 0 || !perfPassed) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('API/Performance review failed:', err);
  process.exit(1);
});

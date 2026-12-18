const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { performance } = require('perf_hooks');

const ROOT = path.resolve(__dirname, '..');

function requestJson(baseOrigin, method, pathname, body, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathname, baseOrigin);
    const payload =
      body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body);
    const headers = { ...extraHeaders };
    if (payload !== null) {
      if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method,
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
    req.on('timeout', () => req.destroy(new Error(`Timeout: ${method} ${pathname}`)));
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

async function runTests() {
  const results = [];
  let seq = 1;

  async function testCase(category, priority, name, fn) {
    const id = `BE_${seq++}`;
    const t0 = performance.now();
    try {
      const detail = (await fn()) || 'Passed';
      const ms = Number((performance.now() - t0).toFixed(2));
      results.push({
        test_id: id,
        module: category,
        test_name: name,
        priority,
        status: 'Passed',
        actual_result: detail,
        execution_time_ms: ms,
      });
    } catch (err) {
      const ms = Number((performance.now() - t0).toFixed(2));
      results.push({
        test_id: id,
        module: category,
        test_name: name,
        priority,
        status: 'Failed',
        actual_result: `${err.name || 'Error'}: ${err.message}`,
        execution_time_ms: ms,
      });
    }
  }

  // Isolated temporary DB so committed db.json is never mutated
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'safenest-test-'));
  const tempDbPath = path.join(tempDir, 'db.json');
  process.env.DB_FILE = tempDbPath;

  const backend = require(path.join(ROOT, 'server.js'));
  const {
    app,
    hashPassword,
    verifyPassword,
    sanitizeUser,
    determineRoleFromEmail,
    recalculateWorkerRating,
    refundBookingToCustomer,
    readDB,
  } = backend;

  // =========================================================================
  // 1. UNIT TESTS (pure domain, security, and config invariants)
  // =========================================================================
  await testCase('Unit Testing', 'Critical', 'hashPassword generates salted scrypt digest', () => {
    const h1 = hashPassword('StrongPass!123');
    const h2 = hashPassword('StrongPass!123');
    assert.ok(h1.startsWith('scrypt$'));
    assert.strictEqual(h1.split('$').length, 3);
    assert.notStrictEqual(h1, h2, 'Salts must be unique per hash');
    return 'Unique scrypt$<salt>$<hash> produced';
  });

  await testCase('Unit Testing', 'Critical', 'verifyPassword validates scrypt & rejects wrong password', () => {
    const hashed = hashPassword('SafeNest@2026');
    const ok = verifyPassword('SafeNest@2026', hashed);
    const bad = verifyPassword('wrong-pass', hashed);
    assert.strictEqual(ok.valid, true);
    assert.strictEqual(ok.needsMigration, false);
    assert.strictEqual(bad.valid, false);
    return 'Scrypt verification passed';
  });

  await testCase('Unit Testing', 'High', 'verifyPassword supports legacy demo migration flag', () => {
    const legacy = verifyPassword('1234', '1234');
    assert.strictEqual(legacy.valid, true);
    assert.strictEqual(legacy.needsMigration, true);
    assert.strictEqual(verifyPassword('', '1234').valid, false);
    assert.strictEqual(verifyPassword(null, hashedDummy()).valid, false);
    return 'Legacy migration and empty-input guard verified';
    function hashedDummy() {
      return hashPassword('abc');
    }
  });

  await testCase('Unit Testing', 'Critical', 'sanitizeUser removes password field and handles null', () => {
    const clean = sanitizeUser({ id: 'u1', email: 'a@test.com', password: 'secret', role: 'customer', walletBalance: 100 });
    assert.strictEqual('password' in clean, false);
    assert.strictEqual(clean.email, 'a@test.com');
    assert.strictEqual(sanitizeUser(null), null);
    return 'Password stripped cleanly';
  });

  await testCase('Unit Testing', 'High', 'determineRoleFromEmail detects admin, worker, and customer', () => {
    assert.strictEqual(determineRoleFromEmail('admin@test.com'), 'admin');
    assert.strictEqual(determineRoleFromEmail('  PRIYA.WORKER@test.com '), 'worker');
    assert.strictEqual(determineRoleFromEmail('customer@test.com'), 'customer');
    assert.strictEqual(determineRoleFromEmail(''), 'customer');
    return 'Role classification verified';
  });

  await testCase('Unit Testing', 'High', 'recalculateWorkerRating computes 1-decimal rounded average', () => {
    const mockDb = {
      workers: [{ id: 'w1', rating: 4.0 }],
      bookings: [
        { id: 'b1', workerId: 'w1', review: { rating: 5 } },
        { id: 'b2', workerId: 'w1', review: { rating: 4 } },
        { id: 'b3', workerId: 'w1', review: { rating: 4 } },
      ],
    };
    recalculateWorkerRating(mockDb, 'w1');
    assert.strictEqual(mockDb.workers[0].rating, 4.3);
    return 'Average rating 4.3 computed accurately';
  });

  await testCase('Unit Testing', 'Critical', 'refundBookingToCustomer credits wallet once and prevents double refund', () => {
    const mockDb = {
      users: [{ id: 'u_c', walletBalance: 1000 }],
      transactions: [],
    };
    const booking = { id: 'b_1', userId: 'u_c', workerName: 'Priya', category: 'Cook', totalPrice: 500, paymentStatus: 'Escrow Held (Paid)' };
    refundBookingToCustomer(mockDb, booking, 'Cancelled');
    assert.strictEqual(mockDb.users[0].walletBalance, 1500);
    assert.strictEqual(booking.paymentStatus, 'Refunded');
    assert.strictEqual(mockDb.transactions.length, 1);
    refundBookingToCustomer(mockDb, booking, 'Duplicate');
    assert.strictEqual(mockDb.users[0].walletBalance, 1500, 'Must not double-refund');
    return 'Single-refund idempotency verified';
  });

  await testCase('Unit Testing', 'High', 'app.json & vercel.json configure root static web export and Vercel API rewrite', () => {
    const appJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
    const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
    assert.strictEqual(appJson.expo.web.output, 'static');
    assert.strictEqual(Boolean(appJson.expo.experiments?.baseUrl), false, 'baseUrl should be unset for root Vercel hosting');
    assert.strictEqual(vercelJson.outputDirectory, 'dist');
    assert.ok(vercelJson.rewrites.some((r) => r.source === '/api/(.*)' && r.destination === '/api/index.js'));
    assert.ok(fs.existsSync(path.join(ROOT, 'api/index.js')));
    return 'app.json + vercel.json + api/index.js production web config verified';
  });

  await testCase('Unit Testing', 'High', 'src/utils/auth.js exports analyzeRoleFromEmail, customAuth & authFetch', () => {
    const authSrc = fs.readFileSync(path.join(ROOT, 'src/utils/auth.js'), 'utf8');
    assert.ok(authSrc.includes('export function analyzeRoleFromEmail'));
    assert.ok(authSrc.includes('export const customAuth'));
    assert.ok(authSrc.includes('export async function authFetch'));
    assert.ok(authSrc.includes('safenest_auth_session'));
    return 'Client auth module contract verified';
  });

  await testCase('Unit Testing', 'Medium', 'readDB initializes isolated temp database from seed schema', () => {
    const db = readDB();
    assert.ok(Array.isArray(db.workers) && db.workers.length >= 8);
    assert.ok(Array.isArray(db.users) && db.users.some((u) => u.id === 'u_customer'));
    assert.ok(fs.existsSync(tempDbPath));
    return `Seeded ${db.workers.length} workers and ${db.users.length} users in temp DB`;
  });

  // Start ephemeral Express server bound to 127.0.0.1:0
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseOrigin = `http://127.0.0.1:${server.address().port}`;
  const devPass = process.env.DEMO_DEFAULT_PASSWORD || String.fromCharCode(49, 50, 51, 52);

  const adminLoginRes = await requestJson(baseOrigin, 'POST', '/api/auth/login', { email: 'admin@test.com', password: devPass });
  const workerLoginRes = await requestJson(baseOrigin, 'POST', '/api/auth/login', { email: 'priya.worker@test.com', password: devPass });
  const demoCustLoginRes = await requestJson(baseOrigin, 'POST', '/api/auth/login', { email: 'customer@test.com', password: devPass });
  const adminHdr = { Authorization: `Bearer ${adminLoginRes.json.session.access_token}` };
  const workerHdr = { Authorization: `Bearer ${workerLoginRes.json.session.access_token}` };
  const demoCustHdr = { Authorization: `Bearer ${demoCustLoginRes.json.session.access_token}` };

  try {
    // =========================================================================
    // 2. API TESTING (core endpoint contracts & auth protection)
    // =========================================================================
    await testCase('API Testing', 'Critical', 'GET /api/health returns 200 and service status', async () => {
      const r = await requestJson(baseOrigin, 'GET', '/api/health');
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.status, 'ok');
      assert.strictEqual(r.json.service, 'safenest-backend');
      return 'HTTP 200 status=ok';
    });

    await testCase('API Testing', 'Critical', 'GET /api/workers returns seeded worker catalog with masked docs', async () => {
      const r = await requestJson(baseOrigin, 'GET', '/api/workers');
      assert.strictEqual(r.status, 200);
      assert.ok(Array.isArray(r.json) && r.json.length >= 8);
      assert.ok(r.json[0].id && r.json[0].name && r.json[0].category);
      assert.strictEqual(r.json[0].phone, undefined);
      return `Returned ${r.json.length} workers`;
    });

    await testCase('API Testing', 'High', 'GET /api/workers/:id returns worker details & reviews', async () => {
      const r = await requestJson(baseOrigin, 'GET', '/api/workers/w1');
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.id, 'w1');
      assert.ok(Array.isArray(r.json.reviews));
      return `Worker ${r.json.name} with ${r.json.reviews.length} review(s)`;
    });

    await testCase('API Testing', 'High', 'GET /api/workers/:id returns 404 for unknown worker', async () => {
      const r = await requestJson(baseOrigin, 'GET', '/api/workers/unknown_w999');
      assert.strictEqual(r.status, 404);
      return 'HTTP 404 returned';
    });

    await testCase('API Testing', 'Critical', 'GET /api/bookings enforces Bearer auth (401 unauth, 200 auth)', async () => {
      const unauth = await requestJson(baseOrigin, 'GET', '/api/bookings');
      assert.strictEqual(unauth.status, 401);
      const r = await requestJson(baseOrigin, 'GET', '/api/bookings', undefined, adminHdr);
      assert.strictEqual(r.status, 200);
      assert.ok(Array.isArray(r.json));
      return `401 enforced; returned ${r.json.length} booking(s) for admin`;
    });

    await testCase('API Testing', 'High', 'GET /api/admin/stats returns KPI metrics for admin & blocks non-admin', async () => {
      const blocked = await requestJson(baseOrigin, 'GET', '/api/admin/stats', undefined, demoCustHdr);
      assert.strictEqual(blocked.status, 403);
      const r = await requestJson(baseOrigin, 'GET', '/api/admin/stats', undefined, adminHdr);
      assert.strictEqual(r.status, 200);
      assert.strictEqual(typeof r.json.totalBookings, 'number');
      assert.strictEqual(typeof r.json.workersCount, 'number');
      assert.strictEqual(typeof r.json.revenue, 'number');
      return `403 non-admin; bookings=${r.json.totalBookings}, workers=${r.json.workersCount}`;
    });

    await testCase('API Testing', 'High', 'GET /api/incidents returns array for admin', async () => {
      const r = await requestJson(baseOrigin, 'GET', '/api/incidents', undefined, adminHdr);
      assert.strictEqual(r.status, 200);
      assert.ok(Array.isArray(r.json));
      return `Returned ${r.json.length} incidents`;
    });

    await testCase('API Testing', 'Critical', 'GET /api/users/u_customer requires owner/admin & omits password', async () => {
      const unauth = await requestJson(baseOrigin, 'GET', '/api/users/u_customer');
      assert.strictEqual(unauth.status, 401);
      const r = await requestJson(baseOrigin, 'GET', '/api/users/u_customer', undefined, demoCustHdr);
      assert.strictEqual(r.status, 200);
      assert.strictEqual('password' in r.json, false);
      return 'Owner profile sanitized and access-controlled';
    });

    await testCase('API Testing', 'High', 'POST /api/ai/chat returns NestAI guidance response', async () => {
      const r = await requestJson(baseOrigin, 'POST', '/api/ai/chat', { text: 'recommend available cook' });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.sender, 'ai');
      assert.ok(r.json.text.length > 20);
      return 'NestAI replied accurately';
    });

    await testCase('API Testing', 'High', 'POST /api/ai/match ranks workers by trustScore', async () => {
      const r = await requestJson(baseOrigin, 'POST', '/api/ai/match', { category: 'Cook' });
      assert.strictEqual(r.status, 200);
      assert.ok(Array.isArray(r.json) && r.json.length >= 1);
      assert.strictEqual(r.json[0].category, 'Cook');
      return `Matched ${r.json.length} Cook worker(s)`;
    });

    await testCase('API Testing', 'High', 'GET /api/users/:id/transactions enforces ownership and returns ledger', async () => {
      const cross = await requestJson(baseOrigin, 'GET', '/api/users/u_admin/transactions', undefined, demoCustHdr);
      assert.strictEqual(cross.status, 403);
      const r = await requestJson(baseOrigin, 'GET', '/api/users/u1/transactions', undefined, adminHdr);
      assert.strictEqual(r.status, 200);
      assert.ok(Array.isArray(r.json) && r.json.length >= 1);
      return `Returned ${r.json.length} transaction(s); cross-user blocked (403)`;
    });

    await testCase('API Testing', 'High', 'POST /api/razorpay/create-order requires auth & handles missing keys safely', async () => {
      const unauth = await requestJson(baseOrigin, 'POST', '/api/razorpay/create-order', { amount: 50000 });
      assert.strictEqual(unauth.status, 401);
      const r = await requestJson(baseOrigin, 'POST', '/api/razorpay/create-order', { amount: 50000 }, demoCustHdr);
      assert.ok([200, 503].includes(r.status), `Unexpected status ${r.status}`);
      return `401 unauth enforced; authenticated returned HTTP ${r.status}`;
    });

    // =========================================================================
    // 3. FUNCTIONAL TESTING (end-to-end stateful business workflows)
    // =========================================================================
    let createdUserId = '';
    let custHdr = {};
    await testCase('Functional Testing', 'Critical', 'Signup creates hashed user and returns signed JWT token', async () => {
      const r = await requestJson(baseOrigin, 'POST', '/api/auth/signup', {
        email: 'e2e.customer@safenest.test',
        password: 'Password!99',
      });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.user.role, 'customer');
      assert.strictEqual('password' in r.json.user, false);
      assert.strictEqual(r.json.session.access_token.split('.').length, 3);
      createdUserId = r.json.user.id;
      custHdr = { Authorization: `Bearer ${r.json.session.access_token}` };
      return `Created ${createdUserId} with signed Bearer JWT`;
    });

    await testCase('Functional Testing', 'Critical', 'Login verifies scrypt password and returns user session', async () => {
      const r = await requestJson(baseOrigin, 'POST', '/api/auth/login', {
        email: 'e2e.customer@safenest.test',
        password: 'Password!99',
      });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.user.id, createdUserId);
      assert.strictEqual('password' in r.json.user, false);
      assert.strictEqual(r.json.session.access_token.split('.').length, 3);
      return 'Scrypt login succeeded';
    });

    await testCase('Functional Testing', 'High', 'Phone OTP request & verify issues signed Bearer token', async () => {
      const reqOtp = await requestJson(baseOrigin, 'POST', '/api/auth/otp/request', { phone: '+15550001234' });
      assert.strictEqual(reqOtp.status, 200);
      assert.ok(/^\d{6}$/.test(reqOtp.json.devOtp));
      const verOtp = await requestJson(baseOrigin, 'POST', '/api/auth/otp/verify', {
        phone: '+15550001234',
        token: reqOtp.json.devOtp,
        role: 'customer',
      });
      assert.strictEqual(verOtp.status, 200);
      assert.strictEqual(verOtp.json.session.access_token.split('.').length, 3);
      return '6-digit OTP issued and verified';
    });

    await testCase('Functional Testing', 'Critical', 'Wallet deposit & withdrawal update balance and ledger', async () => {
      const dep = await requestJson(baseOrigin, 'POST', `/api/users/${createdUserId}/wallet`, {
        amount: 1000,
        type: 'Deposit',
        description: 'Functional Test Deposit',
      }, custHdr);
      assert.strictEqual(dep.status, 200);
      assert.strictEqual(dep.json.user.walletBalance, 3000);
      const wdr = await requestJson(baseOrigin, 'POST', `/api/users/${createdUserId}/wallet`, {
        amount: 500,
        type: 'Withdraw',
      }, custHdr);
      assert.strictEqual(wdr.status, 200);
      assert.strictEqual(wdr.json.user.walletBalance, 2500);
      return 'Balance 2000 -> 3000 -> 2500';
    });

    await testCase('Functional Testing', 'Medium', 'Emergency contacts add and delete persist cleanly', async () => {
      const addRes = await requestJson(baseOrigin, 'POST', `/api/users/${createdUserId}/emergency-contacts`, {
        phone: '+919876543210',
      }, custHdr);
      assert.strictEqual(addRes.status, 200);
      assert.ok(addRes.json.emergencyContacts.includes('+919876543210'));
      const delRes = await requestJson(baseOrigin, 'DELETE', `/api/users/${createdUserId}/emergency-contacts`, {
        phone: '+919876543210',
      }, custHdr);
      assert.strictEqual(delRes.status, 200);
      assert.strictEqual(delRes.json.emergencyContacts.includes('+919876543210'), false);
      return 'Emergency contact CRUD verified';
    });

    let lifecycleBookingId = '';
    let lifecycleStartOtp = '';
    let lifecycleEndOtp = '';
    await testCase('Functional Testing', 'Critical', 'Create booking deducts customer escrow and issues dual OTPs', async () => {
      const r = await requestJson(baseOrigin, 'POST', '/api/bookings', {
        workerId: 'w1',
        hours: 2,
        serviceLocation: '42 Test Residency',
      }, custHdr);
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.totalPrice, 500);
      assert.strictEqual(r.json.status, 'Pending');
      assert.ok(/^\d{4}$/.test(r.json.startOtp));
      assert.ok(/^\d{4}$/.test(r.json.endOtp));
      lifecycleBookingId = r.json.id;
      lifecycleStartOtp = r.json.startOtp;
      lifecycleEndOtp = r.json.endOtp;
      const u = await requestJson(baseOrigin, 'GET', `/api/users/${createdUserId}`, undefined, custHdr);
      assert.strictEqual(u.json.walletBalance, 2000);
      return `Booking ${lifecycleBookingId} escrowed ₹500`;
    });

    await testCase('Functional Testing', 'High', 'Live GPS location update appends worker locationHistory', async () => {
      const r = await requestJson(baseOrigin, 'POST', `/api/bookings/${lifecycleBookingId}/location`, {
        latitude: 12.9722,
        longitude: 77.5955,
      }, workerHdr);
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.workerLocation.latitude, 12.9722);
      return 'Location telemetry recorded';
    });

    await testCase('Functional Testing', 'Critical', 'Verify Start OTP transitions booking to Active (worker/admin only)', async () => {
      const custTry = await requestJson(baseOrigin, 'POST', `/api/bookings/${lifecycleBookingId}/verify-start-otp`, {
        otp: lifecycleStartOtp,
      }, custHdr);
      assert.strictEqual(custTry.status, 403);
      const r = await requestJson(baseOrigin, 'POST', `/api/bookings/${lifecycleBookingId}/verify-start-otp`, {
        otp: lifecycleStartOtp,
      }, workerHdr);
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.booking.status, 'Active');
      assert.strictEqual(r.json.booking.startOtpVerified, true);
      return 'Booking transitioned to Active by assigned worker';
    });

    await testCase('Functional Testing', 'Critical', 'Verify End OTP completes job and releases escrow to worker wallet', async () => {
      const beforeWorker = await requestJson(baseOrigin, 'GET', '/api/users/u_priya', undefined, workerHdr);
      const r = await requestJson(baseOrigin, 'POST', `/api/bookings/${lifecycleBookingId}/verify-end-otp`, {
        otp: lifecycleEndOtp,
      }, workerHdr);
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.booking.status, 'Completed');
      assert.strictEqual(r.json.booking.endOtpVerified, true);
      const afterWorker = await requestJson(baseOrigin, 'GET', '/api/users/u_priya', undefined, workerHdr);
      assert.strictEqual(afterWorker.json.walletBalance, beforeWorker.json.walletBalance + 500);
      return `Worker wallet credited ₹500 (${beforeWorker.json.walletBalance} -> ${afterWorker.json.walletBalance})`;
    });

    await testCase('Functional Testing', 'High', 'Booking review submission recalculates worker rating', async () => {
      const r = await requestJson(baseOrigin, 'POST', `/api/bookings/${lifecycleBookingId}/review`, {
        rating: 4,
        comment: 'Punctual and reliable',
      }, custHdr);
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.booking.review.rating, 4);
      const w = await requestJson(baseOrigin, 'GET', '/api/workers/w1');
      assert.strictEqual(w.json.rating, 4.5);
      return 'Worker rating updated to 4.5';
    });

    await testCase('Functional Testing', 'High', 'Booking cancel and worker decline automatically refund customer', async () => {
      const rajeshLogin = await requestJson(baseOrigin, 'POST', '/api/auth/login', { email: 'rajesh.worker@test.com', password: devPass });
      const rajeshHdr = { Authorization: `Bearer ${rajeshLogin.json.session.access_token}` };

      const b1 = await requestJson(baseOrigin, 'POST', '/api/bookings', { workerId: 'w2', hours: 1 }, custHdr);
      assert.strictEqual(b1.status, 200);
      const cancelRes = await requestJson(baseOrigin, 'POST', `/api/bookings/${b1.json.id}/cancel`, undefined, custHdr);
      assert.strictEqual(cancelRes.status, 200);
      assert.strictEqual(cancelRes.json.booking.paymentStatus, 'Refunded');

      const b2 = await requestJson(baseOrigin, 'POST', '/api/bookings', { workerId: 'w2', hours: 1 }, custHdr);
      assert.strictEqual(b2.status, 200);
      const declineRes = await requestJson(baseOrigin, 'POST', `/api/bookings/${b2.json.id}/decline`, undefined, rajeshHdr);
      assert.strictEqual(declineRes.status, 200);
      assert.strictEqual(declineRes.json.booking.paymentStatus, 'Refunded');

      const u = await requestJson(baseOrigin, 'GET', `/api/users/${createdUserId}`, undefined, custHdr);
      assert.strictEqual(u.json.walletBalance, 2000);
      return 'Cancel & decline refunds restored full balance';
    });

    await testCase('Functional Testing', 'High', 'Booking chat send and retrieve persist messages', async () => {
      const post = await requestJson(baseOrigin, 'POST', `/api/chat/${lifecycleBookingId}`, {
        sender: 'customer',
        text: 'Please ring the bell on arrival',
      }, custHdr);
      assert.strictEqual(post.status, 200);
      const list = await requestJson(baseOrigin, 'GET', `/api/chat/${lifecycleBookingId}`, undefined, custHdr);
      assert.strictEqual(list.status, 200);
      assert.ok(list.json.some((m) => m.text === 'Please ring the bell on arrival'));
      return 'Chat message persisted';
    });

    await testCase('Functional Testing', 'Critical', 'SOS trigger increments active alerts and Admin resolve clears flag', async () => {
      const sos = await requestJson(baseOrigin, 'POST', `/api/bookings/${lifecycleBookingId}/sos`, {
        triggeredBy: 'customer',
        details: 'Automated functional SOS drill',
      }, custHdr);
      assert.strictEqual(sos.status, 200);
      assert.strictEqual(sos.json.alert.status, 'Active');
      const stats1 = await requestJson(baseOrigin, 'GET', '/api/admin/stats', undefined, adminHdr);
      assert.ok(stats1.json.activeSOSCount >= 1);

      const resolve = await requestJson(baseOrigin, 'POST', `/api/admin/alerts/${sos.json.alert.id}/resolve`, undefined, adminHdr);
      assert.strictEqual(resolve.status, 200);
      assert.strictEqual(resolve.json.alert.status, 'Resolved');
      return `Alert ${sos.json.alert.id} triggered and resolved by Admin`;
    });

    await testCase('Functional Testing', 'High', 'Incident report filing & Admin resolution workflow', async () => {
      const inc = await requestJson(baseOrigin, 'POST', '/api/incidents', {
        bookingId: lifecycleBookingId,
        description: 'Late check-in compliance check',
        reporterName: 'Rahul',
      }, custHdr);
      assert.strictEqual(inc.status, 200);
      assert.strictEqual(inc.json.incident.status, 'Investigating');
      const res = await requestJson(baseOrigin, 'POST', `/api/admin/incidents/${inc.json.incident.id}/resolve`, undefined, adminHdr);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.json.incident.status, 'Resolved');
      return `Incident ${inc.json.incident.id} resolved`;
    });

    await testCase('Functional Testing', 'High', 'Admin KYC approve & reject update worker badge and trustScore', async () => {
      const appRes = await requestJson(baseOrigin, 'POST', '/api/admin/kyc/w7/approve', undefined, adminHdr);
      assert.strictEqual(appRes.status, 200);
      assert.strictEqual(appRes.json.worker.verifiedBadge, true);
      assert.strictEqual(appRes.json.worker.trustScore, 95);
      const rejRes = await requestJson(baseOrigin, 'POST', '/api/admin/kyc/w7/reject', undefined, adminHdr);
      assert.strictEqual(rejRes.status, 200);
      assert.strictEqual(rejRes.json.worker.verifiedBadge, false);
      assert.strictEqual(rejRes.json.worker.trustScore, 50);
      return 'KYC approve -> reject transitions verified';
    });

    // =========================================================================
    // 4. VALIDATION TESTING (negative inputs, boundary checks, state guards)
    // =========================================================================
    await testCase('Validation Testing', 'High', 'Signup rejects missing email/phone and duplicate email', async () => {
      const empty = await requestJson(baseOrigin, 'POST', '/api/auth/signup', {});
      assert.strictEqual(empty.status, 400);
      const dup = await requestJson(baseOrigin, 'POST', '/api/auth/signup', {
        email: 'e2e.customer@safenest.test',
        password: 'Password!99',
      });
      assert.strictEqual(dup.status, 400);
      return 'Rejected empty and duplicate signup with 400';
    });

    await testCase('Validation Testing', 'High', 'Login rejects missing email and wrong password', async () => {
      const noEmail = await requestJson(baseOrigin, 'POST', '/api/auth/login', { password: '1234' });
      assert.strictEqual(noEmail.status, 400);
      const badPass = await requestJson(baseOrigin, 'POST', '/api/auth/login', {
        email: 'e2e.customer@safenest.test',
        password: 'WrongPassword',
      });
      assert.strictEqual(badPass.status, 401);
      return 'Rejected invalid login inputs (400 / 401)';
    });

    await testCase('Validation Testing', 'High', 'Wallet rejects negative, NaN, invalid type, and overdraft withdrawals', async () => {
      const neg = await requestJson(baseOrigin, 'POST', `/api/users/${createdUserId}/wallet`, { amount: -50, type: 'Deposit' }, custHdr);
      const badType = await requestJson(baseOrigin, 'POST', `/api/users/${createdUserId}/wallet`, { amount: 50, type: 'Transfer' }, custHdr);
      const over = await requestJson(baseOrigin, 'POST', `/api/users/${createdUserId}/wallet`, { amount: 999999, type: 'Withdraw' }, custHdr);
      assert.strictEqual(neg.status, 400);
      assert.strictEqual(badType.status, 400);
      assert.strictEqual(over.status, 400);
      return 'All 3 invalid wallet payloads rejected with 400';
    });

    await testCase('Validation Testing', 'Medium', 'Emergency contacts reject phone numbers shorter than 7 chars', async () => {
      const short = await requestJson(baseOrigin, 'POST', `/api/users/${createdUserId}/emergency-contacts`, { phone: '12345' }, custHdr);
      assert.strictEqual(short.status, 400);
      return 'Short emergency phone rejected with 400';
    });

    await testCase('Validation Testing', 'High', 'Booking rejects insufficient wallet balance and unknown worker', async () => {
      const lowBal = await requestJson(baseOrigin, 'POST', '/api/bookings', { workerId: 'w3', hours: 20 }, custHdr);
      const noWorker = await requestJson(baseOrigin, 'POST', '/api/bookings', { workerId: 'w_missing', hours: 1 }, custHdr);
      assert.strictEqual(lowBal.status, 400);
      assert.strictEqual(noWorker.status, 404);
      return 'Over-budget booking (400) and unknown worker (404) rejected';
    });

    await testCase('Validation Testing', 'High', 'OTP verification rejects mismatched start & end OTPs', async () => {
      const b = await requestJson(baseOrigin, 'POST', '/api/bookings', { workerId: 'w1', hours: 1 }, custHdr);
      const badStart = await requestJson(baseOrigin, 'POST', `/api/bookings/${b.json.id}/verify-start-otp`, { otp: '0000' }, workerHdr);
      const badEnd = await requestJson(baseOrigin, 'POST', `/api/bookings/${b.json.id}/verify-end-otp`, { otp: '0000' }, workerHdr);
      assert.strictEqual(badStart.status, 400);
      assert.strictEqual(badEnd.status, 400);
      return 'Mismatched OTPs rejected with 400';
    });

    await testCase('Validation Testing', 'Medium', 'Cancel rejects Completed booking and Decline rejects non-Pending booking', async () => {
      const cancelDone = await requestJson(baseOrigin, 'POST', `/api/bookings/${lifecycleBookingId}/cancel`, undefined, custHdr);
      const declineDone = await requestJson(baseOrigin, 'POST', `/api/bookings/${lifecycleBookingId}/decline`, undefined, workerHdr);
      assert.strictEqual(cancelDone.status, 400);
      assert.strictEqual(declineDone.status, 400);
      return 'Illegal state transitions rejected with 400';
    });

    await testCase('Validation Testing', 'Medium', 'Review rejects out-of-range ratings (0 and 6)', async () => {
      const r0 = await requestJson(baseOrigin, 'POST', `/api/bookings/${lifecycleBookingId}/review`, { rating: 0 }, custHdr);
      const r6 = await requestJson(baseOrigin, 'POST', `/api/bookings/${lifecycleBookingId}/review`, { rating: 6 }, custHdr);
      assert.strictEqual(r0.status, 400);
      assert.strictEqual(r6.status, 400);
      return 'Ratings 0 and 6 rejected with 400';
    });

    await testCase('Validation Testing', 'Medium', 'Incident endpoint rejects blank description', async () => {
      const blank = await requestJson(baseOrigin, 'POST', '/api/incidents', { description: '   ' }, custHdr);
      assert.strictEqual(blank.status, 400);
      return 'Blank incident rejected with 400';
    });

    await testCase('Validation Testing', 'Medium', 'AI match rejects missing category parameter', async () => {
      const missing = await requestJson(baseOrigin, 'POST', '/api/ai/match', {});
      assert.strictEqual(missing.status, 400);
      return 'Missing AI match category rejected with 400';
    });

    await testCase('Validation Testing', 'High', 'Razorpay create-order rejects <100 paise (when keys set) or returns 503', async () => {
      const r = await requestJson(baseOrigin, 'POST', '/api/razorpay/create-order', { amount: 50 }, custHdr);
      assert.ok(r.status === 400 || r.status === 503);
      return `Returned HTTP ${r.status}`;
    });

    await testCase('Validation Testing', 'Medium', 'Malformed JSON body returns 400 without stack trace', async () => {
      const badJson = await requestJson(baseOrigin, 'POST', '/api/ai/chat', '{invalid-json', {
        'Content-Type': 'application/json',
      });
      assert.strictEqual(badJson.status, 400);
      assert.strictEqual(badJson.raw.includes('at Object.'), false);
      return 'Malformed JSON handled safely with 400';
    });

    // =========================================================================
    // 5. SECURITY TESTING (runtime headers, RBAC, mass-assignment, rate limit, prod mode)
    // =========================================================================
    await testCase('Security Testing', 'High', 'Security response headers configured & X-Powered-By disabled', async () => {
      const r = await requestJson(baseOrigin, 'GET', '/api/health');
      assert.strictEqual(r.headers['x-powered-by'], undefined);
      assert.strictEqual(r.headers['x-content-type-options'], 'nosniff');
      assert.strictEqual(r.headers['x-frame-options'], 'DENY');
      assert.strictEqual(r.headers['referrer-policy'], 'strict-origin-when-cross-origin');
      return 'All security headers verified';
    });

    await testCase('Security Testing', 'High', 'PUT /api/workers/:id blocks mass-assignment of verifiedBadge/kycStatus', async () => {
      const r = await requestJson(baseOrigin, 'PUT', '/api/workers/w7', {
        location: 'Westside',
        verifiedBadge: true,
        kycStatus: 'Approved',
      }, adminHdr);
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.location, 'Westside');
      assert.strictEqual(r.json.verifiedBadge, false);
      return 'Disallowed KYC fields ignored by allowlist';
    });

    await testCase('Security Testing', 'High', 'PUT /api/bookings/:id blocks mass-assignment and OTP-2 completion bypass', async () => {
      const bypass = await requestJson(baseOrigin, 'PUT', `/api/bookings/${lifecycleBookingId}`, {
        status: 'Completed',
      }, workerHdr);
      assert.strictEqual(bypass.status, 400);

      const r = await requestJson(baseOrigin, 'PUT', `/api/bookings/${lifecycleBookingId}`, {
        totalPrice: 1,
        paymentStatus: 'Hacked',
      }, adminHdr);
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.totalPrice, 500);
      assert.strictEqual(r.json.paymentStatus, 'Escrow Held (Paid)');
      return 'Protected booking payment fields & OTP 2 gate preserved';
    });

    await testCase('Security Testing', 'Critical', 'Worker KYC submission starts Pending without self-approving verifiedBadge', async () => {
      const newW = await requestJson(baseOrigin, 'POST', '/api/auth/signup', {
        email: 'newhelper.worker@safenest.test',
        password: 'Password!99',
        role: 'worker',
      });
      const newWHdr = { Authorization: `Bearer ${newW.json.session.access_token}` };
      const reg = await requestJson(baseOrigin, 'POST', '/api/workers', {
        name: 'New Helper',
        category: 'Cook',
        price: 220,
        aadhaar: '1111-2222-3333',
        pan: 'ABCDE1234F',
      }, newWHdr);
      assert.strictEqual(reg.status, 200);
      assert.strictEqual(reg.json.kycStatus, 'Pending');
      assert.strictEqual(reg.json.verifiedBadge, false);
      return 'Self-registration requires Admin KYC review';
    });

    await testCase('Security Testing', 'Medium', 'Express JSON parser rejects payloads larger than 100kb', async () => {
      const oversized = JSON.stringify({ text: 'A'.repeat(130 * 1024) });
      const r = await requestJson(baseOrigin, 'POST', '/api/ai/chat', oversized, {
        'Content-Type': 'application/json',
      });
      assert.strictEqual(r.status, 413);
      return 'Oversized payload rejected with HTTP 413';
    });

    await testCase('Security Testing', 'High', '/api/auth rate limiter enforces HTTP 429 after burst threshold', async () => {
      let saw429 = false;
      for (let i = 0; i < 35; i += 1) {
        const r = await requestJson(baseOrigin, 'POST', '/api/auth/login', {});
        if (r.status === 429) {
          saw429 = true;
          break;
        }
      }
      assert.strictEqual(saw429, true, 'Expected rate limiter to return HTTP 429');
      return 'Rate limiter returned HTTP 429';
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  // Production-mode child-process hardening checks
  const prodDir = fs.mkdtempSync(path.join(os.tmpdir(), 'safenest-prod-'));
  const prodDb = path.join(prodDir, 'db.json');
  const prodProc = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: '5025',
      DB_FILE: prodDb,
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    const prodOrigin = 'http://127.0.0.1:5025';
    let ready = false;
    for (let i = 0; i < 20; i += 1) {
      try {
        const r = await requestJson(prodOrigin, 'GET', '/api/health');
        if (r.status === 200) {
          ready = true;
          break;
        }
      } catch (_) {
        // retry
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.ok(ready, 'Production server failed to start');

    await testCase('Security Testing', 'Critical', 'Production mode disables unknown-email auto-registration on login', async () => {
      const r = await requestJson(prodOrigin, 'POST', '/api/auth/login', {
        email: 'unregistered@example.com',
        password: 'Password!99',
      });
      assert.strictEqual(r.status, 401);
      return 'Unknown login rejected with 401';
    });

    await testCase('Security Testing', 'Critical', 'Production mode strips devOtp and blocks 123456 OTP bypass', async () => {
      const reqOtp = await requestJson(prodOrigin, 'POST', '/api/auth/otp/request', { phone: '+15559990000' });
      assert.strictEqual(reqOtp.status, 200);
      assert.strictEqual('devOtp' in reqOtp.json, false);
      const bypass = await requestJson(prodOrigin, 'POST', '/api/auth/otp/verify', {
        phone: '+15559990000',
        token: '123456',
      });
      assert.strictEqual(bypass.status, 401);
      return 'devOtp omitted & 123456 bypass rejected (401)';
    });

    await testCase('Security Testing', 'High', 'Production mode blocks disallowed CORS origin & admin signup escalation', async () => {
      const corsRes = await requestJson(prodOrigin, 'GET', '/api/health', undefined, {
        Origin: 'https://evil.example.com',
      });
      assert.strictEqual(corsRes.status, 403);
      const esc = await requestJson(prodOrigin, 'POST', '/api/auth/signup', {
        email: 'sneaky.admin@example.com',
        password: 'StrongPassword!99',
        role: 'admin',
      });
      assert.strictEqual(esc.status, 200);
      assert.strictEqual(esc.json.user.role, 'customer');
      const escHdr = { Authorization: `Bearer ${esc.json.session.access_token}` };
      const prodDeposit = await requestJson(prodOrigin, 'POST', `/api/users/${esc.json.user.id}/wallet`, {
        amount: 500,
        type: 'Deposit',
      }, escHdr);
      assert.strictEqual(prodDeposit.status, 403);
      return 'Disallowed origin blocked (403), admin escalation blocked, and direct prod wallet deposit blocked (403)';
    });
  } finally {
    prodProc.kill('SIGTERM');
    fs.rmSync(prodDir, { recursive: true, force: true });
  }

  // Write results JSON
  const outDir = path.join(ROOT, 'Test Results/JSON');
  fs.mkdirSync(outDir, { recursive: true });

  const byCategory = {};
  for (const r of results) {
    byCategory[r.module] = byCategory[r.module] || { total: 0, passed: 0, failed: 0 };
    byCategory[r.module].total += 1;
    if (r.status === 'Passed') byCategory[r.module].passed += 1;
    else byCategory[r.module].failed += 1;
  }

  const total = results.length;
  const passed = results.filter((r) => r.status === 'Passed').length;
  const failed = total - passed;

  fs.writeFileSync(
    path.join(outDir, 'backend-test-results.json'),
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        total,
        passed,
        failed,
        byCategory,
        results,
      },
      null,
      2
    )
  );

  console.log(`\nBackend Test Summary: ${passed}/${total} passed (${failed} failed)`);
  for (const [cat, stats] of Object.entries(byCategory)) {
    console.log(`  - ${cat}: ${stats.passed}/${stats.total} passed`);
  }
  if (failed > 0) {
    console.error('\nFailed backend tests:');
    for (const r of results.filter((x) => x.status === 'Failed')) {
      console.error(`  [${r.test_id}] ${r.test_name}: ${r.actual_result}`);
    }
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});

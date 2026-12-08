import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawn, execSync } from 'node:child_process';
import net from 'node:net';

const ROOT_DIR = resolve(process.cwd());
const TEST_AUTH_SECRET = 'safebank-integration-test-secret-2026';

function signTestAuth(userId, role) {
  return createHmac('sha256', TEST_AUTH_SECRET)
    .update(`${userId}:${role}`)
    .digest('hex');
}

function getFreePort() {
  return new Promise((resolvePort, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 3199;
      srv.close(() => resolvePort(port));
    });
  });
}

async function waitForServer(baseUrl, timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // keep polling until server is listening
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for Next.js server at ${baseUrl}`);
}

function killProcessTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' });
    } else {
      process.kill(pid, 'SIGTERM');
    }
  } catch {
    // process may have already exited
  }
}

function collectFiles(dir, extensions) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...collectFiles(full, extensions));
    } else if (extensions.some((ext) => full.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

test('Static security, PII, DDL, and deployment config checks', () => {
  const srcFiles = collectFiles(join(ROOT_DIR, 'src'), ['.ts', '.tsx']);
  assert.ok(srcFiles.length > 10, 'Expected source files under src/');

  const forbiddenClientPatterns = [
    'http://localhost:8000',
    'Rahul Sharma',
    'rahul.sharma@example.com',
    '+91 98765 43210',
    'Mumbai, Maharashtra',
  ];

  for (const file of srcFiles) {
    const content = readFileSync(file, 'utf8');
    for (const pattern of forbiddenClientPatterns) {
      assert.equal(
        content.includes(pattern),
        false,
        `Forbidden pattern "${pattern}" found in ${file}`
      );
    }
  }

  // Verify FastAPI backend security hygiene
  const mainPy = readFileSync(join(ROOT_DIR, 'backend', 'main.py'), 'utf8');
  assert.equal(mainPy.includes('allow_origins=["*"]'), false);
  assert.ok(mainPy.includes('ALLOWED_ORIGINS'));
  assert.ok(mainPy.includes('ReportScamRequest'));
  assert.ok(mainPy.includes('verify_internal_service_token'));

  const geminiPy = readFileSync(
    join(ROOT_DIR, 'backend', 'services', 'gemini_service.py'),
    'utf8'
  );
  assert.equal(geminiPy.includes('?key='), false);
  assert.equal(geminiPy.includes('requests.post'), false);
  assert.ok(geminiPy.includes('x-goog-api-key'));
  assert.ok(geminiPy.includes('httpx.AsyncClient'));

  // Verify MySQL DDL isolation and structure
  const schemaSql = readFileSync(join(ROOT_DIR, 'prisma', 'mysql', 'schema.sql'), 'utf8');
  assert.ok(schemaSql.includes('CREATE DATABASE IF NOT EXISTS safebank_db'));
  assert.ok(schemaSql.includes('CREATE TABLE IF NOT EXISTS users'));
  assert.ok(schemaSql.includes('CREATE TABLE IF NOT EXISTS user_sessions'));
  assert.ok(schemaSql.includes('CREATE TABLE IF NOT EXISTS analysis_history'));
  assert.ok(schemaSql.includes('CREATE TABLE IF NOT EXISTS scam_reports'));
  assert.ok(schemaSql.includes('CREATE TABLE IF NOT EXISTS scam_blacklist'));
  assert.ok(schemaSql.includes('CREATE TABLE IF NOT EXISTS user_feedback'));
  assert.ok(schemaSql.includes('CREATE TABLE IF NOT EXISTS uploaded_files'));
  assert.ok(schemaSql.includes('ENGINE=InnoDB'));
  assert.ok(schemaSql.includes('utf8mb4'));

  // Verify Phase 5 & Prisma 7 config files exist
  const prismaConfig = readFileSync(join(ROOT_DIR, 'prisma.config.ts'), 'utf8');
  assert.ok(prismaConfig.includes('defineConfig'));
  const netlifyToml = readFileSync(join(ROOT_DIR, 'netlify.toml'), 'utf8');
  assert.ok(netlifyToml.includes('@netlify/plugin-nextjs'));
  const renderYaml = readFileSync(join(ROOT_DIR, 'render.yaml'), 'utf8');
  assert.ok(renderYaml.includes('uvicorn main:app'));
  const envExample = readFileSync(join(ROOT_DIR, '.env.example'), 'utf8');
  assert.ok(envExample.includes('DATABASE_URL'));
  assert.ok(envExample.includes('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY'));
});

test('Next.js HTTP API, Clerk-sync, RBAC, NLP analysis, and security headers integration', async () => {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const nextCli = join(ROOT_DIR, 'node_modules', 'next', 'dist', 'bin', 'next');

  const child = spawn(process.execPath, [nextCli, 'start', '-H', '127.0.0.1', '-p', String(port)], {
    cwd: ROOT_DIR,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      SAFEBANK_TEST_MODE: 'enabled',
      SAFEBANK_TEST_AUTH_SECRET: TEST_AUTH_SECRET,
      DATABASE_URL: '',
    },
    stdio: 'ignore',
  });

  try {
    await waitForServer(baseUrl);

    // 1. Health & Security Headers & SSR Pages
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = await healthRes.json();
    assert.equal(healthBody.status, 'ok');
    assert.equal(healthBody.dbConnected, true);

    const homeRes = await fetch(`${baseUrl}/`);
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(homeRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(
      homeRes.headers.get('referrer-policy'),
      'strict-origin-when-cross-origin'
    );
    assert.ok(homeRes.headers.get('content-security-policy'));

    const signInRes = await fetch(`${baseUrl}/sign-in`);
    assert.equal(signInRes.status, 200);
    const signUpRes = await fetch(`${baseUrl}/sign-up`);
    assert.equal(signUpRes.status, 200);

    // 2. Unauthenticated access must fail closed with 401
    for (const [method, path] of [
      ['POST', '/api/auth/sync'],
      ['GET', '/api/history'],
      ['POST', '/api/reports'],
      ['POST', '/api/feedback'],
      ['GET', '/api/admin/reports'],
      ['GET', '/api/admin/blacklist'],
    ]) {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'POST' ? JSON.stringify({}) : undefined,
      });
      assert.equal(res.status, 401, `Expected 401 for unauthenticated ${method} ${path}`);
    }

    // Forged test secret must also fail closed with 401
    const forgedRes = await fetch(`${baseUrl}/api/admin/blacklist`, {
      headers: {
        'x-test-auth-secret': 'wrong-secret-00000000',
        'x-test-user-id': 'attacker',
        'x-test-user-role': 'admin',
      },
    });
    assert.equal(forgedRes.status, 401);

    // 3. NLP Analysis endpoint validation & scoring
    const badAnalyze = await fetch(`${baseUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'SMS', text: '   ' }),
    });
    assert.equal(badAnalyze.status, 400);

    const scamAnalyze = await fetch(`${baseUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'SMS',
        text: 'Dear Customer, Your SBI account is blocked today! Share 6-digit OTP at http://sbi-kyc-update.com immediately.',
      }),
    });
    assert.equal(scamAnalyze.status, 200);
    const scamData = await scamAnalyze.json();
    assert.ok(scamData.riskScore >= 75);
    assert.equal(scamData.riskLevel, 'High Risk');

    const safeAnalyze = await fetch(`${baseUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'SMS',
        text: 'Your parcel has arrived at the reception desk.',
      }),
    });
    assert.equal(safeAnalyze.status, 200);
    const safeData = await safeAnalyze.json();
    assert.ok(safeData.riskScore < 25);
    assert.equal(safeData.riskLevel, 'Safe');

    // 4. Authenticated Regular User Flow & RBAC 403 check
    const userId = 'clerk_user_regular_1';
    const userHeaders = {
      'Content-Type': 'application/json',
      'x-test-user-id': userId,
      'x-test-user-role': 'user',
      'x-test-user-email': 'user1@safebank.local',
      'x-test-user-name': 'Asha Patel',
      'x-test-auth-sig': signTestAuth(userId, 'user'),
    };

    const syncUserRes = await fetch(`${baseUrl}/api/auth/sync`, {
      method: 'POST',
      headers: userHeaders,
      body: JSON.stringify({ city: 'Vadodara, Gujarat' }),
    });
    assert.equal(syncUserRes.status, 200);
    const syncUserBody = await syncUserRes.json();
    assert.equal(syncUserBody.synced, true);
    assert.equal(syncUserBody.user.role, 'user');
    assert.equal(syncUserBody.user.city, 'Vadodara, Gujarat');

    // Authenticated analyze persists to user's history
    const authAnalyze = await fetch(`${baseUrl}/api/analyze`, {
      method: 'POST',
      headers: userHeaders,
      body: JSON.stringify({
        type: 'WhatsApp',
        text: 'Congratulations! You won 25 lakh KBC lottery prize! Click http://win-prize.in/claim',
      }),
    });
    assert.equal(authAnalyze.status, 200);

    const historyRes = await fetch(`${baseUrl}/api/history`, { headers: userHeaders });
    assert.equal(historyRes.status, 200);
    const historyBody = await historyRes.json();
    assert.ok(historyBody.items.length >= 1);
    const createdHistoryId = historyBody.items[0].id;

    // Report scam & feedback persistence
    const reportRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: userHeaders,
      body: JSON.stringify({
        scamType: 'UPI / QR Scam',
        targetIdentifier: 'fraud-test@ybl',
        description: 'Requested UPI PIN to receive cashback refund.',
      }),
    });
    assert.equal(reportRes.status, 201);
    const createdReport = (await reportRes.json()).item;

    const feedbackPost = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: userHeaders,
      body: JSON.stringify({
        name: 'Asha Patel',
        location: 'Vadodara, Gujarat',
        rating: 5,
        category: 'WhatsApp Checker',
        comment: 'Flagged a fake lottery claim message instantly.',
      }),
    });
    assert.equal(feedbackPost.status, 201);

    const feedbackGet = await fetch(`${baseUrl}/api/feedback`);
    assert.equal(feedbackGet.status, 200);
    const feedbackList = (await feedbackGet.json()).items;
    assert.ok(feedbackList.some((f) => f.name === 'Asha Patel'));

    // Non-admin user MUST get 403 Forbidden on /api/admin/*
    for (const [method, path, payload] of [
      ['GET', '/api/admin/reports'],
      ['GET', '/api/admin/blacklist'],
      ['POST', '/api/admin/blacklist', { targetType: 'UPI VPA', target: 'x@ybl' }],
      ['PATCH', '/api/admin/reports', { id: createdReport.id, status: 'Blocked' }],
    ]) {
      const rbacRes = await fetch(`${baseUrl}${path}`, {
        method,
        headers: userHeaders,
        body: payload ? JSON.stringify(payload) : undefined,
      });
      assert.equal(rbacRes.status, 403, `Expected 403 for non-admin ${method} ${path}`);
    }

    // Delete own history item succeeds
    const delRes = await fetch(
      `${baseUrl}/api/history?id=${encodeURIComponent(createdHistoryId)}`,
      { method: 'DELETE', headers: userHeaders }
    );
    assert.equal(delRes.status, 200);

    // 5. Authenticated Admin User Flow
    const adminId = 'clerk_user_admin_1';
    const adminHeaders = {
      'Content-Type': 'application/json',
      'x-test-user-id': adminId,
      'x-test-user-role': 'admin',
      'x-test-user-email': 'admin@safebank.local',
      'x-test-user-name': 'Security Admin',
      'x-test-auth-sig': signTestAuth(adminId, 'admin'),
    };

    const adminReportsRes = await fetch(`${baseUrl}/api/admin/reports`, {
      headers: adminHeaders,
    });
    assert.equal(adminReportsRes.status, 200);
    const adminReports = (await adminReportsRes.json()).items;
    assert.ok(adminReports.some((r) => r.id === createdReport.id));

    const blockRes = await fetch(`${baseUrl}/api/admin/reports`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ id: createdReport.id, status: 'Blocked' }),
    });
    assert.equal(blockRes.status, 200);

    // Blocking report auto-adds targetIdentifier to scam_blacklist
    const blacklistRes = await fetch(`${baseUrl}/api/admin/blacklist`, {
      headers: adminHeaders,
    });
    assert.equal(blacklistRes.status, 200);
    const blacklistItems = (await blacklistRes.json()).items;
    assert.ok(blacklistItems.some((b) => b.target === 'fraud-test@ybl'));
  } finally {
    killProcessTree(child.pid);
  }
});

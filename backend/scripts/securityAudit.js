const path = require('path');
const http = require('http');
const https = require('https');
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });

/**
 * Sends an HTTP/HTTPS JSON request while preserving an explicit Host header.
 * Uses Node's native http/https modules so subdomain Host overrides work reliably.
 *
 * @param {object} params
 * @param {string} params.baseUrl
 * @param {string} params.pathName
 * @param {string} [params.method='GET']
 * @param {string} [params.hostHeader]
 * @param {Record<string, string>} [params.headers]
 * @param {object} [params.body]
 * @param {number} [params.timeoutMs=8000]
 * @returns {Promise<{ status: number, body: any, raw: string }>}
 */
function requestJson({
  baseUrl,
  pathName,
  method = 'GET',
  hostHeader,
  headers = {},
  body,
  timeoutMs = 8000,
}) {
  return new Promise((resolve, reject) => {
    const targetUrl = new URL(pathName, baseUrl);
    const isHttps = targetUrl.protocol === 'https:';
    const transport = isHttps ? https : http;
    const payload = body !== undefined ? JSON.stringify(body) : null;

    const reqHeaders = {
      Accept: 'application/json',
      ...headers,
    };

    if (hostHeader) {
      reqHeaders.Host = hostHeader;
    }

    if (payload !== null) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = transport.request(
      {
        protocol: targetUrl.protocol,
        hostname: targetUrl.hostname,
        port: targetUrl.port || (isHttps ? 443 : 80),
        path: `${targetUrl.pathname}${targetUrl.search}`,
        method,
        headers: reqHeaders,
        timeout: timeoutMs,
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          let parsed = null;
          if (raw) {
            try {
              parsed = JSON.parse(raw);
            } catch {
              parsed = raw;
            }
          }
          resolve({ status: res.statusCode, body: parsed, raw });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms (${method} ${pathName})`));
    });
    req.on('error', reject);

    if (payload !== null) {
      req.write(payload);
    }
    req.end();
  });
}

/**
 * Starts an ephemeral in-memory Express server wired with real tenantResolver,
 * verifyAuth, and route handlers so the audit script can also verify isolation
 * standalone without requiring an external MongoDB daemon.
 *
 * @param {object} config
 * @returns {Promise<{ baseUrl: string, close: () => Promise<void> }>}
 */
async function startStandaloneAuditServer({ email, password }) {
  const mongoose = require('mongoose');
  const { createApp } = require('../app');
  const { createTenantResolver } = require('../middleware/tenantResolver');
  const { createTenantDbMiddleware } = require('../middleware/tenantDb');
  const User = require('../models/User');
  const { hashPassword } = require('../utils/password');

  const tenantAId = new mongoose.Types.ObjectId('65f000000000000000000001');
  const tenantBId = new mongoose.Types.ObjectId('65f000000000000000000002');
  const passwordHash = await hashPassword(password);

  const tenants = {
    'company-a': {
      _id: tenantAId,
      name: 'Company A',
      subdomain: 'company-a',
      dbName: 'tenant_company_a',
      status: 'active',
    },
    'company-b': {
      _id: tenantBId,
      name: 'Company B',
      subdomain: 'company-b',
      dbName: 'tenant_company_b',
      status: 'active',
    },
  };

  const origFindOne = User.findOne;
  User.findOne = async (query) => {
    if (
      String(query?.tenantId) === String(tenantAId) &&
      query?.email === String(email).trim().toLowerCase()
    ) {
      return {
        _id: new mongoose.Types.ObjectId('65f0000000000000000000a1'),
        email: String(email).trim().toLowerCase(),
        passwordHash,
        tenantId: tenantAId,
        roleIds: [],
      };
    }
    return null;
  };

  const auditApp = createApp({
    tenantMiddleware: createTenantResolver({
      findTenant: async (sub) => tenants[sub] || null,
    }),
    tenantDbMiddleware: createTenantDbMiddleware({
      getConnection: async (tenant) => ({ name: tenant.dbName, readyState: 1 }),
    }),
  });

  const server = http.createServer(auditApp);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: async () => {
      User.findOne = origFindOne;
      if (typeof server.closeAllConnections === 'function') {
        server.closeAllConnections();
      }
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

/**
 * Runs the cross-tenant security audit: logs into Tenant A, verifies Tenant A access,
 * attacks Tenant B endpoints using Tenant A's JWT, and reports PASS or FAIL.
 *
 * @param {object} [options]
 * @param {string} [options.baseUrl]
 * @param {string} [options.tenantAHost]
 * @param {string} [options.tenantBHost]
 * @param {string} [options.email]
 * @param {string} [options.password]
 * @param {boolean} [options.standalone=false]
 * @param {boolean} [options.silent=false]
 * @returns {Promise<{ passed: boolean, verdict: 'PASS'|'FAIL', checks: Array<object> }>}
 */
async function runSecurityAudit(options = {}) {
  const email = options.email || process.env.AUDIT_TENANT_A_EMAIL || 'admin@company-a.com';
  const password =
    options.password ||
    process.env.AUDIT_TENANT_A_PASSWORD ||
    process.env.SEED_DEFAULT_PASSWORD ||
    'Password@123';
  const tenantAHost =
    options.tenantAHost || process.env.AUDIT_TENANT_A_HOST || 'company-a.localhost';
  const tenantBHost =
    options.tenantBHost || process.env.AUDIT_TENANT_B_HOST || 'company-b.localhost';
  const standalone = Boolean(options.standalone);
  const silent = Boolean(options.silent);

  const log = (...args) => {
    if (!silent) {
      console.log(...args);
    }
  };

  let standaloneHandle = null;
  const baseUrl = standalone
    ? (standaloneHandle = await startStandaloneAuditServer({ email, password })).baseUrl
    : options.baseUrl || process.env.AUDIT_BASE_URL || `http://127.0.0.1:${process.env.PORT || 5000}`;

  const checks = [];

  try {
    log('=== TenantOS Cross-Tenant Security Audit ===');
    log(`Target Server : ${baseUrl}${standalone ? ' (standalone)' : ''}`);
    log(`Tenant A Host : ${tenantAHost}`);
    log(`Tenant B Host : ${tenantBHost}`);

    // 1. Log in to Tenant A
    const loginRes = await requestJson({
      baseUrl,
      pathName: '/api/auth/login',
      method: 'POST',
      hostHeader: tenantAHost,
      body: { email, password },
    });

    const token = loginRes.body?.token;
    const tenantAId = loginRes.body?.user?.tenantId;
    const loginPassed = loginRes.status === 200 && Boolean(token) && Boolean(tenantAId);

    checks.push({
      name: 'Login to Tenant A',
      expected: 200,
      actual: loginRes.status,
      passed: loginPassed,
    });

    if (!loginPassed) {
      log(`[FAIL] Login to Tenant A (${tenantAHost}) -> HTTP ${loginRes.status}`);
      log('Result: FAIL');
      return { passed: false, verdict: 'FAIL', checks };
    }
    log(`[OK]   Login to Tenant A -> HTTP ${loginRes.status} (tenantId=${tenantAId})`);

    const authHeaders = { Authorization: `Bearer ${token}` };

    // 2. Positive control: Tenant A token works on Tenant A
    const ownMeRes = await requestJson({
      baseUrl,
      pathName: '/api/me',
      method: 'GET',
      hostHeader: tenantAHost,
      headers: authHeaders,
    });
    const ownMePassed = ownMeRes.status === 200;
    checks.push({
      name: 'Tenant A token accepted on Tenant A GET /api/me',
      expected: 200,
      actual: ownMeRes.status,
      passed: ownMePassed,
    });
    log(
      `[${ownMePassed ? 'OK' : 'FAIL'}]   Tenant A JWT on ${tenantAHost} GET /api/me -> HTTP ${ownMeRes.status}`
    );

    // 3. Attack probes: Tenant A JWT against Tenant B endpoints (must return 403)
    const crossTenantProbes = [
      {
        name: 'Tenant A token blocked on Tenant B GET /api/me',
        method: 'GET',
        pathName: '/api/me',
      },
      {
        name: 'Tenant A token + tampered tenantId blocked on Tenant B PUT /api/tenant/branding',
        method: 'PUT',
        pathName: '/api/tenant/branding',
        body: { primaryColor: '#111111', tenantId: tenantAId },
      },
      {
        name: 'Tenant A token blocked on Tenant B PUT /api/flags/audit-probe',
        method: 'PUT',
        pathName: '/api/flags/audit-probe',
        body: { enabled: true },
      },
      {
        name: 'Tenant A token blocked on Tenant B GET /api/me/permissions',
        method: 'GET',
        pathName: '/api/me/permissions',
      },
    ];

    for (const probe of crossTenantProbes) {
      const res = await requestJson({
        baseUrl,
        pathName: probe.pathName,
        method: probe.method,
        hostHeader: tenantBHost,
        headers: authHeaders,
        body: probe.body,
      });

      const ok = res.status === 403;
      checks.push({
        name: probe.name,
        expected: 403,
        actual: res.status,
        passed: ok,
      });
      log(`[${ok ? 'OK' : 'FAIL'}]   ${probe.name} -> HTTP ${res.status} (expected 403)`);
    }

    const passed = checks.every((c) => c.passed);
    const verdict = passed ? 'PASS' : 'FAIL';
    log(`Result: ${verdict}`);

    return { passed, verdict, checks };
  } catch (error) {
    checks.push({
      name: 'Audit connectivity',
      expected: 'connected',
      actual: error.message,
      passed: false,
    });
    log(`[FAIL] Security audit aborted: ${error.message}`);
    log('Result: FAIL');
    return { passed: false, verdict: 'FAIL', checks, error: error.message };
  } finally {
    if (standaloneHandle) {
      await standaloneHandle.close();
    }
  }
}

/**
 * Parses simple CLI flags (--url=..., --tenant-a=..., --tenant-b=..., --email=..., --password=..., --standalone).
 *
 * @param {string[]} argv
 * @returns {object}
 */
function parseCliArgs(argv) {
  const opts = {};
  for (const arg of argv) {
    if (arg === '--standalone' || arg === '--in-memory') {
      opts.standalone = true;
    } else if (arg.startsWith('--url=')) {
      opts.baseUrl = arg.slice('--url='.length);
    } else if (arg.startsWith('--tenant-a=')) {
      opts.tenantAHost = arg.slice('--tenant-a='.length);
    } else if (arg.startsWith('--tenant-b=')) {
      opts.tenantBHost = arg.slice('--tenant-b='.length);
    } else if (arg.startsWith('--email=')) {
      opts.email = arg.slice('--email='.length);
    } else if (arg.startsWith('--password=')) {
      opts.password = arg.slice('--password='.length);
    }
  }
  return opts;
}

if (require.main === module) {
  const cliOptions = parseCliArgs(process.argv.slice(2));
  runSecurityAudit(cliOptions)
    .then((result) => {
      process.exit(result.passed ? 0 : 1);
    })
    .catch((err) => {
      console.error('[FAIL] Unexpected audit error:', err);
      console.log('Result: FAIL');
      process.exit(1);
    });
}

module.exports = {
  runSecurityAudit,
  requestJson,
  parseCliArgs,
  startStandaloneAuditServer,
};

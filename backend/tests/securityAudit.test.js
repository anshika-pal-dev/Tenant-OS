const http = require('http');
const express = require('express');
require('../app');
const { runSecurityAudit, parseCliArgs } = require('../scripts/securityAudit');

describe('securityAudit script', () => {
  test('parseCliArgs parses CLI flags cleanly', () => {
    const opts = parseCliArgs([
      '--standalone',
      '--url=http://127.0.0.1:5050',
      '--tenant-a=acme.localhost',
      '--tenant-b=beta.localhost',
      '--email=user@acme.com',
      '--password=secret',
    ]);

    expect(opts).toEqual({
      standalone: true,
      baseUrl: 'http://127.0.0.1:5050',
      tenantAHost: 'acme.localhost',
      tenantBHost: 'beta.localhost',
      email: 'user@acme.com',
      password: 'secret',
    });
  });

  test('runSecurityAudit returns PASS in standalone mode against real middleware stack', async () => {
    const result = await runSecurityAudit({ standalone: true, silent: true });

    expect(result.passed).toBe(true);
    expect(result.verdict).toBe('PASS');
    expect(result.checks).toHaveLength(6);
    expect(result.checks.every((c) => c.passed)).toBe(true);
  }, 15000);

  test('runSecurityAudit returns FAIL when Tenant B leaks data (returns 200 instead of 403)', async () => {
    const leakyApp = express();
    leakyApp.use(express.json());
    leakyApp.post('/api/auth/login', (req, res) => {
      res.status(200).json({
        token: 'fake-token',
        user: { id: 'u1', tenantId: 'tenant-a-id' },
      });
    });
    leakyApp.use('/api', (req, res) => {
      // Bug: fails to block Tenant A token on Tenant B!
      res.status(200).json({ leaked: true });
    });

    const server = http.createServer(leakyApp);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    try {
      const result = await runSecurityAudit({
        baseUrl: `http://127.0.0.1:${port}`,
        silent: true,
      });

      expect(result.passed).toBe(false);
      expect(result.verdict).toBe('FAIL');
      const blockedChecks = result.checks.filter((c) => c.expected === 403);
      expect(blockedChecks).toHaveLength(4);
      expect(blockedChecks.every((c) => c.passed === false && c.actual === 200)).toBe(true);
    } finally {
      if (typeof server.closeAllConnections === 'function') {
        server.closeAllConnections();
      }
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('runSecurityAudit returns FAIL when Tenant A login fails', async () => {
    const rejectApp = express();
    rejectApp.post('/api/auth/login', (req, res) => {
      res.status(401).json({ message: 'Invalid credentials' });
    });

    const server = http.createServer(rejectApp);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    try {
      const result = await runSecurityAudit({
        baseUrl: `http://127.0.0.1:${port}`,
        silent: true,
      });

      expect(result.passed).toBe(false);
      expect(result.verdict).toBe('FAIL');
      expect(result.checks[0]).toMatchObject({
        name: 'Login to Tenant A',
        expected: 200,
        actual: 401,
        passed: false,
      });
    } finally {
      if (typeof server.closeAllConnections === 'function') {
        server.closeAllConnections();
      }
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const request = require('supertest');
const verifyAuth = require('../middleware/auth');
const { createApp } = require('../app');
const { createTenantResolver } = require('../middleware/tenantResolver');
const { createTenantDbMiddleware } = require('../middleware/tenantDb');

const TENANT_A_ID = new mongoose.Types.ObjectId('65f000000000000000000001');
const TENANT_B_ID = new mongoose.Types.ObjectId('65f000000000000000000002');
const JWT_SECRET = 'test-jwt-secret-day12';

const TENANTS = {
  'company-a': {
    _id: TENANT_A_ID,
    name: 'Company A',
    subdomain: 'company-a',
    dbName: 'tenant_company_a',
    status: 'active',
  },
  'company-b': {
    _id: TENANT_B_ID,
    name: 'Company B',
    subdomain: 'company-b',
    dbName: 'tenant_company_b',
    status: 'active',
  },
};

function signToken(payload, options = { expiresIn: '1h' }) {
  return jwt.sign(payload, JWT_SECRET, options);
}

describe('verifyAuth cross-tenant protection', () => {
  const originalSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    process.env.JWT_SECRET = JWT_SECRET;
  });

  afterEach(() => {
    if (originalSecret !== undefined) {
      process.env.JWT_SECRET = originalSecret;
    } else {
      delete process.env.JWT_SECRET;
    }
  });

  function buildAuthTestApp(tenant) {
    const testApp = express();
    testApp.use(express.json());
    testApp.use((req, res, next) => {
      if (tenant) {
        req.tenant = tenant;
      }
      next();
    });
    testApp.post('/protected', verifyAuth, (req, res) => {
      res.status(200).json({ user: req.user });
    });
    return testApp;
  }

  test('allows request when token.tenantId matches req.tenant._id (ObjectId)', async () => {
    const testApp = buildAuthTestApp(TENANTS['company-a']);
    const token = signToken({
      userId: 'user-a-1',
      tenantId: String(TENANT_A_ID),
      subdomain: 'company-a',
    });

    const res = await request(testApp)
      .post('/protected')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      userId: 'user-a-1',
      tenantId: String(TENANT_A_ID),
      subdomain: 'company-a',
    });
  });

  test('rejects with 403 when Tenant A token is used against Tenant B', async () => {
    const testApp = buildAuthTestApp(TENANTS['company-b']);
    const tenantAToken = signToken({
      userId: 'user-a-1',
      tenantId: String(TENANT_A_ID),
      subdomain: 'company-a',
    });

    const res = await request(testApp)
      .post('/protected')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({ tenantId: String(TENANT_A_ID) }); // tampered body tenantId must not bypass check

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({
      error: 'Forbidden',
      code: 'TENANT_MISMATCH',
    });
  });

  test('rejects with 403 when token is missing tenantId claim on tenant-scoped request', async () => {
    const testApp = buildAuthTestApp(TENANTS['company-a']);
    const tokenWithoutTenant = signToken({ userId: 'user-1' });

    const res = await request(testApp)
      .post('/protected')
      .set('Authorization', `Bearer ${tokenWithoutTenant}`)
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('TENANT_MISMATCH');
  });

  test('rejects with 401 when Authorization header is missing, invalid, or expired', async () => {
    const testApp = buildAuthTestApp(TENANTS['company-a']);

    const missingRes = await request(testApp).post('/protected').send({});
    expect(missingRes.status).toBe(401);

    const badRes = await request(testApp)
      .post('/protected')
      .set('Authorization', 'Bearer not-a-jwt')
      .send({});
    expect(badRes.status).toBe(401);

    const expiredToken = signToken(
      { userId: 'user-a-1', tenantId: String(TENANT_A_ID) },
      { expiresIn: -10 }
    );
    const expiredRes = await request(testApp)
      .post('/protected')
      .set('Authorization', `Bearer ${expiredToken}`)
      .send({});
    expect(expiredRes.status).toBe(401);
  });

  test('blocks Tenant A JWT on Tenant B routes in createApp (/api/me, /api/tenant/branding, /api/flags)', async () => {
    const wiredApp = createApp({
      tenantMiddleware: createTenantResolver({
        findTenant: async (sub) => TENANTS[sub] || null,
      }),
      tenantDbMiddleware: createTenantDbMiddleware({
        getConnection: async (tenant) => ({ name: tenant.dbName, readyState: 1 }),
      }),
    });

    const tenantAToken = signToken({
      userId: 'user-a-1',
      tenantId: String(TENANT_A_ID),
      subdomain: 'company-a',
    });

    // Valid on Tenant A
    const okRes = await request(wiredApp)
      .get('/api/me')
      .set('Host', 'company-a.localhost')
      .set('Authorization', `Bearer ${tenantAToken}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.user.tenantId).toBe(String(TENANT_A_ID));

    // Blocked (403) on Tenant B across protected routes
    const blockedMe = await request(wiredApp)
      .get('/api/me')
      .set('Host', 'company-b.localhost')
      .set('Authorization', `Bearer ${tenantAToken}`);
    expect(blockedMe.status).toBe(403);
    expect(blockedMe.body.code).toBe('TENANT_MISMATCH');

    const blockedBranding = await request(wiredApp)
      .put('/api/tenant/branding')
      .set('Host', 'company-b.localhost')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({ primaryColor: '#111111', tenantId: String(TENANT_A_ID) });
    expect(blockedBranding.status).toBe(403);
    expect(blockedBranding.body.code).toBe('TENANT_MISMATCH');

    const blockedFlag = await request(wiredApp)
      .put('/api/flags/beta-ui')
      .set('Host', 'company-b.localhost')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({ enabled: true });
    expect(blockedFlag.status).toBe(403);
    expect(blockedFlag.body.code).toBe('TENANT_MISMATCH');
  });
});

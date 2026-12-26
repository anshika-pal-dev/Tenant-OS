const EventEmitter = require('events');
const express = require('express');
const mongoose = require('mongoose');
const request = require('supertest');
const tenantResolver = require('../middleware/tenantResolver');
const { createTenantResolver } = tenantResolver;
const { closeAllTenantConnections } = require('../config/tenantConnections');
const { clearTenantCache } = require('../services/tenantService');
const app = require('../app');

const MOCK_TENANTS = {
  'company-a': {
    _id: '65f000000000000000000001',
    name: 'Company A',
    subdomain: 'company-a',
    dbName: 'tenant_company_a',
    status: 'active',
  },
  'company-b': {
    _id: '65f000000000000000000002',
    name: 'Company B',
    subdomain: 'company-b',
    dbName: 'tenant_company_b',
    status: 'active',
  },
  'inactive-co': {
    _id: '65f000000000000000000003',
    name: 'Inactive Co',
    subdomain: 'inactive-co',
    dbName: 'tenant_inactive_co',
    status: 'inactive',
  },
  'suspended-co': {
    _id: '65f000000000000000000004',
    name: 'Suspended Co',
    subdomain: 'suspended-co',
    dbName: 'tenant_suspended_co',
    status: 'suspended',
  },
};

function buildTestApp(middleware) {
  const testApp = express();
  testApp.use(middleware);
  testApp.get('/tenant-check', (req, res) => {
    res.status(200).json({
      subdomain: req.tenantSubdomain,
      tenant: {
        id: req.tenant._id,
        name: req.tenant.name,
        subdomain: req.tenant.subdomain,
        dbName: req.tenant.dbName,
        status: req.tenant.status,
      },
    });
  });

  // eslint-disable-next-line no-unused-vars
  testApp.use((err, req, res, next) => {
    res.status(500).json({ error: 'Internal server error', message: err.message });
  });

  return testApp;
}

describe('tenantResolver middleware (supertest)', () => {
  const originalFindOne = mongoose.models.Tenant;

  afterEach(async () => {
    jest.restoreAllMocks();
    clearTenantCache();
    await closeAllTenantConnections();
    if (originalFindOne) {
      mongoose.models.Tenant = originalFindOne;
    } else {
      delete mongoose.models.Tenant;
    }
  });

  test('resolves company-a when Host header is company-a.localhost', async () => {
    const testApp = buildTestApp(
      createTenantResolver({
        findTenant: async (subdomain) => MOCK_TENANTS[subdomain] || null,
      })
    );

    const res = await request(testApp)
      .get('/tenant-check')
      .set('Host', 'company-a.localhost');

    expect(res.status).toBe(200);
    expect(res.body.subdomain).toBe('company-a');
    expect(res.body.tenant).toEqual({
      id: '65f000000000000000000001',
      name: 'Company A',
      subdomain: 'company-a',
      dbName: 'tenant_company_a',
      status: 'active',
    });
  });

  test('resolves company-b when Host header is company-b.localhost', async () => {
    const testApp = buildTestApp(
      createTenantResolver({
        findTenant: async (subdomain) => MOCK_TENANTS[subdomain] || null,
      })
    );

    const res = await request(testApp)
      .get('/tenant-check')
      .set('Host', 'company-b.localhost');

    expect(res.status).toBe(200);
    expect(res.body.subdomain).toBe('company-b');
    expect(res.body.tenant).toEqual({
      id: '65f000000000000000000002',
      name: 'Company B',
      subdomain: 'company-b',
      dbName: 'tenant_company_b',
      status: 'active',
    });
  });

  test('resolves tenants with ports and lvh.me hosts', async () => {
    const testApp = buildTestApp(
      createTenantResolver({
        findTenant: async (subdomain) => MOCK_TENANTS[subdomain] || null,
      })
    );

    const resA = await request(testApp)
      .get('/tenant-check')
      .set('Host', 'company-a.localhost:5000');
    const resB = await request(testApp)
      .get('/tenant-check')
      .set('Host', 'company-b.lvh.me:5173');

    expect(resA.status).toBe(200);
    expect(resA.body.tenant.subdomain).toBe('company-a');
    expect(resB.status).toBe(200);
    expect(resB.body.tenant.subdomain).toBe('company-b');
  });

  test('returns JSON 404 for unknown subdomain', async () => {
    const testApp = buildTestApp(
      createTenantResolver({
        findTenant: async (subdomain) => MOCK_TENANTS[subdomain] || null,
      })
    );

    const res = await request(testApp)
      .get('/tenant-check')
      .set('Host', 'unknown-co.localhost');

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      error: 'Tenant not found',
      code: 'TENANT_NOT_FOUND',
      subdomain: 'unknown-co',
    });
  });

  test('returns JSON 404 for bare localhost or www.localhost', async () => {
    const testApp = buildTestApp(
      createTenantResolver({
        findTenant: async (subdomain) => MOCK_TENANTS[subdomain] || null,
      })
    );

    const resRoot = await request(testApp)
      .get('/tenant-check')
      .set('Host', 'localhost:5000');
    const resWww = await request(testApp)
      .get('/tenant-check')
      .set('Host', 'www.localhost');

    expect(resRoot.status).toBe(404);
    expect(resRoot.body.code).toBe('TENANT_SUBDOMAIN_MISSING');
    expect(resWww.status).toBe(404);
    expect(resWww.body.code).toBe('TENANT_SUBDOMAIN_MISSING');
  });

  test('returns JSON 403 for inactive or suspended tenants', async () => {
    const testApp = buildTestApp(
      createTenantResolver({
        findTenant: async (subdomain) => MOCK_TENANTS[subdomain] || null,
      })
    );

    const resInactive = await request(testApp)
      .get('/tenant-check')
      .set('Host', 'inactive-co.localhost');
    const resSuspended = await request(testApp)
      .get('/tenant-check')
      .set('Host', 'suspended-co.localhost');

    expect(resInactive.status).toBe(403);
    expect(resInactive.body).toMatchObject({
      error: 'Tenant inactive',
      code: 'TENANT_INACTIVE',
      status: 'inactive',
    });

    expect(resSuspended.status).toBe(403);
    expect(resSuspended.body).toMatchObject({
      error: 'Tenant inactive',
      code: 'TENANT_INACTIVE',
      status: 'suspended',
    });
  });

  test('returns JSON 400 when Host header is missing or empty', async () => {
    const testApp = express();
    testApp.use((req, res, next) => {
      delete req.headers.host;
      Object.defineProperty(req, 'hostname', { value: '', configurable: true });
      next();
    });
    testApp.use(
      createTenantResolver({
        findTenant: async (subdomain) => MOCK_TENANTS[subdomain] || null,
      })
    );
    testApp.get('/tenant-check', (req, res) => res.status(200).json({ ok: true }));

    const res = await request(testApp).get('/tenant-check');

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      error: 'Missing Host header',
      code: 'MISSING_HOST_HEADER',
    });
  });

  test('forwards unexpected lookup errors to Express error middleware', async () => {
    const testApp = buildTestApp(
      createTenantResolver({
        findTenant: async () => {
          throw new Error('Master DB unavailable');
        },
      })
    );

    const res = await request(testApp)
      .get('/tenant-check')
      .set('Host', 'company-a.localhost');

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({
      error: 'Internal server error',
      message: 'Master DB unavailable',
    });
  });

  test('works with main Express app and mongoose.models.Tenant for company-a and company-b', async () => {
    mongoose.models.Tenant = {
      findOne: jest.fn(async ({ subdomain }) => MOCK_TENANTS[subdomain] || null),
    };
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(mongoose, 'createConnection').mockImplementation((uri, opts) => {
      const conn = new EventEmitter();
      conn.name = opts?.dbName || uri;
      conn.readyState = 1;
      conn.close = jest.fn(async () => {
        conn.readyState = 0;
      });
      conn.asPromise = jest.fn(async () => conn);
      return conn;
    });

    const pingRes = await request(app).get('/ping').set('Host', 'localhost');
    expect(pingRes.status).toBe(200);
    expect(pingRes.body.message).toBe('pong');

    const resA = await request(app).get('/api/me').set('Host', 'company-a.localhost');
    expect(resA.status).toBe(401);

    const resB = await request(app).get('/api/me').set('Host', 'company-b.localhost');
    expect(resB.status).toBe(401);

    const resUnknown = await request(app).get('/api/me').set('Host', 'missing.localhost');
    expect(resUnknown.status).toBe(404);

    expect(mongoose.models.Tenant.findOne).toHaveBeenCalledWith({ subdomain: 'company-a' });
    expect(mongoose.models.Tenant.findOne).toHaveBeenCalledWith({ subdomain: 'company-b' });
    expect(mongoose.models.Tenant.findOne).toHaveBeenCalledWith({ subdomain: 'missing' });
    expect(mongoose.createConnection).toHaveBeenCalledTimes(2);
  });
});

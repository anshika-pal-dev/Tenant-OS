const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const { clearTenantCache } = require('../services/tenantService');

const MOCK_TENANTS = {
  'company-a': {
    _id: '65f000000000000000000001',
    name: 'Company A',
    subdomain: 'company-a',
    dbName: 'tenant_company_a',
    connectionString: 'mongodb://secret-user:secret-pass@cluster.local/tenant_company_a',
    status: 'active',
  },
  'company-b': {
    _id: '65f000000000000000000002',
    name: 'Company B',
    subdomain: 'company-b',
    dbName: 'tenant_company_b',
    connectionString: 'mongodb://secret-user:secret-pass@cluster.local/tenant_company_b',
    status: 'active',
  },
  'inactive-co': {
    _id: '65f000000000000000000003',
    name: 'Inactive Co',
    subdomain: 'inactive-co',
    dbName: 'tenant_inactive_co',
    connectionString: 'mongodb://secret-user:secret-pass@cluster.local/tenant_inactive_co',
    status: 'inactive',
  },
};

describe('GET /api/tenant/public', () => {
  const originalTenantModel = mongoose.models.Tenant;

  beforeEach(() => {
    clearTenantCache();
    mongoose.models.Tenant = {
      findOne: jest.fn(async ({ subdomain }) => MOCK_TENANTS[subdomain] || null),
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
    clearTenantCache();
    if (originalTenantModel) {
      mongoose.models.Tenant = originalTenantModel;
    } else {
      delete mongoose.models.Tenant;
    }
  });

  test('returns only name and subdomain for company-a without opening a tenant DB connection', async () => {
    const createConnSpy = jest.spyOn(mongoose, 'createConnection');

    const res = await request(app)
      .get('/api/tenant/public')
      .set('Host', 'company-a.localhost');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      name: 'Company A',
      subdomain: 'company-a',
    });
    expect(Object.keys(res.body).sort()).toEqual(['name', 'subdomain']);
    expect(res.body.connectionString).toBeUndefined();
    expect(res.body.dbName).toBeUndefined();
    expect(res.body._id).toBeUndefined();
    expect(createConnSpy).not.toHaveBeenCalled();
  });

  test('returns only name and subdomain for company-b and uses tenant cache on repeat calls', async () => {
    const first = await request(app)
      .get('/api/tenant/public')
      .set('Host', 'company-b.lvh.me:5173');
    const second = await request(app)
      .get('/api/tenant/public')
      .set('Host', 'company-b.lvh.me:5173');

    expect(first.status).toBe(200);
    expect(first.body).toEqual({
      name: 'Company B',
      subdomain: 'company-b',
    });
    expect(second.status).toBe(200);
    expect(second.body).toEqual({
      name: 'Company B',
      subdomain: 'company-b',
    });
    expect(mongoose.models.Tenant.findOne).toHaveBeenCalledTimes(1);
  });

  test('returns 404 for unknown subdomain and bare localhost', async () => {
    const resUnknown = await request(app)
      .get('/api/tenant/public')
      .set('Host', 'unknown.localhost');
    const resRoot = await request(app)
      .get('/api/tenant/public')
      .set('Host', 'localhost:5000');

    expect(resUnknown.status).toBe(404);
    expect(resUnknown.body.code).toBe('TENANT_NOT_FOUND');
    expect(resRoot.status).toBe(404);
    expect(resRoot.body.code).toBe('TENANT_SUBDOMAIN_MISSING');
  });

  test('returns 403 for inactive tenant', async () => {
    const res = await request(app)
      .get('/api/tenant/public')
      .set('Host', 'inactive-co.localhost');

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({
      error: 'Tenant inactive',
      code: 'TENANT_INACTIVE',
      status: 'inactive',
    });
  });
});

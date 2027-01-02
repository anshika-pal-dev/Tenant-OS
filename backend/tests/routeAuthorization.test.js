const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const request = require('supertest');
const { createApp } = require('../app');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';
const TENANT_A_ID = '65f000000000000000000001';
const TENANT_B_ID = '65f000000000000000000002';

function makeWiredApp({ roleDocs, userDocs }) {
  const flagStore = new Map();
  let currentTenantBranding = {
    primaryColor: '#2563eb',
    secondaryColor: '#0f172a',
    logoUrl: '',
    appName: 'Company A',
  };

  const tenantDoc = {
    _id: TENANT_A_ID,
    name: 'Company A',
    subdomain: 'company-a',
    status: 'active',
    branding: currentTenantBranding,
    save: jest.fn(async function save() {
      currentTenantBranding = this.branding;
      return this;
    }),
  };

  const mockDb = {
    models: {
      Role: {
        find: jest.fn((query) => {
          const ids = (query?._id?.$in || []).map(String);
          return {
            lean: jest.fn(async () =>
              roleDocs.filter((role) => ids.includes(String(role._id)))
            ),
          };
        }),
      },
      User: {
        findOne: jest.fn((query) => ({
          lean: jest.fn(async () =>
            userDocs.find(
              (user) =>
                String(user._id) === String(query?._id) &&
                (!query?.tenantId || String(user.tenantId) === String(query.tenantId))
            ) || null
          ),
        })),
      },
      FeatureFlag: {
        find: () => ({
          sort: () => ({
            lean: async () => Array.from(flagStore.values()),
          }),
        }),
        findOneAndUpdate: async (filter, update) => {
          const next = {
            ...(flagStore.get(filter.key) || { key: filter.key, enabled: false }),
            ...(update.$setOnInsert || {}),
            ...(update.$set || {}),
            key: filter.key,
          };
          flagStore.set(filter.key, next);
          return next;
        },
      },
    },
  };

  return createApp({
    tenantMiddleware: (req, _res, next) => {
      req.tenant = tenantDoc;
      next();
    },
    tenantDbMiddleware: (req, _res, next) => {
      req.db = mockDb;
      next();
    },
  });
}

describe('Day 19 route authorization guards (/api/tenant/branding & /api/flags)', () => {
  const roleDocs = [
    { _id: 'role-admin', name: 'Admin', permissions: ['*'] },
    { _id: 'role-manager', name: 'Manager', permissions: ['settings:read', 'settings:update'] },
    { _id: 'role-viewer', name: 'Viewer', permissions: ['users:read', 'roles:read', 'projects:read', 'settings:read'] },
  ];

  const userDocs = [
    { _id: 'u-admin', tenantId: TENANT_A_ID, roleIds: ['role-admin'] },
    { _id: 'u-manager', tenantId: TENANT_A_ID, roleIds: ['role-manager'] },
    { _id: 'u-viewer', tenantId: TENANT_A_ID, roleIds: ['role-viewer'] },
    { _id: 'u-empty', tenantId: TENANT_A_ID, roleIds: [] },
  ];

  const signFor = (userId, tenantId = TENANT_A_ID) =>
    jwt.sign({ userId, tenantId, subdomain: 'company-a' }, JWT_SECRET, { expiresIn: '1h' });

  test('keeps GET /api/tenant/branding and GET /api/flags accessible for tenant reads', async () => {
    const app = makeWiredApp({ roleDocs, userDocs });

    const brandingRes = await request(app).get('/api/tenant/branding');
    expect(brandingRes.status).toBe(200);
    expect(brandingRes.body.subdomain).toBe('company-a');

    const flagsRes = await request(app).get('/api/flags');
    expect(flagsRes.status).toBe(200);
    expect(Array.isArray(flagsRes.body.flags)).toBe(true);
  });

  test('allows Admin and Manager to PUT /api/tenant/branding and PUT /api/flags/:key', async () => {
    const app = makeWiredApp({ roleDocs, userDocs });
    const adminToken = signFor('u-admin');
    const managerToken = signFor('u-manager');

    const brandingRes = await request(app)
      .put('/api/tenant/branding')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ primaryColor: '#7c3aed', appName: 'Company A Updated' });
    expect(brandingRes.status).toBe(200);
    expect(brandingRes.body.branding.primaryColor).toBe('#7c3aed');

    const flagRes = await request(app)
      .put('/api/flags/rbac_ui')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ enabled: true, description: 'Enable RBAC screens' });
    expect(flagRes.status).toBe(200);
    expect(flagRes.body.flag).toMatchObject({ key: 'rbac_ui', enabled: true });
  });

  test('denies Viewer and roleless users with 403 INSUFFICIENT_PERMISSIONS on branding update and flag toggles', async () => {
    const app = makeWiredApp({ roleDocs, userDocs });
    const viewerToken = signFor('u-viewer');
    const emptyToken = signFor('u-empty');

    const viewerBranding = await request(app)
      .put('/api/tenant/branding')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ primaryColor: '#000000' });
    expect(viewerBranding.status).toBe(403);
    expect(viewerBranding.body).toEqual({
      error: 'Forbidden',
      code: 'INSUFFICIENT_PERMISSIONS',
      required: 'settings:update',
      message: 'You do not have permission to perform settings:update',
    });

    const viewerFlag = await request(app)
      .put('/api/flags/billing_v2')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ enabled: true });
    expect(viewerFlag.status).toBe(403);
    expect(viewerFlag.body.code).toBe('INSUFFICIENT_PERMISSIONS');
    expect(viewerFlag.body.required).toBe('settings:update');

    const emptyBranding = await request(app)
      .put('/api/tenant/branding')
      .set('Authorization', `Bearer ${emptyToken}`)
      .send({ primaryColor: '#000000' });
    expect(emptyBranding.status).toBe(403);
    expect(emptyBranding.body.code).toBe('INSUFFICIENT_PERMISSIONS');
  });

  test('rejects unauthenticated requests with 401 and cross-tenant tokens with 403 TENANT_MISMATCH before authorize', async () => {
    const app = makeWiredApp({ roleDocs, userDocs });
    const otherTenantToken = signFor('u-admin', TENANT_B_ID);

    const unauthBranding = await request(app)
      .put('/api/tenant/branding')
      .send({ primaryColor: '#111111' });
    expect(unauthBranding.status).toBe(401);

    const crossBranding = await request(app)
      .put('/api/tenant/branding')
      .set('Authorization', `Bearer ${otherTenantToken}`)
      .send({ primaryColor: '#111111' });
    expect(crossBranding.status).toBe(403);
    expect(crossBranding.body.code).toBe('TENANT_MISMATCH');

    const crossFlag = await request(app)
      .put('/api/flags/audit_export')
      .set('Authorization', `Bearer ${otherTenantToken}`)
      .send({ enabled: true });
    expect(crossFlag.status).toBe(403);
    expect(crossFlag.body.code).toBe('TENANT_MISMATCH');
  });
});

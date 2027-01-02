const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../app');
const verifyAuth = require('../middleware/auth');
const authorize = require('../middleware/authorize');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';
const TENANT_A_ID = '65f000000000000000000001';
const TENANT_B_ID = '65f000000000000000000002';

/**
 * Default system role definitions from docs/rbac-design.md Section 4.
 */
const SYSTEM_ROLES = [
  {
    _id: 'role-admin',
    name: 'Admin',
    isSystem: true,
    permissions: ['*'],
  },
  {
    _id: 'role-manager',
    name: 'Manager',
    isSystem: true,
    permissions: [
      'users:read',
      'users:create',
      'users:update',
      'roles:read',
      'projects:*',
      'settings:read',
      'settings:update',
      'billing:read',
    ],
  },
  {
    _id: 'role-viewer',
    name: 'Viewer',
    isSystem: true,
    permissions: ['users:read', 'roles:read', 'projects:read', 'settings:read'],
  },
  {
    _id: 'role-billing-specialist',
    name: 'Billing Specialist',
    isSystem: false,
    permissions: ['billing:manage'],
  },
];

const USERS = [
  { _id: 'u-admin', tenantId: TENANT_A_ID, roleIds: ['role-admin'] },
  { _id: 'u-manager', tenantId: TENANT_A_ID, roleIds: ['role-manager'] },
  { _id: 'u-viewer', tenantId: TENANT_A_ID, roleIds: ['role-viewer'] },
  { _id: 'u-viewer-billing', tenantId: TENANT_A_ID, roleIds: ['role-viewer', 'role-billing-specialist'] },
  { _id: 'u-norole', tenantId: TENANT_A_ID, roleIds: [] },
];

function createTenantContext() {
  const flagStore = new Map();
  const tenantDoc = {
    _id: TENANT_A_ID,
    name: 'Company A',
    subdomain: 'company-a',
    status: 'active',
    branding: {
      primaryColor: '#2563eb',
      secondaryColor: '#0f172a',
      logoUrl: '',
      appName: 'Company A',
    },
    save: jest.fn(async function save() {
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
              SYSTEM_ROLES.filter((role) => ids.includes(String(role._id)))
            ),
          };
        }),
      },
      User: {
        findOne: jest.fn((query) => ({
          lean: jest.fn(async () =>
            USERS.find(
              (u) =>
                String(u._id) === String(query?._id) &&
                (!query?.tenantId || String(u.tenantId) === String(query.tenantId))
            ) || null
          ),
        })),
      },
      FeatureFlag: {
        find: () => ({
          sort: () => ({
            lean: async () => Array.from(flagStore.values()),
          }),
          select: () => ({
            lean: async () => [],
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

  return { tenantDoc, mockDb };
}

function buildMatrixHarness() {
  const { tenantDoc, mockDb } = createTenantContext();

  const realApp = createApp({
    tenantMiddleware: (req, _res, next) => {
      req.tenant = tenantDoc;
      next();
    },
    tenantDbMiddleware: (req, _res, next) => {
      req.db = mockDb;
      next();
    },
  });

  // Mount full RBAC-protected endpoint matrix backed by real verifyAuth + authorize + services/rbac
  const matrixRouter = express.Router();
  matrixRouter.use((req, _res, next) => {
    req.tenant = tenantDoc;
    req.db = mockDb;
    next();
  });

  const ok = (status = 200) => (_req, res) => res.status(status).json({ ok: true });

  matrixRouter.get('/roles', verifyAuth, authorize('read', 'roles'), ok(200));
  matrixRouter.post('/roles', verifyAuth, authorize('create', 'roles'), ok(201));
  matrixRouter.put('/roles/:id', verifyAuth, authorize('update', 'roles'), ok(200));
  matrixRouter.delete('/roles/:id', verifyAuth, authorize('delete', 'roles'), ok(200));

  matrixRouter.get('/users', verifyAuth, authorize('read', 'users'), ok(200));
  matrixRouter.post('/users/invite', verifyAuth, authorize('create', 'users'), ok(201));
  matrixRouter.put('/users/:id/role', verifyAuth, authorize('update', 'users'), ok(200));

  matrixRouter.get('/projects', verifyAuth, authorize('read', 'projects'), ok(200));
  matrixRouter.post('/projects', verifyAuth, authorize('create', 'projects'), ok(201));
  matrixRouter.delete('/projects/:id', verifyAuth, authorize('delete', 'projects'), ok(200));

  matrixRouter.get('/billing/usage', verifyAuth, authorize('read', 'billing'), ok(200));
  matrixRouter.post('/billing/subscribe', verifyAuth, authorize('manage', 'billing'), ok(200));

  const wrapperApp = express();
  wrapperApp.use(express.json());
  wrapperApp.use('/api', matrixRouter);
  wrapperApp.use(realApp);

  return wrapperApp;
}

function tokenFor(userId, tenantId = TENANT_A_ID) {
  return jwt.sign({ userId, tenantId, subdomain: 'company-a' }, JWT_SECRET, { expiresIn: '1h' });
}

describe('RBAC permission matrix across Admin, Manager, and Viewer (Day 20)', () => {
  const app = buildMatrixHarness();
  const tokens = {
    Admin: tokenFor('u-admin'),
    Manager: tokenFor('u-manager'),
    Viewer: tokenFor('u-viewer'),
    NoRole: tokenFor('u-norole'),
  };

  /**
   * [method, path, body, requiredPermission, expectedStatusByRole]
   */
  const MATRIX = [
    ['get', '/api/roles', null, 'roles:read', { Admin: 200, Manager: 200, Viewer: 200, NoRole: 403 }],
    ['post', '/api/roles', { name: 'QA' }, 'roles:create', { Admin: 201, Manager: 403, Viewer: 403, NoRole: 403 }],
    ['put', '/api/roles/r1', { name: 'QA2' }, 'roles:update', { Admin: 200, Manager: 403, Viewer: 403, NoRole: 403 }],
    ['delete', '/api/roles/r1', null, 'roles:delete', { Admin: 200, Manager: 403, Viewer: 403, NoRole: 403 }],

    ['get', '/api/users', null, 'users:read', { Admin: 200, Manager: 200, Viewer: 200, NoRole: 403 }],
    ['post', '/api/users/invite', { email: 'new@company-a.com' }, 'users:create', { Admin: 201, Manager: 201, Viewer: 403, NoRole: 403 }],
    ['put', '/api/users/u2/role', { roleId: 'role-viewer' }, 'users:update', { Admin: 200, Manager: 200, Viewer: 403, NoRole: 403 }],

    ['get', '/api/projects', null, 'projects:read', { Admin: 200, Manager: 200, Viewer: 200, NoRole: 403 }],
    ['post', '/api/projects', { name: 'Alpha' }, 'projects:create', { Admin: 201, Manager: 201, Viewer: 403, NoRole: 403 }],
    ['delete', '/api/projects/p1', null, 'projects:delete', { Admin: 200, Manager: 200, Viewer: 403, NoRole: 403 }],

    ['put', '/api/tenant/branding', { primaryColor: '#1d4ed8' }, 'settings:update', { Admin: 200, Manager: 200, Viewer: 403, NoRole: 403 }],
    ['put', '/api/flags/rbac_ui', { enabled: true }, 'settings:update', { Admin: 200, Manager: 200, Viewer: 403, NoRole: 403 }],

    ['get', '/api/billing/usage', null, 'billing:read', { Admin: 200, Manager: 200, Viewer: 403, NoRole: 403 }],
    ['post', '/api/billing/subscribe', { plan: 'pro' }, 'billing:manage', { Admin: 200, Manager: 403, Viewer: 403, NoRole: 403 }],
  ];

  const expandedCases = [];
  for (const [method, path, body, required, expectedMap] of MATRIX) {
    for (const roleName of ['Admin', 'Manager', 'Viewer', 'NoRole']) {
      expandedCases.push([roleName, method, path, body, required, expectedMap[roleName]]);
    }
  }

  test.each(expandedCases)(
    '%s -> %s %s (requires %s) => HTTP %i',
    async (roleName, method, path, body, required, expectedStatus) => {
      let req = request(app)[method](path).set('Authorization', `Bearer ${tokens[roleName]}`);
      if (body) {
        req = req.send(body);
      }

      const res = await req;
      expect(res.status).toBe(expectedStatus);

      if (expectedStatus === 403) {
        expect(res.body).toEqual({
          error: 'Forbidden',
          code: 'INSUFFICIENT_PERMISSIONS',
          required,
          message: `You do not have permission to perform ${required}`,
        });
      }
    }
  );

  test('authenticated endpoints /api/me and /api/me/permissions return resolved role permissions for Admin, Manager, and Viewer', async () => {
    const roleExpectations = [
      {
        roleName: 'Admin',
        userId: 'u-admin',
        expectedIncludes: ['users:create', 'roles:delete', 'billing:manage', 'settings:update'],
        expectedCount: 25,
      },
      {
        roleName: 'Manager',
        userId: 'u-manager',
        expectedIncludes: ['users:create', 'projects:delete', 'settings:update', 'billing:read'],
        expectedExcludes: ['roles:create', 'billing:manage'],
      },
      {
        roleName: 'Viewer',
        userId: 'u-viewer',
        expectedIncludes: ['users:read', 'roles:read', 'projects:read', 'settings:read'],
        expectedExcludes: ['settings:update', 'billing:read'],
      },
    ];

    for (const item of roleExpectations) {
      const meRes = await request(app)
        .get('/api/me')
        .set('Authorization', `Bearer ${tokens[item.roleName]}`);
      expect(meRes.status).toBe(200);

      const permRes = await request(app)
        .get('/api/me/permissions')
        .set('Authorization', `Bearer ${tokens[item.roleName]}`);
      expect(permRes.status).toBe(200);
      expect(permRes.body.userId).toBe(item.userId);
      if (item.expectedCount !== undefined) {
        expect(permRes.body.permissions).toHaveLength(item.expectedCount);
      }
      for (const perm of item.expectedIncludes) {
        expect(permRes.body.permissions).toContain(perm);
      }
      for (const perm of item.expectedExcludes || []) {
        expect(permRes.body.permissions).not.toContain(perm);
      }
    }
  });

  test('merges multi-role assignments so Viewer + Billing Specialist unlocks billing endpoints while keeping roles restricted', async () => {
    const hybridToken = tokenFor('u-viewer-billing');

    const billingUsage = await request(app)
      .get('/api/billing/usage')
      .set('Authorization', `Bearer ${hybridToken}`);
    expect(billingUsage.status).toBe(200);

    const billingSub = await request(app)
      .post('/api/billing/subscribe')
      .set('Authorization', `Bearer ${hybridToken}`)
      .send({ plan: 'enterprise' });
    expect(billingSub.status).toBe(200);

    const createRole = await request(app)
      .post('/api/roles')
      .set('Authorization', `Bearer ${hybridToken}`)
      .send({ name: 'ShouldFail' });
    expect(createRole.status).toBe(403);
    expect(createRole.body.code).toBe('INSUFFICIENT_PERMISSIONS');
    expect(createRole.body.required).toBe('roles:create');
  });

  test('blocks cross-tenant Admin tokens with 403 TENANT_MISMATCH before RBAC runs', async () => {
    const tenantBAdminToken = tokenFor('u-admin', TENANT_B_ID);

    for (const [method, path, body] of MATRIX) {
      let req = request(app)[method](path).set('Authorization', `Bearer ${tenantBAdminToken}`);
      if (body) {
        req = req.send(body);
      }
      const res = await req;
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('TENANT_MISMATCH');
    }
  });
});

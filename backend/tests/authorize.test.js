const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const authorize = require('../middleware/authorize');
const { authorize: namedAuthorize, parseAuthorizeArgs } = authorize;
const verifyAuth = require('../middleware/auth');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';

function buildRoleDb(roleDocs, userDocs = []) {
  return {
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
              (u) =>
                String(u._id) === String(query?._id) &&
                (!query?.tenantId || String(u.tenantId) === String(query.tenantId))
            ) || null
          ),
        })),
      },
    },
  };
}

describe('middleware/authorize.js', () => {
  test('exports both default and named authorize helpers and parses requirement args', () => {
    expect(authorize).toBe(namedAuthorize);
    expect(parseAuthorizeArgs('create', 'roles')).toMatchObject({
      action: 'create',
      resource: 'roles',
      required: 'roles:create',
      valid: true,
    });
    expect(parseAuthorizeArgs(' UPDATE ', 'Settings')).toMatchObject({
      action: 'update',
      resource: 'settings',
      required: 'settings:update',
      valid: true,
    });
    expect(parseAuthorizeArgs('billing:read')).toMatchObject({
      action: 'read',
      resource: 'billing',
      required: 'billing:read',
      valid: true,
    });
    expect(parseAuthorizeArgs('fly', 'roles').valid).toBe(false);
  });

  test('returns 401 UNAUTHENTICATED when req.user is missing', async () => {
    const app = express();
    app.get('/api/roles', authorize('read', 'roles'), (_req, res) => {
      res.status(200).json({ ok: true });
    });

    const res = await request(app).get('/api/roles');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      error: 'Unauthorized',
      code: 'UNAUTHENTICATED',
      message: 'Authentication required',
    });
  });

  test('allows request when user role permissions satisfy (action, resource) including wildcards', async () => {
    const db = buildRoleDb([
      { _id: 'r-manager', name: 'Manager', permissions: ['projects:*', 'settings:update', 'billing:read'] },
    ]);

    const app = express();
    app.use((req, _res, next) => {
      req.db = db;
      req.user = { userId: 'u1', roleIds: ['r-manager'] };
      next();
    });
    app.delete('/api/projects/:id', authorize('delete', 'projects'), (req, res) => {
      res.status(200).json({ deleted: req.params.id });
    });
    app.get('/api/billing/usage', authorize('billing:read'), (_req, res) => {
      res.status(200).json({ total: 42 });
    });

    const delRes = await request(app).delete('/api/projects/p1');
    expect(delRes.status).toBe(200);
    expect(delRes.body).toEqual({ deleted: 'p1' });

    const billingRes = await request(app).get('/api/billing/usage');
    expect(billingRes.status).toBe(200);
    expect(billingRes.body).toEqual({ total: 42 });
  });

  test('returns exact 403 JSON payload when authenticated user lacks required permission', async () => {
    const db = buildRoleDb([
      { _id: 'r-viewer', name: 'Viewer', permissions: ['users:read', 'roles:read', 'projects:read', 'settings:read'] },
    ]);

    const app = express();
    app.use((req, _res, next) => {
      req.db = db;
      req.user = { userId: 'u2', roleIds: ['r-viewer'] };
      next();
    });
    app.post('/api/roles', authorize('create', 'roles'), (_req, res) => {
      res.status(201).json({ created: true });
    });

    const res = await request(app).post('/api/roles');
    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: 'Forbidden',
      code: 'INSUFFICIENT_PERMISSIONS',
      required: 'roles:create',
      message: 'You do not have permission to perform roles:create',
    });
  });

  test('fails closed with 403 on invalid authorize configuration', async () => {
    const canSpy = jest.fn();
    const app = express();
    app.use((req, _res, next) => {
      req.user = { userId: 'u1', permissions: ['*'] };
      next();
    });
    app.get('/bad', authorize('unknownAction', 'roles', { can: canSpy }), (_req, res) => {
      res.status(200).json({ ok: true });
    });

    const res = await request(app).get('/bad');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('INSUFFICIENT_PERMISSIONS');
    expect(canSpy).not.toHaveBeenCalled();
  });

  test('integrates end-to-end with verifyAuth JWT and tenant DB role resolution', async () => {
    const tenantId = '65f000000000000000000001';
    const db = buildRoleDb(
      [
        { _id: 'r-admin', name: 'Admin', permissions: ['*'] },
        { _id: 'r-viewer', name: 'Viewer', permissions: ['roles:read', 'projects:read'] },
      ],
      [
        { _id: 'u-admin', tenantId, roleIds: ['r-admin'] },
        { _id: 'u-viewer', tenantId, roleIds: ['r-viewer'] },
      ]
    );

    const app = express();
    app.use((req, _res, next) => {
      req.tenant = { _id: tenantId, subdomain: 'company-a' };
      req.db = db;
      next();
    });
    app.get('/api/roles', verifyAuth, authorize('read', 'roles'), (_req, res) => {
      res.status(200).json({ roles: ['Admin', 'Viewer'] });
    });
    app.post('/api/billing/subscribe', verifyAuth, authorize('manage', 'billing'), (_req, res) => {
      res.status(200).json({ subscribed: true });
    });

    const adminToken = jwt.sign({ userId: 'u-admin', tenantId, subdomain: 'company-a' }, JWT_SECRET);
    const viewerToken = jwt.sign({ userId: 'u-viewer', tenantId, subdomain: 'company-a' }, JWT_SECRET);
    const otherTenantToken = jwt.sign(
      { userId: 'u-admin', tenantId: '65f000000000000000000002', subdomain: 'company-b' },
      JWT_SECRET
    );

    const viewerRead = await request(app)
      .get('/api/roles')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(viewerRead.status).toBe(200);

    const viewerSubscribe = await request(app)
      .post('/api/billing/subscribe')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(viewerSubscribe.status).toBe(403);
    expect(viewerSubscribe.body.code).toBe('INSUFFICIENT_PERMISSIONS');
    expect(viewerSubscribe.body.required).toBe('billing:manage');

    const adminSubscribe = await request(app)
      .post('/api/billing/subscribe')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminSubscribe.status).toBe(200);
    expect(adminSubscribe.body).toEqual({ subscribed: true });

    const crossTenant = await request(app)
      .get('/api/roles')
      .set('Authorization', `Bearer ${otherTenantToken}`);
    expect(crossTenant.status).toBe(403);
    expect(crossTenant.body.code).toBe('TENANT_MISMATCH');
  });

  test('forwards unexpected RBAC errors to Express error handler', async () => {
    const app = express();
    app.use((req, _res, next) => {
      req.user = { userId: 'u1', roleIds: ['r1'] };
      next();
    });
    app.get(
      '/err',
      authorize('read', 'roles', {
        can: async () => {
          throw new Error('Role lookup timeout');
        },
      }),
      (_req, res) => res.status(200).json({ ok: true })
    );
    app.use((err, _req, res, _next) => {
      res.status(500).json({ error: err.message });
    });

    const res = await request(app).get('/err');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Role lookup timeout' });
  });
});
